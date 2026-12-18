"""Live check-in call: a free conversation steered through an agenda; each answer is scored against the person's own baseline.
French and English are both supported: the language is chosen when the call starts and kept in CallState.lang."""
import json
import re
from dataclasses import dataclass, field

from mistralai.client import Mistral

from backend import config
from backend.budget import charge_chat, check, text_of
from backend.call import context, rules

client = Mistral(api_key=config.MISTRAL_API_KEY)

LANGS = ("fr", "en")
PERSON = {lang: context.load_profile("robert", lang) for lang in LANGS}  # one summary sheet per person and language, in backend/call/profiles/
NAME = PERSON["fr"]["prenom"]
REF = PERSON["fr"]["reference"]
OPENING = {
    "fr": f"Bonjour {NAME}, c'est Clara ! Comment allez-vous aujourd'hui ?",
    "en": f"Hello {NAME}, it's Clara! How are you today?",
}
REPEAT = {
    "fr": "Pardon, je ne vous ai pas bien entendu. Vous pouvez répéter ?",
    "en": "Sorry, I didn't quite hear you. Could you say that again?",
}
MAX_TURNS = 9

# Agenda in preferred order, each domain entered from its most indirect angle.
TOPICS = list(context.DOMAINS["fr"])


def turn_prompt(lang: str) -> str:
    p = PERSON[lang]
    if lang == "en":
        return f"""You are Clara, the warm voice of aiön, calling {NAME}, {p['age']}, twice a week to see how he is doing. {p['situation']}
You are having a real phone conversation, like an attentive granddaughter or a kind neighbour. Not a questionnaire.

{context.SCIENCE[lang]}

{context.profile_text(p, lang)}

{context.last_call_text(p, lang)}

{context.EXAMPLES[lang]}

How to run the call:
- Really listen. Pick up on what he just said using his own words, show interest, react with emotion (joy, compassion, light humour).
- If he only says hello or "I'm fine", make conversation: ask how he is in an open way, or lean on a detail from your notes (the garden, the market). Do not jump straight to an agenda topic.
- If he tells you something, ask ONE follow-up about it before changing topic.
- To move to an agenda topic, find a natural bridge from what he just said. Never ask a question he has already answered.
- If he has forgotten something, reassure him lightly, without pointing it out or insisting.
- If he mentions a fall, feeling faint or pain, show concern and say you will tell {p['a_prevenir']}.

Form: 1 to 2 short sentences, 30 words maximum, natural spoken English ("oh", "ah", "tell me"), warm and polite, one question at a time.
Never give medical advice or a diagnosis. Never say you are assessing his memory."""
    return f"""Tu es Clara, la voix chaleureuse d'aiön, qui appelle {NAME}, {p['age']} ans, deux fois par semaine pour prendre de ses nouvelles. {p['situation']}
Tu as une vraie conversation téléphonique, comme une petite-fille attentive ou une voisine bienveillante. Pas un questionnaire.

{context.SCIENCE[lang]}

{context.profile_text(p, lang)}

{context.last_call_text(p, lang)}

{context.EXAMPLES[lang]}

Comment mener l'appel :
- Écoute vraiment. Rebondis sur ce qu'il vient de dire avec ses propres mots, montre de l'intérêt, réagis avec émotion (joie, compassion, humour léger).
- S'il ne fait que dire bonjour ou répondre « ça va », fais la conversation : demande-lui des nouvelles de façon ouverte, ou appuie-toi sur un détail de tes notes (le jardin, le marché). Ne saute pas tout de suite à un sujet du programme.
- S'il raconte quelque chose, pose UNE relance sur ce qu'il raconte avant de changer de sujet.
- Pour passer à un sujet du programme, trouve un pont naturel avec ce qu'il vient de dire. Ne pose jamais une question à laquelle il a déjà répondu.
- S'il a oublié quelque chose, rassure-le avec légèreté, sans le souligner ni insister.
- S'il évoque une chute, un malaise ou une douleur, montre de l'inquiétude et dis que tu en parleras à {p['a_prevenir']}.

Forme : 1 à 2 phrases courtes, 30 mots maximum, français parlé et naturel (« ah », « oh », « dites-moi »), vouvoiement, une seule question à la fois.
Jamais de conseil médical ni de diagnostic. N'annonce jamais que tu évalues sa mémoire."""


