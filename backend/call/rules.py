"""Deterministic guard-rails of the call: each answer is read with fixed rules before Mistral speaks.
Safety (distress, refusal, not heard, end of call, one question per turn) is decided here; the rest of the conversation is left to Mistral."""

import re
import unicodedata

from backend.call.context import DOMAINS

PATTERNS = (  # first match wins: distress is always checked first
    (
        "detresse",
        r"envie de mourir|en finir|plus envie de vivre|idees noires|suis tombe.{0,40}(relever|mal)|"
        r"(mal|douleur).{0,20}(poitrine|coeur)|ne peux plus (bouger|marcher|respirer)|au secours",
    ),
    (
        "refus",
        r"(prefere|veux|voudrais) pas (en )?parler|pas envie d.en parler|parlons d.autre chose|on parle d.autre chose|"
        r"changeons de sujet|ca (ne )?vous regarde pas|c.est personnel|laissez.moi tranquille",
    ),
    (
        "incompris",
        r"^(comment|pardon|hein|quoi)\W*$|(j.ai|je n.ai) pas (bien )?compris|vous pouvez repeter|"
        r"je (n.)?entends (pas|mal|rien)|parlez plus fort",
    ),
    (
        "fin",
        r"je vais vous laisser|je dois (y aller|raccrocher|vous laisser)|je suis (tres )?fatigue|on se rappelle|a une autre fois",
    ),
)

CLOSING = "Il est temps de conclure : remercie chaleureusement en rebondissant sur ce qui vient d'être dit, dis que tu rappelles au prochain appel. Pas de question."


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower().replace("’", "'"))
    return "".join(c for c in text if not unicodedata.combining(c)).strip()


def classify(answer: str) -> str:
    text = normalize(answer)
    for label, pattern in PATTERNS:
        if re.search(pattern, text):
            return label
    words = len(re.findall(r"\w+", text))
    return "court" if words <= 4 else "recit" if words >= 25 else "reponse"


def topic_of(question: str) -> str | None:
    """Which domain the last question opened, so that a refusal closes that domain. Only the question sentence counts."""
    text = re.split(r"[.!…]", normalize(question).rstrip(" ?"))[-1]
    for topic in ("falls", "mood", "people", "recall", "week"):
        if any(k in text for k in DOMAINS[topic]["keywords"]):
            return topic
    return None


def directive(state, label: str, max_turns: int) -> str:
    """Instruction for the next turn. Fixed for safety cases, a soft frame otherwise. Mutates state: declined, alert, closing."""
    state.label = label
    asked = topic_of(state.history[-1]["content"]) if state.history else None
    if label == "detresse":
        state.alert = True
        return "URGENT : la personne évoque une détresse ou un danger. Montre ton inquiétude, demande-lui si elle est en sécurité et si elle a besoin d'aide tout de suite, dis que tu préviens la personne à prévenir de la fiche maintenant. Aucun autre sujet."
    if label == "incompris":
        state.not_heard += 1
        return "La personne n'a pas entendu ou pas compris : redis ta dernière question plus simplement, en moins de 12 mots."
    if label == "refus" and asked:
        state.declined.add(asked)
    if "falls" in state.remaining() and label != "fin" and max_turns - 3 <= state.turn < max_turns - 1:
        return "Avant de conclure, demande-lui directement et avec douceur s'il a fait une chute ou eu un vertige ces derniers jours. Utilise les mots chute et vertige."
    if label == "fin" or state.turn >= max_turns - 1 or not state.remaining():
        state.closing = True
        return CLOSING
    if label == "refus":
        return "La personne ne souhaite pas en parler : respecte-le simplement, sans t'excuser longuement, et n'y reviens pas pendant cet appel. Enchaîne sur un sujet qu'elle aime (voir la fiche)."
    if label == "recit":
        return "La personne raconte quelque chose : rebondis avec ses propres mots et pose UNE relance sur son récit. Pas de nouveau domaine à ce tour."
    if state.turn < 2:
        return "Début d'appel : fais la conversation, rebondis sur ce qui vient d'être dit ou sur la fiche. Ne lance pas encore un domaine."
    done = ", ".join(DOMAINS[t]["label"] for t in DOMAINS if t not in state.remaining()) or "aucun"
    todo = "\n".join(
        f"- {DOMAINS[t]['label']} : demande d'abord {' ; ensuite, '.join(DOMAINS[t]['angles'])}"
        for t in state.remaining()
    )
    pressure = (
        "" if state.turn < 5 else f"\nL'appel avance : glisse maintenant « {DOMAINS[state.remaining()[0]]['label']} »."
    )
    return (
        f"Échange n°{state.turn + 1} sur {max_turns} environ. Domaines déjà explorés ou écartés : {done}.\n"
        f"Domaines à explorer quand une transition naturelle se présente, toujours par l'angle le plus indirect. "
        f"Ces questions sont des exemples : dis-les avec tes mots, en partant de ce qui vient d'être dit.\n{todo}{pressure}"
    )


def first_question(text: str) -> str:
    """Keep one question per turn: cut everything after the first question mark."""
    head, mark, _ = text.partition("?")
    return head + mark
