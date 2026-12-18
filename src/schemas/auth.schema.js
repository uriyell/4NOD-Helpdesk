import * as z from "zod";
import "./common.schema.js";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Email invalide").max(254));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(72),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nom trop court (2 caractères min.)").max(50),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Mot de passe trop court (8 caractères min.)")
    .max(72, "Mot de passe trop long (72 caractères max.)"),
});
