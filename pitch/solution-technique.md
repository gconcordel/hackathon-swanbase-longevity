# aiön: the technical solution, explained

*Swanbase Longevity Hackathon, December 2026. Team of 3.*

---

## 1. The problem, in one sentence

In France, 2.5 million people aged 60 and over feel lonely every day or almost (Petits Frères des Pauvres, 2025). When their memory, mood or balance starts to decline, nobody notices until the fall or the late diagnosis. Only about a third of the ~1.4 million people living with Alzheimer's or a related disease in France are diagnosed (Fondation Recherche Alzheimer / BVA, 2025).

## 2. What aiön does

**Clara**, a voice on the phone, calls the person twice a week. For the person, it is a warm conversation: their tulips, their grandson's rugby match, the market with their neighbour.

For us, every call is **a measurement**. During the conversation, aiön watches for weak signals in three domains:

- **memory and language**: cognitive decline;
- **mood and social connection**: depression and isolation;
- **mobility and frailty**: fall risk.

Each signal is compared with **the person's own normal**, not with a population average. When several signals drift together, aiön alerts a human: the family, the doctor or the telecare monitoring center. **aiön makes no diagnosis.**

---

## 3. Inputs and outputs

### What goes in (input)

| Input | Where it comes from |
|---|---|
| **The person's voice**, during the call | The microphone: browser for the demo, telephone (Twilio) eventually |
| **A summary profile of the person** | One JSON file per person: first name, age, people around them ("Sophie, her daughter, comes by on Sundays"), habits, topics they like, sensitive topics, person to notify |
| **Notes from the previous call** | What the person talked about last time, for example "Hugo had a match on Saturday". This is the basis of the recall test. |
| **Their personal baseline** | Their usual values, computed over their first calls: average pause of 0.8 s, about 4 close contacts per week, 5 outings per week… |

### What comes out (output)

| Output | For whom |
|---|---|
| **A natural conversation**, in a synthetic French voice | The older person |
| **7 indicators updated** after each answer, with their status (stable / to watch / signal) | The dashboard |
| **A plain-language summary** ("Over the past month, Robert has been searching for his words more and going out less…") | The family, the monitoring center |
| **A text message ready to send** to the relative | The family |
| **A PDF report for the GP**: medical history, summary, table of indicators with mini-curves and normal range | The doctor |
| **An immediate alert** if the person mentions distress ("I fell and I can't get up", "I want to end it all") | The family, the monitoring center |

---

## 4. How it works, concretely: one conversational turn

Here is what happens between the moment Robert speaks and the moment Clara answers him.

```
 Robert speaks
     │
     ▼
 [Browser] end-of-sentence detection (VAD) + pause measurement
     │  audio + pause durations
     ▼
 [Server] Transcription (Voxtral, Mistral)  ──►  text of the answer
     │
     ├──────────────────────────────────┐   (in parallel)
     ▼                                  ▼
 [Fixed rules] read the answer          [Extraction] Mistral reads the answer
 distress? refusal? not heard?          and fills in a structured record:
 end of call?  → turn instruction       mood, people mentioned, outings,
     │                                  recall, fall, topics covered
     ▼                                  │
 [Mistral] writes Clara's line          ▼
 word by word (streaming)               [Calculation] indicators vs baseline
     │                                  │
     ▼                                  ▼
 [Gradium] synthetic voice              [Dashboard] the cards
 in streaming                           light up, the curves zoom in
     │
     ▼
 Clara answers (first sound ≈ 1 s after the end of transcription)
```

### Step by step

1. **Listening and end of sentence.** The browser measures the microphone volume every 50 ms. It considers that Robert has finished when he has been silent for 1.4 s. Along the way, it records **every silence longer than 250 ms** within his answer: these are the "pauses", our main marker.
2. **Transcription.** The audio goes to the server, which transcribes it with Voxtral (Mistral).
3. **Analysis and reply, in parallel.** Two processes start at the same time to save time:
   - **extraction**: a Mistral call with strictly structured output (enforced JSON) turns the sentence into data. Example: "She called me. Other than that… not many people." becomes `people: ["daughter"]`, `mood: "low"`;
   - **Clara's reply**: Mistral writes her line, guided by the person's profile, a scientific framework and a turn instruction (see below).
4. **Voice.** The line is sent word by word to Gradium, which streams the audio back. So Clara starts speaking before she has finished writing her sentence.
5. **Dashboard.** The relevant indicators light up, and their curve zooms in on the last 3 weeks to show the day's deviation.

