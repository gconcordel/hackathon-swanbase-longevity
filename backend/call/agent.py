"""Live check-in call: aiön asks four fixed questions; each answer is scored against the person's own baseline."""
import json
import re
from dataclasses import dataclass, field

from mistralai.client import Mistral

from backend import config
from backend.budget import charge_chat, check, text_of

client = Mistral(api_key=config.MISTRAL_API_KEY)

NAME = "Robert"
OPENING = f"Bonjour {NAME}, c'est aiön, pour notre appel du mardi. Comment s'est passée votre semaine ?"
QUESTIONS = [
    "Mardi dernier, vous m'aviez parlé de votre petit-fils Hugo et de son match de rugby. Comment ça s'est passé ?",
    "Vous avez vu du monde cette semaine ?",
    "Et de votre côté, pas de chute, pas de vertige ?",
]
CLOSING = f"Merci {NAME}. Je vous rappelle vendredi. Prenez bien soin de vous."
ASKED = [OPENING, *QUESTIONS]
REPEAT = ["Comment s'est passée votre semaine ?", *QUESTIONS]

TOPICS = [
    "Mardi dernier, il t'a raconté que son petit-fils Hugo allait JOUER un match de rugby. Demande-lui comment s'est passé ce match. Cite Hugo et le rugby, ne donne aucun détail du résultat.",
    "Demande-lui qui il a vu ou eu au téléphone cette semaine.",
    "Demande-lui clairement s'il a fait une chute ou eu un vertige ces derniers jours. Utilise les mots chute et vertige.",
]
CLOSING_INTENT = "Conclure chaleureusement l'appel et dire que tu le rappelles vendredi."

TURN_PROMPT = f"""Tu es aiön, une voix chaleureuse qui appelle {NAME}, 78 ans, deux fois par semaine pour prendre de ses nouvelles.
Tu parles comme une personne attentive au téléphone, pas comme un formulaire.

À chaque tour :
1. Rebondis sur un détail concret de ce qu'il vient de dire, en reprenant ses mots (un lieu, une personne, une activité, une émotion). Montre que tu as écouté.
2. Puis enchaîne naturellement vers l'objectif du tour, avec une transition fluide.

Règles : 2 phrases maximum, 35 mots maximum, français parlé, vouvoiement, une seule question.
Aucun conseil médical, aucun diagnostic. S'il a oublié quelque chose, rassure-le sans le souligner.
S'il évoque une chute, un malaise ou une douleur, dis que tu en parleras à sa fille."""

EXTRACT_PROMPT = """Tu analyses la réponse d'une personne âgée pendant un appel de suivi. Question posée : « {question} »
Réponse transcrite : « {answer} »
Renvoie :
- mood : tonalité de la réponse (positive, neutral, low)
- people : proches que la personne dit avoir vus ou eus au téléphone cette semaine (ex. "fille", "voisine"). N'inclus pas une personne seulement évoquée par la question. Liste vide sinon
- outings : nombre de sorties de la maison dans la semaine si la réponse permet de l'estimer, sinon null
- recall : si la question évoque un souvenir de l'appel précédent : remembered (s'en souvient avec détails), partial (vague), forgot (ne s'en souvient pas) ; sinon not_asked
- falls : true seulement si la personne mentionne une chute ou un vertige récent"""

SCHEMA = {
    "type": "object",
    "properties": {
        "mood": {"type": "string", "enum": ["positive", "neutral", "low"]},
        "people": {"type": "array", "items": {"type": "string"}},
        "outings": {"type": ["integer", "null"]},
        "recall": {"type": "string", "enum": ["remembered", "partial", "forgot", "not_asked"]},
        "falls": {"type": "boolean"},
    },
    "required": ["mood", "people", "outings", "recall", "falls"],
    "additionalProperties": False,
}

REVEALS = [["pauses", "vocab", "outings", "tone"], ["recall"], ["people", "tone"], ["falls"]]
BASELINE_TTR = 0.78


@dataclass
class CallState:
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

    @property
    def done(self) -> bool:
        return self.turn >= len(ASKED)


async def turn_text(state: CallState, answer: str, intent: str):
    check()
    messages = [
        {"role": "system", "content": TURN_PROMPT},
        *state.history,
        {"role": "user", "content": answer},
        {"role": "system", "content": f"Objectif de ce tour : {intent}"},
    ]
    stream = await client.chat.stream_async(model=config.MISTRAL_CHAT_MODEL, messages=messages, temperature=0.6, max_tokens=90)
    usage = None
    async for chunk in stream:
        usage = chunk.data.usage or usage
        delta = chunk.data.choices[0].delta
        if delta.content:
            yield text_of(delta.content)
    charge_chat(usage)


