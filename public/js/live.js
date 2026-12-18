const socket = io();

const me = { id: Number(document.body.dataset.userId), role: document.body.dataset.userRole };
const meIsStaff = me.role === "TECHNICIEN" || me.role === "ADMIN";

const STATUS_LABELS = { OUVERT: "Ouvert", EN_COURS: "En cours", RESOLU: "Résolu", FERME: "Fermé" };
const PRIORITY_LABELS = { BASSE: "Basse", NORMALE: "Normale", HAUTE: "Haute" };
const ROLE_LABELS = { USER: "Utilisateur", TECHNICIEN: "Technicien", ADMIN: "Admin" };

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });
const formatDate = (date) => dateFormat.format(new Date(date));

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showToast(message, link) {
  const toast = createElement(link ? "a" : "div", "toast", message);
  if (link) toast.href = link;

  document.getElementById("toasts").append(toast);
  setTimeout(() => toast.classList.add("hide"), 6000);
  setTimeout(() => toast.remove(), 6600);
}

function createStatusBadge(status) {
  const badge = createElement("span", `badge status-${status}`, STATUS_LABELS[status]);
  badge.dataset.statusBadge = "";
  return badge;
}

function flash(element) {
  element.classList.remove("flash");
  element.getBoundingClientRect();
  element.classList.add("flash");
}

const ticketElement = document.getElementById("ticket");
const currentTicketId = ticketElement ? Number(ticketElement.dataset.ticketId) : null;

socket.on("ticket:updated", (ticket) => {
  const isMyTicket = ticket.authorId === me.id;
  const changedBySomeoneElse = ticket.actorId !== me.id;
  const notOnThisTicketPage = ticket.id !== currentTicketId;

  if (isMyTicket && changedBySomeoneElse && notOnThisTicketPage) {
    showToast(
      `Votre ticket #${ticket.id} est maintenant « ${STATUS_LABELS[ticket.status]} »`,
      `/tickets/${ticket.id}`,
    );
  }
});

socket.on("comment:created", ({ ticketId, ticketTitle, authorId, comment }) => {
  const isMyTicket = authorId === me.id;
  const writtenBySomeoneElse = comment.author.id !== me.id;
  const notOnThisTicketPage = ticketId !== currentTicketId;

  if (isMyTicket && writtenBySomeoneElse && notOnThisTicketPage) {
    showToast(`${comment.author.name} a répondu sur « ${ticketTitle} »`, `/tickets/${ticketId}#comments`);
  }
});

socket.on("ticket:created", (ticket) => {
  if (meIsStaff && ticket.authorId !== me.id) {
    showToast(`Nouveau ticket #${ticket.id} : ${ticket.title}`, `/tickets/${ticket.id}`);
  }
});

socket.on("connect_error", () => socket.disconnect());

window.helpdesk = {
  socket,
  me,
  meIsStaff,
  STATUS_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,
  formatDate,
  createElement,
  createStatusBadge,
  showToast,
  flash,
};
