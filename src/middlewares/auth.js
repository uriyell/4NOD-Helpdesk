import { HttpError } from "../HttpError.js";
import { findSessionUser, TOKEN_COOKIE, verifyToken } from "../services/auth.service.js";

export async function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies[TOKEN_COOKIE];

  if (token) {
    try {
      const payload = verifyToken(token);
      req.user = await findSessionUser(payload.sub);
    } catch {
      req.user = null;
    }

    if (!req.user) res.clearCookie(TOKEN_COOKIE);
  }

  res.locals.user = req.user;
  next();
}

export function requireAuth(req, res, next) {
  if (req.user) return next();

  if (req.originalUrl.startsWith("/api")) throw new HttpError(401, "Connexion requise");
  res.redirect("/login");
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) throw new HttpError(401, "Connexion requise");
    if (!roles.includes(req.user.role)) throw new HttpError(403, "Accès réservé");
    next();
  };
}

export function redirectIfAuthenticated(req, res, next) {
  if (req.user) return res.redirect("/tickets");
  next();
}
