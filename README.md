# aiön: a phone call that notices when something changes

**Swanbase Longevity Hackathon, December 2026.** Built in a weekend by a team of 3.

**[Try the demo](https://gconcordel.github.io/hackathon-swanbase-longevity/)** (pre-recorded call, plays in the browser, nothing to install, EN / FR switch in the top bar) · **[Watch the 1-minute video](docs/demo.mp4)** ([full walkthrough in French](docs/demo-fr.mp4))

![aiön demo](docs/demo.gif)

## The problem

In France, 2.5 million people aged 60+ feel lonely every day or almost ([Petits Frères des Pauvres, 2025](https://www.petitsfreresdespauvres.fr/wp-content/uploads/2025/09/SYNTHESE-BAROMETRE-10_BD.pdf)). When their memory, mood or balance starts to slip, nobody notices until the fall or the late diagnosis. Only about a third of the ~1.4 million people living with Alzheimer's or a related disease are diagnosed ([Fondation Recherche Alzheimer / BVA, 2025](https://alzheimer-recherche.org/wp-content/uploads/2025/10/Etude-Diagnostic-et-Aidants-Maladie-dAlzheimer-apparentees-2025-V2.pdf)).

## What aiön does

**Clara**, a voice agent, calls the person twice a week. For Robert, 78, it is a warm chat about his tulips, his grandson's rugby match, the market with his neighbour.

For us, every call is **a measurement**. While they talk, aiön tracks 7 weak signals across 3 domains and compares each one to **Robert's own baseline**, not to a population average:

| Domain | Signal | How it is measured |
|---|---|---|
| Memory & language | Pauses while speaking | **Acoustic**: silences > 250 ms inside an answer, measured in the browser on the raw mic signal |
| | Vocabulary richness | **Computed**: type-token ratio vs. his baseline |
| | Recall of the previous call | Clara asks about something he told her last time, without giving details; the LLM labels the answer remembered / vague / forgotten |
| Mood & social ties | Expressed mood | LLM-extracted from what he says (words, not voice tone: emotion recognition is high-risk under the EU AI Act) |
| | People mentioned | LLM-extracted list of people seen or called this week |
| Mobility & frailty | Outings this week | LLM-extracted from the story |
| | Falls or dizziness | Always asked directly before the call ends |

When several signals drift **together**, aiön alerts a human: the family, the GP, or the remote-care call centre. **aiön makes no diagnosis.**

After the call: a plain-language summary, a ready-to-send text message to his daughter, a **PDF report for the GP** (with sparklines and the personal normal range), and a one-click appointment booking.

## How one turn of conversation works

```
 Robert speaks
     │
     ▼
 [Browser]  end-of-speech detection (VAD) + pause measurement
     │
     ▼
 [Server]   transcription (Voxtral)
     │
     ├────────────────────────────────┐   in parallel
     ▼                                ▼
 [Deterministic rules]              [Extraction] Mistral, strict JSON schema:
 distress? refusal? not heard?      mood, people, outings, recall, falls,
 end of call? → instruction         topics covered
     │                                │
     ▼                                ▼
 [Mistral]  Clara's reply,          [Scoring] metrics vs. personal baseline
 streamed token by token              │
     │                                ▼
     ▼                              [Dashboard] cards light up,
 [Gradium]  streaming TTS            sparklines zoom on the last 3 weeks
     │
     ▼
 Clara answers
```

**Why a rule layer on top of the LLM?** Everything safety-related (distress, falls, refusal, one question per turn, end of call) has to be predictable and testable, so it is plain Python with its own unit tests (`backend/call/rules.py`). The LLM does what it is good at: natural conversation.

**Personal baseline (n-of-1).** The first 12 data points define Robert's normal range. A drift is flagged only after two consecutive points outside it, so one bad day triggers nothing.

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16, React 19, Tailwind 4, canvas orb (720 points reacting to voice level) |
| Backend | Python, FastAPI, one WebSocket per call |
| Speech-to-text | Voxtral Mini Transcribe (`voxtral-mini-transcribe-3`) |
| LLM | `mistral-small` for the conversation (streamed) and the signal extraction (strict JSON schema); the post-call summary is templated |
| Text-to-speech | Gradium, streaming voices (Tiphaine in French, Laurel in English) |
| GP report | reportlab, server-side PDF |
| Demo video | Remotion (`video/`), edited from a screen capture of the app |
| Built with | Claude Code and Codex |

**Latency work:** streaming text into the TTS instead of flushing after each sentence removed the long silences between Clara's sentences. Total Mistral spend for the whole hackathon stayed under $2, with a hard spending cap in code (`backend/budget.py`).

## Run it locally (live call with your mic)

The whole app runs in **English or French**: pick the language with the EN / FR switch, and Clara's live call (prompts, transcription, safety rules, voice, GP report) follows it.

```bash
cp .env.example .env        # MISTRAL_API_KEY, GRADIUM_API_KEY
uv sync
uv run uvicorn backend.api:app --port 8000 --reload --reload-dir backend
cd frontend && npm install && npm run dev    # http://localhost:3000
```

Tests: `uv run --with pytest python -m pytest backend` (safety rules in both languages + signal maths, 11 tests)

Static build (recorded demo only, as deployed on GitHub Pages):
```bash
cd frontend && NEXT_PUBLIC_STATIC=1 npx next build    # output in frontend/out
```

## Repo map

```
backend/call/      conversation agent, safety rules (EN + FR), person profile (profiles/robert.json, robert.en.json)
backend/voice/     Voxtral + Gradium pipeline, demo audio rendering (`python -m backend.voice.render_demo en`)
backend/report.py  GP PDF report
frontend/app/      call screen, signals dashboard, analytics, post-call actions; all copy in i18n.tsx
pitch/             technical write-up, research & GTM notes, medical review
```

`backend/signals`, `backend/ingest` and `backend/eval` come from our first idea, **Sentinel**, which read years of blood tests to catch silent kidney, liver and glucose drift (Mistral OCR, CKD-EPI 2021, Theil-Sen slopes, CUSUM). We pivoted to voice because the channel (a call) is also the intervention (social contact). The `/bilans` page still runs it.

## Honest limits

- Robert and his 12-week history are **synthetic**. No real health data was used.
- **No clinical validation**: we quote no accuracy figure for aiön; the science comes from published literature (sources in `pitch/sources.md`).
- Next steps: real phone calls (Twilio), standardised micro-tasks inside each call (verbal fluency, 3-item recall), false-alarm rate tuned by simulation, then a 200-500 senior pilot with a remote-care operator.

## Team

Built by a team of 3 at the Swanbase Longevity Hackathon.

## License

MIT, see [LICENSE](LICENSE).
