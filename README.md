# Atrium Lab

Un hub Next.js qui garde sa sidebar pendant qu'on navigue dans des modules Next.js indépendants : chacun a ses dépendances, son build, son image et son déploiement. Sans fork de Next.js.

    packages/   le contrat commun, en deux packages versionnés
    gateway/    Caddy, seule porte d'entrée, et les réseaux Docker
    hub/        sidebar et accueil ; ne connaît aucun module au build
    modules/    un dossier autonome par module (peut vivre dans son propre dépôt)
    tools/      création de module, mise à jour de Next
    tests/

## Lancer avec Docker

    (cd gateway && docker compose up -d)            # en premier
    (cd hub && docker compose up -d --build)
    (cd modules/pricing && docker compose up -d --build)
    (cd modules/chatbot && docker compose up -d --build)

Ouvrir http://localhost:8080.

Depuis une version du dépôt où la passerelle créait les réseaux, faire d'abord `docker compose down` dans chaque dossier : ce sont maintenant les modules qui créent le leur.

Caddy n'écoute que sur cette machine. `BIND=0.0.0.0` l'ouvre au réseau, à ne faire qu'une fois l'authentification en place.

## Gérer les modules

La page http://localhost:8080/hub/modules (« Gérer » dans la sidebar) montre l'état, l'activité (d'une heure à un an), la mémoire et le processeur de chaque module. Sans code, elle est en lecture seule. Pour redémarrer, éteindre, allumer, changer de version et lire les journaux :

    npm run admin-code                      # crée le code dans hub/.env
    (cd hub && docker compose up -d)

- Le hub n'a pas accès à Docker. Il passe par le **superviseur** (`gateway/supervisor`), seul à détenir le socket, que les modules ne peuvent pas joindre et qui n'agit que sur les conteneurs étiquetés `atrium.module`.
- L'activité vient du journal de Caddy, sans adresse IP ni paramètre d'URL. Elle est gardée un an, par heure, dans le volume `atrium-gateway_activity`. Les préchargements automatiques ne sont pas comptés ; un survol de la sidebar l'est, car il demande la vraie page.
- **Erreurs JavaScript des navigateurs** : le hub les capte pour tous les modules internes, qui n'ont rien à ajouter. Elles sont regroupées et gardées 30 jours (50 par module). Leur nombre est visible de tous, le détail demande le code. Les paramètres d'URL sont retirés, mais un message d'erreur peut contenir ce que le module y a mis : ne pas y écrire de données personnelles. Sans Docker, elles s'affichent dans le terminal du hub.
- Un module éteint quitte la sidebar et le reste après un redémarrage de la machine. Un module en panne est grisé.
- Avec Entra ID, remplacer `isAdmin()` et `signIn()` dans `hub/hub/lib/admin.js` par un contrôle de rôle.

## Développer

Il faut pnpm et Caddy installés.

    npm run install:all
    npm run caddy                                                       # 8080
    (cd hub && MODULES_FILE=$PWD/config/modules.json pnpm dev)          # 3000
    (cd modules/pricing && pnpm dev)                                    # 3001

Lancer seulement les modules utiles. Un composant serveur modifié est mis à jour en gardant l'état de la page ; un composant client recharge la page.

## Ajouter ou retirer un module

    npm run create-module -- stock "Stock" --beta
    (cd modules/stock && docker compose up -d --build)

C'est tout : le module apparaît dans la sidebar dès qu'il tourne, et la quitte quand on l'éteint. La liste vient de Docker, par les étiquettes `atrium.module`, `atrium.label` et `atrium.beta` de son `compose.yaml`. Ni le hub ni Caddy ne redémarrent : le superviseur branche Caddy sur le réseau du module. `--dir=/autre/dossier` crée le module hors du dépôt.

    npm run remove-module -- stock

Arrête le module et le retire. Son code est gardé, sauf avec `--delete`, qui refuse s'il contient des changements absents de git.

`hub/config/modules.json` ne sert plus qu'aux modules externes et au développement sans Docker (un port par module).

## Déployer sans coupure

    npm run deploy -- pricing        # ou hub, ou --dir=../autre/dossier

1. La nouvelle version est construite et numérotée (`atrium-pricing:20261225-134200`).
2. Elle démarre à l'écart de Caddy. Si elle ne répond pas en 30 secondes, elle est abandonnée et l'ancienne reste en service.
3. Elle prend le nom que Caddy connaît. L'ancienne finit ses requêtes en cours, 30 secondes au plus, puis s'arrête.

