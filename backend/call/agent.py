"""Live check-in call: a free conversation steered through an agenda; each answer is scored against the person's own baseline."""
import json
import re
from dataclasses import dataclass, field

from mistralai.client import Mistral

from backend import config
from backend.budget import charge_chat, check, text_of

client = Mistral(api_key=config.MISTRAL_API_KEY)

NAME = "Robert"
OPENING = f"Bonjour {NAME}, c'est aiön ! Comment allez-vous aujourd'hui ?"
REPEAT = "Pardon, je ne vous ai pas bien entendu. Vous pouvez répéter ?"
MAX_TURNS = 9

LAST_CALL_NOTES = """Notes de l'appel de vendredi dernier :
- Son petit-fils Hugo, 14 ans, devait jouer un match de rugby important samedi. Robert en était fier.
- Il allait au marché le samedi matin avec sa voisine Simone.
- Sa fille Sophie passe en général le dimanche.
- Il jardine : il venait de planter des bulbes de tulipes."""

# Agenda in preferred order; falls is never skipped before closing (safety).
TOPICS = {
    "week": "ce qu'il a fait ces derniers jours, ses sorties, son quotidien",
    "recall": "le match de rugby de Hugo : lui demander comment ça s'est passé, sans jamais donner de détail toi-même (c'est un rappel de mémoire)",
    "people": "qui il a vu ou eu au téléphone cette semaine",
    "falls": "s'il a fait une chute ou eu un vertige ces derniers jours (utilise les mots chute et vertige, avec délicatesse)",
}

TURN_PROMPT = f"""Tu es aiön, une voix chaleureuse qui appelle {NAME}, 78 ans, deux fois par semaine pour prendre de ses nouvelles. Il vit seul.
Tu as une vraie conversation téléphonique, comme une petite-fille attentive ou une voisine bienveillante. Pas un questionnaire.

{LAST_CALL_NOTES}

Comment mener l'appel :
- Écoute vraiment. Rebondis sur ce qu'il vient de dire avec ses propres mots, montre de l'intérêt, réagis avec émotion (joie, compassion, humour léger).
- S'il ne fait que dire bonjour ou répondre « ça va », fais la conversation : demande-lui des nouvelles de façon ouverte, ou appuie-toi sur un détail de tes notes (le jardin, le marché). Ne saute pas tout de suite à un sujet du programme.
- S'il raconte quelque chose, pose UNE relance sur ce qu'il raconte avant de changer de sujet.
- Pour passer à un sujet du programme, trouve un pont naturel avec ce qu'il vient de dire. Ne pose jamais une question à laquelle il a déjà répondu.
- S'il a oublié quelque chose, rassure-le avec légèreté, sans le souligner ni insister.
- S'il évoque une chute, un malaise ou une douleur, montre de l'inquiétude et dis que tu en parleras à sa fille Sophie.

Forme : 1 à 2 phrases courtes, 30 mots maximum, français parlé et naturel (« ah », « oh », « dites-moi »), vouvoiement, une seule question à la fois.
Jamais de conseil médical ni de diagnostic. N'annonce jamais que tu évalues sa mémoire."""

EXTRACT_PROMPT = """Tu analyses la réponse d'une personne âgée pendant un appel de suivi. Question posée : « {question} »
Réponse transcrite : « {answer} »
Renvoie :
- mood : tonalité de la réponse (positive, neutral, low)
- people : proches que la personne dit avoir vus ou eus au téléphone cette semaine (ex. "fille", "voisine"). N'inclus pas une personne seulement évoquée par la question. Liste vide sinon
- outings : nombre de sorties de la maison dans la semaine si la réponse permet de l'estimer, sinon null
- recall : si la question porte sur le match de rugby d'Hugo : remembered (s'en souvient avec détails), partial (vague), forgot (ne s'en souvient pas) ; sinon not_asked
- falls : true seulement si la personne mentionne une chute ou un vertige récent
- covered : sujets sur lesquels la réponse apporte une vraie information. week = ce qu'il a fait / ses sorties ; recall = le match de rugby d'Hugo ; people = des personnes vues ou appelées ; falls = répond sur les chutes ou vertiges (même pour dire non)"""

SCHEMA = {
    "type": "object",
    "properties": {
        "mood": {"type": "string", "enum": ["positive", "neutral", "low"]},
        "people": {"type": "array", "items": {"type": "string"}},
        "outings": {"type": ["integer", "null"]},
        "recall": {"type": "string", "enum": ["remembered", "partial", "forgot", "not_asked"]},
        "falls": {"type": "boolean"},
        "covered": {"type": "array", "items": {"type": "string", "enum": ["week", "recall", "people", "falls"]}},
    },
    "required": ["mood", "people", "outings", "recall", "falls", "covered"],
    "additionalProperties": False,
}

ASK_MARKERS = {"recall": ("rugby", "match"), "falls": ("chute", "vertige")}


def asked_topics(reply: str) -> set[str]:
    low = reply.lower()
    return {t for t, words in ASK_MARKERS.items() if "?" in reply and any(w in low for w in words)}


REVEALS = {"week": ["outings"], "recall": ["recall"], "people": ["people"], "falls": ["falls"]}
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
    covered: set[str] = field(default_factory=set)
    just_asked: set[str] = field(default_factory=set)
    closing: bool = False

    def remaining(self) -> list[str]:
        return [t for t in TOPICS if t not in self.covered]

    def steer(self) -> str:
        left = self.remaining()
        if not left or self.turn >= MAX_TURNS - 1:
            self.closing = True
            return "Il est temps de conclure : remercie-le chaleureusement en rebondissant sur ce qu'il vient de dire, dis que tu le rappelles vendredi. Pas de question."
        done = ", ".join(self.covered) or "aucun"
        todo = "\n".join(f"- {t} : {TOPICS[t]}" for t in left)
        urgency = "" if self.turn < 5 else f"\nL'appel avance : aborde maintenant « {left[0]} », avec une transition naturelle."
        return f"Échange n°{self.turn + 1} (vise 6 à 8 échanges au total). Sujets déjà couverts : {done}.\nSujets restant à aborder pendant l'appel, quand une transition naturelle se présente :\n{todo}{urgency}"


async def turn_text(state: CallState, answer: str):
    check()
    messages = [
        {"role": "system", "content": TURN_PROMPT},
        *state.history,
        {"role": "user", "content": answer},
        {"role": "system", "content": state.steer()},
    ]
    stream = await client.chat.stream_async(model=config.MISTRAL_CHAT_MODEL, messages=messages, temperature=0.7, max_tokens=90)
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


def absorb(state: CallState, answer: str, pauses_ms: list[float], obs: dict) -> list[str]:
    state.pauses_ms += pauses_ms
    state.words += re.findall(r"[a-zàâçéèêëîïôûùüÿœ']+", answer.lower())
    state.people |= {p.lower() for p in obs["people"]}
    state.outings = obs["outings"] if obs["outings"] is not None else state.outings
    state.moods.append(obs["mood"])
    if obs["recall"] != "not_asked":
        state.recall = obs["recall"]
    state.falls = state.falls or obs["falls"]
    # Any answer to a direct question closes that topic, even a bare "non, ça va".
    state.covered |= set(obs["covered"]) | state.just_asked
    state.revealed |= {"pauses", "vocab", "tone"}
    for topic in obs["covered"]:
        state.revealed |= set(REVEALS[topic])

    tags = []
    if pauses_ms and max(pauses_ms) >= 1000:
        tags.append(f"pause {max(pauses_ms) / 1000:.1f} s".replace(".", ","))
    if obs["recall"] in ("forgot", "partial"):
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
