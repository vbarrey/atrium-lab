"""Étanchéité entre la sidebar et des modules aux bibliothèques différentes.

Ventes : Tailwind, Radix et recharts. Stock : MUI (styles créés en JS). Support : Bootstrap.
Compare le style calculé de chaque élément avec une référence : la sidebar sur l'accueil,
et chaque module servi seul, sans le hub.
"""

import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = "http://localhost:8080"
MODE = os.environ.get("MODE", "start")
SHOTS = os.environ.get("SHOTS")
APPS = {"hub": ("hub", 3000), "ventes": ("modules/ventes", 3003), "stock": ("modules/stock", 3004), "support": ("modules/support", 3005)}
MODULES = ["ventes", "stock", "support"]
WINDOW = {"ventes": ("#new-order", "#order-dialog"), "stock": ("#receive", ".MuiDialog-root"), "support": ("#new-ticket", "#ticket-dialog")}
failures = 0

# Les tailles dépendent de la place disponible, pas des styles : elles sont ignorées.
SNAPSHOT = """(selector) => {
  const skip = /^(width|height|inline-size|block-size|perspective-origin|transform-origin|(margin|inset|left|right|top|bottom).*|grid-template.*|transform|translate|d|x|y|cx|cy|transition.*|animation.*|opacity|will-change)$/
  const read = (el, pseudo) => {
    const style = getComputedStyle(el, pseudo), out = {}
    if (pseudo && ['none', 'normal'].includes(style.content)) return null
    for (const name of style) if (!skip.test(name)) out[name] = style.getPropertyValue(name)
    return out
  }
  const root = document.querySelector(selector)
  return [root, ...root.querySelectorAll('*')].filter((el) => !el.closest(".recharts-wrapper, .MuiTouchRipple-root")).map((el) => ({
    name: el.tagName.toLowerCase() + (el.id ? '#' + el.id : ''), key: el.tagName + (el.getAttribute('class') ?? '') + (el.closest('nav a')?.className ?? ''),
    style: read(el), before: read(el, '::before'), after: read(el, '::after'),
  }))
}"""


def verdict(ok, label, detail=""):
    global failures
    failures += not ok
    print(f"OK    {label}" if ok else f"ECHEC {label}\n      {str(detail)[:700]}", flush=True)


def differences(reference, current):
    """Éléments dont le style a changé. Ceux dont la classe diffère (lien actif) sont ignorés."""
    if len(reference) != len(current):
        return [f"{len(current)} éléments au lieu de {len(reference)}"]
    found = []
    for a, b in zip(reference, current):
        if a["key"] != b["key"]:
            continue
        changed = [f"{part[0] if part != 'style' else ''}{k}: {v} -> {(b[part] or {}).get(k)}" for part in ("style", "before", "after")
                   for k, v in (a[part] or {}).items() if v != (b[part] or {}).get(k)]
        if changed:
            found.append(f"{a['name']} ({', '.join(changed[:4])})")
    return found


def original(route):
    """Le CSS tel que le module l'a écrit, sans la protection du contrat."""
    answer = route.fetch()
    route.fulfill(response=answer, body=re.sub(r"@scope ?\(.*?\) to \(\.atrium-nav\)", "@media all", answer.text()).replace(":scope", ""))