Les fichiers JS de l'ancienne version restent servis une semaine, pour les onglets ouverts. Les cinq dernières versions sont gardées : la page « Gérer » permet d'y revenir, sans coupure non plus. Une version d'un autre contrat (Next ou React différent) est refusée.

`docker compose up -d --build` marche toujours, mais coupe le module quelques secondes. Un module externe garde son propre déploiement.

## Limites par module

512 Mo de mémoire, un processeur et 256 processus, réglés dans `compose.yaml`. Pour en changer : `MEMORY=1g CPUS=2 docker compose up -d`, ou modifier le fichier.

## Modules internes et externes

- Un **module interne** suit le contrat : il s'affiche dans le hub, avec la sidebar. Il se crée avec `create-module`.
- Un **module externe** existait avant Atrium et ne change pas : il s'ouvre dans un nouvel onglet, sans la sidebar, mais profite du lien, de Caddy, d'un réseau privé et du suivi. Il se relie avec `link-app`.

## Relier un module externe

    npm run link-app -- wiki "Wiki" --port=3000 --dir=../wiki --service=web
    (cd gateway && docker compose up -d)
    (cd ../wiki && docker compose -f compose.yaml -f compose.atrium.yaml up -d)

`--port` est celui qu'il écoute dans son conteneur. La commande écrit `compose.atrium.yaml` à côté de son fichier compose, qui reste intact. Il ne doit plus publier son propre port, sinon il reste joignable sans passer par Caddy.

| Mode | Adresse | Convient à |
| --- | --- | --- |
| par défaut | `localhost:8101`, attribué | tous les modules |
| `--subdomain` | `wiki.localhost:8080` | tous, avec un DNS et un certificat génériques hors de localhost |
| `--path` | `/wiki/`, transmis tel quel | ceux qui ont un réglage de préfixe (`basePath`...) |
| `--strip` | `/wiki/`, retiré par Caddy | ceux dont toutes les adresses sont relatives |

- **Port attribué** : le premier libre entre 8101 et 8199, gardé dans `modules.json` pour que l'adresse ne change plus. `--public-port=8150` pour l'imposer. Sur un serveur, ouvrir la plage une fois pour toutes dans le pare-feu.
- **Adresse à partager** : `/wiki` sur le hub redirige vers le bon port ou sous-domaine.
- **Pourquoi pas un préfixe ou un cookie ?** Le navigateur fabrique lui-même les demandes comme `/static/app.js`. Le préfixe y est perdu, et un cookie est commun à tous les onglets : avec deux modules ouverts, les requêtes de l'un partent chez l'autre. Seul l'en-tête `Host` (nom et port) accompagne chaque requête et reste propre à l'onglet.
- **Cookies** : le navigateur les partage entre les ports d'une même machine. Caddy range donc les cookies de session (`HttpOnly`) sous un nom propre au module, et ne transmet ni ceux des autres, ni ceux du hub. Les cookies lisibles en JavaScript ne sont pas isolés. `--subdomain` isole tout.
- **`--path` et `--strip`** : le module partage l'origine du hub, donc son JavaScript peut agir sur le hub au nom de l'utilisateur.
- **Hors de Docker** : `--upstream=host.docker.internal:3000` ou `--upstream=10.0.0.12:8080`. Il est alors visible dans la page Modules, sans pouvoir être piloté.
- **État** : un module externe est « en marche » dès qu'il répond, même par une page de connexion. `--health=/health` choisit l'adresse interrogée.

## Règles pour un module interne

- Son code vit dans un dossier à son nom, et toutes ses routes sont sous `/<nom>`.
- `app/layout.js` ne contient que `<Frame>`. Styles et providers vont dans `app/<nom>/layout.js`.
- Même version de Next et de React que le hub (`packages/contract/version.mjs`). Le build échoue sinon. Les autres librairies sont libres.
- Installer avec pnpm : les versions des librairies font partie de leur chemin, ce qui évite les collisions.