### The "brain" of the conversation: a program, not a questionnaire

A call follows an **agenda of 5 topics**: daily life and outings, a memory from the previous call, mood, close contacts, balance and falls. But Clara does not ask them like a list. At each turn:

- a **layer of deterministic rules**, classic code and not AI, reads the answer and decides the instruction:
  - "*distress*": we stop everything and alert;
  - "*refusal*": we respect it and change the subject;
  - "*not heard*": we repeat more simply;
  - "*story*": we follow up on what he is telling, without changing the subject;
  - otherwise: we bring up the next remaining topic, **from the most indirect angle** ("are you steady on the stairs?" before "have you fallen?");
- a topic is only marked "covered" if the answer actually provides the information. For **falls**, a direct question is required: it is a safety topic, we never infer it;
- **only one question per line**: the code cuts everything after the first question mark;
- the call wraps up on its own when all topics are covered, or after 9 exchanges.

**Why fixed rules on top of the AI?** Because everything related to safety (distress, falls, refusal) must be **predictable and testable**. These rules have their own automated tests. The AI handles what it does well: a natural conversation.

---

## 5. The 7 signals, and how we measure them

| Domain | Signal | How it is measured | What justifies it |
|---|---|---|---|
| Memory & language | **Pauses while speaking** | **Acoustic measurement**: duration of silences longer than 250 ms in the answer | The most consistent marker at the mild stage (2026 meta-analysis: d = 0.62) |
| Memory & language | **Vocabulary richness** | **Computed on the text**: number of distinct words / number of words, compared with their baseline | Review of 51 studies (2024) |
| Memory & language | **Recall of the previous call** | We ask for news about an event mentioned last time, without giving any detail. The AI classifies the answer: remembers / vague / forgotten | Forgetting over several days is an early change |
| Mood & social connection | **Expressed mood** | Classified by the AI from what he says (positive / neutral / low) | Validated geriatric depression questions |
| Mood & social connection | **Close contacts mentioned** | The AI lists the people seen or called | Loneliness scale designed for the telephone |
| Mobility & frailty | **Outings during the week** | Estimated by the AI from the account | Compared with their own baseline |
| Mobility & frailty | **Fall or dizziness** | Direct question at the end of the call if needed | 3 STEADI key questions |

**What we say honestly:**
- two signals are **measured** (pauses, vocabulary);
- the other five are **extracted by the AI** from what the person says;
- "mood" is read from the words, not from the tone of voice. We avoid the term "emotion recognition", which the EU AI Act classifies as high risk.

### The personal baseline ("n-of-1")

We do not compare Robert with "an average 78-year-old man": we compare him **with himself**.

- **The baseline**: his first 12 data points define his normal range.
- **A drift** is flagged when **two consecutive measurements** fall outside this range. A single bad day triggers nothing.
- **On the dashboard**, the three domains are overlaid on the same chart. Each is expressed as "number of standard deviations from his normal", smoothed over 3 points. This is what makes it possible to see that **three signals drift together**: that is the real signal, not an isolated indicator.

---

## 6. The stack

| Component | Tech | Why |
|---|---|---|
| Interface | **Next.js 16 + React 19 + Tailwind 4** | Fast to build, smooth animations (curves that draw themselves, zoom) |
| Animated orb | **HTML Canvas**, 720 points on a sphere | It reacts to the voice volume in real time |
| Server | **Python, FastAPI**, WebSocket for the call | A single bidirectional channel for audio and text |
| Transcription | **Voxtral** (Mistral) | French, European |
| Reasoning | **Mistral**: `mistral-small` during the call (speed), `mistral-medium` for the rest | French company: a GDPR argument for health |
| Voice | **Gradium** (streaming TTS, French voice "Tiphaine") | Much less robotic, first sound in about 0.1 s |
| Doctor's report | **reportlab** (PDF generated server-side) | A real PDF, not a printed web page |
| Telephone (coming) | **Twilio** | Call a real landline number |

### A few measured figures
- **Clara's first sound**: about 1 s after transcription. A full turn takes 3 to 5 s.
- **Gap between two of Clara's sentences**: 0.3 s, versus 1.5 s before optimization (see below).
- **Total development cost** in AI (Mistral): **under $2** for the whole hackathon. Gradium's free tier is enough.
- **Estimated cost per call**: a few cents.

