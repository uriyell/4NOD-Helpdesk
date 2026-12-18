import * as z from "zod";
import { PRIORITIES, STATUSES } from "../constants.js";
import { optionalFilter, pageSchema, searchSchema } from "./common.schema.js";

export const statusSchema = z.enum(STATUSES);
export const prioritySchema = z.enum(PRIORITIES);

export const createTicketSchema = z.object({
  title: z.string().trim().min(5, "Titre trop court (5 caractères min.)").max(120),
  description: z
    .string()
    .trim()
    .min(10, "Description trop courte (10 caractères min.)")
    .max(5000),
  priority: prioritySchema.default("NORMALE"),
});

function hasExactlyOneAction(data) {
  const hasStatus = data.status !== undefined;
  const hasAssign = data.assign !== undefined;
  return hasStatus !== hasAssign;
}

export const updateTicketSchema = z
  .object({
    status: statusSchema.optional(),
    assign: z.literal(true).optional(),
  })
  .strict()
  .refine(hasExactlyOneAction, { message: "Envoyer soit { status }, soit { assign: true }" });

export const statusFormSchema = z.object({
  status: statusSchema,
});

export const commentSchema = z.object({
  content: z.string().trim().min(1, "Le commentaire est vide").max(2000),
});

export const listTicketsQuerySchema = z.object({
  status: optionalFilter(statusSchema),
  q: searchSchema,
  assigned: optionalFilter(z.enum(["me", "none"])),
  page: pageSchema,
});
