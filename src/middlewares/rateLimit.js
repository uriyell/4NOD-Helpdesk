import { rateLimit } from "express-rate-limit";
import { isTest } from "../config.js";

const message = { error: "Trop de tentatives, réessayez dans quelques minutes" };

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 1000 : 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message,
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isTest ? 10000 : 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message,
});
