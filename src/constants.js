export const ROLES = ["USER", "TECHNICIEN", "ADMIN"];
export const PRIORITIES = ["BASSE", "NORMALE", "HAUTE"];
export const STATUSES = ["OUVERT", "EN_COURS", "RESOLU", "FERME"];

export const STATUS_LABELS = {
  OUVERT: "Ouvert",
  EN_COURS: "En cours",
  RESOLU: "Résolu",
  FERME: "Fermé",
};

export const PRIORITY_LABELS = { BASSE: "Basse", NORMALE: "Normale", HAUTE: "Haute" };

export const ROLE_LABELS = { USER: "Utilisateur", TECHNICIEN: "Technicien", ADMIN: "Admin" };

export const PAGE_SIZE = 10;

export const publicUser = { select: { id: true, name: true, role: true } };
