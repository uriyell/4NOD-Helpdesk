import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient, Prisma } from "../generated/prisma/client.ts";
import { config } from "./config.js";

const adapter = new PrismaBetterSqlite3({ url: config.DATABASE_URL });

export const prisma = new PrismaClient({
  adapter,
  omit: { user: { passwordHash: true } },
});

export { Prisma };
