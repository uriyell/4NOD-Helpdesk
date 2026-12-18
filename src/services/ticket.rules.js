import { STATUSES } from "../constants.js";

export const STAFF_TRANSITIONS = {
  OUVERT: ["EN_COURS", "FERME"],
  EN_COURS: ["OUVERT", "RESOLU", "FERME"],
  RESOLU: ["FERME"],
  FERME: [],
};

export const isStaff = (user) => user.role === "TECHNICIEN" || user.role === "ADMIN";
export const isAdmin = (user) => user.role === "ADMIN";
export const isAuthor = (user, ticket) => ticket.authorId === user.id;

const deny = (status, message) => ({ status, message });

function isLockedByAnotherTechnician(user, ticket) {
  const assignedToSomeoneElse = ticket.assigneeId !== null && ticket.assigneeId !== user.id;
  return assignedToSomeoneElse && !isAdmin(user);
}

export function viewError(user, ticket) {
  if (isStaff(user) || isAuthor(user, ticket)) return null;
  return deny(403, "Ce ticket ne vous appartient pas");
}

export function commentError(user, ticket) {
  const error = viewError(user, ticket);
  if (error) return error;
  if (ticket.status === "FERME") return deny(409, "Un ticket fermé ne se commente plus");
  return null;
}

export function takeError(user, ticket) {
  if (!isStaff(user)) return deny(403, "Seuls les techniciens peuvent prendre un ticket");
  if (ticket.status === "FERME") return deny(409, "Un ticket fermé ne change plus de statut");
  if (ticket.status === "RESOLU") return deny(409, "Un ticket résolu ne se prend pas en charge");
  if (ticket.assigneeId === user.id && ticket.status === "EN_COURS")
    return deny(409, "Vous avez déjà pris ce ticket");
  if (isLockedByAnotherTechnician(user, ticket))
    return deny(409, "Ce ticket est déjà pris en charge par un autre technicien");
  return null;
}

export function statusChangeError(user, ticket, newStatus) {
  const currentStatus = ticket.status;

  if (currentStatus === "FERME") return deny(409, "Un ticket fermé ne change plus de statut");
  if (currentStatus === newStatus) return deny(409, "Le ticket a déjà ce statut");

  if (currentStatus === "RESOLU" && newStatus === "OUVERT") {
    return isAuthor(user, ticket) ? null : deny(403, "Seul l'auteur du ticket peut le rouvrir");
  }

  if (!isStaff(user)) return deny(403, "Seuls les techniciens et l'admin peuvent changer le statut");
  if (isLockedByAnotherTechnician(user, ticket))
    return deny(403, "Ce ticket est assigné à un autre technicien");
  if (!STAFF_TRANSITIONS[currentStatus].includes(newStatus))
    return deny(409, `Passage impossible de ${currentStatus} à ${newStatus}`);

  return null;
}

export const allowedStatuses = (user, ticket) =>
  STATUSES.filter((status) => statusChangeError(user, ticket, status) === null);

export function permissions(user, ticket) {
  return {
    canComment: commentError(user, ticket) === null,
    canTake: takeError(user, ticket) === null,
    statuses: allowedStatuses(user, ticket),
  };
}
