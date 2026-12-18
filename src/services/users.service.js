import { prisma } from "../db.js";
import { HttpError } from "../HttpError.js";
import { PAGE_SIZE } from "../constants.js";

const userListSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  _count: { select: { tickets: true, assigned: true } },
};

const withCounts = ({ _count, ...user }) => ({
  ...user,
  ticketCount: _count.tickets,
  assignedCount: _count.assigned,
});

export async function listUsers({ q, role, page }) {
  const where = {};
  if (role) where.role = role;
  if (q) where.OR = [{ email: { contains: q } }, { name: { contains: q } }];

  const total = await prisma.user.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pages);

  const users = await prisma.user.findMany({
    where,
    select: userListSelect,
    orderBy: [{ role: "asc" }, { name: "asc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  return { users: users.map(withCounts), total, page: currentPage, pages };
}

const releaseAssignedTickets = (tx, userId) =>
  tx.ticket.updateMany({
    where: { assigneeId: userId, status: "EN_COURS" },
    data: { assigneeId: null, status: "OUVERT" },
  });

function forbidActionOnSelf(admin, userId, action) {
  if (admin.id === userId) throw new HttpError(403, `Vous ne pouvez pas ${action} votre propre compte`);
}

export async function updateRole(admin, userId, role) {
  forbidActionOnSelf(admin, userId, "changer le rôle de");

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({ where: { id: userId }, data: { role }, select: userListSelect });
    if (role === "USER") await releaseAssignedTickets(tx, userId);
    return withCounts(user);
  });
}

export async function deleteUser(admin, userId) {
  forbidActionOnSelf(admin, userId, "supprimer");

  await prisma.$transaction(async (tx) => {
    await releaseAssignedTickets(tx, userId);
    await tx.user.delete({ where: { id: userId } });
  });
}
