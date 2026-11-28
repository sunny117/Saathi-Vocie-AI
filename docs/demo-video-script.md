# Saathi demo video — shot list (target 2:45, limit 3:00)

## Before recording

- Run `docker compose up --build` and open http://localhost:3000. The mic only works on `localhost` or HTTPS.
- Try Microsoft Edge first: it usually has Telugu voices built in. Check the note at the bottom of the page.
  If it says "No Telugu voice found", switch browser or install a Telugu voice, otherwise the video will be silent.
- Delete old reminders in the "నా రిమైండర్లు" list so the demo starts clean.
- Record the screen with system audio and your microphone. Quiet room.
- Speak the commands yourself in Telugu. Do not use the sample chips except where noted: the video should show voice working.
- Do one full rehearsal. If a phrase is misheard twice, pick wording the recogniser handles and use that.

## Shots

| Time | On screen | You say (voiceover or to Saathi) |
|---|---|---|
| 0:00–0:15 | Title slide or the app's home screen | "My grandmother has a smartphone, but she can't read her bank messages or set a reminder without calling one of us. Saathi lets her do it by talking, in Telugu." |
| 0:15–0:25 | App home screen. Point at the one big mic button, the large text, the simulated-data label. | "One button. No menus. This prototype runs in the browser; messages, contacts and calls are sample data, and the voice and reminders are real." |
| 0:25–0:55 | Tap mic. Saathi greets. | To Saathi: **"Naaku WhatsApp messages chaduvu"** → Saathi counts messages and asks. **"Avunu"** → it reads the first. **"Tarvata"** → it reads the English bank SMS. |
| 0:55–1:15 | Bank SMS on screen | To Saathi: **"Artham cheppu"** → Saathi explains the SMS in Telugu. Voiceover: "Amounts and dates are kept exact." |
| 1:15–1:45 | Call flow | To Saathi: **"Ravi ki call cheyyi"** → two Ravis, Saathi asks which. **"Doctor"** → asks to confirm. **"Vaddu"** → cancelled. Then **"Amma ki call cheyyi"** → **"Avunu"** → simulated call screen. Voiceover: "It never calls without a yes, and it asks instead of guessing." End the call. |
| 1:45–2:15 | Reminder flow | To Saathi: **"Oka nimisham lo tablet gurthu cheyyi"** (or "1 minute lo…") → Saathi repeats the time → **"Avunu"**. Then **"Repu morning 8 ki walking gurthu cheyyi"** → **"Avunu"**. Show the reminders list. |
| 2:15–2:30 | Wait for the one-minute reminder to speak. While waiting, show text size A+ and the speech speed slider. | Voiceover: "Text size and speech speed are adjustable." Let the reminder be heard. |
| 2:30–2:45 | README or deck slide 6 | "Core requests run on our own matcher with no paid service. An AI model is optional. At the finale we build the Android app with real notifications, contacts and calls. Saathi: your phone, your language, your independence." |

## If something goes wrong on camera

- Misheard command: leave it in if Saathi asks you to repeat. That is the error-recovery feature working.
- No sound from Saathi: stop and fix the Telugu voice before recording again.
- Running long: cut the second reminder (tomorrow 8 am) first, then the "Vaddu" cancel step.

## Upload

YouTube, public or unlisted, 3 minutes or less. Put the link in the deck's title slide and the README.
