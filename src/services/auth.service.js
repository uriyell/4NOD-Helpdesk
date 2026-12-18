import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { prisma } from "../db.js";
import { HttpError } from "../HttpError.js";
import { config, isProduction } from "../config.js";

export const TOKEN_COOKIE = "token";
const TOKEN_TTL_SECONDS = 2 * 60 * 60;
const BCRYPT_ROUNDS = 12;

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: isProduction,
  maxAge: TOKEN_TTL_SECONDS * 1000,
};

const { maxAge, ...clearOptions } = cookieOptions;
export const clearCookieOptions = clearOptions;

const DUMMY_HASH = bcrypt.hashSync("dummy-password-never-used", BCRYPT_ROUNDS);

export const sessionUserSelect = { id: true, name: true, email: true, role: true };

export function signToken(user) {
  return jwt.sign({}, config.JWT_SECRET, {
    subject: String(user.id),
    expiresIn: TOKEN_TTL_SECONDS,
    algorithm: "HS256",
  });
}

export function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"] });
}

export async function findSessionUser(sub) {
  const id = Number(sub);
  if (!Number.isInteger(id)) return null;

  return prisma.user.findUnique({ where: { id }, select: sessionUserSelect });
}

export async function register({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  return prisma.user.create({
    data: { name, email, passwordHash },
    select: sessionUserSelect,
  });
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({
    where: { email },
    omit: { passwordHash: false },
  });

  const passwordIsValid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);

  if (!user || !passwordIsValid) throw new HttpError(401, "Email ou mot de passe incorrect");

  const { passwordHash, ...safeUser } = user;
  return safeUser;
}
