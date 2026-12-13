# LiveVote - interface animateur (Next.js)

Front de la plateforme de votes en temps réel : inscription, connexion, tableau de bord des sessions,
édition des questions. Il appelle l'API Symfony (dossier `api`).

## Lancer en local

```bash
npm install
copy .env.example .env.local   # Windows (sous macOS/Linux : cp)
npm run dev
```

Ouvre http://localhost:3000. L'API Symfony doit tourner sur http://localhost:8000
(`php -S localhost:8000 -t public` depuis le dossier `api`). Si elle utilise une autre adresse,
modifie `API_URL` dans `.env.local`.

## Comment l'authentification fonctionne

- `POST /api/auth/login` (Route Handler Next.js) demande un JWT à Symfony et le stocke dans un
  **cookie httpOnly** : le JavaScript du navigateur ne peut pas le lire (protection contre le vol par XSS).
- Le navigateur appelle `/api/proxy/...` ; ce proxy lit le cookie et ajoute `Authorization: Bearer <token>`
  avant de transmettre à Symfony. Pas de CORS à configurer.
- Les pages protégées (`src/app/(app)`) vérifient la session côté serveur et redirigent vers `/login`.

## Pages

| Route | Rôle |
|---|---|
| `/login`, `/register` | Connexion et inscription (connexion automatique après inscription) |
| `/dashboard` | Liste, création et suppression des sessions |
| `/sessions/[id]` | Titre, statut, code de session, ajout / modification / suppression des questions |

## Mise en ligne sur Vercel

- Importe le dépôt et choisis `web` comme **Root Directory**.
- Ajoute la variable d'environnement `API_URL` (URL publique de l'API Symfony, en HTTPS).
- Le serveur Socket.IO (dossier `realtime`) ne se déploie pas sur Vercel : voir le plan du projet.
