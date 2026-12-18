import { HttpError } from "../HttpError.js";

export const formatIssues = (error) =>
  error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));

export const validate =
  (schema, source = "body") =>
  (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
      throw new HttpError(400, "Données invalides", formatIssues(result.error));
    }

    req.valid = { ...req.valid, [source]: result.data };
    if (source === "body") req.body = result.data;
    next();
  };

export function parseForm(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return { data: result.data, errors: null };

  const errors = {};
  result.error.issues.forEach((issue) => {
    const path = issue.path.join(".");
    const field = path === "" ? "_form" : path;
    if (errors[field] === undefined) errors[field] = issue.message;
  });
  return { data: null, errors };
}
