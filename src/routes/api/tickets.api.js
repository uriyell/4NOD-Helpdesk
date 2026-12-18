import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { parseIdParam } from "../../middlewares/params.js";
import {
  commentSchema,
  createTicketSchema,
  listTicketsQuerySchema,
  updateTicketSchema,
} from "../../schemas/ticket.schema.js";
import {
  createTicket,
  getTicket,
  listTickets,
  updateTicket,
} from "../../services/tickets.service.js";
import { addComment } from "../../services/comments.service.js";

export const router = Router();

router.param("id", parseIdParam);

router.get("/", validate(listTicketsQuerySchema, "query"), async (req, res) => {
  res.json(await listTickets(req.user, req.valid.query));
});

router.post("/", validate(createTicketSchema), async (req, res) => {
  const ticket = await createTicket(req.user, req.body);
  res.status(201).location(`/api/tickets/${ticket.id}`).json(ticket);
});

router.get("/:id", async (req, res) => {
  res.json(await getTicket(req.user, req.id));
});

router.patch("/:id", validate(updateTicketSchema), async (req, res) => {
  res.json(await updateTicket(req.user, req.id, req.body));
});

router.post("/:id/comments", validate(commentSchema), async (req, res) => {
  const comment = await addComment(req.user, req.id, req.body.content);
  res.status(201).json(comment);
});
