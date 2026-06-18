"""Provider-agnostic LLM client.

Selection order:
  1. ANTHROPIC_API_KEY set      -> real Anthropic client (unchanged behaviour)
  2. GROQ_API_KEY set            -> GroqClient: Anthropic-compatible shim over Groq's
                                    OpenAI-style API (fast, generous free tier)
  3. GEMINI_API_KEY set          -> GeminiClient: an Anthropic-compatible shim over
                                    the Gemini REST API (generativelanguage.googleapis.com)
  4. none                        -> None (agents use their rule-based fallbacks)

The shim implements exactly the surface this codebase uses:
  client.messages.create(model=..., max_tokens=..., messages=[...], system=...)
      -> resp.content[0].text, resp.usage.input_tokens / .output_tokens
  client.messages.stream(...) as ctx manager
      -> .text_stream iterable, .get_final_message()

Placeholder values (e.g. "your_api_key_here") are treated as unset so a template
.env can never trigger slow 401-retry runs.
"""
import os
import re
import json
import time
import logging
from contextlib import contextmanager
from types import SimpleNamespace

import httpx
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

GEMINI_BASE     = "https://generativelanguage.googleapis.com/v1beta/models"
DEFAULT_MODEL   = os.getenv("GEMINI_MODEL", "gemini-2.5-flash-lite")
FALLBACK_MODEL  = "gemini-2.5-flash-lite"   # separate free-tier quota bucket
RETRY_STATUSES  = {429, 500, 503}

GROQ_BASE       = os.getenv("GROQ_BASE_URL", "https://api.groq.com/openai/v1")
GROQ_MODEL      = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

# Pace calls so full pipeline runs stay under free-tier per-minute limits.
# Gemini free tier ~15 req/min -> 4s; Groq free tier ~30 req/min -> 2s.
# Set to 0 for paid keys.
GEMINI_MIN_INTERVAL = float(os.getenv("GEMINI_MIN_INTERVAL", "4.0"))
GROQ_MIN_INTERVAL   = float(os.getenv("GROQ_MIN_INTERVAL", "2.0"))
_last_call_at: dict[str, float] = {}


def _throttle(provider: str, interval: float):
    wait = _last_call_at.get(provider, 0.0) + interval - time.time()
    if wait > 0:
        time.sleep(wait)
    _last_call_at[provider] = time.time()


def _real_key(name: str) -> str:
    v = os.getenv(name, "").strip()
    if not v or "your_api_key" in v.lower() or len(v) < 20:
        return ""
    return v


class _Response:
    """Anthropic-message-shaped response."""
    def __init__(self, text: str, in_tok: int = 0, out_tok: int = 0):
        self.content = [SimpleNamespace(text=text)]
        self.usage   = SimpleNamespace(input_tokens=in_tok, output_tokens=out_tok)


class _FakeStream:
    """Single-chunk stream shim for the /chat SSE endpoint."""
    def __init__(self, response: _Response):
        self._response  = response
        self.text_stream = iter([response.content[0].text])

    def get_final_message(self):
        return self._response


class _GeminiMessages:
    def __init__(self, api_key: str, model: str):
        self._key   = api_key
        self._model = model

    def _call(self, model, payload):
        _throttle("gemini", GEMINI_MIN_INTERVAL)
        url = f"{GEMINI_BASE}/{model}:generateContent?key={self._key}"
        return httpx.post(url, json=payload, timeout=90.0)

    def create(self, model=None, max_tokens=1024, messages=None, system=None, **_ignored):
        # `model` from callers names a Claude model — the shim substitutes Gemini.
        contents = []
        wants_json = False
        for m in (messages or []):
            role = "model" if m.get("role") == "assistant" else "user"
            text = str(m.get("content", ""))
            if role == "user" and "JSON" in text:
                wants_json = True
            contents.append({"role": role, "parts": [{"text": text}]})
        # Agents parse the reply as JSON ("Return ONLY valid JSON ...") — Gemini can
        # guarantee syntactic validity natively, and headroom on tokens avoids
        # mid-object truncation (Claude budgets are tighter than Gemini needs).
        gen_config = {"maxOutputTokens": max(int(max_tokens) * 2, 256)}
        if wants_json and not system:   # chat (system-prompted) stays plain text
            gen_config["responseMimeType"] = "application/json"
        payload = {"contents": contents, "generationConfig": gen_config}
        if system:
            payload["systemInstruction"] = {"parts": [{"text": system}]}

        attempts = [self._model] + ([FALLBACK_MODEL] if self._model != FALLBACK_MODEL else [])
        last_err = None
        for i, mdl in enumerate(attempts):
            resp = self._call(mdl, payload)
            if resp.status_code in RETRY_STATUSES and i < len(attempts) - 1:
                logger.warning("[llm] Gemini %s -> HTTP %s, falling back to %s",
                               mdl, resp.status_code, attempts[i + 1])
                time.sleep(2.0)
                continue
            if resp.status_code == 429 and i == len(attempts) - 1:
                # one patient retry on the final model before giving up —
                # free-tier windows are per-minute, so wait most of one out
                time.sleep(30.0)
                resp = self._call(mdl, payload)
            if resp.status_code != 200:
                last_err = f"Gemini HTTP {resp.status_code}: {resp.text[:300]}"
                break
            data  = resp.json()
            cand  = (data.get("candidates") or [{}])[0]
            parts = (cand.get("content") or {}).get("parts") or []
            text  = "".join(p.get("text", "") for p in parts)
            usage = data.get("usageMetadata") or {}
            return _Response(text,
                             usage.get("promptTokenCount", 0),
                             usage.get("candidatesTokenCount", 0))
        raise RuntimeError(last_err or "Gemini call failed")

    @contextmanager
    def stream(self, model=None, max_tokens=1024, messages=None, system=None, **_ignored):
        yield _FakeStream(self.create(model=model, max_tokens=max_tokens,
                                      messages=messages, system=system))


