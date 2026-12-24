# Atrium Lab

Un hub et plusieurs modules Next.js, buildés et déployés séparément, avec une navigation fluide et une sidebar rendue par le hub. Sans fork de Next.js.

## Lancer

    npm install
    npm run build
    # un terminal par commande
    npm run start:hub       # 3000
    npm run start:pricing   # 3001
    npm run start:chatbot   # 3002
    npm run start:caddy     # 8080, entrée unique (Caddy doit être installé)

Ouvrir http://localhost:8080. Sans Caddy, http://localhost:3000 marche aussi : le hub relaie vers les modules.

Tests : `npm test` (prérequis en tête de `tests/navigation.py`).

## Comment ça marche

1. **Même `deploymentId` partout.** Next recharge la page si le build du module diffère de celui du hub ; un identifiant commun l'évite.
2. **Un monorepo, un seul `node_modules`, `turbopack.root` à la racine.** Sinon deux fichiers au même chemin dans deux apps se confondent, et le hub affiche le mauvais composant.
3. **`/shell` dans le hub.** Il répond aux chargements complets (F5, lien direct), puis va chercher le module.
4. **Caddy trie selon `Sec-Fetch-Dest`** : pages complètes vers le hub, le reste vers le module.

## Ajouter un module

1. Copier `chatbot/`, renommer `app/chatbot/`, et adapter `name` et `assetPrefix`.
2. L'ajouter à `modules.json`, aux `workspaces` et scripts de `package.json`, et au `Caddyfile`.
3. Rebuilder le hub (il lit `modules.json` au build).

## Limites connues

- Même version de Next et de React dans toutes les apps, mises à jour ensemble.
- `next dev` ne marche pas à travers le hub. Développer le module seul sur son port (ex. http://localhost:3001/pricing), puis builder pour tester l'ensemble.
- Un onglet resté ouvert pendant un redéploiement peut mélanger ancien et nouveau code.
- Comportement non documenté par Next : relancer les tests à chaque mise à jour.
- Pas d'authentification : les ports 3000 à 3002 ne doivent pas être exposés, et chaque module devra vérifier l'identité lui-même.
