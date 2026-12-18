import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { clientsFor, loginAll, resetDatabase } from "./helpers.js";

let as;
let users;

before(async () => {
  users = await resetDatabase();
  const cookies = await loginAll(users);
  as = clientsFor(cookies);
});

after(() => prisma.$disconnect());

test("pages protégées : redirection vers /login", async () => {
  await request(app).get("/tickets").expect(302).expect("Location", "/login");
});

test("formulaire de ticket invalide : 400 et formulaire ré-affiché", async () => {
  const res = await as.alice.post("/tickets").type("form").send({ title: "a", description: "b" }).expect(400);
  assert.match(res.text, /Titre trop court/);
});

test("créer un ticket depuis le formulaire puis le voir", async () => {
  const res = await as.alice
    .post("/tickets")
    .type("form")
    .send({ title: "Wi-Fi Saint-Nectaire", description: "Coupe toutes les dix minutes", priority: "HAUTE" })
    .expect(302);
  const page = await as.alice.get(res.headers.location).expect(200);
  assert.match(page.text, /Wi-Fi Saint-Nectaire/);
});

test("le HTML est échappé (pas de XSS)", async () => {
  await as.alice
    .post("/tickets")
    .type("form")
    .send({ title: "<script>alert(1)</script>", description: "<img src=x onerror=alert(1)>" })
    .expect(302);
  const page = await as.alice.get("/tickets").expect(200);
  assert.ok(!page.text.includes("<script>alert(1)</script>"));
  assert.ok(page.text.includes("&lt;script&gt;"));
});

test("en-têtes de sécurité (helmet)", async () => {
  const res = await request(app).get("/login").expect(200);
  assert.ok(res.headers["content-security-policy"]);
  assert.equal(res.headers["x-powered-by"], undefined);
});

test("une erreur métier sur une page s'affiche en HTML", async () => {
  const ticket = await prisma.ticket.findFirst({ where: { authorId: users.alice.id } });
  const res = await as.bob.get(`/tickets/${ticket.id}`).expect(403);
  assert.match(res.text, /ne vous appartient pas/);
});

test("déconnexion : le cookie est effacé", async () => {
  const res = await as.alice.post("/logout").expect(302);
  assert.match(res.headers["set-cookie"].join(";"), /token=;/);
});