- Son `compose.yaml` porte l'étiquette `atrium.module` (générée), sans quoi la page Modules ne peut pas le piloter.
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
- **Page qui plante** : `hub/hub/app/error.js` couvre tous les modules, qui n'ont rien à ajouter. Le message remplace la page, la sidebar et l'état des autres modules restent. `Frame` garde l'emplacement de page du hub, sinon la protection disparaît après un F5 ou un `router.refresh()`. Un module peut ajouter son propre `error.js` pour n'en perdre qu'une partie.
- **F5 et liens directs** : Caddy envoie les pages complètes au hub, dont la route `[...path]` va chercher le module.
- **État des modules** : le hub demande la liste au superviseur, interroge chacun à travers Caddy et garde la réponse 3 secondes. La sidebar se met à jour toutes les 10 secondes et à chaque navigation.
- **Attente** : `loading.js` est préchargé avec le lien, donc il s'affiche dès le clic, même si la page est lente.
- **Survol** : passer sur un lien de la sidebar demande la page entière. Une page de module doit donc rester sans effet de bord en lecture.
- **F5** : un script placé au tout début de la page du hub (`head-start.js`) demande le contenu du module sans attendre React, et précharge ses fichiers. Mesuré avec 80 ms de latence : 460 ms au lieu de 900 la première fois, 220 au lieu de 340 ensuite.
- **État conservé** : `cacheComponents` dans le hub garde les trois dernières pages en mémoire. On retrouve un formulaire à moitié rempli en revenant, sauf après un F5.
- **Redéploiement** : chaque build a un identifiant. S'il change pendant qu'un onglet est ouvert, la sidebar propose de recharger.

## Styles et librairies

Chaque module choisit les siens. Trois exemples sont testés ensemble : `ventes` (Tailwind, Radix, recharts), `stock` (MUI) et `support` (Bootstrap, avec son JavaScript). La sidebar est en Tailwind et Radix, dans une autre version.

- **CSS** : le plugin `@atrium-lab/contract/postcss`, dans le `postcss.config.mjs` de chaque app, enferme ses styles dans un `@scope`. Ils s'appliquent seulement quand le module est affiché, jamais dans la sidebar, y compris ceux des librairies importées. Le build échoue si le plugin manque.
- **Styles créés en JavaScript** (MUI, Emotion, styled-components) : ajouter `atriumStylis('<module>')` du contrat au cache Emotion. Voir `modules/stock/stock/app/stock/theme.js`. Sans lui, `CssBaseline` déborde.
- **Sidebar** : elle repart de zéro (`all: initial`) et ses tailles sont en px, car un module peut changer la taille de base de la page.
- **`import()` et `next/dynamic`** : `hub/hub/lib/chunks.js` demande les fichiers au bon module.
- Ne rien ajouter au layout racine du hub ou d'un module, pas même `<head>` : les deux doivent rester identiques.

## Tests

    npm run build:all && npm test    # production
    npm run test:dev                 # next dev et rechargement à chaud
    npm run test:styles              # étanchéité des styles et des librairies
    DOCKER=1 npm test                # conteneurs déjà lancés
    python3 tests/test_isolation.py  # idem, réseau entre modules
    python3 tests/test_admin.py      # idem, page Modules (demande un code admin)
    python3 tests/test_errors.py     # idem, erreurs des navigateurs
    python3 tests/test_external.py   # idem, modules externes
    python3 tests/test_deploy.py     # idem, déploiement, versions, découverte

GitHub Actions lance le tout à chaque push. « Compatibilité Next » essaie la dernière version chaque lundi, une fois le workflow sur la branche par défaut.

## Limites

- Repose sur des comportements non documentés de Next, dont des options `experimental`. Relancer les tests à chaque mise à jour.
- Au F5, la sidebar arrive d'abord, le contenu du module ensuite.
- Un redéploiement est détecté en 10 secondes environ. D'ici là, un onglet ouvert peut mélanger ancien et nouveau code.
- Les modules ne se joignent pas directement, mais peuvent passer par Caddy comme n'importe quel client.
- **Pas d'authentification**, sauf un code partagé pour gérer les modules : ne pas exposer. Chaque module devra vérifier l'identité lui-même.
- Une librairie présente dans la même version chez plusieurs apps n'est chargée qu'une fois, avec un seul état. Un réglage global (`dayjs.locale('en')`, `axios.defaults`) vaut donc pour tous les modules : préférer `dayjs().locale('fr')` ou `axios.create()`.
- Le CSS repose sur `@scope` : Chrome et Edge 118, Safari 17.4, Firefox 146. Avant, les pages s'affichent sans style.
- Un module peut encore toucher la page en JavaScript (`document.body`, écouteurs globaux). Une librairie sans React, comme le JS de Bootstrap, doit tout remettre en place dans le nettoyage de `useEffect`.
- L'emplacement d'une erreur de navigateur désigne le fichier compilé, pas le code source. Les modules externes, qui ont leur propre page, ne sont pas couverts.
- Coût en JS des réglages du contrat : environ 6 Ko compressés sur 290, mesuré sur un module avec recharts, date-fns, lucide et valibot.
