# Serveur temps réel (Node + Socket.IO)

Charge les sessions depuis l'API Symfony (`GET /api/public/sessions/{code}`), gère les votes en direct
et sert la page participant (`public/index.html`).

## Lancer

```bash
npm install
set API_URL=http://localhost:8000   # PowerShell : $env:API_URL = "http://localhost:8000"
npm start                           # http://localhost:3001
npm test                            # test automatique avec une fausse API
```

`API_URL` vaut déjà `http://localhost:8000` par défaut. Variables utiles : `PORT` (3001), `CORS_ORIGIN` (`*` en local,
l'URL Vercel en production).

## Ordre de lancement pour jouer

1. API Symfony : `php -S localhost:8000 -t public` (dossier `api`)
2. Serveur temps réel : `npm start` (dossier `realtime`)
3. Site : `npm run dev` (dossier `web`)

Puis : crée une session et des questions sur http://localhost:3000, clique sur **Lancer la session**,
et ouvre http://localhost:3001 dans une fenêtre de navigation privée pour jouer le rôle d'un participant.

## Événements Socket.IO

| Émis par | Événement | Rôle |
|---|---|---|
| participant | `join_session {code}` | Rejoindre (session `live` uniquement) |
| participant | `submit_answer {token, value}` | Répondre (choix : numéro de l'option, sinon texte) ; 1 réponse par token et par question |
| animateur | `host_join {code, token}` | S'authentifier (JWT vérifié auprès de Symfony, propriétaire de la session uniquement) |
| animateur | `open_question {questionId}`, `close_question`, `end_session` | Piloter la session |
| serveur | `state_changed`, `results_updated`, `presence`, `session_ended` | Diffusés à la salle |

Les états sont gardés en mémoire : un redémarrage du serveur remet les réponses à zéro
(l'enregistrement des résultats dans MySQL est une prochaine étape).
