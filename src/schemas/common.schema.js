import * as z from "zod";

z.config(z.locales.fr());

export const idSchema = z.coerce
  .number({ error: "Identifiant invalide" })
  .int("Identifiant invalide")
  .positive("Identifiant invalide");

export const pageSchema = z.coerce.number().int().min(1).max(10000).default(1);

function emptyStringToUndefined(value) {
  if (value === "") {
    return undefined;
  }
  return value;
}

export const searchSchema = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform(emptyStringToUndefined);

export function optionalFilter(schema) {
  return z.preprocess(emptyStringToUndefined, schema.optional());
}
