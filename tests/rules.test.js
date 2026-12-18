import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  allowedStatuses,
  commentError,
  statusChangeError,
  takeError,
  viewError,
} from "../src/services/ticket.rules.js";

const user = { id: 1, role: "USER" };
const other = { id: 2, role: "USER" };
const tech = { id: 3, role: "TECHNICIEN" };
const tech2 = { id: 4, role: "TECHNICIEN" };
const admin = { id: 5, role: "ADMIN" };

const ticket = (overrides = {}) => ({ authorId: 1, assigneeId: null, status: "OUVERT", ...overrides });

describe("voir et commenter", () => {
  test("un utilisateur ne voit que ses tickets", () => {
    assert.equal(viewError(user, ticket()), null);
    assert.equal(viewError(other, ticket()).status, 403);
    assert.equal(viewError(tech, ticket()), null);
  });

  test("un ticket fermé ne se commente plus, même par un technicien", () => {
    assert.equal(commentError(user, ticket({ status: "FERME" })).status, 409);
    assert.equal(commentError(tech, ticket({ status: "FERME" })).status, 409);
    assert.equal(commentError(tech, ticket({ status: "RESOLU" })), null);
  });
});

describe("prendre un ticket", () => {
  test("seul le staff prend un ticket", () => {
    assert.equal(takeError(user, ticket()).status, 403);
    assert.equal(takeError(tech, ticket()), null);
  });

  test("un ticket assigné ne se reprend pas, sauf par l'admin", () => {
    const taken = ticket({ assigneeId: tech.id, status: "EN_COURS" });
    assert.equal(takeError(tech2, taken).status, 409);
    assert.equal(takeError(tech, taken).status, 409);
    assert.equal(takeError(admin, taken), null);
  });

  test("un ticket résolu ou fermé ne se prend pas", () => {
    assert.equal(takeError(tech, ticket({ status: "RESOLU" })).status, 409);
    assert.equal(takeError(tech, ticket({ status: "FERME" })).status, 409);
  });
});

describe("changer le statut", () => {
  test("un utilisateur ne change pas le statut", () => {
    assert.equal(statusChangeError(user, ticket(), "FERME").status, 403);
  });

  test("un ticket fermé ne change plus de statut, même pour l'admin", () => {
    assert.equal(statusChangeError(admin, ticket({ status: "FERME" }), "OUVERT").status, 409);
  });

  test("seul l'auteur rouvre un ticket résolu", () => {
    const resolved = ticket({ status: "RESOLU", assigneeId: tech.id });
    assert.equal(statusChangeError(user, resolved, "OUVERT"), null);
    assert.equal(statusChangeError(tech, resolved, "OUVERT").status, 403);
    assert.equal(statusChangeError(admin, resolved, "OUVERT").status, 403);
  });

  test("transitions invalides refusées", () => {
    assert.equal(statusChangeError(tech, ticket(), "RESOLU").status, 409);
    assert.equal(statusChangeError(tech, ticket(), "OUVERT").status, 409);
  });

  test("le technicien d'un autre ne touche pas au ticket, l'admin si", () => {
    const taken = ticket({ assigneeId: tech.id, status: "EN_COURS" });
    assert.equal(statusChangeError(tech2, taken, "RESOLU").status, 403);
    assert.equal(statusChangeError(tech, taken, "RESOLU"), null);
    assert.equal(statusChangeError(admin, taken, "RESOLU"), null);
  });

  test("statuts proposés dans la vue", () => {
    assert.deepEqual(allowedStatuses(user, ticket({ status: "RESOLU" })), ["OUVERT"]);
    assert.deepEqual(allowedStatuses(user, ticket()), []);
    assert.deepEqual(allowedStatuses(tech, ticket({ status: "EN_COURS", assigneeId: tech.id })), [
      "OUVERT",
      "RESOLU",
      "FERME",
    ]);
  });
});
