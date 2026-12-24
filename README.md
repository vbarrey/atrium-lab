# Atrium Lab

Un hub Next.js qui garde sa sidebar pendant qu'on navigue dans des modules Next.js indépendants : chacun a ses dépendances, son build, son image et son déploiement. Sans fork de Next.js.

    packages/   le contrat commun, en deux packages versionnés
    gateway/    Caddy, seule porte d'entrée, et les réseaux Docker
    hub/        sidebar et accueil ; ne connaît aucun module au build
    modules/    un dossier autonome par module (peut vivre dans son propre dépôt)
    tools/      création de module, mise à jour de Next
    tests/

## Lancer avec Docker

    (cd gateway && docker compose up -d)            # en premier : crée les réseaux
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

    npm run create-module -- stock "Stock" --beta

La commande crée le module, l'ajoute à `hub/config/modules.json` et met à jour la passerelle. `--dir=/autre/dossier` le crée hors du dépôt. Puis, avec Docker :

    (cd gateway && docker compose up -d)                  # coupure de moins d'une seconde
    (cd modules/stock && docker compose up -d --build)

Le hub n'a pas à redémarrer. Après une modification manuelle de `modules.json` : `npm run sync-gateway`.

## Règles pour un module

- Son code vit dans un dossier à son nom, et toutes ses routes sont sous `/<nom>`.
- `app/layout.js` ne contient que `<Frame>`. Styles et providers vont dans `app/<nom>/layout.js`.
- Même version de Next et de React que le hub (`packages/contract/version.mjs`). Le build échoue sinon. Les autres librairies sont libres.
- Installer avec pnpm : les versions des librairies font partie de leur chemin, ce qui évite les collisions.

- Il expose `/<nom>/atrium-status` (généré), que le hub interroge pour connaître son état.

## Le contrat

- **`@atrium-lab/contract`** : réglages Next, versions, contrôles. Une nouvelle version peut être adoptée module par module.
- **`@atrium-lab/frame`** : le cadre partagé dans le navigateur. Il ne devrait presque jamais changer : une nouvelle version oblige à tout redéployer.

Les deux sont livrés en archives dans le dossier `atrium/` de chaque app, sans registre à configurer. Après une modification, augmenter la version puis `npm run sync-contract`. Avec un registre, remplacer `file:atrium/...tgz` par le numéro de version dans `package.json`.

## Mettre à jour Next

    npm run bump-next -- 16.6.0

Change le contrat, les `package.json` et les lockfiles de toutes les apps du dépôt. Lancer ensuite les tests, puis tout redéployer. Un module en retard est grisé « à mettre à jour » dans la sidebar, sans gêner les autres.

## Comment ça marche

- **Navigation fluide** : Next recharge la page si l'autre app a un `deploymentId` différent. Il est ici commun, et dérivé du contrat.
- **Pas de collision** : Turbopack identifie chaque fichier par son chemin (`turbopackModuleIds: 'named'`). Le code des apps a des chemins uniques, Next et React ont le même.
- **Sidebar conservée** : `router.refresh()` et `revalidatePath` redemandent le layout racine au module. `Frame` étant identique partout, React garde la sidebar du hub.
- **F5 et liens directs** : Caddy envoie les pages complètes au hub, dont la route `[...path]` va chercher le module.
- **État des modules** : le hub les interroge à travers Caddy et garde la réponse 3 secondes. La sidebar se met à jour toutes les 10 secondes et à chaque navigation.
- **Redéploiement** : chaque build a un identifiant. S'il change pendant qu'un onglet est ouvert, la sidebar propose de recharger.

## Tests

    npm run build:all && npm test    # production
    npm run test:dev                 # next dev et rechargement à chaud
    DOCKER=1 npm test                # conteneurs déjà lancés
    python3 tests/test_isolation.py  # idem, réseau entre modules

GitHub Actions lance le tout à chaque push. « Compatibilité Next » essaie la dernière version chaque lundi, une fois le workflow sur la branche par défaut.

## Limites

- Repose sur des comportements non documentés de Next, dont des options `experimental`. Relancer les tests à chaque mise à jour.
- Au F5, la sidebar arrive d'abord, le contenu du module ensuite.
- Un redéploiement est détecté en 10 secondes environ. D'ici là, un onglet ouvert peut mélanger ancien et nouveau code.
- Les modules ne se joignent pas directement, mais peuvent passer par Caddy comme n'importe quel client.
- **Pas d'authentification** : ne pas exposer. Chaque module devra vérifier l'identité lui-même.
- Le CSS global d'un module s'applique à toute la page : préférer les CSS modules.
- Coût en JS des réglages du contrat : environ 6 Ko compressés sur 290, mesuré sur un module avec recharts, date-fns, lucide et valibot.
