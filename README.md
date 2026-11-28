# Saathi (సాథీ) — Telugu voice-first assistant for elderly smartphone users

**Your phone. Your language. Your independence.**

Saathi lets an elderly Telugu speaker use everyday phone features by talking: hear messages read aloud,
get English messages explained in Telugu, call family, and set reminders. It understands Telugu,
romanised Telugu and Telugu-English mixes, and always asks before it acts.

This is the round 2 prototype: a web app that demonstrates the full voice flows. The final product is an
Android app.

**Demo video:** https://youtu.be/qgP3Eq5DLU4

**Live demo:** https://sunny117.github.io/Saathi-Vocie-AI/ (static build: voice, messages, calls and reminders work; the optional LLM features are off)

## Run

```
docker compose up --build
```

Open http://localhost:3000 in Chrome or Edge. No keys and no `.env` file are needed.

Without Docker: `python server.py` (Python 3.9+), then open the same address.

## Try

Tap the mic and speak, or use the sample phrases and the text box.

| Say | What happens |
|---|---|
| `Naaku WhatsApp messages chaduvu` | Counts messages, asks, then reads them. Say `tarvata` for the next one. |
| `Bank message explain cheyyi` | Explains the English bank SMS in Telugu, keeping amounts and dates. |
| `Amma ki call cheyyi` | Finds the contact, asks to confirm, then shows a simulated call. |
| `Ravi ki call cheyyi` | Two contacts match, so Saathi asks which one. |
| `2 minutes lo tablet gurthu cheyyi` | Confirms, saves, and speaks the reminder two minutes later. |
| `Repu morning 8 ki tablet teesukovali ani gurthu cheyyi` | Reminder for tomorrow 8 am. |
| `Naa reminders cheppu` / `Reminder cancel cheyyi` | Lists or cancels reminders. |
| `avunu` / `vaddu` / `malli cheppu` | Yes, no or cancel, repeat. |

## What is real and what is simulated

| Part | Status |
|---|---|
| Telugu speech recognition and speech output | Real, using the browser's Web Speech API (`te-IN`) |
| Intent detection | Real: rule-based matcher in `public/intents.js`, with an optional LLM for anything it does not recognise |
| Reminders | Real: stored in the browser, spoken at the set time while the page is open |
| Confirmation, clarification, cancel, low-confidence and silence handling | Real |
| Inbox, contacts, phone calls | Simulated with seeded data, labelled on screen |

## Optional LLM

Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. Saathi then uses Claude for requests the
rule matcher does not recognise and for live message explanations. The model only returns a structured
intent; the server checks it against the fixed intent list before the app acts, and calls still need a
spoken or tapped "yes". Without a key the screen says "AI key not set" and everything else works.

## Known limits

- Voice input needs Chrome or Edge, and `localhost` or HTTPS. Elsewhere, typing and buttons work.
- Many desktops have no Telugu voice installed, so replies may be silent there. Replies are always shown
  as text. Android Chrome has a Telugu voice.

## Files

- `server.py` — static file server and the optional `/api/llm` proxy (Python standard library; `anthropic` only when a key is set)
- `public/intents.js` — intent, time and contact matching. Self-check: `node public/intents.js`
- `public/app.js` — voice loop, conversation state, simulated phone
- `public/index.html`, `public/style.css` — the single screen
