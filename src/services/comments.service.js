import { prisma } from "../db.js";
import { HttpError } from "../HttpError.js";
import { publicUser } from "../constants.js";
import { commentError } from "./ticket.rules.js";
import { notifyComment } from "../socket.js";

export async function addComment(user, ticketId, content) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new HttpError(404, "Ticket introuvable");

  const error = commentError(user, ticket);
  if (error) throw new HttpError(error.status, error.message);

  const [comment, commentCount] = await prisma.$transaction([
    prisma.comment.create({
      data: { content, ticketId, authorId: user.id },
      include: { author: publicUser },
    }),
    prisma.comment.count({ where: { ticketId } }),
    prisma.ticket.update({ where: { id: ticketId }, data: { updatedAt: new Date() } }),
  ]);

  notifyComment(ticket, comment, commentCount);
  return comment;
}
