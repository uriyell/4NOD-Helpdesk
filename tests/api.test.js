import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { api, clientsFor, loginAll, PASSWORD, resetDatabase } from "./helpers.js";

let users;
let cookies;
let as;

before(async () => {
  users = await resetDatabase();
  cookies = await loginAll(users);
  as = clientsFor(cookies);
});

after(() => prisma.$disconnect());

const newTicket = (overrides = {}) => ({
  title: "Imprimante en panne",
  description: "Elle affiche Erreur 49 depuis ce matin.",
  priority: "NORMALE",
  ...overrides,
});

async function createTicket(who = "alice", overrides) {
  const res = await as[who].post("/api/tickets", newTicket(overrides)).expect(201);
  return res.body;
}

describe("authentification", () => {
  test("l'API exige une connexion : 401 en JSON", async () => {
    const res = await api().get("/api/tickets").expect(401);
    assert.equal(res.body.error, "Connexion requise");
  });

  test("un JWT falsifié est refusé", async () => {
    await api("token=eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.").get("/api/tickets").expect(401);
  });

  test("le cookie est httpOnly et SameSite", () => {
    const cookie = cookies.alice.join(";");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  test("mauvais mot de passe : 401, sans dire si l'email existe", async () => {
    const res = await request(app)
      .post("/login")
      .type("form")
      .send({ email: "alice@test.dev", password: "mauvais" })
      .expect(401);
    assert.match(res.text, /Email ou mot de passe incorrect/);
  });

  test("inscription : rôle USER forcé, même si on envoie role=ADMIN", async () => {
    await request(app)
      .post("/register")
      .type("form")
      .send({ name: "Eve", email: "EVE@test.dev", password: PASSWORD, role: "ADMIN" })
      .expect(302);
    const eve = await prisma.user.findUnique({ where: { email: "eve@test.dev" } });
    assert.equal(eve.role, "USER");
  });

  test("inscription avec un email déjà pris : 409", async () => {
    await request(app)
      .post("/register")
      .type("form")
      .send({ name: "Alice", email: "alice@test.dev", password: PASSWORD })
      .expect(409);
  });

  test("aucun hash de mot de passe dans les réponses", async () => {
    const me = await as.alice.get("/api/me").expect(200);
    const list = await as.admin.get("/api/admin/users").expect(200);
    const everything = JSON.stringify([me.body, list.body]);
    assert.ok(!everything.includes("passwordHash"));
    assert.ok(!everything.includes("$2b$"));
  });
});

describe("tickets côté utilisateur", () => {
  test("créer un ticket : 201, statut OUVERT, en-tête Location", async () => {
    const res = await as.alice.post("/api/tickets", newTicket()).expect(201);
    assert.equal(res.body.status, "OUVERT");
    assert.equal(res.body.assigneeId, null);
    assert.equal(res.headers.location, `/api/tickets/${res.body.id}`);
  });

  test("données invalides : 400 avec le détail des champs", async () => {
    const res = await as.alice
      .post("/api/tickets", { title: "ok", priority: "URGENTISSIME" })
      .expect(400);
    const fields = res.body.details.map((detail) => detail.field);
    assert.deepEqual(fields.sort(), ["description", "priority", "title"]);
  });

  test("JSON mal formé : 400 en JSON", async () => {
    const res = await as.alice
      .post("/api/tickets", "{ pas du json")
      .set("Content-Type", "application/json")
      .expect(400);
    assert.equal(res.body.error, "JSON invalide");
  });

  test("Bob ne voit ni ne commente le ticket d'Alice : 403", async () => {
    const ticket = await createTicket("alice");
    await as.bob.get(`/api/tickets/${ticket.id}`).expect(403);
    await as.bob.post(`/api/tickets/${ticket.id}/comments`, { content: "Coucou" }).expect(403);

    const list = await as.bob.get("/api/tickets").expect(200);
    for (const ticket of list.body.tickets) {
      assert.equal(ticket.authorId, users.bob.id);
    }
  });

  test("ticket inexistant : 404, id invalide : 400", async () => {
    await as.alice.get("/api/tickets/999999").expect(404);
    await as.alice.get("/api/tickets/abc").expect(400);
  });

  test("filtre par statut, recherche et pagination", async () => {
    await createTicket("bob", { title: "Wi-Fi salle Saint-Nectaire" });
    for (let i = 0; i < 11; i++) await createTicket("bob", { title: `Ticket numéro ${i}` });

    const search = await as.bob.get("/api/tickets?q=nectaire").expect(200);
    assert.equal(search.body.total, 1);

    const page2 = await as.bob.get("/api/tickets?page=2").expect(200);
    assert.equal(page2.body.total, 12);
    assert.equal(page2.body.pages, 2);
    assert.equal(page2.body.tickets.length, 2);

    const closed = await as.bob.get("/api/tickets?status=FERME").expect(200);
    assert.equal(closed.body.total, 0);

    await as.bob.get("/api/tickets?status=NIMPORTEQUOI").expect(400);
  });

  test("la recherche échappe les jokers SQL (% et _)", async () => {
    const res = await as.bob.get("/api/tickets?q=%25").expect(200);
    assert.equal(res.body.total, 0);
  });

  test("un utilisateur ne change pas le statut ni ne s'assigne : 403", async () => {
    const ticket = await createTicket("alice");
    await as.alice.patch(`/api/tickets/${ticket.id}`, { status: "FERME" }).expect(403);
    await as.alice.patch(`/api/tickets/${ticket.id}`, { assign: true }).expect(403);
  });
});

describe("tickets côté technicien", () => {
  beforeEach(async () => {
    await prisma.ticket.deleteMany();
  });

  test("tri : non assignés d'abord, puis priorité, puis date", async () => {
    const old = await createTicket("alice", { priority: "BASSE", title: "Vieux ticket bas" });
    const high = await createTicket("alice", { priority: "HAUTE", title: "Ticket haute prio" });
    const normal = await createTicket("bob", { priority: "NORMALE", title: "Ticket normal" });
    const taken = await createTicket("bob", { priority: "HAUTE", title: "Ticket déjà pris" });
    await as.tech.patch(`/api/tickets/${taken.id}`, { assign: true }).expect(200);

    const res = await as.tech.get("/api/tickets").expect(200);
    const order = res.body.tickets.map((ticket) => ticket.id);
    assert.deepEqual(order, [high.id, normal.id, old.id, taken.id]);
  });

  test("prendre un ticket : assigné et EN_COURS", async () => {
    const ticket = await createTicket();
    const res = await as.tech.patch(`/api/tickets/${ticket.id}`, { assign: true }).expect(200);
    assert.equal(res.body.assigneeId, users.tech.id);
    assert.equal(res.body.status, "EN_COURS");
  });

  test("un ticket pris ne se reprend pas par un autre technicien (409), sauf l'admin", async () => {
    const ticket = await createTicket();
    await as.tech.patch(`/api/tickets/${ticket.id}`, { assign: true }).expect(200);
    await as.tech2.patch(`/api/tickets/${ticket.id}`, { assign: true }).expect(409);
    await as.tech2.patch(`/api/tickets/${ticket.id}`, { status: "RESOLU" }).expect(403);

    const res = await as.admin.patch(`/api/tickets/${ticket.id}`, { assign: true }).expect(200);
    assert.equal(res.body.assigneeId, users.admin.id);
  });

  test("PATCH : status et assign en même temps → 400", async () => {
    const ticket = await createTicket();
    await as.tech.patch(`/api/tickets/${ticket.id}`, { status: "FERME", assign: true }).expect(400);
    await as.tech.patch(`/api/tickets/${ticket.id}`, {}).expect(400);
  });

  test("cycle de vie complet et réouverture par l'auteur seulement", async () => {
    const ticket = await createTicket("alice");
    const url = `/api/tickets/${ticket.id}`;

    await as.tech.patch(url, { assign: true }).expect(200);
    await as.tech.patch(url, { status: "OUVERT" }).expect(200);
    await as.tech.patch(url, { status: "EN_COURS" }).expect(200);
    const resolved = await as.tech.patch(url, { status: "RESOLU" }).expect(200);
    assert.equal(resolved.body.status, "RESOLU");

    await as.tech.patch(url, { status: "OUVERT" }).expect(403);
    const reopened = await as.alice.patch(url, { status: "OUVERT" }).expect(200);
    assert.equal(reopened.body.status, "OUVERT");

    await as.tech.patch(url, { status: "FERME" }).expect(200);
    await as.alice.post(`${url}/comments`, { content: "Encore là ?" }).expect(409);
    await as.admin.patch(url, { status: "OUVERT" }).expect(409);
    await as.tech.patch(url, { assign: true }).expect(409);

    const full = await as.alice.get(url).expect(200);
    assert.deepEqual(
      full.body.events.map((event) => event.type),
      ["CREE", "ASSIGNE", "STATUT", "STATUT", "STATUT", "STATUT", "STATUT"],
    );
  });

  test("deux prises simultanées : une seule réussit", async () => {
    const ticket = await createTicket();
    const results = await Promise.all([
      as.tech.patch(`/api/tickets/${ticket.id}`, { assign: true }),
      as.tech2.patch(`/api/tickets/${ticket.id}`, { assign: true }),
    ]);
    const statuses = results.map((response) => response.status).sort();
    assert.deepEqual(statuses, [200, 409]);
  });
});

describe("commentaires", () => {
  test("l'auteur et les techniciens commentent, le compteur suit", async () => {
    const ticket = await createTicket("alice");
    const comment = await as.alice
      .post(`/api/tickets/${ticket.id}/comments`, { content: "  Toujours en panne  " })
      .expect(201);
    assert.equal(comment.body.content, "Toujours en panne");

    await as.tech.post(`/api/tickets/${ticket.id}/comments`, { content: "J'arrive" }).expect(201);
    await as.alice.post(`/api/tickets/${ticket.id}/comments`, { content: "   " }).expect(400);

    const res = await as.alice.get(`/api/tickets/${ticket.id}`).expect(200);
    assert.equal(res.body.commentCount, 2);
    assert.equal(res.body.comments[1].author.name, "tech");
    assert.equal(res.body.comments[1].author.email, undefined);
  });
});

describe("administration", () => {
  test("/admin : redirection si déconnecté, 403 utilisateur/technicien, 200 admin", async () => {
    await request(app).get("/admin/users").expect(302);
    await as.alice.get("/admin/users").expect(403);
    await as.tech.get("/admin/users").expect(403);
    await as.admin.get("/admin/users").expect(200);
  });

  test("changer un rôle est pris en compte immédiatement", async () => {
    await as.bob.get("/api/admin/users").expect(403);
    await as.admin.patch(`/api/admin/users/${users.bob.id}`, { role: "TECHNICIEN" }).expect(200);
    const list = await as.bob.get("/api/tickets").expect(200);
    assert.ok(list.body.tickets.some((ticket) => ticket.authorId === users.alice.id));
    await as.admin.patch(`/api/admin/users/${users.bob.id}`, { role: "USER" }).expect(200);
  });

  test("rétrograder un technicien remet ses tickets en cours dans la file", async () => {
    const ticket = await createTicket("alice");
    await as.tech2.patch(`/api/tickets/${ticket.id}`, { assign: true }).expect(200);
    await as.admin.patch(`/api/admin/users/${users.tech2.id}`, { role: "USER" }).expect(200);

    const after = await prisma.ticket.findUnique({ where: { id: ticket.id } });
    assert.equal(after.assigneeId, null);
    assert.equal(after.status, "OUVERT");
  });

  test("rôle invalide : 400, l'admin ne se modifie pas lui-même : 403", async () => {
    await as.admin.patch(`/api/admin/users/${users.bob.id}`, { role: "ROOT" }).expect(400);
    await as.admin.patch(`/api/admin/users/${users.admin.id}`, { role: "USER" }).expect(403);
    await as.admin.delete(`/api/admin/users/${users.admin.id}`).expect(403);
  });

  test("supprimer un compte : 204, puis son cookie ne marche plus", async () => {
    await as.admin.delete(`/api/admin/users/${users.bob.id}`).expect(204);
    await as.admin.delete(`/api/admin/users/${users.bob.id}`).expect(404);
    await as.bob.get("/api/tickets").expect(401);
  });
});

describe("erreurs", () => {
  test("route API inconnue : 404 en JSON", async () => {
    const res = await as.alice.get("/api/nimporte").expect(404);
    assert.ok(res.body.error);
  });

  test("page inconnue : 404 en HTML", async () => {
    const res = await as.alice.get("/nimporte").expect(404);
    assert.match(res.headers["content-type"], /html/);
  });
});
