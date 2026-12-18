import { prisma, Prisma } from "../db.js";
import { HttpError } from "../HttpError.js";
import { PAGE_SIZE, publicUser } from "../constants.js";
import { isStaff, statusChangeError, takeError, viewError } from "./ticket.rules.js";
import { notifyTicketCreated, notifyTicketUpdated } from "../socket.js";

const listInclude = {
  author: publicUser,
  assignee: publicUser,
  _count: { select: { comments: true } },
};

const detailInclude = {
  ...listInclude,
  comments: { include: { author: publicUser }, orderBy: { createdAt: "asc" } },
  events: { include: { actor: publicUser }, orderBy: { createdAt: "asc" } },
};

const withCommentCount = ({ _count, ...ticket }) => ({ ...ticket, commentCount: _count.comments });

function throwIfDenied(error) {
  if (error) throw new HttpError(error.status, error.message);
}

async function findTicketOrThrow(id) {
  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) throw new HttpError(404, "Ticket introuvable");
  return ticket;
}

const toLikePattern = (search) => `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function buildWhere(user, { status, q, assigned }) {
  const conditions = [];

  if (!isStaff(user)) conditions.push(Prisma.sql`t."authorId" = ${user.id}`);
  if (status) conditions.push(Prisma.sql`t."status" = ${status}`);
  if (q) {
    const pattern = toLikePattern(q);
    conditions.push(
      Prisma.sql`(t."title" LIKE ${pattern} ESCAPE '\\' OR t."description" LIKE ${pattern} ESCAPE '\\')`,
    );
  }
  if (assigned === "me") conditions.push(Prisma.sql`t."assigneeId" = ${user.id}`);
  if (assigned === "none") conditions.push(Prisma.sql`t."assigneeId" IS NULL`);

  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
    : Prisma.empty;
}

function buildOrderBy(user) {
  return isStaff(user)
    ? Prisma.sql`ORDER BY
        (t."assigneeId" IS NOT NULL) ASC,
        CASE t."priority" WHEN 'HAUTE' THEN 0 WHEN 'NORMALE' THEN 1 ELSE 2 END ASC,
        t."createdAt" ASC,
        t."id" ASC`
    : Prisma.sql`ORDER BY t."createdAt" DESC, t."id" DESC`;
}

export async function listTickets(user, filters) {
  const where = buildWhere(user, filters);

  const [{ total }] = await prisma.$queryRaw`SELECT COUNT(*) AS total FROM "Ticket" t ${where}`;
  const count = Number(total);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(filters.page, pages);

  const rows = await prisma.$queryRaw`
    SELECT t."id" FROM "Ticket" t ${where} ${buildOrderBy(user)}
    LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
  const ids = rows.map((row) => Number(row.id));

  const found = await prisma.ticket.findMany({ where: { id: { in: ids } }, include: listInclude });

  const byId = new Map(found.map((ticket) => [ticket.id, withCommentCount(ticket)]));
  const tickets = ids.map((id) => byId.get(id));

  return { tickets, total: count, page, pages };
}

export async function getTicket(user, id) {
  const ticket = await prisma.ticket.findUnique({ where: { id }, include: detailInclude });
  if (!ticket) throw new HttpError(404, "Ticket introuvable");
  throwIfDenied(viewError(user, ticket));

  return withCommentCount(ticket);
}

async function getTicketSummary(id) {
  const ticket = await prisma.ticket.findUnique({ where: { id }, include: listInclude });
  return withCommentCount(ticket);
}

export async function createTicket(user, { title, description, priority }) {
  const { id } = await prisma.ticket.create({
    data: {
      title,
      description,
      priority,
      authorId: user.id,
      events: { create: { type: "CREE", toStatus: "OUVERT", actorId: user.id } },
    },
  });

  const ticket = await getTicketSummary(id);
  notifyTicketCreated(ticket);
  return ticket;
}

async function applyChange(ticket, data, event) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.ticket.updateMany({
      where: { id: ticket.id, status: ticket.status, assigneeId: ticket.assigneeId },
      data,
    });
    if (count === 0) throw new HttpError(409, "Le ticket vient d'être modifié, rechargez la page");

    await tx.ticketEvent.create({ data: { ticketId: ticket.id, ...event } });
  });

  const updated = await getTicketSummary(ticket.id);
  notifyTicketUpdated(updated, event.actorId);
  return updated;
}

export async function takeTicket(user, id) {
  const ticket = await findTicketOrThrow(id);
  throwIfDenied(viewError(user, ticket));
  throwIfDenied(takeError(user, ticket));

  return applyChange(
    ticket,
    { assigneeId: user.id, status: "EN_COURS" },
    { type: "ASSIGNE", fromStatus: ticket.status, toStatus: "EN_COURS", actorId: user.id },
  );
}

export async function changeStatus(user, id, newStatus) {
  const ticket = await findTicketOrThrow(id);
  throwIfDenied(viewError(user, ticket));
  throwIfDenied(statusChangeError(user, ticket, newStatus));

  const data = { status: newStatus };

  if (newStatus === "EN_COURS" && ticket.assigneeId === null) data.assigneeId = user.id;
  if (ticket.status === "EN_COURS" && newStatus === "OUVERT") data.assigneeId = null;

  return applyChange(ticket, data, {
    type: "STATUT",
    fromStatus: ticket.status,
    toStatus: newStatus,
    actorId: user.id,
  });
}

export async function updateTicket(user, id, { status, assign }) {
  return assign ? takeTicket(user, id) : changeStatus(user, id, status);
}