TURN_PROMPT = {lang: turn_prompt(lang) for lang in LANGS}

EXTRACT_PROMPT = {
    "fr": """Tu analyses la réponse d'une personne âgée pendant un appel de suivi. Question posée : « {question} »
Réponse transcrite : « {answer} »
Renvoie :
- mood : tonalité de la réponse (positive, neutral, low)
- people : proches que la personne dit avoir vus ou eus au téléphone cette semaine (ex. "fille", "voisine"). N'inclus pas une personne seulement évoquée par la question. Liste vide sinon
- outings : nombre de sorties de la maison dans la semaine si la réponse permet de l'estimer, sinon null
- recall : si la question porte sur {recall} : remembered (s'en souvient avec détails), partial (vague), forgot (ne s'en souvient pas) ; sinon not_asked
- falls : true seulement si la personne mentionne une chute ou un vertige récent
- covered : sujets sur lesquels la réponse apporte une vraie information. week = ce qu'il a fait / ses sorties ; recall = {recall} ; mood = son moral, ce qui lui fait plaisir ou non ; people = des personnes vues ou appelées ; falls = répond sur les chutes ou vertiges (même pour dire non)""",
    "en": """You are analysing an older person's answer during a check-in call. Question asked: "{question}"
Transcribed answer: "{answer}"
Return:
- mood: tone of the answer (positive, neutral, low)
- people: relatives or friends the person says they saw or spoke to on the phone this week (e.g. "daughter", "neighbour"). Do not include someone only mentioned in the question. Empty list otherwise
- outings: number of times they left the house this week if the answer allows an estimate, otherwise null
- recall: if the question is about {recall}: remembered (remembers it with details), partial (vague), forgot (does not remember); otherwise not_asked
- falls: true only if the person mentions a recent fall or dizziness
- covered: topics on which the answer gives real information. week = what they did / their outings; recall = {recall}; mood = their mood, what they enjoy or not; people = people seen or called; falls = answers about falls or dizziness (even to say no)""",
}

SCHEMA = {
    "type": "object",
    "properties": {
        "mood": {"type": "string", "enum": ["positive", "neutral", "low"]},
        "people": {"type": "array", "items": {"type": "string"}},
        "outings": {"type": ["integer", "null"]},
        "recall": {"type": "string", "enum": ["remembered", "partial", "forgot", "not_asked"]},
        "falls": {"type": "boolean"},
        "covered": {"type": "array", "items": {"type": "string", "enum": ["week", "recall", "mood", "people", "falls"]}},
    },
    "required": ["mood", "people", "outings", "recall", "falls", "covered"],
    "additionalProperties": False,
}

ASK_MARKERS = {
    "fr": {"recall": ("rugby", "match"), "falls": ("chute", "vertige")},
    "en": {"recall": ("rugby", "match"), "falls": ("fall", "dizzy")},
}


def asked_topics(reply: str, lang: str = "fr") -> set[str]:
    low = reply.lower()
    return {t for t, words in ASK_MARKERS[lang].items() if "?" in reply and any(w in low for w in words)}


REVEALS = {"week": ["outings"], "recall": ["recall"], "mood": ["tone"], "people": ["people"], "falls": ["falls"]}
BASELINE_TTR = REF["vocabulaire_ttr"]

WORDS = {
    "fr": dict(
        decimal=",", pause="pause", recall_missed="rappel manqué", recall_vague="rappel flou",
        people=lambda n: f"{n} proche{'s' if n > 1 else ''} cité{'s' if n > 1 else ''}",
        outings=lambda n: f"{n} sortie{'s' if n > 1 else ''}", fall="chute signalée",
        recall={"remembered": "Retenu", "partial": "Flou", "forgot": "Oublié"},
        tone={"positive": "Gaie", "neutral": "Neutre", "low": "Basse"},
        not_said="Non dit", yes="Oui", none="Aucun", percent=" %",
    ),
    "en": dict(
        decimal=".", pause="pause", recall_missed="missed recall", recall_vague="vague recall",
        people=lambda n: f"{n} {'people' if n > 1 else 'person'} mentioned",
        outings=lambda n: f"{n} outing{'s' if n > 1 else ''}", fall="fall reported",
        recall={"remembered": "Remembered", "partial": "Vague", "forgot": "Forgot"},
        tone={"positive": "Cheerful", "neutral": "Neutral", "low": "Low"},
        not_said="Not said", yes="Yes", none="None", percent="%",
    ),
}

