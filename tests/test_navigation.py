"""Tests de navigation d'Atrium Lab.

    pip install playwright && playwright install chromium
    npm run build:all && npm test      # builds de production
    MODE=dev npm test                  # next dev
    DOCKER=1 npm test                  # conteneurs déjà lancés

CHROME=/chemin/vers/chrome utilise un navigateur déjà installé.
"""

import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import TimeoutError as Timeout
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("BASE", "http://localhost:8080")
MODE = os.environ.get("MODE", "start")
DOCKER = bool(os.environ.get("DOCKER"))
WAIT = 25000 if MODE == "dev" else 20000
APPS = {"hub": ("hub", 3000), "pricing": ("modules/pricing", 3001), "chatbot": ("modules/chatbot", 3002)}
processes, commands, failures = {}, {}, 0


def spawn(name, command, cwd, **env):
    log = open(ROOT / f"{name}.log", "w")
    processes[name] = subprocess.Popen(
        command, cwd=cwd, stdout=log, stderr=log, env={**os.environ, **env}, start_new_session=True
    )


def start(name):
    if DOCKER:
        subprocess.run(["docker", "compose", "start"], cwd=ROOT / APPS[name][0], check=True, capture_output=True)
    else:
        spawn(name, *commands[name], MODULES_FILE=str(ROOT / "hub/config/modules.json"))


def stop(name):
    if DOCKER:
        subprocess.run(["docker", "compose", "stop", "-t", "1"], cwd=ROOT / APPS[name][0], check=True, capture_output=True)
    else:
        os.killpg(processes[name].pid, 15)
        processes[name].wait()


def wait_for(url):
    for _ in range(120):
        try:
            return urllib.request.urlopen(url, timeout=30)
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            time.sleep(0.25)
    raise SystemExit(f"Pas de réponse : {url}")


def verdict(ok, label, detail=""):
    global failures
    failures += not ok
    print(f"OK    {label}" if ok else f"ECHEC {label}\n      {detail}")


