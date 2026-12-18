import { Router } from "express";
import { requireAuth } from "../middlewares/auth.js";
import { parseForm, validate } from "../middlewares/validate.js";
import { parseIdParam } from "../middlewares/params.js";
import {
  commentSchema,
  createTicketSchema,
  listTicketsQuerySchema,
  statusFormSchema,
} from "../schemas/ticket.schema.js";
import {
  changeStatus,
  createTicket,
  getTicket,
  listTickets,
  takeTicket,
} from "../services/tickets.service.js";
import { addComment } from "../services/comments.service.js";
import { permissions } from "../services/ticket.rules.js";
import { HttpError } from "../HttpError.js";

export const router = Router();

router.use(requireAuth);
router.param("id", parseIdParam);

router.get("/", validate(listTicketsQuerySchema, "query"), async (req, res) => {
  const filters = req.valid.query;
  res.render("tickets/list", { ...(await listTickets(req.user, filters)), filters });
});

const emptyTicket = { title: "", description: "", priority: "NORMALE" };

router.get("/new", (req, res) => res.render("tickets/new", { errors: {}, values: emptyTicket }));

router.post("/", async (req, res) => {
  const { data, errors } = parseForm(createTicketSchema, req.body);
  if (errors) return res.status(400).render("tickets/new", { errors, values: { ...emptyTicket, ...req.body } });

  const ticket = await createTicket(req.user, data);
  res.redirect(`/tickets/${ticket.id}`);
});

router.get("/:id", async (req, res) => {
  const ticket = await getTicket(req.user, req.id);
  res.render("tickets/show", { ticket, can: permissions(req.user, ticket) });
});

router.post("/:id/comments", async (req, res) => {
  const { data, errors } = parseForm(commentSchema, req.body);
  if (errors) throw new HttpError(400, errors.content);

  await addComment(req.user, req.id, data.content);
  res.redirect(`/tickets/${req.id}#comments`);
});

router.post("/:id/take", async (req, res) => {
  await takeTicket(req.user, req.id);
  res.redirect(`/tickets/${req.id}`);
});

router.post("/:id/status", async (req, res) => {
  const { data, errors } = parseForm(statusFormSchema, req.body);
  if (errors) throw new HttpError(400, "Statut invalide");

  await changeStatus(req.user, req.id, data.status);
  res.redirect(`/tickets/${req.id}`);
});
