"""Saathi prototype server: static files plus an optional Claude proxy.

Starts and serves the full app with no API key. If ANTHROPIC_API_KEY is set,
/api/llm adds LLM intent routing, message explanation and general answers.
"""
import json
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "3000"))
KEY_SET = bool(os.environ.get("ANTHROPIC_API_KEY", "").strip())
PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")

INTENTS = [
    "READ_MESSAGES", "EXPLAIN_MESSAGE", "MAKE_CALL", "CREATE_REMINDER",
    "LIST_REMINDERS", "CANCEL_REMINDER", "GENERAL_QUESTION",
]

ROUTE_SYSTEM = """You are the intent router for Saathi, a Telugu voice assistant for elderly users.
The user speaks Telugu, English, or a mix of both, sometimes in Roman letters.
Reply with ONLY a JSON object, no other text:
{"intent": one of %s,
 "contact": the person to call as the user said it, or null,
 "at": reminder time as local "YYYY-MM-DDTHH:MM", or null if no time was given,
 "task": what to remind about, in Telugu script, or null,
 "reply": null unless intent is GENERAL_QUESTION}
For GENERAL_QUESTION, put a short answer (at most two sentences) in simple spoken Telugu,
in Telugu script, in "reply". You cannot see the user's phone: never invent messages,
contacts or reminders. Current local time: %s."""

EXPLAIN_SYSTEM = """Explain the message below to an elderly Telugu speaker in one to three short
sentences of simple conversational Telugu, written in Telugu script. Keep every date, name and
amount exactly as given. Do not add anything that is not in the message. Reply with only the
explanation."""


def ask_claude(system, user):
    """Returns (text, None) or (None, reason). Never raises for API failures."""
    import anthropic  # imported here so the app runs without the package when no key is set

    client = anthropic.Anthropic(timeout=30.0)
    try:
        resp = client.beta.messages.create(
            model="claude-opus-5-5",
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            system=system,
            messages=[{"role": "user", "content": user}],
        )
    except anthropic.RateLimitError:
        return None, "rate limited"
    except anthropic.APIStatusError as e:
        return None, f"API error {e.status_code}"
    except anthropic.APIConnectionError:
        return None, "network error"
    if resp.stop_reason == "refusal":
        return None, "declined"
    return "".join(b.text for b in resp.content if b.type == "text").strip(), None


def parse_route(raw):
    """Validate the model's JSON before the browser acts on it. Raises ValueError if bad."""
    raw = raw.strip().removeprefix("```json").removeprefix("```").removesuffix("```")
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get("intent") not in INTENTS:
        raise ValueError("bad intent")
    out = {"intent": data["intent"]}
    for key in ("contact", "at", "task", "reply"):
        value = data.get(key)
        out[key] = value[:500] if isinstance(value, str) else None
    return out


class Handler(SimpleHTTPRequestHandler):
    def send_json(self, status, body):
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/api/status":
            return self.send_json(200, {"llm": KEY_SET})
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/llm":
            return self.send_json(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = -1
        if not 0 < length <= 10_000:
            return self.send_json(413, {"error": "bad request size"})
        try:
            body = json.loads(self.rfile.read(length))
            task, text = body["task"], body["text"]
            now = body.get("now", "")
        except (ValueError, KeyError, TypeError):
            return self.send_json(400, {"error": "bad request"})
        if task not in ("route", "explain") or not isinstance(text, str) or not 0 < len(text) <= 1000:
            return self.send_json(400, {"error": "bad request"})
        if not KEY_SET:
            return self.send_json(503, {"error": "key not set"})

        if task == "explain":
            answer, err = ask_claude(EXPLAIN_SYSTEM, text)
            if err:
                return self.send_json(502, {"error": err})
            return self.send_json(200, {"text": answer[:1000]})

        if not isinstance(now, str) or not re.fullmatch(r"[\d\-T:]{16,19}", now):
            return self.send_json(400, {"error": "bad request"})
        answer, err = ask_claude(ROUTE_SYSTEM % (json.dumps(INTENTS), now), text)
        if err:
            return self.send_json(502, {"error": err})
        try:
            return self.send_json(200, parse_route(answer))
        except ValueError:  # json.JSONDecodeError is a ValueError
            return self.send_json(502, {"error": "invalid model output"})


if __name__ == "__main__":
    print(f"Saathi on http://localhost:{PORT}  (LLM key {'set' if KEY_SET else 'not set'})", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), partial(Handler, directory=PUBLIC)).serve_forever()
