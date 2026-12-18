# Hesias Helpdesk

Outil de support : chacun ouvre un ticket d'incident, un technicien le prend en charge, et ils échangent dans le ticket jusqu'à ce que le problème soit réglé, en temps réel.

**Stack** : Node.js 24+ (modules ES) · Express 5 · EJS · Prisma 7 + SQLite · Zod 4 · Socket.IO · JWT dans un cookie httpOnly

## Lancer le projet

```bash
npm install                 # installe aussi le client Prisma (postinstall → prisma generate)
cp .env.example .env        # puis mettez un vrai JWT_SECRET (voir la commande dans le fichier)
npx prisma migrate deploy   # crée la base SQLite et applique les migrations
npm run db:seed             # comptes, tickets et commentaires de démo
npm start                   # http://localhost:3000
```

En développement : `npm run dev` (redémarre à chaque modification).
Pour repartir d'une base propre : `npm run db:reset` (efface toutes les données de la base de dev).

### Comptes de démo

Mot de passe de tous les comptes : **`Hesias2026!`**

| Rôle        | Email               | Nom           |
| ----------- | ------------------- | ------------- |
| Admin       | `admin@hesias.dev`  | Camille Admin |
| Technicien  | `lea@hesias.dev`    | Léa Martin    |
| Technicien  | `hugo@hesias.dev`   | Hugo Bernard  |
| Utilisateur | `mathis@hesias.dev` | Mathis Dupont |
| Utilisateur | `chloe@hesias.dev`  | Chloé Petit   |

Pour voir le temps réel : ouvrez deux navigateurs (ou une fenêtre privée), connectez-vous en technicien d'un côté et en utilisateur de l'autre.

### Tests

```bash
npm test
```

51 tests (`node:test` + `supertest` + `socket.io-client`) sur une base séparée `test.db` : règles métier, droits, codes HTTP, validation, sécurité, temps réel.

## Organisation du code

```
prisma/
  schema.prisma        les modèles User, Ticket, Comment, TicketEvent
  migrations/          migrations SQL générées par Prisma
  seed.js              données de démo
src/
  server.js            serveur HTTP + Socket.IO
  app.js               Express : middlewares, routeurs, gestion d'erreurs
  config.js            lecture ET validation (Zod) des variables d'environnement
  db.js                client Prisma (omit global du passwordHash)
  socket.js            authentification des sockets, salons, évènements émis
  constants.js         rôles, statuts, priorités, libellés
  HttpError.js         erreur avec un code HTTP
  middlewares/
    auth.js            loadUser (JWT + compte relu en base), requireAuth, requireRole
    validate.js        validate(schema, "body"|"query") pour l'API, parseForm pour les pages
    params.js          :id → nombre entier, sinon 400
    rateLimit.js       limites sur login/register et sur l'API
    errors.js          404 + middleware d'erreur (Prisma, JSON invalide, 500 sans détail)
  schemas/             schémas Zod (auth, tickets, utilisateurs, communs)
  services/
    ticket.rules.js    les règles métier, en fonctions pures
    tickets.service.js liste triée/filtrée/paginée, création, prise en charge, statut
    comments.service.js
    users.service.js   comptes (admin)
    auth.service.js    hash bcrypt, JWT, cookie
  routes/
    auth.routes.js     /login /register /logout
    tickets.routes.js  pages /tickets…
    admin.routes.js    pages /admin/users
    api/               API JSON /api/…
views/                 EJS (partials, tickets, admin)
public/                CSS et JS client (temps réel)
tests/
```

Le chemin d'une requête : **navigateur → `app.js` (helmet, parsers, cookie) → `loadUser` → routeur → middlewares (`requireAuth`, `validate`, `parseIdParam`) → route → service (règles + Prisma) → `socket.js` (notifications) → réponse (JSON ou EJS)**. En cas d'erreur, n'importe quelle étape lève une `HttpError` ou une erreur Prisma, qui arrive dans `errors.js`.

## Modèle de données