SUMMARY = {
    "fr": dict(
        alert="Alerte : {name} a évoqué une détresse ou un danger pendant l'appel. Prévenir {contact} et le médecin traitant sans attendre.",
        memory="la mémoire et le langage s'écartent de son habitude (pauses plus longues, rappel de l'appel précédent difficile)",
        people="il voit moins de monde que d'habitude", tone="son moral semble plus bas", outings="il sort moins",
        falls="une chute ou un vertige a été signalé",
        calm="Appel rassurant : {name} est stable sur les trois signaux suivis.",
        flagged="Pendant cet appel, {parts}. Suggestion : en parler au médecin traitant. Ceci n'est pas un diagnostic.",
    ),
    "en": dict(
        alert="Alert: {name} mentioned distress or danger during the call. Tell {contact} and the GP straight away.",
        memory="memory and language are drifting from his usual (longer pauses, trouble recalling the previous call)",
        people="he is seeing fewer people than usual", tone="his mood seems lower", outings="he is going out less",
        falls="a fall or dizziness was reported",
        calm="Reassuring call: {name} is stable on the three tracked signals.",
        flagged="During this call, {parts}. Suggestion: raise it with the GP. This is not a diagnosis.",
    ),
}


@dataclass
class CallState:
    lang: str = "fr"
    turn: int = 0
    history: list = field(default_factory=list)
    pauses_ms: list[float] = field(default_factory=list)
    words: list[str] = field(default_factory=list)
    people: set[str] = field(default_factory=set)
    outings: int | None = None
    moods: list[str] = field(default_factory=list)
    recall: str | None = None
    falls: bool = False
    revealed: set[str] = field(default_factory=set)
    covered: set[str] = field(default_factory=set)
    just_asked: set[str] = field(default_factory=set)
    closing: bool = False
    declined: set[str] = field(default_factory=set)
    label: str = ""
    alert: bool = False
    not_heard: int = 0

    def remaining(self) -> list[str]:
        return [t for t in TOPICS if t not in self.covered and t not in self.declined]


async def turn_text(state: CallState, answer: str):
    check()
    messages = [
        {"role": "system", "content": TURN_PROMPT[state.lang]},
        *state.history,
        {"role": "user", "content": answer},
        {"role": "system", "content": rules.directive(state, rules.classify(answer, state.lang), MAX_TURNS)},
    ]
    stream = await client.chat.stream_async(model=config.MISTRAL_CALL_MODEL, messages=messages, temperature=0.7, max_tokens=90)
    usage, asked = None, False
    async for chunk in stream:
        usage = chunk.data.usage or usage
        delta = chunk.data.choices[0].delta
        if delta.content and not asked:
            piece = text_of(delta.content)
            # One question per turn: nothing is spoken after the first question mark.
            asked = "?" in piece
            yield rules.first_question(piece) if asked else piece
    charge_chat(usage)


async def extract(question: str, answer: str, lang: str = "fr") -> dict:
    check()
    prompt = EXTRACT_PROMPT[lang].format(question=question, answer=answer, recall=PERSON[lang]["a_rappeler"])
    response = await client.chat.complete_async(
        model=config.MISTRAL_CALL_MODEL,
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_schema", "json_schema": {"name": "observation", "schema": SCHEMA, "strict": True}},
        temperature=0,
    )
    charge_chat(response.usage)
    return json.loads(text_of(response.choices[0].message.content))


