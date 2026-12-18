import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.js";
import { apiLimiter } from "../../middlewares/rateLimit.js";
import { router as ticketsRouter } from "./tickets.api.js";
import { router as usersRouter } from "./users.api.js";

export const router = Router();

router.use(apiLimiter, requireAuth);

router.get("/me", (req, res) => res.json(req.user));

router.use("/tickets", ticketsRouter);
router.use("/admin", usersRouter);