- **User** : `email` unique, `name`, `passwordHash`, `role` (`USER` par défaut, `TECHNICIEN`, `ADMIN`).
- **Ticket** : `title`, `description`, `priority` (`BASSE`, `NORMALE`, `HAUTE`), `status` (`OUVERT`, `EN_COURS`, `RESOLU`, `FERME`), `authorId`, `assigneeId` (nullable), `createdAt`, `updatedAt`.
- **Comment** : `content`, `ticketId`, `authorId`.
- **TicketEvent** : l'historique (création, prise en charge, changements de statut, avec l'auteur de l'action).

Choix des `onDelete` : supprimer un compte supprime ses tickets et commentaires (`Cascade`) ; supprimer un technicien ne supprime pas les tickets qu'il traitait (`SetNull` sur `assigneeId`, et ses tickets en cours sont remis dans la file). Index sur les clés étrangères et le statut (filtres de la liste).

## Le cycle de vie d'un ticket

```
           prendre / EN_COURS              RESOLU
  OUVERT ───────────────────▶ EN_COURS ───────────▶ RESOLU ──────▶ FERME
    ▲  │◀─────────────────────────┘ (remis dans la file)  │          (final)
    │  └──────────────────────── FERME ◀──────────────────┘
    └──────────── rouvrir (l'auteur seulement) ───────────┘
```

| Depuis     | Vers (technicien / admin)   | Vers (auteur) |
| ---------- | --------------------------- | ------------- |
| `OUVERT`   | `EN_COURS`, `FERME`         | —             |
| `EN_COURS` | `OUVERT`, `RESOLU`, `FERME` | —             |
| `RESOLU`   | `FERME`                     | `OUVERT`      |
| `FERME`    | —                           | —             |

## Où chaque règle métier est vérifiée

Toutes les règles sont dans **`src/services/ticket.rules.js`** (fonctions pures, testées dans `tests/rules.test.js`). Les services les appellent avant toute écriture, pour les pages ET pour l'API ; les vues les utilisent seulement pour masquer les boutons interdits (le serveur revérifie toujours).

| Règle                                                     | Fonction                                                       | Code HTTP |
| --------------------------------------------------------- | -------------------------------------------------------------- | --------- |
| Un utilisateur ne voit que ses tickets                    | `viewError` + filtre `authorId` dans `buildWhere` (liste)      | 403       |
| … et ne commente que ses tickets                          | `commentError`                                                 | 403       |
| Seuls techniciens et admin changent un statut / assignent | `statusChangeError`, `takeError`                               | 403       |
| Un ticket fermé ne se commente plus                       | `commentError`                                                 | 409       |
| Un ticket fermé ne change plus de statut                  | `statusChangeError`, `takeError`                               | 409       |
| Seul l'auteur rouvre un ticket résolu                     | `statusChangeError`                                            | 403       |
| Un ticket assigné ne se reprend pas, sauf par l'admin     | `takeError` (409), `statusChangeError` (403)                   | 409 / 403 |
| Deux prises simultanées                                   | `applyChange` : `updateMany` conditionnel dans une transaction | 409       |
| Un nouveau compte est `USER`                              | `register` n'écrit jamais `role` + `@default(USER)`            | —         |
| L'admin ne se supprime / rétrograde pas                   | `forbidSelf` (users.service)                                   | 403       |

## L'API JSON

Même authentification que les pages (cookie httpOnly `token`). Les erreurs sont toujours `{ "error": "...", "details"?: [...] }`.

