"""Apps existantes reliées à Atrium sans modification (conteneurs lancés).

Relie des copies de tests/legacy-app en sous-domaine, sous un chemin transmis et
sous un chemin retiré par Caddy, plus une app hors de Docker, puis remet tout en place.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = "http://localhost:8080"
CODE = re.search(r"^ADMIN_CODE=(.+)$", (ROOT / "hub/.env").read_text(), re.M)[1]
GENERATED = [ROOT / "hub/config/modules.json", ROOT / "gateway/compose.override.yaml", *(ROOT / "gateway/generated").iterdir()]
saved = {f: f.read_text() for f in GENERATED}
failures = 0


def verdict(ok, label, detail=""):
    global failures
    failures += not ok
    print(f"OK    {label}" if ok else f"ECHEC {label}\n      {detail}")


def run(*command, cwd=ROOT, **env):
    result = subprocess.run(command, cwd=cwd, env={**os.environ, **env}, capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(f"{' '.join(command)}\n{result.stdout}\n{result.stderr}")
    return result.stdout


def modules():
    return {m["id"]: m for m in json.load(urllib.request.urlopen(BASE + "/hub/status"))}


def wait_state(name, state):
    for _ in range(60):
        try:
            if modules().get(name, {}).get("state") == state:
                return True
        except (urllib.error.URLError, ConnectionError):
            pass
        time.sleep(0.5)
    return False


work = Path(tempfile.mkdtemp())
stacks = {}
outside = None
COMPOSE = ["docker", "compose", "-f", "compose.yaml", "-f", "compose.atrium.yaml"]
hub = run("docker", "compose", "ps", "-q", "hub", cwd=ROOT / "hub").strip()
started = run("docker", "inspect", "-f", "{{.State.StartedAt}}", hub)
try:
    for name in ("wiki", "notes", "docs"):
        stacks[name] = work / name
        shutil.copytree(ROOT / "tests/legacy-app", stacks[name])
    link = ["node", "tools/link-app.mjs"]
    run(*link, "wiki", "Wiki", "--port=80", "--service=web", f"--dir={stacks['wiki']}")
    run(*link, "notes", "Notes", "--port=80", "--service=web", "--path", f"--dir={stacks['notes']}")
    run(*link, "docs", "Docs", "--port=80", "--service=web", "--strip", f"--dir={stacks['docs']}")
    run(*link, "erp", "ERP", "--upstream=host.docker.internal:9099", "--health=/login")
    run("docker", "compose", "up", "-d", cwd=ROOT / "gateway")
    run(*COMPOSE, "up", "-d", cwd=stacks["wiki"], NAME="vieille-wiki")
    run(*COMPOSE, "up", "-d", cwd=stacks["notes"], NAME="vieille-notes", BASE="/notes")
    run(*COMPOSE, "up", "-d", cwd=stacks["docs"], NAME="vieille-docs", RELATIVE="1")
    outside = subprocess.Popen(["node", "tests/legacy-app/server.mjs"], cwd=ROOT, env={**os.environ, "PORT": "9099"})

    print("\n-- Apps existantes")
    for name in ("wiki", "notes", "docs", "erp"):
        verdict(wait_state(name, "ok"), f"{name} : joignable")
    verdict(run("docker", "inspect", "-f", "{{.State.StartedAt}}", hub) == started, "le hub n'a pas redémarré")

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        context = browser.new_context()
        page = context.new_page()
        page.set_default_timeout(20000)
        page.goto(BASE + "/hub/modules")
        page.fill("#code", CODE)
        page.click("text=Déverrouiller")
        page.wait_for_selector("[data-module=pricing] >> text=Redémarrer")

        for name, address in (("wiki", "http://wiki.localhost:8080/"), ("notes", BASE + "/notes/"), ("docs", BASE + "/docs/"), ("erp", "http://erp.localhost:8080/")):
            with context.expect_page() as opened:
                page.click(f"#nav-{name}")
            app = opened.value
            app.wait_for_url(address + "login")
            app.click("text=Entrer")
            app.wait_for_selector("#api:has-text('API OK')")
            app.wait_for_selector("#ws:has-text('WS OK')")
            colour = app.evaluate("getComputedStyle(document.querySelector('h1')).color")
            verdict(app.url == address and colour == "rgb(120, 0, 120)", f"{name} : connexion, styles, API et WebSocket", f"{app.url} {colour}")
            verdict("SIDEBAR" not in app.inner_text("body"), f"{name} : sans la sidebar")
            verdict("atrium-admin" not in app.inner_text("#cookies"), f"{name} : ne reçoit pas la session admin", app.inner_text("#cookies"))
            app.close()

        direct = context.new_page()
        direct.goto(BASE + "/wiki")
        verdict(direct.url.startswith("http://wiki.localhost:8080/"), "/wiki mène au sous-domaine", direct.url)
        direct.close()
        page.click("#nav-pricing")
        page.wait_for_selector("text=MODULE PRICING")
        verdict(True, "les modules marchent toujours à côté")

        page.click("#nav-modules")
        page.wait_for_selector("[data-module=erp] >> text=Lancée hors d’Atrium")
        verdict(page.locator("[data-module=erp] button").count() == 0, "app hors de Docker : visible, mais pas pilotable")
        data = json.loads(page.evaluate("fetch('/hub/modules/data').then(r => r.text())"))
        activity = {m["id"]: m["activity"] for m in data["modules"]}
        verdict(activity["wiki"]["requests"] >= 3, "activité comptée", activity["wiki"])
        page.click("[data-module=wiki] >> text=Éteindre")
        page.click("text=Oui, éteindre")
        page.wait_for_selector("[data-module=wiki][data-tone=off]")
        page.wait_for_selector("#nav-wiki[data-state=down]")
        verdict(True, "éteinte depuis le hub, lien grisé")
        down = context.new_page()
        answer = down.goto("http://wiki.localhost:8080/")
        verdict(answer.status == 502 and "Application indisponible" in down.inner_text("body"), "en panne : une page l'explique", down.inner_text("body"))
        down.close()
        page.click("[data-module=wiki] >> text=Allumer")
        page.wait_for_selector("[data-module=wiki][data-tone=ok]")
        verdict(True, "rallumée depuis le hub")
        browser.close()

    pricing = run("docker", "compose", "ps", "-q", "app", cwd=ROOT / "modules/pricing").strip()
    wiki = run(*COMPOSE, "ps", "-q", "web", cwd=stacks["wiki"], NAME="vieille-wiki").strip()
    addresses = run("docker", "inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}", wiki).split()
    script = "Promise.any(%s.map(h=>fetch('http://'+h+'/login',{signal:AbortSignal.timeout(3000)}))).then(()=>console.log('oui'),()=>console.log('non'))"
    verdict(run("docker", "exec", pricing, "node", "-e", script % json.dumps(["app-wiki", *addresses])).strip() == "non", "un module ne joint pas l'app directement")
finally:
    if outside:
        outside.terminate()
    for name, folder in stacks.items():
        if (folder / "compose.atrium.yaml").exists():
            subprocess.run([*COMPOSE, "down"], cwd=folder, env={**os.environ, "NAME": f"vieille-{name}"}, capture_output=True)
    for file, text in saved.items():
        file.write_text(text)
    subprocess.run(["docker", "compose", "up", "-d", "--remove-orphans"], cwd=ROOT / "gateway", capture_output=True)
    shutil.rmtree(work)

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