async def extract(question: str, answer: str) -> dict:
    check()
    response = await client.chat.complete_async(
        model=config.MISTRAL_CHAT_MODEL,
        messages=[{"role": "user", "content": EXTRACT_PROMPT.format(question=question, answer=answer)}],
        response_format={"type": "json_schema", "json_schema": {"name": "observation", "schema": SCHEMA, "strict": True}},
        temperature=0,
    )
    charge_chat(response.usage)
    return json.loads(text_of(response.choices[0].message.content))


def absorb(state: CallState, turn: int, answer: str, pauses_ms: list[float], obs: dict) -> list[str]:
    state.pauses_ms += pauses_ms
    state.words += re.findall(r"[a-zàâçéèêëîïôûùüÿœ']+", answer.lower())
    state.people |= {p.lower() for p in obs["people"]}
    state.outings = obs["outings"] if obs["outings"] is not None else state.outings
    state.moods.append(obs["mood"])
    if obs["recall"] != "not_asked" and turn == 1:
        state.recall = obs["recall"]
    state.falls = state.falls or obs["falls"]
    state.revealed |= set(REVEALS[turn])

    tags = []
    if pauses_ms and max(pauses_ms) >= 1000:
        tags.append(f"pause {max(pauses_ms) / 1000:.1f} s".replace(".", ","))
    if turn == 1 and state.recall in ("forgot", "partial"):
        tags.append("rappel manqué" if state.recall == "forgot" else "rappel flou")
    if obs["people"]:
        tags.append(f"{len(obs['people'])} proche{'s' if len(obs['people']) > 1 else ''} cité{'s' if len(obs['people']) > 1 else ''}")
    if obs["outings"] is not None:
        tags.append(f"{obs['outings']} sortie{'s' if obs['outings'] > 1 else ''}")
    if obs["falls"]:
        tags.append("chute signalée")
    return tags


def metrics(state: CallState) -> dict:
    out = {}
    long_pauses = [p for p in state.pauses_ms if p >= 250]
    mean_pause = round(sum(long_pauses) / len(long_pauses) / 1000, 1) if long_pauses else 0.5
    out["pauses"] = dict(today=mean_pause, display=f"{mean_pause:.1f} s".replace(".", ","), status="signal" if mean_pause >= 1.5 else "watch" if mean_pause >= 1.1 else "stable")
    ttr = len(set(state.words)) / len(state.words) if state.words else BASELINE_TTR
    pct = (ttr / BASELINE_TTR - 1) * 100
    out["vocab"] = dict(today=100 + pct, display=f"{pct:+.0f} %".replace("-", "−"), status="watch" if pct <= -15 else "stable")
    recall = {"remembered": (100, "Retenu", "stable"), "partial": (50, "Flou", "watch"), "forgot": (0, "Oublié", "signal")}
    if state.recall in recall:
        v, d, s = recall[state.recall]
        out["recall"] = dict(today=v, display=d, status=s)
    n = len(state.people)
    out["people"] = dict(today=n, display=str(n), status="watch" if n < 2 else "stable")
    tone = {"positive": (75, "Gaie", "stable"), "neutral": (66, "Neutre", "stable"), "low": (50, "Basse", "watch")}
    if state.moods:
        mood = "low" if "low" in state.moods else "positive" if state.moods.count("positive") > state.moods.count("neutral") else "neutral"
        v, d, s = tone[mood]
        out["tone"] = dict(today=v, display=d, status=s)
    if state.outings is None:
        out["outings"] = dict(today=4, display="Non dit", status="stable")
    else:
        out["outings"] = dict(today=state.outings, display=str(state.outings), status="watch" if state.outings < 3 else "stable")
    out["falls"] = dict(today=1 if state.falls else 0, display="Oui" if state.falls else "Aucun", status="signal" if state.falls else "stable")
    return {k: v for k, v in out.items() if k in state.revealed}


def summary(state: CallState) -> str:
    m = metrics(state)
    flagged = {k for k, v in m.items() if v["status"] != "stable"}
    parts = []
    if flagged & {"pauses", "recall", "vocab"}:
        parts.append("la mémoire et le langage s'écartent de son habitude (pauses plus longues, rappel de l'appel précédent difficile)")
    if flagged & {"people", "tone"}:
        parts.append("il voit moins de monde que d'habitude")
    if flagged & {"outings"}:
        parts.append("il sort moins")
    if "falls" in flagged:
        parts.append("une chute ou un vertige a été signalé")
    if not parts:
        return f"Appel rassurant : {NAME} est stable sur les trois signaux suivis."
    return f"Pendant cet appel, {', '.join(parts)}. Suggestion : en parler au médecin traitant. Ceci n'est pas un diagnostic."