| Méthode | Route                                                 | Rôle                        | Réponses                |
| ------- | ----------------------------------------------------- | --------------------------- | ----------------------- |
| GET     | `/api/me`                                             | connecté                    | 200                     |
| GET     | `/api/tickets?status=&q=&assigned=me\|none&page=`     | connecté (USER : les siens) | 200, 400                |
| POST    | `/api/tickets` `{ title, description, priority? }`    | connecté                    | 201 + `Location`, 400   |
| GET     | `/api/tickets/:id`                                    | auteur ou staff             | 200, 400, 403, 404      |
| PATCH   | `/api/tickets/:id` `{ status }` ou `{ assign: true }` | staff (auteur pour rouvrir) | 200, 400, 403, 404, 409 |
| POST    | `/api/tickets/:id/comments` `{ content }`             | auteur ou staff             | 201, 400, 403, 404, 409 |
| GET     | `/api/admin/users?q=&role=&page=`                     | admin                       | 200                     |
| PATCH   | `/api/admin/users/:id` `{ role }`                     | admin                       | 200, 400, 403, 404      |
| DELETE  | `/api/admin/users/:id`                                | admin                       | 204, 403, 404           |

Codes : **400** données invalides (Zod) ou JSON mal formé · **401** pas connecté · **403** connecté mais pas le droit · **404** ressource absente · **409** action impossible dans l'état actuel du ticket (fermé, déjà pris, transition interdite) · **413** body trop gros · **429** rate-limit · **500** sans aucun détail technique.

## Le temps réel (Socket.IO)

Le JWT est vérifié à la connexion du socket (même cookie), et le compte relu en base. Salons :

- `user:<id>` : l'auteur reçoit `ticket:updated` et `comment:created` sur ses tickets (notification + mise à jour de sa liste, sans recharger) ;
- `staff` : techniciens et admin reçoivent `ticket:created` (le ticket s'insère à sa place dans la liste) et les mises à jour ;
- `ticket:<id>` : rejoint depuis la page d'un ticket via `ticket:join`, **après revérification des droits** ; les nouveaux commentaires y apparaissent en direct.

Les évènements sont émis par les services : qu'une action vienne d'une page ou de l'API, tout le monde est prévenu. Côté client, tout est construit avec `textContent` (jamais `innerHTML`) : pas de XSS possible via un commentaire.

## La sécurité

- Mots de passe hachés avec **bcrypt** (12 tours, 72 octets max refusés au-delà) ; comparaison faite même si l'email n'existe pas (pas d'énumération des comptes par le temps de réponse) ; message d'erreur identique.
- **`omit: { user: { passwordHash: true } }`** global dans `db.js` : le hash n'est jamais lu, sauf explicitement au login. Les autres utilisateurs ne voient que `id`, `name`, `role` (pas l'email).
- **JWT** signé HS256, algorithme imposé à la vérification, durée 2 h, ne contient que l'id. Stocké dans un cookie `httpOnly`, `SameSite=Lax`, `Secure` en production. Le compte est relu en base à chaque requête : un compte supprimé ou un rôle modifié est pris en compte immédiatement.
- **Zod** valide tout ce qui arrive : body, query, `:id`, données des sockets, et même le `.env` au démarrage (`config.js`).
- **Rate-limit** : 10 échecs / 15 min sur `/login` et `/register`, 120 req/min sur l'API.
- **helmet** (CSP stricte, aucun script inline), `x-powered-by` désactivé, body limité à 20 ko.
- Requêtes SQL brutes uniquement via `Prisma.sql` (paramètres liés, pas d'injection) ; `%` et `_` échappés dans la recherche.
- Logs : morgan ne logge que méthode/URL/statut ; une 500 est loggée côté serveur mais le client ne reçoit que « Erreur du serveur ».
- Secrets dans `.env` (ignoré par git) ; `.env.example` fourni.

## Bonus

- **Tests** : 51 tests automatisés (`npm test`).
- **Recherche et pagination** sur la liste des tickets et la liste des comptes (les filtres sont conservés en changeant de page).
- **Autres idées** :
  - historique de chaque ticket (`TicketEvent`) ;
  - filtre « Mes tickets assignés » / « Non assignés » pour les techniciens ;
  - notifications « toast » en direct sur toutes les pages ;
  - commentaires envoyés sans rechargement (avec un formulaire classique qui marche aussi sans JS) ;
  - protection contre la double prise en charge simultanée ;
  - un technicien rétrogradé ou supprimé : ses tickets en cours reviennent dans la file.

# 
