import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

export const PASSWORD = "Password123";

export async function resetDatabase() {
  await prisma.ticketEvent.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  const create = (name, role = "USER") =>
    prisma.user.create({ data: { name, email: `${name}@test.dev`, role, passwordHash } });

  return {
    alice: await create("alice"),
    bob: await create("bob"),
    tech: await create("tech", "TECHNICIEN"),
    tech2: await create("tech2", "TECHNICIEN"),
    admin: await create("admin", "ADMIN"),
  };
}

export async function loginAs(email) {
  const res = await request(app).post("/login").type("form").send({ email, password: PASSWORD });
  return res.headers["set-cookie"];
}

export async function loginAll(users) {
  const cookies = {};
  for (const name of Object.keys(users)) {
    cookies[name] = await loginAs(users[name].email);
  }
  return cookies;
}

export function api(cookie) {
  const withCookie = (req) => (cookie ? req.set("Cookie", cookie) : req);
  return {
    get: (url) => withCookie(request(app).get(url)),
    post: (url, body) => withCookie(request(app).post(url)).send(body),
    patch: (url, body) => withCookie(request(app).patch(url)).send(body),
    delete: (url) => withCookie(request(app).delete(url)),
  };
}

export function clientsFor(cookies) {
  const clients = {};
  for (const name of Object.keys(cookies)) {
    clients[name] = api(cookies[name]);
  }
  return clients;
}