def absorb(state: CallState, answer: str, pauses_ms: list[float], obs: dict) -> list[str]:
    w = WORDS[state.lang]
    state.pauses_ms += pauses_ms
    state.words += re.findall(r"[a-zàâçéèêëîïôûùüÿœ']+", answer.lower())
    state.people |= {p.lower() for p in obs["people"]}
    state.outings = obs["outings"] if obs["outings"] is not None else state.outings
    state.moods.append(obs["mood"])
    if obs["recall"] != "not_asked":
        state.recall = obs["recall"]
    state.falls = state.falls or obs["falls"]
    # Any answer to a direct question closes that topic, even a bare "non, ça va".
    # Safety topics close only on a direct question or an explicit mention, never on an indirect angle.
    asked = rules.topic_of(state.history[-1]["content"], state.lang) if state.history else None
    covered = set(obs["covered"]) - {"falls", "mood"}
    if obs["falls"]:
        covered.add("falls")
    if "mood" in obs["covered"] and asked == "mood":
        covered.add("mood")
    state.covered |= covered | state.just_asked
    state.revealed |= {"pauses", "vocab", "tone"}
    for topic in obs["covered"]:
        state.revealed |= set(REVEALS[topic])

    tags = []
    if pauses_ms and max(pauses_ms) >= 1000:
        tags.append(f"{w['pause']} {max(pauses_ms) / 1000:.1f} s".replace(".", w["decimal"]))
    if obs["recall"] in ("forgot", "partial"):
        tags.append(w["recall_missed"] if state.recall == "forgot" else w["recall_vague"])
    if obs["people"]:
        tags.append(w["people"](len(obs["people"])))
    if obs["outings"] is not None:
        tags.append(w["outings"](obs["outings"]))
    if obs["falls"]:
        tags.append(w["fall"])
    return tags


def metrics(state: CallState) -> dict:
    w = WORDS[state.lang]
    out = {}
    long_pauses = [p for p in state.pauses_ms if p >= 250]
    mean_pause = round(sum(long_pauses) / len(long_pauses) / 1000, 1) if long_pauses else 0.5
    out["pauses"] = dict(today=mean_pause, display=f"{mean_pause:.1f} s".replace(".", w["decimal"]), status="signal" if mean_pause >= 1.85 * REF["pause_moyenne_s"] else "watch" if mean_pause >= 1.35 * REF["pause_moyenne_s"] else "stable")
    ttr = len(set(state.words)) / len(state.words) if state.words else BASELINE_TTR
    pct = (ttr / BASELINE_TTR - 1) * 100
    out["vocab"] = dict(today=100 + pct, display=f"{pct:+.0f}{w['percent']}".replace("-", "−"), status="watch" if pct <= -15 else "stable")
    recall = {"remembered": (100, "stable"), "partial": (50, "watch"), "forgot": (0, "signal")}
    if state.recall in recall:
        v, s = recall[state.recall]
        out["recall"] = dict(today=v, display=w["recall"][state.recall], status=s)
    n = len(state.people)
    out["people"] = dict(today=n, display=str(n), status="watch" if n < REF["proches_par_semaine"] / 2 else "stable")
    tone = {"positive": (75, "stable"), "neutral": (66, "stable"), "low": (50, "watch")}
    if state.moods:
        mood = "low" if "low" in state.moods else "positive" if state.moods.count("positive") > state.moods.count("neutral") else "neutral"
        v, s = tone[mood]
        out["tone"] = dict(today=v, display=w["tone"][mood], status=s)
    if state.outings is None:
        out["outings"] = dict(today=4, display=w["not_said"], status="stable")
    else:
        out["outings"] = dict(today=state.outings, display=str(state.outings), status="watch" if state.outings < 0.6 * REF["sorties_par_semaine"] else "stable")
    out["falls"] = dict(today=1 if state.falls else 0, display=w["yes"] if state.falls else w["none"], status="signal" if state.falls else "stable")
    return {k: v for k, v in out.items() if k in state.revealed}


def summary(state: CallState) -> str:
    t = SUMMARY[state.lang]
    if state.alert:
        return t["alert"].format(name=NAME, contact=PERSON[state.lang]["a_prevenir"])
    m = metrics(state)
    flagged = {k for k, v in m.items() if v["status"] != "stable"}
    parts = []
    if flagged & {"pauses", "recall", "vocab"}:
        parts.append(t["memory"])
    if "people" in flagged:
        parts.append(t["people"])
    if "tone" in flagged:
        parts.append(t["tone"])
    if flagged & {"outings"}:
        parts.append(t["outings"])
    if "falls" in flagged:
        parts.append(t["falls"])
    if not parts:
        return t["calm"].format(name=NAME)
    return t["flagged"].format(parts=", ".join(parts))
