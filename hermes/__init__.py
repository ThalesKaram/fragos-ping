"""Plugin do Hermes Agent para o app Ping do FragOS (PG-12, PG-14).

Manda só: o nome da pasta (ou a plataforma), o id da sessão e, só com "Mostrar trecho" ligado no app, o começo da resposta.
Nunca derruba o agente: erros de rede são ignorados e o envio tem 3 s de limite.
"""

import json
import os
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

DEFAULT_API = "https://frag-api.greenwater-019b4590.chilecentral.azurecontainerapps.io"
LIMIT_GAP_S = 3600


def config_path() -> Path:
    return Path(os.environ.get("FRAGOS_HOME", Path.home())) / ".fragos" / "ping.json"


def read_config() -> dict:
    try:
        return json.loads(config_path().read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_config(c: dict) -> None:
    p = config_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(c, indent=2) + "\n", encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, p)


def api_url(c: dict) -> str:
    return os.environ.get("FRAGOS_API") or c.get("apiUrl") or DEFAULT_API


def post(url: str, body: dict, token: str | None = None) -> tuple[int | None, dict]:
    """POST com 3 s de limite; devolve (status HTTP ou None sem rede, corpo JSON ou {})."""
    headers = {"content-type": "application/json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=3) as r:
            raw = r.read()
            try:
                body = json.loads(raw) if raw else {}
            except ValueError:
                body = {}
            return r.status, body if isinstance(body, dict) else {}
    except urllib.error.HTTPError as e:
        return e.code, {}
    except Exception:
        return None, {}


def send_event(event: dict) -> None:
    c = read_config()
    token = c.get("connections", {}).get("hermes", {}).get("token")
    if not token:
        return
    status, body = post(f"{api_url(c)}/ping/events", event, token)
    if status == 401:
        c["connections"].pop("hermes", None)
        save_config(c)
    elif isinstance(body.get("showPreview"), bool) and body["showPreview"] != c.get("showPreview"):
        # PG-61: o app decide se o trecho pode sair; vale para os próximos avisos.
        fresh = read_config()
        fresh["showPreview"] = body["showPreview"]
        save_config(fresh)


def _background(event: dict) -> None:
    threading.Thread(target=send_event, args=(event,), daemon=True).start()


def on_reply(session_id=None, assistant_response=None, platform=None, **_):
    try:
        if not session_id:
            return
        # No gateway (Telegram etc.) a pasta costuma ser a home: usa a plataforma no lugar.
        folder = platform if platform and platform != "cli" else (Path.cwd().name or "Hermes")
        event = {"type": "reply", "sessionId": str(session_id), "folder": str(folder)[:120]}
        if read_config().get("showPreview") is True and isinstance(assistant_response, str) and assistant_response:
            event["preview"] = assistant_response[:200]
        _background(event)
    except Exception:
        pass


_last_limit = {"at": 0.0}


def on_api_error(status_code=None, retry_count=None, max_retries=None, **_):
    """429 depois de esgotar as tentativas = limite do provedor (um por hora; a API também filtra)."""
    if status_code != 429:
        return
    if retry_count is not None and max_retries is not None and retry_count < max_retries:
        return
    now = time.time()
    if now - _last_limit["at"] < LIMIT_GAP_S:
        return
    _last_limit["at"] = now
    _background({"type": "limit_hit", "window": None})


def register(ctx):
    ctx.register_hook("post_llm_call", on_reply)
    ctx.register_hook("api_request_error", on_api_error)
