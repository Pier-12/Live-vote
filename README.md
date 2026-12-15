# LiveVote

**Sondages et votes en temps réel pour cours, conférences et événements.**
L'animateur crée une session, le public la rejoint depuis son téléphone avec un code ou un QR code, sans compte, et les résultats s'affichent en direct sur l'écran de projection.

<!-- À COMPLÉTER : démo et captures d'écran (dossier docs/) -->
<!-- 🔗 **Démo en ligne : https://...** -->
<!-- ![Écran de projection](docs/ecran-projection.png) -->

## Fonctionnalités

- **Quatre types de questions** : QCM, sondage, nuage de mots, question ouverte.
- **Participation sans compte** : code de session à 6 caractères ou QR code, depuis n'importe quel téléphone.
- **Résultats en direct** : barres animées, nuage de mots, réponses libres, nombre de participants connectés.
- **Écran de projection** plein écran (QR code, question, résultats) pensé pour un vidéoprojecteur.
- **Un seul vote par personne et par question**, sans authentification.
- **Résultats conservés** en base de données, avec **export CSV** (compatible Excel) et **impression PDF**.
- **Comptes animateurs** : chacun ne voit et ne pilote que ses propres sessions.
- **Reprise après coupure** : reconnexion automatique des participants, restauration des réponses si le serveur redémarre.

## Architecture

```mermaid
flowchart LR
  subgraph Navigateurs
    A["Animateur<br/>(Next.js)"]
    E["Écran de projection<br/>(Next.js)"]
    P["Participants<br/>(page web mobile)"]
  end
  A -- "HTTPS, cookie httpOnly" --> W["Next.js<br/>proxy /api/proxy"]
  W -- "JWT" --> S["API Symfony"]
  S --- DB[("MySQL")]
  A -- WebSocket --> N["Serveur Node<br/>Socket.IO"]
  E -- WebSocket --> N
  P -- WebSocket --> N
  N -- "session publique, /api/me" --> S
  N -- "réponses (secret partagé)" --> S
```

| Dossier | Rôle |
|---|---|
| `api/` | API **Symfony** : comptes, JWT, sessions, questions, enregistrement et calcul des résultats, export CSV. Source de vérité (MySQL). |
| `realtime/` | Serveur **Node + Socket.IO** : salles par code de session, votes en direct, anti-doublons. Sert aussi la page participant. |
| `web/` | **Next.js** (TypeScript, Tailwind) : interface animateur, écran de projection, page de résultats. |

### Cycle d'une question

```mermaid
sequenceDiagram
  participant Anim as Animateur
  participant Node as Serveur Node
  participant Part as Participants
  participant Sf as API Symfony
  Anim->>Node: host_join (JWT)
  Node->>Sf: GET /api/me et session publique
  Sf-->>Node: identité, propriétaire, questions
  Anim->>Node: open_question
  Node-->>Part: state_changed (question ouverte)
  Part->>Node: submit_answer
  Node-->>Anim: results_updated (5 envois/s max)
  Node-->>Part: results_updated
  Anim->>Node: close_question
  Node->>Sf: POST réponses (par lots, secret partagé)
```

## Choix techniques

- **Anti-doublons sans compte** : chaque navigateur reçoit un jeton anonyme. Le serveur n'accepte qu'une réponse par jeton et par question, et n'enregistre en base qu'une **empreinte SHA-256** du jeton (jamais le jeton brut).
- **Temps réel en mémoire, persistance asynchrone** : les votes sont comptés en mémoire pour répondre instantanément, puis envoyés à Symfony **par lots** (à la fermeture d'une question, toutes les 5 secondes, et à l'arrêt du serveur). En cas de panne de l'API, les réponses restent en file d'attente et sont renvoyées.
- **Reprise après redémarrage** : au chargement d'une session, le serveur relit les réponses déjà enregistrées, ce qui conserve les résultats et l'anti-doublon.
- **Enregistrement idempotent** : une contrainte unique `(question, participant)` et un contrôle côté Symfony rendent les renvois sans danger.
- **Diffusion limitée à 5 envois par seconde** et par session pour absorber les pics de votes.
- **JWT dans un cookie `httpOnly`** : le navigateur appelle un proxy Next.js qui ajoute l'en-tête `Authorization`. Pas de CORS à gérer et pas de token lisible par le JavaScript pour les appels API ordinaires.
- **Animateur authentifié auprès du serveur temps réel** : le JWT est vérifié par Symfony et le serveur Node contrôle que l'utilisateur est bien le propriétaire de la session.
- **Entrées validées partout** : types, longueurs (40 caractères par mot, 200 pour une réponse ouverte), options hors limites, lots invalides. Les réponses des participants sont affichées comme du texte (aucun HTML interprété) et neutralisées contre l'injection de formules dans le CSV.
- **Calculs de résultats isolés dans des fonctions pures** (`ResultsAggregator`), testables sans base de données.

## Stack

PHP 8, **Symfony 7.4**, Doctrine ORM, MySQL, Lexik JWT · **Node.js 22**, Express, **Socket.IO** · **Next.js 16**, React, **TypeScript**, **Tailwind CSS**, `qrcode.react`.

## Démarrage rapide

Prérequis : PHP 8.2+, Composer, MySQL (ou MariaDB), Node.js 22.9+.

