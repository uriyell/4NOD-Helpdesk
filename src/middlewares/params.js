import { HttpError } from "../HttpError.js";
import { idSchema } from "../schemas/common.schema.js";

export function parseIdParam(req, res, next, value) {
  const result = idSchema.safeParse(value);
  if (!result.success) return next(new HttpError(400, "Identifiant invalide"));

  req.id = result.data;
  next();
}
