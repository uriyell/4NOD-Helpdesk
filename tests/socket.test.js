import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io as connect } from "socket.io-client";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { closeSocket, initSocket } from "../src/socket.js";
import { clientsFor, loginAll, resetDatabase } from "./helpers.js";

let url;
let server;
let cookies;
let as;
const sockets = [];

before(async () => {
  const users = await resetDatabase();
  cookies = await loginAll(users);
  as = clientsFor(cookies);

  server = createServer(app);
  initSocket(server);
  server.listen(0);
  await once(server, "listening");
  url = `http://localhost:${server.address().port}`;
});

after(async () => {
  sockets.forEach((socket) => socket.disconnect());
  await closeSocket();
  server.close();
  await prisma.$disconnect();
});

function open(cookie) {
  const socket = connect(url, {
    extraHeaders: cookie ? { Cookie: cookie.join("; ") } : {},
    transports: ["websocket"],
    reconnection: false,
  });
  sockets.push(socket);
  return socket;
}

const next = (socket, event) =>
  Promise.race([
    once(socket, event).then(([data]) => data),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout ${event}`)), 2000)),
  ]);

test("connexion refusée sans JWT", async () => {
  const err = await next(open(), "connect_error");
  assert.equal(err.message, "Connexion requise");
});

test("les techniciens voient arriver les nouveaux tickets", async () => {
  const tech = open(cookies.tech);
  await next(tech, "connect");

  const received = next(tech, "ticket:created");
  await as.alice.post("/api/tickets", {
    title: "Ticket en direct",
    description: "Créé pendant le test",
  });
  const ticket = await received;
  assert.equal(ticket.title, "Ticket en direct");
});

test("l'auteur voit le changement de statut et les commentaires sans recharger", async () => {
  const { body: ticket } = await as.alice.post("/api/tickets", {
    title: "Mon ticket suivi",
    description: "Je veux être prévenu",
  });

  const alice = open(cookies.alice);
  await next(alice, "connect");

  const updated = next(alice, "ticket:updated");
  await as.tech.patch(`/api/tickets/${ticket.id}`, { assign: true });
  assert.equal((await updated).status, "EN_COURS");

  const commented = next(alice, "comment:created");
  await as.tech.post(`/api/tickets/${ticket.id}/comments`, { content: "Je m'en occupe" });
  const event = await commented;
  assert.equal(event.comment.content, "Je m'en occupe");
  assert.equal(event.commentCount, 1);
});

test("on ne peut pas rejoindre le salon du ticket d'un autre", async () => {
  const { body: ticket } = await as.alice.post("/api/tickets", {
    title: "Ticket privé d'Alice",
    description: "Bob ne doit pas le suivre",
  });

  const bob = open(cookies.bob);
  await next(bob, "connect");
  const res = await bob.emitWithAck("ticket:join", ticket.id);
  assert.ok(res.error);

  const alice = open(cookies.alice);
  await next(alice, "connect");
  assert.deepEqual(await alice.emitWithAck("ticket:join", ticket.id), { ok: true });
});
