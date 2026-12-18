import cookieParser from "cookie-parser";
import { Server } from "socket.io";
import { findSessionUser, TOKEN_COOKIE, verifyToken } from "./services/auth.service.js";
import { prisma } from "./db.js";
import { isStaff, viewError } from "./services/ticket.rules.js";
import { idSchema } from "./schemas/common.schema.js";

let io;

export function initSocket(httpServer) {
  io = new Server(httpServer);

  io.engine.use(cookieParser());

  io.use(async (socket, next) => {
    try {
      const cookies = socket.request.cookies ?? {};
      const payload = verifyToken(cookies[TOKEN_COOKIE]);
      const user = await findSessionUser(payload.sub);
      if (!user) throw new Error("Compte introuvable");

      socket.data.user = user;
      next();
    } catch {
      next(new Error("Connexion requise"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;

    socket.join(`user:${user.id}`);
    if (isStaff(user)) socket.join("staff");

    socket.on("ticket:join", async (rawId, ack) => {
      if (typeof ack !== "function") return;

      const parsed = idSchema.safeParse(rawId);
      if (!parsed.success) return ack({ error: "Identifiant invalide" });

      try {
        const ticket = await prisma.ticket.findUnique({ where: { id: parsed.data } });
        if (!ticket) return ack({ error: "Ticket introuvable" });

        const error = viewError(user, ticket);
        if (error) return ack({ error: error.message });

        socket.join(`ticket:${ticket.id}`);
        ack({ ok: true });
      } catch {
        ack({ error: "Erreur du serveur" });
      }
    });
  });

  return io;
}

export function closeSocket() {
  return new Promise((resolve) => {
    if (!io) return resolve();
    io.close(() => resolve());
  });
}

export function notifyTicketCreated(ticket) {
  if (!io) return;
  io.to("staff").emit("ticket:created", ticket);
}

export function notifyTicketUpdated(ticket, actorId) {
  if (!io) return;

  io.to(`user:${ticket.authorId}`)
    .to("staff")
    .to(`ticket:${ticket.id}`)
    .emit("ticket:updated", { ...ticket, actorId });
}

export function notifyComment(ticket, comment, commentCount) {
  if (!io) return;

  io.to(`user:${ticket.authorId}`)
    .to("staff")
    .to(`ticket:${ticket.id}`)
    .emit("comment:created", {
      ticketId: ticket.id,
      ticketTitle: ticket.title,
      authorId: ticket.authorId,
      comment,
      commentCount,
    });
}