### 1. API Symfony

```bash
cd api
composer install
```

Crée `api/.env.local` (non versionné) :

```dotenv
DATABASE_URL="mysql://root:@127.0.0.1:3306/livevote?serverVersion=8.0&charset=utf8mb4"
CORS_ALLOW_ORIGIN='^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$'
REALTIME_SECRET=<un secret aléatoire>
```

Génère le secret avec `php -r "echo bin2hex(random_bytes(24));"`, puis :

```bash
php bin/console lexik:jwt:generate-keypair
php bin/console doctrine:database:create
php bin/console doctrine:migrations:migrate
php -S localhost:8000 -t public
```

### 2. Serveur temps réel

```bash
cd realtime
npm install
cp .env.example .env     # sous Windows : copy .env.example .env
```

Renseigne dans `.env` la **même valeur** de `REALTIME_SECRET`, puis :

```bash
npm start                # http://localhost:3001
```

### 3. Site

```bash
cd web
npm install
cp .env.example .env.local
npm run dev              # http://localhost:3000
```

### 4. Jouer

1. Crée un compte sur http://localhost:3000, puis une session avec quelques questions.
2. Clique sur **Lancer la session**, puis sur **Écran de projection** (nouvel onglet).
3. Ouvre http://localhost:3001 dans une fenêtre de navigation privée, entre le code, et vote.
4. Lance et ferme les questions depuis la page animateur. Les résultats sont ensuite dans **Résultats**.

> Pour que le QR code fonctionne depuis un téléphone, remplace l'adresse dans le champ « Adresse donnée aux participants » de la page animateur par l'adresse publique du serveur temps réel.

## Variables d'environnement

| Variable | Où | Rôle |
|---|---|---|
| `DATABASE_URL` | `api/.env.local` | Connexion MySQL |
| `CORS_ALLOW_ORIGIN` | `api/.env.local` | Origines autorisées pour l'API |
| `REALTIME_SECRET` | `api/.env.local` et `realtime/.env` | Secret partagé entre Symfony et le serveur Node (même valeur des deux côtés) |
| `API_URL` | `realtime/.env`, `web/.env.local` | Adresse de l'API Symfony |
| `PORT`, `CORS_ORIGIN` | `realtime/.env` | Port et origines autorisées du serveur temps réel |
| `NEXT_PUBLIC_REALTIME_URL` | `web/.env.local` | Adresse du serveur temps réel, vue par le navigateur |

Sans `REALTIME_SECRET`, les votes fonctionnent mais rien n'est enregistré en base (un avertissement s'affiche au démarrage).

## Tests

```bash
cd realtime && npm test          # serveur temps réel, avec une fausse API Symfony
cd api && REALTIME_SECRET=... node api-test.mjs   # API de bout en bout (le serveur PHP doit tourner)
cd web && npm run lint && npm run build
```

Les tests du serveur temps réel couvrent notamment les anti-doublons, les droits de l'animateur, la reprise après redémarrage, la file d'attente en cas de panne de l'API et l'enregistrement à l'arrêt du serveur. Le script de l'API vérifie l'isolation entre utilisateurs, la validation des entrées et les exports.

## API

| Méthode | Route | Rôle |
|---|---|---|
| POST | `/api/register`, `/api/login` | Inscription, connexion (JWT) |
| GET | `/api/me` | Utilisateur connecté |
| GET / POST | `/api/sessions` | Lister, créer |
| GET / PUT / DELETE | `/api/sessions/{id}` | Lire, modifier (titre, statut), supprimer |
| GET / POST | `/api/sessions/{id}/questions` | Lister, créer |
| PUT / DELETE | `/api/questions/{id}` | Modifier, supprimer |
| GET | `/api/sessions/{id}/results` | Résultats agrégés |
| GET | `/api/sessions/{id}/export.csv` | Export CSV |
| GET | `/api/public/sessions/{code}` | Lecture publique par code (serveur Node) |
| GET / POST | `/api/internal/sessions/{id}/answers` | Lecture et enregistrement des réponses (serveur Node, secret partagé) |

## Limites connues et pistes

- Le serveur temps réel garde l'état en mémoire : **une seule instance**. Pour passer à l'échelle, il faudrait Redis (adaptateur Socket.IO et état partagé).
- Le JWT est lisible par la page animateur, car le WebSocket est sur une autre origine. Un jeton à courte durée dédié au WebSocket serait plus strict.
- Pas encore de test de charge chiffré (par exemple 100 connexions simultanées avec k6 ou Artillery).
- Pistes : réordonner les questions, historique par animateur, thèmes visuels, déploiement Docker.

## Déploiement

<!-- À COMPLÉTER quand c'est en ligne : -->
<!-- - Site : Vercel -->
<!-- - Serveur temps réel : Render -->
<!-- - API et base : Alwaysdata -->

## Auteur

<!-- À COMPLÉTER : ton nom, portfolio, LinkedIn -->
- 💼 LinkedIn : [Pierre Peschard](https://www.linkedin.com/in/peschardpierre/)
- 🌐 Portfolio : [Mon portfolio](https://portfolio-blue-phi-bg6e3u174g.vercel.app)
- ✉️ Email : pierre.peschard1@gmail.com
