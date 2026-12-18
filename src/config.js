import "dotenv/config";
import * as z from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET doit faire au moins 32 caractères"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const fields = result.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`);
  console.error("Configuration invalide (.env) :\n - " + fields.join("\n - "));
  process.exit(1);
}

export const config = result.data;
export const isProduction = config.NODE_ENV === "production";
export const isTest = config.NODE_ENV === "test";
