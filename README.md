# Atrium Lab

Un hub Next.js qui garde sa sidebar pendant qu'on navigue dans des modules Next.js indépendants : chacun a ses dépendances, son build, son image et son déploiement. Sans fork de Next.js.

    contract/   les quelques fichiers communs, copiés dans chaque app
    gateway/    Caddy, seule porte d'entrée, et le réseau Docker
    hub/        sidebar et accueil ; ne connaît aucun module au build
    modules/    un dossier autonome par module (peut vivre dans son propre dépôt)
    tests/

## Lancer avec Docker

    (cd gateway && docker compose up -d)            # en premier : crée le réseau
    (cd hub && docker compose up -d --build)
    (cd modules/pricing && docker compose up -d --build)
    (cd modules/chatbot && docker compose up -d --build)

Ouvrir http://localhost:8080.

## Développer

Il faut pnpm et Caddy installés.

    npm run install:all
    npm run caddy                                                       # 8080
    (cd hub && MODULES_FILE=$PWD/config/modules.json pnpm dev)          # 3000
    (cd modules/pricing && pnpm dev)                                    # 3001

Lancer seulement les modules utiles. Un composant serveur modifié est mis à jour en gardant l'état de la page ; un composant client recharge la page.

## Ajouter un module

1. Copier `modules/chatbot`, puis remplacer `chatbot` par le nouveau nom partout (dossiers compris).
2. `docker compose up -d --build` dans son dossier.
3. L'ajouter à `hub/config/modules.json`. Le hub et Caddy n'ont pas à redémarrer.
4. Pour le dev sans Docker, ajouter son port dans `gateway/Caddyfile.local`.

## Règles pour un module

- Son code vit dans un dossier à son nom, et toutes ses routes sont sous `/<nom>`.
- `app/layout.js` ne contient que `<Frame>`. Styles et providers vont dans `app/<nom>/layout.js`.
- Même version de Next et de React que le hub (`contract/version.mjs`). Le build échoue sinon. Les autres librairies sont libres.
- Installer avec pnpm : les versions des librairies font partie de leur chemin, ce qui évite les collisions.

## Mettre à jour Next

1. Changer `contract/version.mjs`, puis `sh contract/sync.sh hub modules/*`.
2. Mettre à jour `package.json` et le lockfile de chaque app, puis lancer les tests.
3. Redéployer. Un module pas encore à jour affiche « module à mettre à jour » dans le hub, sans gêner les autres.

## Comment ça marche

- **Navigation fluide** : Next recharge la page si l'autre app a un `deploymentId` différent. Il est ici commun, et dérivé du contrat.
- **Pas de collision** : Turbopack identifie chaque fichier par son chemin (`turbopackModuleIds: 'named'`). Le code des apps a des chemins uniques, Next et React ont le même.
- **Sidebar conservée** : `router.refresh()` et `revalidatePath` redemandent le layout racine au module. `Frame` étant identique partout, React garde la sidebar du hub.
- **F5 et liens directs** : Caddy envoie les pages complètes au hub, dont la route `[...path]` va chercher le module.

## Tests

    npm run build:all && npm test    # production
    npm run test:dev                 # next dev et rechargement à chaud
    DOCKER=1 npm test                # conteneurs déjà lancés

## Limites

- Repose sur des comportements non documentés de Next, dont des options `experimental`. Relancer les tests à chaque mise à jour.
- Au F5, la sidebar arrive d'abord, le contenu du module ensuite.
- Un onglet resté ouvert pendant un redéploiement peut mélanger ancien et nouveau code du module.
- Les modules partagent le réseau `atrium` et peuvent donc se joindre entre eux.
- **Pas d'authentification** : ne pas exposer. Chaque module devra vérifier l'identité lui-même.
- Le CSS global d'un module s'applique à toute la page : préférer les CSS modules.