def main(browser):
    wide = {"width": 1280, "height": 900}
    alone, windows = {}, {}
    for id in MODULES:  # 256 px de sidebar et 48 px de marges en moins
        page = browser.new_page(viewport={"width": 976, "height": 900})
        page.route("**/*.css*", original)
        page.goto(f"http://localhost:{APPS[id][1]}/{id}")
        page.wait_for_timeout(1500)
        alone[id] = page.evaluate(SNAPSHOT, "main > *")
        page.click(WINDOW[id][0])
        page.wait_for_timeout(600)
        windows[id] = page.evaluate(SNAPSHOT, WINDOW[id][1])
        page.close()

    page = browser.new_page(viewport=wide)
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:200]))

    def go(id):
        page.click(f"#nav-{id}")
        page.wait_for_selector(f"#{id}-title" if id in MODULES else "#t" if id == "home" else "[data-module=ventes]")
        page.wait_for_timeout(500)
        page.mouse.move(700, 5)
        page.wait_for_timeout(250)

    def compare(label, reference, selector):
        found = differences(reference, page.evaluate(SNAPSHOT, selector))
        verdict(not found, label, f"{len(found)} éléments : {found[:4]}")

    def shot(name):
        if SHOTS:
            page.screenshot(path=f"{SHOTS}/{name}.png")

    page.goto(BASE + "/")
    page.wait_for_selector("#nav-support[data-state=ok]")
    page.wait_for_timeout(500)
    sidebar, home = page.evaluate(SNAPSHOT, "nav.atrium-nav"), page.evaluate(SNAPSHOT, "main > *")
    page.click("#nav-modules")
    page.wait_for_selector("[data-module=ventes] h2")
    page.mouse.move(700, 5)
    page.wait_for_timeout(400)
    manager = page.evaluate(SNAPSHOT, "main header")

    print("\n-- CSS : arrivée directe sur chaque module")
    for id in MODULES:
        page.goto(f"{BASE}/{id}")
        page.wait_for_selector(f"#{id}-title")
        page.wait_for_timeout(1200)
        shot(f"direct-{id}")
        compare(f"{id} : la sidebar est intacte", sidebar, "nav.atrium-nav")
        compare(f"{id} : le module est comme servi seul", alone[id], "main > *")

    print("\n-- CSS : visites successives, dans un sens puis dans l'autre")
    page.goto(BASE + "/")
    page.wait_for_selector("#nav-support[data-state=ok]")
    for id in [*MODULES, *reversed(MODULES)]:
        go(id)
        compare(f"{id} : la sidebar est intacte", sidebar, "nav.atrium-nav")
        compare(f"{id} : le module est comme servi seul", alone[id], "main > *")
        page.click(WINDOW[id][0])
        page.wait_for_timeout(700)
        shot(f"fenetre-{id}")
        compare(f"{id} : sa fenêtre aussi", windows[id], WINDOW[id][1])
        page.keyboard.press("Escape")
        page.wait_for_timeout(700)
    go("home")
    compare("accueil du hub intact après tous les modules", home, "main > *")
    compare("sidebar intacte", sidebar, "nav.atrium-nav")
    go("modules")
    compare("page Gérer intacte", manager, "main header")

    print("\n-- Téléphone")
    page.set_viewport_size({"width": 390, "height": 844})
    for id in MODULES:
        page.goto(f"{BASE}/{id}")
        page.wait_for_selector(f"#{id}-title")
        page.wait_for_timeout(600)
        closed = page.is_visible("#menu") and not page.is_visible("#nav-home")
        page.click("#menu")
        verdict(closed and page.is_visible("#nav-home"), f"{id} : le menu est replié, puis s'ouvre")
        shot(f"mobile-{id}")
    page.set_viewport_size(wide)

    print("\n-- JavaScript")
    for id in MODULES:
        go(id)
        page.click(WINDOW[id][0])
        page.wait_for_timeout(600)
        page.go_back()
        page.wait_for_timeout(900)
        state = page.evaluate("""() => { const b = getComputedStyle(document.body), nav = document.querySelector('nav.atrium-nav'), r = nav.querySelector('#nav-home').getBoundingClientRect()
          return { overflow: b.overflow, pointer: b.pointerEvents, padding: b.paddingRight, hidden: !!nav.closest('[aria-hidden=true],[inert]'), covered: !nav.contains(document.elementFromPoint(r.x + 5, r.y + 5)) } }""")
        page.go_forward()
        page.wait_for_selector(f"#{id}-title")
        page.wait_for_timeout(500)
        again = page.evaluate("s => { const w = document.querySelector(s); return !!w && getComputedStyle(w).display !== 'none' }", WINDOW[id][1])
        page.go_back() if not again else page.goto(BASE + "/")
        page.wait_for_timeout(500)
        verdict(state == {"overflow": "visible", "pointer": "auto", "padding": "0px", "hidden": False, "covered": False}, f"{id} : quitté fenêtre ouverte, la page n'est pas bloquée", state)
        if state["covered"] or state["pointer"] != "auto":
            page.goto(BASE + "/")
        go("home")
    go("support")
    go("ventes")
    page.keyboard.press("n")
    go("support")
    verdict(page.inner_text("#keys") == "0", "un raccourci clavier de Support ne réagit pas ailleurs", page.inner_text("#keys"))
    page.click("#account")
    label = page.inner_text("[role=menu]").split("\n")[0]
    verdict(any(d in label for d in ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")), "la langue choisie par Support ne change pas celle du hub", label)
    page.keyboard.press("Escape")
    go("stock")
    verdict("décembre" in page.inner_text("#stock-date"), "ni celle de Stock, qui la précise pour chaque date", page.inner_text("#stock-date"))
    page.click("#site-select")
    page.wait_for_selector("[role=listbox]")
    page.click("[role=option]:has-text('Lille')")
    go("ventes")
    page.click("#region")
    page.click("[role=option]:has-text('France')")
    verdict("France" in page.inner_text("#region"), "deux versions de Radix cohabitent (hub et Ventes)")
    verdict(not errors, "aucune erreur JavaScript", errors)


processes = []
env = {**os.environ, "MODULES_FILE": str(ROOT / "hub/config/modules.json")}
try:
    for id, (folder, port) in APPS.items():
        log = open(ROOT / f"{id}.log", "w")
        processes.append(subprocess.Popen(["node", "node_modules/next/dist/bin/next", MODE, id, "-p", str(port)], cwd=ROOT / folder, stdout=log, stderr=log, env=env, start_new_session=True))
    processes.append(subprocess.Popen(["caddy", "run", "--config", "gateway/Caddyfile.local", "--adapter", "caddyfile"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True))
    for path in ("/", *(f"/{id}" for id in MODULES)):
        for _ in range(240):
            try:
                urllib.request.urlopen(BASE + path, timeout=60)
                break
            except OSError:
                time.sleep(0.25)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        main(browser)
        browser.close()
finally:
    for process in processes:
        try:
            os.killpg(process.pid, 15)
        except ProcessLookupError:
            pass

print("\nTout est OK" if not failures else f"\n{failures} échec(s)")
sys.exit(bool(failures))
