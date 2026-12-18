import { Prisma } from "../db.js";
import { isProduction } from "../config.js";

const isApiRequest = (req) => req.originalUrl.startsWith("/api");

export function notFound(req, res) {
  if (isApiRequest(req))
    return res.status(404).json({ error: `Route introuvable : ${req.method} ${req.originalUrl}` });

  res.status(404).render("error", { status: 404, message: "Cette page n'existe pas." });
}

const PRISMA_ERRORS = {
  P2025: { status: 404, message: "Ressource introuvable" },
  P2002: { status: 409, message: "Cette valeur est déjà utilisée" },
  P2003: { status: 409, message: "Ressource liée introuvable" },
};

function normalizeError(err) {
  if (err.type === "entity.parse.failed") return { status: 400, message: "JSON invalide" };
  if (err.type === "entity.too.large") return { status: 413, message: "Requête trop volumineuse" };

  if (err instanceof Prisma.PrismaClientKnownRequestError && PRISMA_ERRORS[err.code])
    return PRISMA_ERRORS[err.code];

  const status = err.status ?? 500;

  if (status === 500) return { status, message: "Erreur du serveur" };

  return { status, message: err.message, details: err.details };
}

export function errorHandler(err, req, res, next) {
  const { status, message, details } = normalizeError(err);

  if (status === 500) console.error(`[500] ${req.method} ${req.originalUrl}`, isProduction ? err.message : err);

  if (isApiRequest(req)) {
    return res.status(status).json(details ? { error: message, details } : { error: message });
  }

  res.status(status).render("error", {
    status,
    message: details ? details.map((d) => d.message).join(", ") : message,
  });
}
