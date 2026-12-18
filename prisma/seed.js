import bcrypt from "bcrypt";
import { prisma } from "../src/db.js";

const PASSWORD = "Hesias2026!";
const HOUR = 60 * 60 * 1000;

const ago = (hours) => new Date(Date.now() - hours * HOUR);

await prisma.ticketEvent.deleteMany();
await prisma.comment.deleteMany();
await prisma.ticket.deleteMany();
await prisma.user.deleteMany();

const passwordHash = await bcrypt.hash(PASSWORD, 12);
const createUser = (name, email, role = "USER") =>
  prisma.user.create({ data: { name, email, role, passwordHash } });

const admin = await createUser("Camille Admin", "admin@hesias.dev", "ADMIN");
const lea = await createUser("Léa Martin", "lea@hesias.dev", "TECHNICIEN");
const hugo = await createUser("Hugo Bernard", "hugo@hesias.dev", "TECHNICIEN");
const mathis = await createUser("Mathis Dupont", "mathis@hesias.dev");
const chloe = await createUser("Chloé Petit", "chloe@hesias.dev");

async function createTicket({ title, description, priority, author, createdAt, steps = [], comments = [] }) {
  const ticket = await prisma.ticket.create({
    data: {
      title,
      description,
      priority,
      authorId: author.id,
      createdAt: ago(createdAt),
      events: {
        create: { type: "CREE", toStatus: "OUVERT", actorId: author.id, createdAt: ago(createdAt) },
      },
      comments: {
        create: comments.map(([who, content, at]) => ({ authorId: who.id, content, createdAt: ago(at) })),
      },
    },
  });

  let status = "OUVERT";
  let assigneeId = null;

  for (const [type, actor, newStatus, at] of steps) {
    await prisma.ticketEvent.create({
      data: {
        ticketId: ticket.id,
        type,
        fromStatus: status,
        toStatus: newStatus,
        actorId: actor.id,
        createdAt: ago(at),
      },
    });
    if (type === "ASSIGNE") assigneeId = actor.id;
    status = newStatus;
  }

  await prisma.ticket.update({ where: { id: ticket.id }, data: { status, assigneeId } });
}

await createTicket({
  title: "L'imprimante du 2e étage ne répond plus",
  description:
    "Impossible d'imprimer depuis ce matin, l'imprimante affiche « Erreur 49 ». J'ai essayé de l'éteindre et la rallumer.",
  priority: "NORMALE",
  author: mathis,
  createdAt: 30,
  steps: [["ASSIGNE", lea, "EN_COURS", 28]],
  comments: [
    [lea, "Je passe la voir en fin de matinée. Vous avez un message sur l'écran en plus du code ?", 27.5],
    [mathis, "Non, seulement « Erreur 49 », et le voyant orange clignote.", 27],
  ],
});

await createTicket({
  title: "Le Wi-Fi de la salle Saint-Nectaire coupe toutes les dix minutes",
  description:
    "Pendant les cours, la connexion tombe environ toutes les dix minutes puis revient au bout d'une minute. Ça touche tous les étudiants de la salle.",
  priority: "HAUTE",
  author: chloe,
  createdAt: 6,
  comments: [[chloe, "Ça vient encore de couper à 10h12.", 5]],
});

await createTicket({
  title: "Impossible de me connecter à mon compte Microsoft",
  description:
    "Depuis le changement de mot de passe obligatoire, Outlook et Teams me renvoient « Votre compte est verrouillé ».",
  priority: "HAUTE",
  author: mathis,
  createdAt: 72,
  steps: [
    ["ASSIGNE", hugo, "EN_COURS", 70],
    ["STATUT", hugo, "RESOLU", 66],
  ],
  comments: [
    [hugo, "Le compte était verrouillé après trop de tentatives. Je l'ai débloqué, vous pouvez réessayer.", 66.5],
    [mathis, "C'est bon, merci beaucoup !", 65],
  ],
});

await createTicket({
  title: "Vidéoprojecteur de l'amphi : pas de signal HDMI",
  description:
    "Le vidéoprojecteur reste sur « Aucun signal » avec mon PC et celui d'un collègue. Le câble a l'air en bon état.",
  priority: "NORMALE",
  author: chloe,
  createdAt: 200,
  steps: [
    ["ASSIGNE", lea, "EN_COURS", 190],
    ["STATUT", lea, "RESOLU", 150],
    ["STATUT", lea, "FERME", 100],
  ],
  comments: [[lea, "Le boîtier HDMI mural était débranché. Rebranché et testé, tout fonctionne.", 151]],
});

await createTicket({
  title: "Demande d'installation de VS Code en salle B12",
  description: "Pour le module de Node.js, il faudrait VS Code et Node 24 sur les postes de la salle B12.",
  priority: "BASSE",
  author: mathis,
  createdAt: 48,
});

await createTicket({
  title: "Écran qui clignote sur le poste 14",
  description: "L'écran du poste 14 en salle B12 clignote par moments, c'est très fatigant pour les yeux.",
  priority: "BASSE",
  author: chloe,
  createdAt: 20,
  steps: [["ASSIGNE", hugo, "EN_COURS", 18]],
});

await createTicket({
  title: "Badge d'accès au parking refusé",
  description: "Mon badge ne fonctionne plus à la barrière du parking depuis lundi.",
  priority: "NORMALE",
  author: mathis,
  createdAt: 3,
});

await createTicket({
  title: "Mot de passe Wi-Fi invités",
  description: "Quel est le mot de passe du réseau invités pour un intervenant extérieur demain ?",
  priority: "BASSE",
  author: chloe,
  createdAt: 120,
  steps: [
    ["ASSIGNE", admin, "EN_COURS", 119],
    ["STATUT", admin, "RESOLU", 118],
  ],
  comments: [[admin, "Je vous l'ai envoyé par message privé : il change chaque semaine.", 118.5]],
});

const [users, tickets, comments] = await Promise.all([
  prisma.user.count(),
  prisma.ticket.count(),
  prisma.comment.count(),
]);
console.log(`Base remplie : ${users} comptes, ${tickets} tickets, ${comments} commentaires`);

await prisma.$disconnect();