class GeminiClient:
    """Drop-in stand-in for anthropic.Anthropic limited to .messages.create/.stream."""
    def __init__(self, api_key: str, model: str = None):
        self.messages = _GeminiMessages(api_key, model or DEFAULT_MODEL)


class _GroqMessages:
    """Same Anthropic-shaped surface over Groq's OpenAI-compatible chat API."""
    def __init__(self, api_key: str, model: str):
        self._key   = api_key
        self._model = model

    def create(self, model=None, max_tokens=1024, messages=None, system=None, **_ignored):
        msgs = ([{"role": "system", "content": system}] if system else [])
        for m in (messages or []):
            role = m.get("role", "user")
            msgs.append({"role": role if role in ("user", "assistant", "system") else "user",
                         "content": str(m.get("content", ""))})
        payload = {
            "model": self._model,
            "messages": msgs,
            # Groq's rate limiter RESERVES max_tokens against the tokens/min
            # budget — don't pad it (unlike Gemini, which needed headroom).
            "max_tokens": max(int(max_tokens), 512),
        }
        last_err = None
        for attempt in range(2):
            _throttle("groq", GROQ_MIN_INTERVAL)
            resp = httpx.post(f"{GROQ_BASE}/chat/completions",
                              headers={"Authorization": f"Bearer {self._key}"},
                              json=payload, timeout=90.0)
            if resp.status_code in RETRY_STATUSES and attempt == 0:
                logger.warning("[llm] Groq HTTP %s — retrying once", resp.status_code)
                time.sleep(10.0)
                continue
            if resp.status_code != 200:
                last_err = f"Groq HTTP {resp.status_code}: {resp.text[:300]}"
                break
            data  = resp.json()
            text  = (data.get("choices") or [{}])[0].get("message", {}).get("content", "") or ""
            usage = data.get("usage") or {}
            return _Response(text, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0))
        raise RuntimeError(last_err or "Groq call failed")

    @contextmanager
    def stream(self, model=None, max_tokens=1024, messages=None, system=None, **_ignored):
        yield _FakeStream(self.create(model=model, max_tokens=max_tokens,
                                      messages=messages, system=system))


class GroqClient:
    def __init__(self, api_key: str, model: str = None):
        self.messages = _GroqMessages(api_key, model or GROQ_MODEL)


def get_llm_client():
    anthropic_key = _real_key("ANTHROPIC_API_KEY")
    if anthropic_key:
        from anthropic import Anthropic
        return Anthropic(api_key=anthropic_key)
    groq_key = _real_key("GROQ_API_KEY")
    if groq_key:
        return GroqClient(groq_key)
    gemini_key = _real_key("GEMINI_API_KEY")
    if gemini_key:
        return GeminiClient(gemini_key)
    return None


def llm_provider_name() -> str:
    if _real_key("ANTHROPIC_API_KEY"):
        return "anthropic"
    if _real_key("GROQ_API_KEY"):
        return "groq"
    if _real_key("GEMINI_API_KEY"):
        return "gemini"
    return "rule-based"


def extract_json(text: str):
    """Robustly pull the first complete JSON object/array out of an LLM reply.

    Open models (e.g. Groq's llama) often wrap JSON in ``` fences, emit a trailing
    second object ("Extra data"), or put literal newlines inside strings ("Invalid
    control character"). A greedy regex + strict json.loads fails on all three and
    silently drops the persona to rule-based filler. This scans for the first
    balanced {...} or [...] and parses it with strict=False so more real LLM
    responses survive instead of falling back.
    """
    if not text:
        return None
    t = text.strip()
    t = re.sub(r"^```(?:json)?", "", t).strip()
    t = re.sub(r"```$", "", t).strip()
    start = next((i for i, ch in enumerate(t) if ch in "{["), None)
    if start is None:
        return None
    opener = t[start]
    closer = "}" if opener == "{" else "]"
    depth = 0
    in_str = False
    esc = False
    for j in range(start, len(t)):
        c = t[j]
        if esc:
            esc = False
            continue
        if c == "\\":
            esc = True
            continue
        if c == '"':
            in_str = not in_str
            continue
        if in_str:
            continue
        if c == opener:
            depth += 1
        elif c == closer:
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(t[start:j + 1], strict=False)
                except Exception:
                    return None
    return None
