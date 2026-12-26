"""Déploiement sans coupure, versions, limites, découverte et historique (conteneurs lancés).

Les arguments sont transmis à `docker build`.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = "http://localhost:8080"
CODE = re.search(r"^ADMIN_CODE=(.+)$", (ROOT / "hub/.env").read_text(), re.M)[1]
BUILD = sys.argv[1:]
PRICING = ROOT / "modules/pricing"
failures = 0


def verdict(ok, label, detail=""):
    global failures
    failures += not ok
    print(f"OK    {label}" if ok else f"ECHEC {label}\n      {str(detail)[:600]}")


def run(*command, cwd=ROOT, check=True):
    result = subprocess.run(command, cwd=cwd, capture_output=True, text=True)
    if check and result.returncode:
        raise SystemExit(f"{' '.join(map(str, command))}\n{result.stdout[-1500:]}\n{result.stderr[-1500:]}")
    return result


def get(path, headers={}):
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=20) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, ""
    except Exception as error:  # connexion coupée
        return 0, repr(error)


def sidebar():
    return {m["id"]: m["state"] for m in json.loads(get("/hub/status")[1] or "[]")}


def until(condition, seconds=30):
    for _ in range(seconds * 4):
        if condition():
            return True
        time.sleep(0.25)
    return False


def container(folder, service="app"):
    return run("docker", "compose", "ps", "-q", service, cwd=folder).stdout.strip()


def started(name):
    return run("docker", "inspect", "-f", "{{.State.StartedAt}}", name).stdout


class Load:
    """Des utilisateurs qui naviguent sans arrêt, dont certains sur des pages lentes."""

    def __init__(self, *paths):
        self.paths, self.errors, self.count, self.on = paths, [], 0, True

    def user(self, path):
        while self.on:
            status, body = get(path, {"rsc": "1"} if "static" not in path else {})
            self.count += 1
            if status != 200:
                self.errors.append((round(time.time() - self.t0, 1), path, status, body[:80]))
            time.sleep(0.02)

    def __enter__(self):
        self.t0 = time.time()
        self.threads = [threading.Thread(target=self.user, args=(p,)) for p in self.paths]
        [t.start() for t in self.threads]
        return self

    def __exit__(self, *_):
        time.sleep(1)
        self.on = False
        [t.join() for t in self.threads]


def chunk(folder):
    """Un fichier JS propre au build en service."""
    name = container(folder)
    files = run("docker", "exec", name, "node", "-e", "console.log(require('fs').readdirSync('pricing/.next/static/chunks').join(' '))").stdout.split()
    return {f"/pricing-static/_next/static/chunks/{f}" for f in files if f.endswith(".js")}


work = Path(tempfile.mkdtemp())
registry = ROOT / "hub/config/modules.json"
saved = {f: f.read_text() for f in (registry, *(ROOT / "gateway/generated").iterdir(), ROOT / "gateway/compose.override.yaml")}
demo = ROOT / "modules/demo-auto"
try:
    # Un test précédent a pu recréer Caddy : il lui faut une ou deux secondes pour retrouver les modules.
    if not until(lambda: all(get(p, {"rsc": "1"})[0] == 200 for p in ("/pricing", "/chatbot"))):
        raise SystemExit("Les modules ne répondent pas.")
    print("\n-- Limites")
    limits = run("docker", "inspect", "-f", "{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}}", container(PRICING)).stdout.split()
    verdict(limits == ["536870912", "1000000000", "256"], "512 Mo, un processeur, 256 processus", limits)
    hog = "const a=[];for(let i=0;i<40;i++)a.push(Buffer.alloc(50e6,1));console.log('passé')"
    result = run("docker", "exec", container(PRICING), "node", "-e", hog, check=False)
    verdict("passé" not in result.stdout, "un module ne peut pas prendre 2 Go", result.stdout)
    verdict(get("/chatbot", {"rsc": "1"})[0] == 200, "les autres modules répondent toujours")

    print("\n-- Déploiement")
    source = work / "pricing"
    shutil.copytree(PRICING, source, ignore=shutil.ignore_patterns("node_modules", ".next"))
    badge = source / "pricing/components/badge.js"
    badge.write_text(badge.read_text().replace("BADGE-MODULE", "BADGE-NOUVEAU"))
    first = container(PRICING)
    old_files = chunk(PRICING)
    with Load("/pricing", "/pricing/item/1", "/pricing/lent", "/pricing/lent", *list(old_files)[:3]) as load:
        run("npm", "run", "deploy", "--", "pricing", f"--dir={source}", *BUILD)
    verdict(container(PRICING) != first, "nouvelle version en service")
    verdict(not load.errors, f"aucune erreur sur {load.count} requêtes pendant le déploiement", load.errors[:5])
    new_files = chunk(PRICING)
    verdict(new_files > old_files, "les fichiers JS de l'ancienne version restent servis", old_files - new_files)
    limits = run("docker", "inspect", "-f", "{{.HostConfig.Memory}}", container(PRICING)).stdout.strip()
    verdict(limits == "536870912", "limites conservées", limits)

    print("\n-- Image en service supprimée par une reconstruction")
    # Il ne lui reste que le nom « latest », que la reconstruction lui prend.
    in_use = run("docker", "inspect", "-f", "{{.Image}}", container(PRICING)).stdout.strip()
    tags = run("docker", "image", "inspect", "-f", '{{join .RepoTags " "}}', in_use).stdout.split()
    run("docker", "rmi", *[t for t in tags if not t.endswith(":latest")])
    (source / "pricing/note.txt").write_text("autre image")
    node = ["--build-arg", f"NODE_IMAGE={os.environ['NODE_IMAGE']}"] if os.environ.get("NODE_IMAGE") else []
    run("docker", "build", "-q", "-t", "atrium-pricing:latest", *node, *BUILD, ".", cwd=source)
    result = run("npm", "run", "-s", "deploy", "--", "pricing", f"--dir={source}", *BUILD, check=False)
    verdict(result.returncode == 0 and "en service" in result.stdout, "le déploiement marche quand même", result.stderr[-900:])

    print("\n-- Version cassée")
    broken = work / "broken"
    shutil.copytree(source, broken)
    dockerfile = broken / "Dockerfile"
    dockerfile.write_text(re.sub(r"CMD .*", 'CMD ["node", "-e", "throw new Error(\'cassé\')"]', dockerfile.read_text()))
    current = container(PRICING)
    with Load("/pricing", "/pricing/item/1") as load:
        result = run("npm", "run", "deploy", "--", "pricing", f"--dir={broken}", *BUILD, check=False)
    verdict(result.returncode != 0 and "reste en service" in result.stderr, "refusée, avec une explication", result.stderr[-300:])
    verdict(container(PRICING) == current and not load.errors, "l'ancienne n'a pas bougé", load.errors[:3])

    print("\n-- Retour en arrière depuis le hub")
    with sync_playwright() as p:
        page = p.chromium.launch(executable_path=os.environ.get("CHROME")).new_page()
        page.set_default_timeout(60000)
        page.goto(BASE + "/hub/modules")
        page.fill("#code", CODE)
        page.click("text=Déverrouiller")
        card = "[data-module=pricing]"
        page.click(f"{card} summary")
        rows = page.locator(f"{card} [data-version]")
        verdict(rows.count() >= 2 and "en service" in rows.first.inner_text(), "versions listées, la dernière en service", rows.all_inner_texts())
        page.goto(BASE + "/pricing")
        page.wait_for_selector("text=BADGE-NOUVEAU")
        page.goto(BASE + "/hub/modules")
        page.click(f"{card} summary")
        with Load("/pricing", "/pricing/lent", "/pricing/lent") as load:
            rows.last.locator("text=Revenir à celle-ci").click()
            rows.last.locator("text=Confirmer").click()
            page.wait_for_selector(f"{card}[data-tone=wait]")
            page.wait_for_selector(f"{card}[data-tone=ok]")
        verdict(not load.errors, f"aucune erreur sur {load.count} requêtes pendant le retour", load.errors[:5])
        page.goto(BASE + "/pricing")
        page.wait_for_selector("text=BADGE-MODULE")
        verdict(True, "l'ancienne version est revenue")
        page.goto(BASE + "/hub/modules")
        broken_version = "20991231-000000"
        subprocess.run(["docker", "build", "-q", "-t", f"atrium-pricing:{broken_version}", "-"], input='FROM atrium-pricing:latest\nCMD ["node", "-e", "throw 1"]', text=True, check=True, capture_output=True)
        page.reload()
        page.click(f"{card} summary")
        row = page.locator(f"{card} [data-version='{broken_version}']")
        row.locator("button").click()
        row.locator("text=Confirmer").click()
        page.wait_for_selector(f"{card} [role=alert]:has-text('ne démarre pas')")
        verdict(get("/pricing", {"rsc": "1"})[0] == 200, "la version cassée est refusée aussi depuis le hub")

    print("\n-- Hub")
    first = container(ROOT / "hub", "hub")
    with Load("/hub/status", "/hub/status", "/pricing") as load:
        run("npm", "run", "deploy", "--", "hub", *BUILD)
    verdict(container(ROOT / "hub", "hub") != first and not load.errors, f"redéployé sans erreur sur {load.count} requêtes", load.errors[:5])

    print("\n-- Sidebar automatique")
    caddy, hub = container(ROOT / "gateway", "caddy"), container(ROOT / "hub", "hub")
    before = started(caddy), started(hub)
    run("npm", "run", "create-module", "--", "demo-auto", "Démo auto")
    verdict("demo-auto" in registry.read_text() and "demo-auto" not in sidebar(), "créé mais pas lancé : absent de la sidebar")
    run("docker", "build", "-q", "-t", "atrium-demo-auto:latest", *(["--build-arg", f"NODE_IMAGE={os.environ['NODE_IMAGE']}"] if "NODE_IMAGE" in os.environ else []), *BUILD, ".", cwd=demo)
    run("docker", "compose", "up", "-d", "--no-build", cwd=demo)
    verdict(until(lambda: sidebar().get("demo-auto") == "ok"), "lancé : il apparaît", sidebar())
    verdict(get("/demo-auto", {"rsc": "1"})[0] == 200, "et il est accessible")
    verdict((started(caddy), started(hub)) == before, "ni Caddy ni le hub n'ont redémarré")
    output = run("npm", "run", "remove-module", "--", "demo-auto").stdout
    verdict(until(lambda: "demo-auto" not in sidebar()) and "demo-auto" not in registry.read_text(), "remove-module : il disparaît partout", output)
    networks = lambda: run("docker", "network", "ls", "--format", "{{.Name}}").stdout.split()
    verdict(until(lambda: "atrium-demo-auto" not in networks()), "son réseau est nettoyé", networks())
    verdict(demo.exists(), "son code est gardé")

    print("\n-- Historique")
    total = lambda: sum(h["requests"] for h in json.loads(get("/hub/modules/history?id=pricing&days=30")[1]))
    time.sleep(2)
    counted = total()
    verdict(counted > 100, "requêtes enregistrées", counted)
    run("docker", "compose", "restart", "supervisor", cwd=ROOT / "gateway")
    until(lambda: get("/hub/modules/history?id=pricing&days=30")[0] == 200)
    time.sleep(3)
    verdict(total() == counted, "ni perdues ni recomptées après un redémarrage", (counted, total()))
finally:
    if demo.exists():
        run("docker", "compose", "down", cwd=demo, check=False)
        shutil.rmtree(demo)
    for file, text in saved.items():
        file.write_text(text)
    run("docker", "rmi", "atrium-pricing:20991231-000000", check=False)
    shutil.rmtree(work)

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
