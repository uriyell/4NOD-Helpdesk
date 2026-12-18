import { Router } from "express";
import { loginSchema, registerSchema } from "../schemas/auth.schema.js";
import {
  clearCookieOptions,
  cookieOptions,
  login,
  register,
  signToken,
  TOKEN_COOKIE,
} from "../services/auth.service.js";
import { authLimiter } from "../middlewares/rateLimit.js";
import { redirectIfAuthenticated } from "../middlewares/auth.js";
import { parseForm } from "../middlewares/validate.js";
import { Prisma } from "../db.js";

export const router = Router();

router.get("/login", redirectIfAuthenticated, (req, res) =>
  res.render("login", { error: null, values: { email: "" } }),
);

router.get("/register", redirectIfAuthenticated, (req, res) =>
  res.render("register", { errors: {}, values: { name: "", email: "" } }),
);

router.post("/login", authLimiter, async (req, res) => {
  const { data, errors } = parseForm(loginSchema, req.body);
  const body = req.body ?? {};

  const fail = (status) =>
    res.status(status).render("login", {
      error: "Email ou mot de passe incorrect",
      values: { email: body.email ?? "" },
    });

  if (errors) return fail(400);

  try {
    const user = await login(data);
    res.cookie(TOKEN_COOKIE, signToken(user), cookieOptions).redirect("/tickets");
  } catch (err) {
    if (err.status === 401) return fail(401);
    throw err;
  }
});

router.post("/register", authLimiter, async (req, res) => {
  const { data, errors } = parseForm(registerSchema, req.body);
  const body = req.body ?? {};
  const values = { name: body.name ?? "", email: body.email ?? "" };

  if (errors) return res.status(400).render("register", { errors, values });

  try {
    const user = await register(data);
    res.cookie(TOKEN_COOKIE, signToken(user), cookieOptions).redirect("/tickets");
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
      return res.status(409).render("register", { errors: { email: "Cet email a déjà un compte" }, values });

    throw err;
  }
});

router.post("/logout", (req, res) => res.clearCookie(TOKEN_COOKIE, clearCookieOptions).redirect("/login"));
