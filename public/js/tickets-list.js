const listHelpers = window.helpdesk;
const ticketsTable = document.getElementById("tickets");
const ticketsBody = ticketsTable.querySelector("tbody");

const PRIORITY_RANK = { HAUTE: 0, NORMALE: 1, BASSE: 2 };

const findRow = (ticketId) => ticketsBody.querySelector(`tr[data-ticket-id="${ticketId}"]`);

listHelpers.socket.on("ticket:updated", (ticket) => {
  const row = findRow(ticket.id);
  if (!row) return;

  row.querySelector('[data-cell="status"]').replaceChildren(listHelpers.createStatusBadge(ticket.status));
  row.querySelector('[data-cell="assignee"]').textContent = ticket.assignee ? ticket.assignee.name : "—";
  row.dataset.assigned = String(ticket.assignee !== null);
  listHelpers.flash(row);
});

listHelpers.socket.on("comment:created", ({ ticketId, commentCount }) => {
  const row = findRow(ticketId);
  if (!row) return;

  const commentsCell = row.querySelector('[data-cell="comments"]');
  commentsCell.textContent = commentCount;
  listHelpers.flash(commentsCell);
});

function createTicketRow(ticket) {
  const { createElement, createStatusBadge, formatDate, PRIORITY_LABELS } = listHelpers;

  const row = document.createElement("tr");
  row.dataset.ticketId = ticket.id;
  row.dataset.priority = ticket.priority;
  row.dataset.assigned = "false";

  const titleCell = document.createElement("td");
  const titleLink = createElement("a", "", ticket.title);
  titleLink.href = `/tickets/${ticket.id}`;
  titleCell.append(titleLink);

  const priorityCell = document.createElement("td");
  priorityCell.append(createElement("span", `badge prio-${ticket.priority}`, PRIORITY_LABELS[ticket.priority]));

  const statusCell = document.createElement("td");
  statusCell.dataset.cell = "status";
  statusCell.append(createStatusBadge(ticket.status));

  const assigneeCell = createElement("td", "", "—");
  assigneeCell.dataset.cell = "assignee";

  const commentsCell = createElement("td", "", "0");
  commentsCell.dataset.cell = "comments";

  row.append(
    createElement("td", "muted", `#${ticket.id}`),
    titleCell,
    priorityCell,
    statusCell,
    createElement("td", "", ticket.author.name),
    assigneeCell,
    commentsCell,
    createElement("td", "muted", formatDate(ticket.createdAt)),
  );
  return row;
}

const findInsertPosition = (priority) =>
  [...ticketsBody.rows].find(
    (row) => row.dataset.assigned === "true" || PRIORITY_RANK[row.dataset.priority] > PRIORITY_RANK[priority],
  );

listHelpers.socket.on("ticket:created", (ticket) => {
  if (!listHelpers.meIsStaff) return;
  if (ticketsTable.dataset.live !== "true") return;
  if (findRow(ticket.id)) return;

  const row = createTicketRow(ticket);
  ticketsBody.insertBefore(row, findInsertPosition(ticket.priority) ?? null);

  const emptyMessage = document.getElementById("no-tickets");
  if (emptyMessage) emptyMessage.remove();

  const totalElement = document.querySelector("[data-total]");
  totalElement.textContent = Number(totalElement.textContent) + 1;

  listHelpers.flash(row);
});
