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
WAIT = 25000 if MODE == "dev" else 6000
APPS = {"hub": ("hub", 3000), "pricing": ("modules/pricing", 3001), "chatbot": ("modules/chatbot", 3002)}
processes, failures = {}, 0


def spawn(name, command, cwd, **env):
    log = open(ROOT / f"{name}.log", "w")
    processes[name] = subprocess.Popen(
        command, cwd=cwd, stdout=log, stderr=log, env={**os.environ, **env}, start_new_session=True
    )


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
        if problem is None and len(documents) != reloads:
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

    print("\n-- Module coupé")
    stop("pricing")
    page.goto(BASE + "/chatbot")
    check("chatbot marche encore", "SIDEBAR HUB", "MODULE CHATBOT", reloads=1)
    click("#nav-pricing")
    check("message dans le hub", "SIDEBAR HUB", "INDISPONIBLE", reloads=1)
    click("#nav-chatbot")
    check("et on peut repartir", "MODULE CHATBOT")


try:
    if not DOCKER:
        for name, (folder, port) in APPS.items():
            command = ["node", "node_modules/next/dist/bin/next", MODE, name, "-p", str(port)]
            spawn(name, command, ROOT / folder, MODULES_FILE=str(ROOT / "hub/config/modules.json"))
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
