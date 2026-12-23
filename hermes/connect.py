"""Conecta o Hermes Agent ao app Ping: `python connect.py <código>`.

Troca o código por um token, guarda em ~/.fragos/ping.json e copia o plugin para ~/.hermes/plugins/fragos_ping.
"""

import json
import shutil
import socket
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import __init__ as ping  # noqa: E402


def main() -> None:
    code = (sys.argv[1] if len(sys.argv) > 1 else "").strip().upper()
    if len(code) != 6 or not code.isalnum():
        print("ERRO: o código tem 6 letras/números, como aparece no app Ping.")
        return
    c = ping.read_config()
    req = urllib.request.Request(
        f"{ping.api_url(c)}/ping/connect",
        data=json.dumps({"code": code, "agent": "hermes", "machine": socket.gethostname()[:80]}).encode(),
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            token = json.loads(r.read())["token"]
    except urllib.error.HTTPError as e:
        print("CODIGO_INVALIDO: código vencido, já usado ou errado. Gere outro no app." if e.code == 400 else f"ERRO: o servidor respondeu {e.code}.")
        return
    except Exception:
        print("ERRO: sem resposta do servidor do FragOS. Confira a internet e tente de novo.")
        return
    c.setdefault("connections", {})["hermes"] = {"token": token}
    ping.save_config(c)
    dest = Path.home() / ".hermes" / "plugins" / "fragos_ping"
    dest.mkdir(parents=True, exist_ok=True)
    for f in ("__init__.py", "plugin.yaml"):
        shutil.copy(Path(__file__).parent / f, dest / f)
    print(f"OK: Hermes conectado ao Ping. Plugin em {dest}. Rode `hermes plugins enable fragos_ping` e reinicie o Hermes.")


if __name__ == "__main__":
    main()
