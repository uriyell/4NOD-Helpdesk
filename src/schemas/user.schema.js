import * as z from "zod";
import { ROLES } from "../constants.js";
import { optionalFilter, pageSchema, searchSchema } from "./common.schema.js";

export const roleSchema = z.object({
  role: z.enum(ROLES),
});

export const listUsersQuerySchema = z.object({
  q: searchSchema,
  role: optionalFilter(z.enum(ROLES)),
  page: pageSchema,
});
