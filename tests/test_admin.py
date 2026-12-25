"""Page Modules du hub : droits, actions et activité (conteneurs lancés avec un code admin)."""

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
    print(f"OK    {label}" if ok else f"ECHEC {label}\n      {detail}")


def container(folder, service):
    return subprocess.run(["docker", "compose", "ps", "-aq", service], cwd=ROOT / folder, capture_output=True, text=True).stdout.strip()


def inspect(name, template):
    return subprocess.run(["docker", "inspect", "-f", template, name], capture_output=True, text=True).stdout.strip()


def node(name, script):
    return subprocess.run(["docker", "exec", name, "node", "-e", script], capture_output=True, text=True).stdout.strip()


def status(url):
    try:
        return urllib.request.urlopen(BASE + url).status
    except urllib.error.HTTPError as error:
        return error.code


pricing, hub = container("modules/pricing", "app"), container("hub", "hub")
card = "[data-module=pricing]"

print("\n-- Superviseur")
probe = "fetch('http://%s:4000%s',{method:'%s',signal:AbortSignal.timeout(3000)}).then(r=>console.log(r.status),()=>console.log('injoignable'))"
address = inspect(container("gateway", "supervisor"), "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}")
verdict(node(hub, probe % ("supervisor", "/modules", "GET")) == "200", "le hub le joint")
for host in ("supervisor", address):
    result = node(pricing, probe % (host, "/modules", "GET"))
    verdict(result == "injoignable", f"un module ne le joint pas ({'nom' if host == 'supervisor' else 'IP'})", result)
for target in ("hub", "caddy", "supervisor", "..%2f..%2fcontainers"):
    result = node(hub, probe % ("supervisor", f"/modules/{target}/stop", "POST"))
    verdict(result == "404", f"il refuse d'agir sur « {target} »", result)

print("\n-- Page Modules")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    page.set_default_timeout(30000)
    errors, actions = [], []
    page.on("pageerror", lambda e: errors.append(str(e)[:200]))
    page.on("request", lambda r: actions.append(r) if r.method == "POST" else None)
    tone = lambda value: page.wait_for_selector(f"{card}[data-tone={value}]")
    link = lambda value: page.wait_for_selector(f"#nav-pricing[data-state={value}]")

    page.goto(BASE + "/")
    page.click("#side")
    page.click("#nav-pricing")
    page.wait_for_selector("text=MODULE PRICING")
    for _ in range(3):
        page.click("#refresh")
        page.wait_for_timeout(200)
    page.click("#nav-modules")
    tone("ok")
    verdict("side:1" in page.inner_text("nav"), "ouverte depuis la sidebar sans rechargement")
    verdict(page.locator(f"{card} button:has-text('Redémarrer')").count() == 0, "sans code : aucune action proposée")
    verdict(status("/hub/modules/logs?id=pricing") == 403, "sans code : journaux refusés")

    page.fill("#code", "mauvais")
    page.click("text=Déverrouiller")
    page.wait_for_selector("text=Code incorrect")
    verdict(True, "mauvais code refusé")
    page.fill("#code", CODE)
    page.click("text=Déverrouiller")
    page.wait_for_selector(f"{card} >> text=Redémarrer")
    verdict(True, "bon code : actions disponibles")

    data = json.loads(page.evaluate("fetch('/hub/modules/data').then(r => r.text())"))
    activity = next(m for m in data["modules"] if m["id"] == "pricing")["activity"]
    verdict(activity["requests"] >= 3, "activité comptée", activity)
    page.click(f"{card} >> text=Journaux")
    page.wait_for_selector(f"{card} pre:has-text('Next.js')")
    verdict(True, "journaux lisibles")

    started = inspect(pricing, "{{.State.StartedAt}}")
    actions.clear()
    page.click(f"{card} >> text=Redémarrer")
    tone("wait")
    tone("ok")
    verdict(inspect(pricing, "{{.State.StartedAt}}") != started, "redémarrer")
    replay = next(r for r in actions if r.headers.get("next-action"))

    page.click(f"{card} >> text=Éteindre")
    verdict(inspect(pricing, "{{.State.Status}}") == "running", "éteindre demande confirmation")
    page.click(f"{card} >> text=Oui, éteindre")
    tone("off")
    page.wait_for_selector("#nav-pricing", state="detached")
    verdict(inspect(pricing, "{{.State.Status}}") == "exited", "éteindre : le module quitte la sidebar")
    page.click(f"{card} >> text=Allumer")
    tone("ok")
    link("ok")
    verdict(inspect(pricing, "{{.State.Status}}") == "running", "allumer : il y revient")

    # Rejoue l'action enregistrée, mais sans la session admin.
    started = inspect(pricing, "{{.State.StartedAt}}")
    stranger = browser.new_context()
    headers = {k: v for k, v in replay.headers.items() if k != "cookie"} | {"origin": BASE}
    answer = stranger.request.post(replay.url, headers=headers, data=replay.post_data)
    verdict("expir" in answer.text() and inspect(pricing, "{{.State.StartedAt}}") == started, "action rejouée sans session : refusée", answer.text()[:200])

    page.click("text=Quitter le mode admin")
    page.wait_for_selector("#code")
    verdict(page.locator(f"{card} button:has-text('Éteindre')").count() == 0, "quitter le mode admin")
    verdict(not errors, "aucune erreur JavaScript", errors)
    browser.close()

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
