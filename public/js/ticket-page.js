const pageHelpers = window.helpdesk;
const ticketRoot = document.getElementById("ticket");
const pageTicketId = Number(ticketRoot.dataset.ticketId);
const ticketAuthorId = Number(ticketRoot.dataset.authorId);
const commentList = document.getElementById("comment-list");
const commentForm = document.getElementById("comment-form");
const commentCounter = document.querySelector("[data-comment-count]");

function joinTicketRoom() {
  pageHelpers.socket.emit("ticket:join", pageTicketId, (reply) => {
    if (reply.error) console.warn(reply.error);
  });
}
pageHelpers.socket.on("connect", joinTicketRoom);
if (pageHelpers.socket.connected) joinTicketRoom();

function createCommentItem(comment) {
  const { createElement, formatDate, ROLE_LABELS } = pageHelpers;

  const item = document.createElement("li");
  item.dataset.commentId = comment.id;
  item.className = comment.author.id === ticketAuthorId ? "comment from-author" : "comment from-staff";

  const meta = createElement("div", "comment-meta");
  meta.append(
    createElement("strong", "", comment.author.name),
    createElement("small", `role role-${comment.author.role}`, ROLE_LABELS[comment.author.role]),
    createElement("time", "", formatDate(comment.createdAt)),
  );

  item.append(meta, createElement("p", "", comment.content));
  return item;
}

function appendComment(comment) {
  if (commentList.querySelector(`[data-comment-id="${comment.id}"]`)) return;

  const item = createCommentItem(comment);
  commentList.append(item);
  document.getElementById("no-comments").hidden = true;
  commentCounter.textContent = commentList.children.length;
  pageHelpers.flash(item);
}

pageHelpers.socket.on("comment:created", ({ ticketId, comment }) => {
  if (ticketId !== pageTicketId) return;

  appendComment(comment);
  if (comment.author.id !== pageHelpers.me.id) {
    pageHelpers.showToast(`Nouveau commentaire de ${comment.author.name}`);
  }
});

pageHelpers.socket.on("ticket:updated", (ticket) => {
  if (ticket.id !== pageTicketId) return;

  document
    .querySelectorAll("[data-status-badge]")
    .forEach((badge) => badge.replaceWith(pageHelpers.createStatusBadge(ticket.status)));

  document.querySelector('[data-field="assignee"]').textContent = ticket.assignee
    ? ticket.assignee.name
    : "Non assigné";
  document.querySelector('[data-field="updatedAt"]').textContent = pageHelpers.formatDate(ticket.updatedAt);
  pageHelpers.flash(document.querySelector('[data-field="status"]'));

  if (ticket.status === "FERME" && commentForm) {
    commentForm.remove();
    document.getElementById("closed-note").hidden = false;
  }

  if (ticket.actorId !== pageHelpers.me.id) {
    document.getElementById("live-note").hidden = false;
    pageHelpers.showToast(`Statut mis à jour : ${pageHelpers.STATUS_LABELS[ticket.status]}`);
  }
});

function errorMessageFrom(body) {
  if (body.details && body.details.length > 0) return body.details[0].message;
  return body.error ?? "Impossible d'envoyer le commentaire";
}

async function sendComment(event) {
  event.preventDefault();

  const textarea = commentForm.querySelector("textarea");
  const button = commentForm.querySelector("button");
  const errorElement = document.getElementById("comment-error");
  button.disabled = true;
  errorElement.hidden = true;

  try {
    const response = await fetch(`/api/tickets/${pageTicketId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: textarea.value }),
    });
    const body = await response.json();

    if (response.ok) {
      textarea.value = "";
      appendComment(body);
    } else {
      errorElement.textContent = errorMessageFrom(body);
      errorElement.hidden = false;
    }
  } catch {
    errorElement.textContent = "Impossible d'envoyer le commentaire (connexion perdue ?)";
    errorElement.hidden = false;
  }

  button.disabled = false;
}

if (commentForm) commentForm.addEventListener("submit", sendComment);
