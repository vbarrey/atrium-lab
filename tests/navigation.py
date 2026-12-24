"""Tests de navigation d'Atrium Lab, à lancer après `npm run build`.

    pip install playwright && playwright install chromium
    npm test                 # via Caddy (port 8080)
    BASE=http://localhost:3000 npm test    # sans Caddy

CHROME=/chemin/vers/chrome utilise un navigateur déjà installé.
MODE=dev lance `next dev` : échoue pour l’instant, voir le README.
"""

import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("BASE", "http://localhost:8080")
MODE = os.environ.get("MODE", "start")
NEXT = ROOT / "node_modules/next/dist/bin/next"
PAUSE = 6000 if MODE == "dev" else 2000
failures = 0
processes = {}


def start(app, port):
    log = open(ROOT / f"{app}.log", "w")
    processes[app] = subprocess.Popen(
        ["node", str(NEXT), MODE, "-p", str(port)], cwd=ROOT / app, stdout=log, stderr=log
    )


def wait_for(url):
    for _ in range(80):
        try:
            urllib.request.urlopen(url, timeout=20)
            return
        except Exception:
            time.sleep(0.25)
    raise SystemExit(f"Pas de réponse : {url}")


def check(label, ok, detail=""):
    global failures
    failures += not ok
    print(("OK    " if ok else "ECHEC ") + label + ("" if ok else f"  -> {detail}"))


def run(page):
    documents, errors = [], []
    page.on("request", lambda r: documents.append(r.url) if r.is_navigation_request() else None)
    page.on("pageerror", lambda e: errors.append(str(e)[:200]))
    text = lambda: page.inner_text("body")

    def go(module, title):
        page.click(f"#nav-{module}")
        page.wait_for_timeout(PAUSE)
        return title in text() and "side:2" in text() and len(documents) == 1

    page.goto(BASE + "/")
    page.wait_for_timeout(PAUSE)
    page.click("#side")
    page.click("#side")

    check("hub -> pricing sans rechargement", go("pricing", "MODULE PRICING"), f"{documents} {text()[:200]} {errors}")
    check("pricing affiche son propre composant", "BADGE-MODULE" in text(), text()[:200])
    page.click("#mod")
    check("pricing est interactif", "mod:1" in text(), text()[:200])
    page.click("#act")
    page.wait_for_timeout(PAUSE)
    check("Server Action de pricing", "action-ok" in text(), text()[:200])

    check("pricing -> chatbot sans rechargement", go("chatbot", "MODULE CHATBOT"), f"{documents} {text()[:200]} {errors}")
    check("chatbot affiche son propre composant", "BADGE-CHATBOT" in text(), text()[:200])
    page.click("#ask")
    page.wait_for_timeout(PAUSE)
    check("réponse streamée du chatbot", "Bonjour depuis le chatbot" in text(), text()[:200])
    check("le streaming arrive en plusieurs morceaux", int(page.inner_text("#chunks")) > 1, page.inner_text("#chunks"))

    page.go_back()
    page.wait_for_timeout(PAUSE)
    check("bouton retour vers pricing", "MODULE PRICING" in text() and "side:2" in text(), text()[:200])
    check("chatbot -> hub sans rechargement", go("home", "HUB HOME"), f"{documents} {text()[:200]} {errors}")

    page.goto(BASE + "/chatbot")
    page.wait_for_timeout(PAUSE)
    check("F5 sur /chatbot garde la sidebar", "SIDEBAR HUB" in text() and "MODULE CHATBOT" in text(), text()[:200])
    page.goto(BASE + "/pricing/detail")
    page.wait_for_timeout(PAUSE)
    check("lien direct vers /pricing/detail", "SIDEBAR HUB" in text() and "MODULE DETAIL" in text(), text()[:200])
    check("aucune erreur JavaScript", not errors, errors)

    processes["pricing"].terminate()
    processes["pricing"].wait()
    page.goto(BASE + "/")
    page.wait_for_timeout(PAUSE)
    page.click("#nav-pricing")
    page.wait_for_timeout(PAUSE + 1000)
    check("pricing coupé : message dans le hub", "SIDEBAR HUB" in text() and "INDISPONIBLE" in text(), text()[:200])
    page.click("#nav-chatbot")
    page.wait_for_timeout(PAUSE)
    check("pricing coupé : chatbot marche encore", "MODULE CHATBOT" in text(), text()[:200])


try:
    start("hub", 3000)
    start("pricing", 3001)
    start("chatbot", 3002)
    if BASE.endswith(":8080"):
        log = open(ROOT / "caddy.log", "w")
        processes["caddy"] = subprocess.Popen(
            ["caddy", "run", "--config", "Caddyfile"], cwd=ROOT, stdout=log, stderr=log
        )
    for url in (BASE + "/", "http://localhost:3001/pricing", "http://localhost:3002/chatbot"):
        wait_for(url)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        page = browser.new_page()
        page.set_default_timeout(8000)
        run(page)
        browser.close()
finally:
    for process in processes.values():
        process.terminate()

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