def main(page):
    documents, errors = [], []
    page.on("request", lambda r: documents.append(r.url) if r.is_navigation_request() and r.frame == page.main_frame else None)
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))

    def check(label, *expected, reloads=0, url=None):
        """Attend les textes dans la page, puis vérifie rechargements, URL et erreurs."""
        problem = None
        for text in expected:
            try:
                page.wait_for_function("t => document.body.innerText.includes(t)", arg=text, timeout=WAIT)
            except Timeout:
                problem = f"« {text} » absent"
                break
        page.wait_for_timeout(150)
        if problem is None and reloads is not None and len(documents) != reloads:
            problem = f"{len(documents)} rechargement(s) : {documents}"
        if problem is None and url and page.url != BASE + url:
            problem = f"URL {page.url}"
        if problem is None and errors:
            problem = "erreur JS"
        verdict(problem is None, label, f"{problem}\n      {page.inner_text('body')[:250]!r} {errors[-2:]}")
        documents.clear()
        errors.clear()

    def click(selector):
        page.click(selector, timeout=WAIT)

    print("\n-- Navigation entre modules et dans les modules")
    page.goto(BASE + "/")
    check("accueil", "HUB HOME", "actif:home", reloads=1)
    page.wait_for_timeout(1500)
    click("#side"), click("#side")
    click("#nav-pricing")
    check("hub -> pricing", "MODULE PRICING", "side:2", "actif:pricing", "BADGE-MODULE")
    click("#mod"), click("#cart"), click("#cart")
    check("composants interactifs", "mod:1", "panier:2")
    click("#act")
    check("Server Action", "action-ok")
    click("#bump")
    check("revalidatePath garde la sidebar", "version:2", "side:2", "mod:1", "panier:2")
    renders = int(page.inner_text("#renders"))
    click("#refresh")
    page.wait_for_function("n => +document.querySelector('#renders').innerText > n", arg=renders, timeout=WAIT)
    check("router.refresh() garde la sidebar", "side:2", "mod:1", "panier:2")
    click("#p-1")
    check("page dynamique du module", "ITEM 1", "param:1 tab:- ctx:2 lib:true", "side:2")
    click("#p-2")
    check("autre paramètre et ?tab=", "ITEM 2", "param:2 tab:prix ctx:2 lib:true")
    click("#p-chat")
    check("lien direct pricing -> chatbot", "HISTORIQUE CHATBOT", "actif:chatbot", "side:2")
    click("#c-home")
    check("dans chatbot, autre version de librairie", "MODULE CHATBOT", "BADGE-CHATBOT", "lib:v1.0")
    click("#ask")
    check("réponse streamée", "Bonjour depuis le chatbot")
    click("#nav-home")
    check("chatbot -> hub", "HUB HOME", "BADGE-HUB", "side:2")

    print("\n-- Boutons précédent et suivant")
    trail = [
        ("/pricing", ["MODULE PRICING"]),
        ("/pricing/item/1", ["ITEM 1", "param:1 tab:-"]),
        ("/pricing/item/2?tab=prix", ["ITEM 2", "param:2 tab:prix"]),
        ("/chatbot/historique", ["HISTORIQUE CHATBOT"]),
        ("/chatbot", ["MODULE CHATBOT"]),
        ("/", ["HUB HOME"]),
    ]
    for url, texts in reversed(trail[:-1]):
        page.evaluate("history.back()")
        check(f"précédent -> {url}", *texts, "side:2", url=url)
    for url, texts in trail[1:]:
        page.evaluate("history.forward()")
        check(f"suivant -> {url}", *texts, "side:2", url=url)

    print("\n-- Cas particuliers")
    click("#nav-pricing")
    check("retour dans pricing", "MODULE PRICING")
    click("#p-old")
    check("redirect() dans un module", "ITEM 9", "side:2", url="/pricing/item/9")
    click("#p-404")
    check("notFound() dans un module", "could not be found", "side:2")
    click("#nav-chatbot")
    check("sortie de la page 404", "MODULE CHATBOT", "side:2")
    page.goto(BASE + "/chatbot/historique")
    check("lien direct vers une page de module", "SIDEBAR HUB", "HISTORIQUE CHATBOT", reloads=1)
    page.wait_for_timeout(500)
    page.evaluate("document.querySelector('#c-item').scrollIntoView()")
    page.wait_for_timeout(500)
    before = page.evaluate("scrollY")
    click("#c-item")
    check("chatbot -> page de pricing", "ITEM 2")
    page.evaluate("history.back()")
    check("précédent après un F5", "HISTORIQUE CHATBOT")
    page.wait_for_timeout(500)
    after = page.evaluate("scrollY")
    verdict(before > 500 and abs(before - after) < 50, "position de scroll restaurée", f"{before} puis {after}")
    page.reload()
    check("F5", "SIDEBAR HUB", "HISTORIQUE CHATBOT", reloads=1)
    page.goto(BASE + "/pricing/item/2?tab=prix")
    check("F5 avec paramètres", "SIDEBAR HUB", "param:2 tab:prix ctx:0 lib:true", reloads=1)
    colour = page.evaluate("getComputedStyle(document.querySelector('h1')).color")
    verdict(colour == "rgb(0, 128, 0)", "CSS du module après F5", colour)

    print("\n-- Attente, préchargement et état conservé")
    page.goto(BASE + "/")
    check("accueil", "HUB HOME", reloads=1)
    click("#nav-pricing")
    check("dans pricing", "MODULE PRICING")
    click("#mod"), click("#mod"), click("#cart")
    click("#nav-chatbot")
    check("dans chatbot", "MODULE CHATBOT")
    click("#nav-home")
    check("à l'accueil", "HUB HOME")
    click("#nav-pricing")
    check("état du module retrouvé après deux autres pages", "mod:2", "panier:1")
    if MODE == "start":  # `next dev` ne précharge pas
        click("#nav-home")
        check("à l'accueil", "HUB HOME")
        click("#nav-pricing")
        check("dans pricing", "MODULE PRICING")
        click("#p-lent")
        check("écran d'attente avant une page lente", "Chargement…")
        check("puis la page", "PAGE LENTE")
        page.goto(BASE + "/")
        check("accueil, cache vidé", "HUB HOME", reloads=1)
        page.wait_for_timeout(1000)
        asked = []
        listen = lambda r: asked.append(r.url) if r.url.split("?")[0].endswith("/chatbot") and "next-router-prefetch" not in r.headers else None
        page.on("request", listen)
        page.hover("#nav-chatbot")
        page.wait_for_timeout(1000)
        verdict(len(asked) == 1, "le survol demande la page entière", asked)
        click("#nav-chatbot")
        check("puis le clic l'affiche", "MODULE CHATBOT")
        verdict(len(asked) == 1, "sans nouvelle requête", asked)
        page.remove_listener("request", listen)

    print("\n-- F5 : nombre de requêtes")
    requests = []
    count = lambda r: requests.append(r.url) if "/chatbot" in r.url and "-static/" not in r.url else None
    page.on("request", count)
    page.goto(BASE + "/chatbot")
    check("F5 sur chatbot", "MODULE CHATBOT", reloads=1)
    page.remove_listener("request", count)
    # En dev, le rechargement à chaud redemande la page à la fin d'une compilation.
    extra = [u for u in requests[1:] if "atrium-status" in u or ("_rsc" not in u and MODE != "dev")]
    verdict(not extra, "aucune requête de vérification avant le contenu", extra)

    print("\n-- Erreurs JavaScript dans un module")
    if MODE == "dev":  # la fenêtre d'erreur de Next recouvre la page en dev
        page.add_init_script("document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none}'; document.head.append(s) })")

    def crashed(label, *expected, reloads=0):
        """L'erreur est voulue : seuls comptent l'affichage et l'absence de rechargement."""
        page.wait_for_timeout(600)
        errors.clear()
        check(label, *expected, "SIDEBAR HUB", reloads=reloads)

    def open_failures():
        click("#nav-pricing")
        page.wait_for_selector("#p-err", timeout=WAIT)
        click("#p-err")
        page.wait_for_selector("#alive", timeout=WAIT)
        documents.clear()

    page.goto(BASE + "/chatbot")
    check("départ sur chatbot", "MODULE CHATBOT", reloads=1)
    page.wait_for_timeout(1500)
    click("#side"), click("#ask")
    check("un état à garder dans chatbot", "Bonjour depuis le chatbot", "side:1")
    open_failures()
    for selector, label in (("#e-event", "dans un clic"), ("#e-promise", "dans une promesse"), ("#e-action", "dans une Server Action")):
        click(selector)
        page.wait_for_timeout(300)
        click("#alive")
        crashed(f"erreur {label} : la page reste utilisable", "ERREURS VOLONTAIRES", "vivant:")
    for selector, label in (("#e-render", "au rendu"), ("#e-effect", "dans un effet"), ("#e-layout", "dans le layout du module"), ("#e-server", "du serveur")):
        click(selector)
        crashed(f"erreur {label} : message à la place de la page", "PLANTÉ", "side:1", "actif:pricing")
        if selector == "#e-layout":
            click("#retry")
            check("Réessayer relance le module", "ERREURS VOLONTAIRES", "side:1")
            click("#e-layout")
            crashed("puis nouvelle erreur", "PLANTÉ")
        click("#nav-chatbot")
        check("  l'autre module a gardé son état", "MODULE CHATBOT", "Bonjour depuis le chatbot", "side:1")
        open_failures()
    click("#p-home")
    page.wait_for_selector("#refresh", timeout=WAIT)
    renders = int(page.inner_text("#renders"))
    click("#refresh")
    page.wait_for_function("n => +document.querySelector('#renders').innerText > n", arg=renders, timeout=WAIT)
    click("#p-err")
    page.wait_for_selector("#alive", timeout=WAIT)
    click("#e-render")
    crashed("toujours protégé après router.refresh()", "PLANTÉ", "side:1")
    page.go_back()
    check("Précédent sort de l'erreur", "MODULE PRICING", "side:1")
    page.goto(BASE + "/pricing/erreur/serveur")
    crashed("lien direct vers une page qui plante", "PLANTÉ", reloads=1)
    click("#nav-chatbot")
    check("et on en sort par la sidebar", "MODULE CHATBOT")
    if not DOCKER:
        page.wait_for_timeout(2500)
        log = (ROOT / "hub.log").read_text()
        verdict("[navigateur]" in log and "panne au rendu" in log, "erreurs affichées dans le terminal du hub", log[-400:])

    print("\n-- État des modules")
    state = lambda name, value: page.wait_for_selector(f"#nav-{name}[data-state={value}]", timeout=25000)
    verdict("bêta" in page.inner_text("#nav-chatbot"), "badge bêta", page.inner_text("#nav-chatbot"))
    stop("pricing")
    if DOCKER:  # le conteneur est éteint, donc le module quitte la sidebar
        page.wait_for_selector("#nav-pricing", state="detached", timeout=25000)
        check("module éteint : absent de la sidebar", "SIDEBAR HUB")
        page.goto(BASE + "/pricing/item/1")
        check("lien direct vers un module éteint", "SIDEBAR HUB", "MODULE ÉTEINT", reloads=1)
    else:
        click("#nav-pricing")
        check("clic juste après la panne : message dans le hub", "SIDEBAR HUB", "INDISPONIBLE", reloads=None)
        state("pricing", "down")
        page.wait_for_selector("#nav-pricing[aria-disabled]", timeout=WAIT)
        check("lien grisé dans la sidebar", "indisponible", reloads=None)
        page.goto(BASE + "/pricing/item/1")
        check("lien direct vers un module en panne", "SIDEBAR HUB", "INDISPONIBLE", reloads=1)
    click("#nav-chatbot")
    check("les autres modules marchent", "SIDEBAR HUB", "MODULE CHATBOT")
    start("pricing")
    wait_for(BASE + "/pricing/atrium-status")
    state("pricing", "ok")
    click("#nav-pricing")
    check("le lien revient sans recharger la page", "MODULE PRICING")
    page.goto(BASE + "/nexiste-pas")
    check("module inconnu : 404 dans le hub", "SIDEBAR HUB", "could not be found", reloads=1)

    if MODE == "start" and not DOCKER:
        print("\n-- Module redéployé pendant qu'un onglet est ouvert")
        page.goto(BASE + "/chatbot")
        check("onglet ouvert sur chatbot", "MODULE CHATBOT", reloads=1)
        page.wait_for_timeout(500)
        stop("chatbot")
        folder = ROOT / "modules/chatbot"
        subprocess.run(["node", "node_modules/next/dist/bin/next", "build", "chatbot"], cwd=folder, check=True, capture_output=True)
        start("chatbot")
        wait_for(BASE + "/chatbot/atrium-status")
        check("bandeau de mise à jour", "Chatbot a été mis à jour", reloads=0)
        click("#reload")
        check("rechargement à la demande", "MODULE CHATBOT", reloads=1)
        verdict("mis à jour" not in page.inner_text("body"), "le bandeau disparaît")


try:
    if not DOCKER:
        for name, (folder, port) in APPS.items():
            command = ["node", "node_modules/next/dist/bin/next", MODE, name, "-p", str(port)]
            commands[name] = (command, ROOT / folder)
            start(name)
        spawn("caddy", ["caddy", "run", "--config", "gateway/Caddyfile.local", "--adapter", "caddyfile"], ROOT)
    for path in ("/", "/pricing", "/chatbot"):
        wait_for(BASE + path)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        main(browser.new_page())
        browser.close()
finally:
    for name, process in processes.items():
        if process.poll() is None:
            os.killpg(process.pid, 15)

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