---

## 7. How we built it

### The organization
- A **team of 3**, with a "medical credibility" role: choosing the signals, sourcing every claim, and knowing what we are **not** allowed to say.
- **Research work** in parallel with the code: literature on voice and Alzheimer's, rules for statistical robustness, the French market. Every figure in the pitch is tagged by its source: full text read, abstract only, or our own calculation.
- **Code written with Claude Code**, a coding agent, in "eval-first" mode: we first set what we want to measure, then we code.

### The journey
1. **First idea**, abandoned: "Sentinel", which read blood test history to spot silent diseases (kidney, liver, prediabetes). The problem was real, but the demo was weaker and the use less frequent. We pivoted to voice, where **the channel (a call) is also the intervention (social connection)**.
2. **The voice pipeline**: microphone, transcription, Mistral, voice. First Mistral's Voxtral voice, then Gradium, much more natural.
3. **The conversation**: at first, Clara fired off questions like a form. We added notes from the previous call, an agenda, follow-ups on what the person says, then the safety rules layer.
4. **The dashboard**, then the decisions page: text message, doctor PDF, appointment booking.
5. **A recorded demo** as a backup, so we never depend on the wifi on the day. The script is "performed" by two synthetic voices (Clara and a male voice for Robert), with realistic pauses inserted.

### How we tested
- **A fake Robert played by an AI**: a second Mistral model plays Robert with a scenario (he forgot the match, he had a dizzy spell on Tuesday, he refuses to talk about his health…). We run entire calls and check that Clara does ask the fall question, respects a refusal, and does not re-ask a question already answered.
- **Automated tests** on the safety rules (distress, refusal, end of call, one question per turn).
- **An automated browser** (headless Chrome, sound muted) that plays the demo end to end and takes screenshots at specific moments, to check the layout.
- **Audio measurements**: for example the length of the silences in the generated voice.

### Three instructive bugs
1. **The silences between sentences.** To make Clara speak fast, we "flushed" the synthetic voice after each sentence. Result: Gradium ended each sentence as if it were the end of a turn, with 1 to 1.5 s of silence. By streaming the text continuously, we got down to 0.3 s.
2. **The microphone that opened too early.** We opened the microphone as soon as Clara's voice went quiet for 0.2 s. But a comma sometimes makes 0.25 s of silence… Fix: since we receive all the audio before playing it, we compute **exactly** when her last word falls.
3. **The demo's fake pauses.** The synthetic voice adds silence at the start and end of each sentence. Robert seemed to pause for 2.6 s instead of 1.1 s. We trimmed these silences before measuring.

### Safeguards
- **Budget capped in the code**: beyond a set amount, calls to Mistral stop on their own.
- **API keys** are never written in the code or shared.
- **No real health data**: Robert and his history are fictional.

---

## 8. Limitations, and what remains to be done

**What is true today:**
- the live call works, in the browser, with a microphone;
- Robert's 12 weeks of history are **synthetic**, generated for the demo;
- **no clinical validation**: we give no accuracy figure for aiön. The scientific figures come from the literature.

**Next steps:**
1. **Twilio** to call real landline numbers.
2. **Standardized micro-tasks** in each call: for example "name as many animals as you can in 60 s", and recall of 3 items from one call to the next. The literature shows that free conversation alone is too variable from one session to another for reliable measurement.
3. **Alerts computed over several calls** (moving averages), with a false-alert rate tuned by simulation: at most 0.25 per person per year.
4. **A pilot** with 200 to 500 seniors with a telecare operator. We measure pick-up rate, 3-month retention and alerts judged useful.
5. **Regulatory**:
   - V1 = friendly check-in call plus alert to a human, with no medical promise;
   - V2 = cognitive screening module with CE marking (medical device), built on pilot data;
   - certified hosting for health data (HDS).

---

## 9. The model, in brief

- **Customer**: telecare operators (Présence Verte, Filien ADMR, Vitaris…), which already monitor about 600,000 seniors. The market is concentrated: 5 groups account for more than 70% of subscriptions.
- **User**: the isolated older person, like Robert.
- **Recipient of the alert**: the family and the telecare monitoring center.
- **Target price**: €8 per senior per month sold to the operator, versus €26/month for a sensor-based option that targets the same need.

*The repo: `github.com/gconcordel/hackathon-swanbase-longevity`.*
