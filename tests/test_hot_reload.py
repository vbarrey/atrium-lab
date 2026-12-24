"""Vérifie le rechargement à chaud d'un module vu à travers le hub (next dev)."""

import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CLIENT = ROOT / "modules/pricing/pricing/components/badge.js"
SERVER = ROOT / "modules/pricing/pricing/app/pricing/page.js"
client, server = CLIENT.read_text(), SERVER.read_text()
env = {**os.environ, "MODULES_FILE": str(ROOT / "hub/config/modules.json")}
processes = []


def spawn(command, cwd):
    processes.append(subprocess.Popen(command, cwd=cwd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True))


def shows(page, text):
    page.wait_for_function("t => document.body.innerText.includes(t)", arg=text, timeout=20000)


try:
    for name, folder, port in (("hub", "hub", 3000), ("pricing", "modules/pricing", 3001)):
        spawn(["node", "node_modules/next/dist/bin/next", "dev", name, "-p", str(port)], ROOT / folder)
    spawn(["caddy", "run", "--config", "gateway/Caddyfile.local", "--adapter", "caddyfile"], ROOT)
    time.sleep(6)
    with sync_playwright() as p:
        page = p.chromium.launch(executable_path=os.environ.get("CHROME")).new_page()
        loads = []
        page.on("load", lambda: loads.append(1))
        page.goto("http://localhost:8080/")
        page.wait_for_timeout(2000)
        page.click("#side")
        page.click("#nav-pricing")
        shows(page, "MODULE PRICING")
        page.click("#mod")
        page.wait_for_timeout(2500)

        SERVER.write_text(server.replace("MODULE PRICING", "SERVEUR MODIFIE"))
        shows(page, "SERVEUR MODIFIE")
        shows(page, "side:1")
        shows(page, "mod:1")
        print("OK    composant serveur : mis à jour, état conservé")

        page.click("#p-1")
        shows(page, "ITEM 1")
        page.wait_for_timeout(2500)
        assert len(loads) == 1, "rechargement inutile en ouvrant une page"
        print("OK    ouvrir une nouvelle page ne recharge pas")

        page.click("#p-home")
        shows(page, "BADGE-MODULE")
        page.wait_for_timeout(2500)
        CLIENT.write_text(client.replace("BADGE-MODULE", "CLIENT MODIFIE"))
        shows(page, "CLIENT MODIFIE")
        print("OK    composant client : mis à jour, page rechargée" if len(loads) > 1 else "OK    composant client")
finally:
    CLIENT.write_text(client)
    SERVER.write_text(server)
    for process in processes:
        os.killpg(process.pid, 15)
