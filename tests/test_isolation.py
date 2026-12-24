"""Vérifie qu'un module ne joint ni les autres modules ni le hub (conteneurs lancés)."""

import json
import subprocess
import sys

def docker(*args):
    return subprocess.run(["docker", *args], capture_output=True, text=True)

def container(folder, service):
    return docker("compose", "--project-directory", folder, "ps", "-q", service).stdout.strip()

def addresses(name):
    networks = json.loads(docker("inspect", name).stdout)[0]["NetworkSettings"]["Networks"]
    return [n["IPAddress"] for n in networks.values()]

def reaches(source, host, path="/"):
    script = f"fetch('http://{host}{path}',{{signal:AbortSignal.timeout(3000)}}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
    return docker("exec", source, "node", "-e", script).returncode == 0

hub = container("hub", "hub")
pricing = container("modules/pricing", "app")
chatbot = container("modules/chatbot", "app")
ok = True

def verdict(good, label):
    global ok
    ok &= good
    print(("OK    " if good else "ECHEC ") + label)

verdict(reaches(pricing, "localhost:3000", "/pricing/atrium-status"), "témoin : pricing se joint lui-même")
verdict(reaches(hub, "gateway", "/pricing/atrium-status"), "le hub joint pricing par Caddy")
for name, target in (("chatbot", chatbot), ("le hub", hub)):
    hosts = [f"{ip}:3000" for ip in addresses(target)] + ["module-chatbot:3000" if target == chatbot else "module-hub:3000"]
    verdict(not any(reaches(pricing, h, "/chatbot/atrium-status" if target == chatbot else "/hub/status") for h in hosts), f"pricing ne joint pas {name}, ni par nom ni par IP")
sys.exit(not ok)
