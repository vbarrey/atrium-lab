"""Erreurs JavaScript des navigateurs, de la page jusqu'à « Gérer » (conteneurs lancés avec un code admin)."""

import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("BASE", "http://localhost:8080")
CODE = re.search(r"^ADMIN_CODE=(.+)$", (ROOT / "hub/.env").read_text(), re.M)[1]
failures = 0


def verdict(ok, label, detail=""):
    global failures
    failures += not ok
    print(f"OK    {label}" if ok else f"ECHEC {label}\n      {str(detail)[:900]}")


def post(errors, **headers):
    headers = {"content-type": "application/json", "origin": BASE} | {k.replace("_", "-"): v for k, v in headers.items()}
    try:
        return urllib.request.urlopen(urllib.request.Request(BASE + "/hub/errors", json.dumps(errors).encode(), headers)).status
    except urllib.error.HTTPError as error:
        return error.code


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    page.set_default_timeout(30000)
    read = lambda id: page.evaluate("id => fetch('/hub/modules/errors?id=' + id).then(async r => ({ status: r.status, list: await r.json() }))", id)
    card = "[data-module=pricing]"

    print("\n-- Droits")
    page.goto(BASE + "/hub/modules")
    page.wait_for_selector(card)
    verdict(read("pricing")["status"] == 403, "sans code : détail refusé")
    page.fill("#code", CODE)
    page.click("text=Déverrouiller")
    page.wait_for_selector("text=Quitter le mode admin")
    for id in ("pricing", "hub"):  # repart d'une liste vide
        if page.locator(f"[data-module={id}] [data-crashes]").count():
            page.click(f"[data-module={id}] [data-crashes] > summary")
            page.click(f"[data-module={id}] >> text=Effacer la liste")
            page.wait_for_selector(f"[data-module={id}] [data-crashes]", state="detached")

    print("\n-- Collecte")
    sent = []
    page.on("request", lambda r: sent.append(r.post_data) if r.url.endswith("/hub/errors") else None)
    page.goto(BASE + "/pricing/erreur?email=secret@exemple.fr")
    page.wait_for_selector("#alive")
    page.wait_for_timeout(1500)
    for _ in range(3):
        page.click("#e-event")
    page.click("#e-promise")
    page.click("#e-render")
    page.click("#retry")
    page.click("#e-server")
    page.wait_for_selector("#retry")
    page.wait_for_timeout(3000)
    listed = read("pricing")["list"]
    found = {(e["message"], e["fatal"]): e for e in listed}
    verdict(found.get(("panne au clic", 0), {}).get("count") == 3, "trois fois la même : une ligne, comptée 3", listed)
    verdict(("panne de promesse", 0) in found, "promesse")
    verdict(("panne au rendu", 1) in found, "page plantée")
    server = found.get(("Erreur du serveur", 1), {})
    logs = subprocess.run(["docker", "compose", "logs", "--no-log-prefix"], cwd=ROOT / "modules/pricing", capture_output=True, text=True)
    verdict(server.get("digest") and server["digest"] in logs.stdout + logs.stderr, "erreur du serveur : son code est dans les journaux", server)
    build = page.evaluate("fetch('/hub/status').then(r => r.json()).then(l => l.find(m => m.id === 'pricing').build)")
    verdict(all(e["build"] == build for e in listed), "version du module notée", listed)
    verdict(sent and "secret" not in "".join(sent), "aucun paramètre d'URL envoyé", sent)

    page.click("#nav-chatbot")
    page.wait_for_selector("text=MODULE CHATBOT")
    sent.clear()
    page.evaluate("""() => {
      for (let i = 0; i < 500; i++) setTimeout(() => { throw new Error('boucle') })
      for (let i = 0; i < 60; i++) setTimeout(() => { throw new Error('variante ' + i) })
      setTimeout(() => { const e = new Error('extension'); e.stack = 'Error\\n at x (chrome-extension://abc/x.js:1:2)'; throw e })
    }""")
    page.wait_for_timeout(3000)
    entries = [e for body in sent for e in json.loads(body)]
    verdict(len(sent) <= 4 and any(e["message"] == "boucle" and e["count"] == 500 for e in entries), "500 erreurs en rafale : regroupées", (len(sent), entries[:2]))
    verdict(len(entries) <= 20 and not any("extension" in e["message"] for e in entries), "20 erreurs différentes au plus, extensions ignorées", len(entries))

    print("\n-- Page Modules")
    page.click("#nav-modules")
    page.click(f"{card} [data-crashes] > summary")
    page.wait_for_selector(f"{card} >> text=panne au rendu")
    text = page.inner_text(f"{card} [data-crashes]")
    verdict("Page plantée" in text and "3 fois" in text and "/pricing/erreur" in text, "détail affiché", text)
    page.click(f"{card} >> text=Effacer la liste")
    page.wait_for_selector(f"{card} [data-crashes]", state="detached")
    verdict(read("pricing")["list"] == [], "effacer la liste")

    print("\n-- Abus")
    good = {"module": "pricing", "message": "<img src=x onerror=alert(1)>", "stack": "at x (/a.js:1:2)", "page": "/pricing"}
    verdict(post([good], origin="http://ailleurs.example") == 403, "autre site refusé")
    verdict(post([good], content_type="text/plain") == 415, "formulaire refusé")
    verdict(post([good | {"stack": "x" * 20000}]) == 413, "envoi trop gros refusé")
    verdict(post({"a": 1}) == 400 and post([None, 3, {}]) == 400, "contenu invalide refusé")
    verdict(post([good, good | {"module": "../../modules/pricing/stop"}]) == 204, "module inconnu : rangé dans le hub")
    verdict(any("onerror" in e["message"] for e in read("hub")["list"]), "et visible dans la fiche du hub")
    page.on("dialog", lambda d: verdict(False, "du code envoyé a été exécuté"))
    page.reload()
    page.click(f"{card} [data-crashes] > summary")
    page.wait_for_selector(f"{card} >> text=<img src=x")
    verdict(page.locator(f"{card} img").count() == 0, "message affiché comme du texte")
    codes = [post([good | {"message": f"flot {i}.{j}"} for j in range(5)]) for i in range(60)]
    verdict(429 in codes and len(read("pricing")["list"]) <= 50, "flot freiné, 50 erreurs gardées au plus", codes)
    for id in ("pricing", "hub"):
        page.reload()
        page.click(f"[data-module={id}] [data-crashes] > summary")
        page.click(f"[data-module={id}] >> text=Effacer la liste")
        page.wait_for_selector(f"[data-module={id}] [data-crashes]", state="detached")
    browser.close()

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
