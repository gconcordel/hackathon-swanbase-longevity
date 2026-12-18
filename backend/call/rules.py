"""Deterministic guard-rails of the call: each answer is read with fixed rules before Mistral speaks.
Safety (distress, refusal, not heard, end of call, one question per turn) is decided here; the rest of the conversation is left to Mistral.
Labels are shared by both languages; only the patterns and the instructions given to Mistral are translated."""

import re
import unicodedata

from backend.call.context import DOMAINS

PATTERNS = {  # first match wins: distress is always checked first
    "fr": (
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
    ),
    "en": (
        (
            "detresse",
            r"want to die|end it all|no reason to live|dark thoughts|(fell|fallen).{0,40}(get up|hurt)|"
            r"(pain|hurts?).{0,20}(chest|heart)|can.?t (move|walk|breathe) anymore|^help\b|help me,? please|call an ambulance",
        ),
        (
            "refus",
            r"(rather|want to|wish to) not (talk|speak)|(don.?t|do not) (want|wish) to (talk|speak)|let.?s talk about something else|"
            r"change the subject|none of your business|that.?s (personal|private)|leave me alone",
        ),
        (
            "incompris",
            r"^(sorry|pardon|what|eh|huh)\W*$|(didn.?t|did not) (quite )?(catch|understand|get) (that|you)|can you repeat|"
            r"(can.?t|cannot) hear|speak up",
        ),
        (
            "fin",
            r"i.?ll let you go|i (have to|need to|must) (go|hang up)|i.?m (very |quite )?tired|speak (to you )?(soon|later)|another time",
        ),
    ),
}

CLOSING = {
    "fr": "Il est temps de conclure : remercie chaleureusement en rebondissant sur ce qui vient d'être dit, dis que tu rappelles au prochain appel. Pas de question.",
    "en": "Time to wrap up: thank him warmly, picking up on what was just said, and say you will call again next time. No question.",
}

TEXT = {
    "fr": dict(
        detresse="URGENT : la personne évoque une détresse ou un danger. Montre ton inquiétude, demande-lui si elle est en sécurité et si elle a besoin d'aide tout de suite, dis que tu préviens la personne à prévenir de la fiche maintenant. Aucun autre sujet.",
        incompris="La personne n'a pas entendu ou pas compris : redis ta dernière question plus simplement, en moins de 12 mots.",
        falls="Avant de conclure, demande-lui directement et avec douceur s'il a fait une chute ou eu un vertige ces derniers jours. Utilise les mots chute et vertige.",
        refus="La personne ne souhaite pas en parler : respecte-le simplement, sans t'excuser longuement, et n'y reviens pas pendant cet appel. Enchaîne sur un sujet qu'elle aime (voir la fiche).",
        recit="La personne raconte quelque chose : rebondis avec ses propres mots et pose UNE relance sur son récit. Pas de nouveau domaine à ce tour.",
        start="Début d'appel : fais la conversation, rebondis sur ce qui vient d'être dit ou sur la fiche. Ne lance pas encore un domaine.",
        none="aucun",
        angle="- {label} : d'abord {first}",
        then=", et seulement ensuite {second}",
        pressure="\nL'appel avance : glisse maintenant « {label} ».",
        frame="Échange n°{n} sur {total} environ. Domaines déjà explorés ou écartés : {done}.\nDomaines à explorer quand une transition naturelle se présente, toujours par l'angle le plus indirect :\n{todo}{pressure}",
    ),
    "en": dict(
        detresse="URGENT: the person mentions distress or danger. Show your concern, ask whether he is safe and needs help right now, say you are alerting the contact person from the sheet now. No other topic.",
        incompris="The person did not hear or did not understand: repeat your last question more simply, in under 12 words.",
        falls="Before wrapping up, ask him directly and gently whether he has had a fall or felt dizzy these past few days. Use the words fall and dizzy.",
        refus="The person does not want to talk about it: simply respect that, without long apologies, and do not come back to it during this call. Move on to a topic he enjoys (see the sheet).",
        recit="The person is telling a story: pick up on it with his own words and ask ONE follow-up about it. No new domain this turn.",
        start="Start of the call: make conversation, pick up on what was just said or on the sheet. Do not open a domain yet.",
        none="none",
        angle="- {label}: first {first}",
        then=", and only then {second}",
        pressure="\nThe call is moving on: bring in \"{label}\" now.",
        frame="Exchange {n} of about {total}. Domains already covered or set aside: {done}.\nDomains to explore when a natural transition comes up, always from the most indirect angle:\n{todo}{pressure}",
    ),
}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower().replace("’", "'"))
    return "".join(c for c in text if not unicodedata.combining(c)).strip()


def classify(answer: str, lang: str = "fr") -> str:
    text = normalize(answer)
    for label, pattern in PATTERNS[lang]:
        if re.search(pattern, text):
            return label
    words = len(re.findall(r"\w+", text))
    return "court" if words <= 4 else "recit" if words >= 25 else "reponse"


def topic_of(question: str, lang: str = "fr") -> str | None:
    """Which domain the last question opened, so that a refusal closes that domain. Only the question sentence counts."""
    text = re.split(r"[.!…]", normalize(question).rstrip(" ?"))[-1]
    for topic in ("falls", "mood", "people", "recall", "week"):
        if any(k in text for k in DOMAINS[lang][topic]["keywords"]):
            return topic
    return None


def directive(state, label: str, max_turns: int) -> str:
    """Instruction for the next turn. Fixed for safety cases, a soft frame otherwise. Mutates state: declined, alert, closing."""
    lang = state.lang
    t, domains = TEXT[lang], DOMAINS[lang]
    state.label = label
    asked = topic_of(state.history[-1]["content"], lang) if state.history else None
    if label == "detresse":
        state.alert = True
        return t["detresse"]
    if label == "incompris":
        state.not_heard += 1
        return t["incompris"]
    if label == "refus" and asked:
        state.declined.add(asked)
    if "falls" in state.remaining() and label != "fin" and max_turns - 3 <= state.turn < max_turns - 1:
        return t["falls"]
    if label == "fin" or state.turn >= max_turns - 1 or not state.remaining():
        state.closing = True
        return CLOSING[lang]
    if label == "refus":
        return t["refus"]
    if label == "recit":
        return t["recit"]
    if state.turn < 2:
        return t["start"]
    done = ", ".join(domains[d]["label"] for d in domains if d not in state.remaining()) or t["none"]
    todo = "\n".join(
        t["angle"].format(label=domains[d]["label"], first=domains[d]["angles"][0])
        + (t["then"].format(second=domains[d]["angles"][1]) if len(domains[d]["angles"]) > 1 else "")
        for d in state.remaining()
    )
    pressure = "" if state.turn < 5 else t["pressure"].format(label=domains[state.remaining()[0]]["label"])
    return t["frame"].format(n=state.turn + 1, total=max_turns, done=done, todo=todo, pressure=pressure)


def first_question(text: str) -> str:
    """Keep one question per turn: cut everything after the first question mark."""
    head, mark, _ = text.partition("?")
    return head + mark
