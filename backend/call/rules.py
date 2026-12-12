"""Deterministic layer of the call: each answer is read with fixed rules, then Mistral gets one instruction for its next turn.
Mistral only phrases. What happens next, and which signals exist, is decided here."""

import re
import unicodedata

# The only signals that can raise a flag, each with the source that justifies it (detail in pitch/recherche-signaux-gtm.md).
SIGNALS = {
    "pauses": dict(
        domain="mémoire et langage",
        measure="pauses silencieuses dans les réponses",
        source="Cohen et al., JINS 2026 (MCI contre témoins : d = 0,62) ; Richard et al., JSLHR 2024 (51 études)",
    ),
    "vocab": dict(
        domain="mémoire et langage",
        measure="richesse du vocabulaire",
        source="Richard et al., JSLHR 2024 (vocabulaire de contenu) ; Fraser et al., JAD 2016",
    ),
    "recall": dict(
        domain="mémoire",
        measure="rappel d'un détail donné à l'appel précédent",
        source="Weston et al. 2018 ; Papp et al. 2024 (oubli sur plusieurs jours, petites études)",
    ),
    "people": dict(
        domain="isolement",
        measure="proches vus ou appelés, manque de compagnie",
        source="Hughes et al. 2004 (échelle de solitude à 3 questions, conçue pour le téléphone)",
    ),
    "falls": dict(
        domain="chute",
        measure="chute, instabilité, peur de tomber",
        source="STEADI, 3 questions clés (sensibilité 68,7 %, spécificité 57,9 %)",
    ),
}

# Ways into each topic, from the most indirect to the most direct: a topic is never opened head-on first.
ANGLES = {
    "week": ["ce qu'il a fait de beau ces derniers jours", "s'il a pu sortir un peu, au marché ou au jardin"],
    "recall": ["comment s'est passé le match de rugby de Hugo, sans donner aucun détail toi-même"],
    "people": [
        "s'il a eu de la visite ou des coups de fil cette semaine",
        "s'il lui arrive de manquer de compagnie en ce moment",
    ],
    "falls": [
        "s'il se sent bien stable sur ses jambes ces jours-ci, pour marcher ou descendre au jardin",
        "s'il a fait une chute ou eu un vertige ces derniers jours",
    ],
}

PROFILE = """Fiche de Robert (ne la récite jamais) : 78 ans, veuf, vit seul à Lyon. Sa fille Sophie passe le dimanche. Son petit-fils Hugo, 14 ans, joue au rugby. Sa voisine Simone l'accompagne au marché le samedi. Il jardine et parle volontiers de ses tulipes et de Hugo. Il n'aime pas qu'on le questionne sur sa santé : passe par des chemins détournés."""

EXAMPLES = """Exemples du ton attendu (ne les recopie pas) :
- Lui : « Oh, ça va, ça va. » → Toi : « Ah, ça me fait plaisir ! Et vos tulipes, avec ce froid, elles tiennent le coup ? »
- Lui : « Je suis resté à la maison, il faisait trop froid. » → Toi : « Oh, je vous comprends, il faisait un froid de canard. Vous avez pu vous occuper un peu à l'intérieur ? »
- Lui : « Je préfère pas parler de ça. » → Toi : « Bien sûr, pas de souci. Racontez-moi plutôt : Hugo, il continue le rugby ? »
- Lui : « Comment ? » → Toi : « Je vous demandais : vous êtes allé au marché samedi ? »
- Lui : « Hugo ? Son match… je ne sais plus très bien. » → Toi : « Ce n'est pas grave du tout, vous lui demanderez dimanche. Et Sophie, elle passe toujours le dimanche ? »"""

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

CLOSING = "Il est temps de conclure : remercie-le chaleureusement en rebondissant sur ce qu'il vient de dire, dis que tu le rappelles vendredi. Pas de question."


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


def directive(state, label: str, max_turns: int) -> str:
    """One instruction for the next turn. Mutates state: declined topics, alert, closing."""
    state.label = label
    asked, state.current = state.current, None
    if label == "detresse":
        state.alert = True
        return "URGENT : il évoque une détresse ou un danger. Montre ton inquiétude, demande-lui s'il est en sécurité et s'il a besoin d'aide tout de suite, dis que tu préviens Sophie maintenant. Aucun autre sujet."
    if label == "incompris":
        state.not_heard += 1
        state.current = asked  # the same question is repeated, so a refusal right after still closes its topic
        return "Il n'a pas entendu ou pas compris : redis ta dernière question plus simplement, en moins de 12 mots."
    if label == "refus" and asked:
        state.declined.add(asked)
    if label == "fin" or state.turn >= max_turns - 1 or not state.remaining():
        state.closing = True
        return CLOSING
    if label == "refus":
        return "Il ne souhaite pas en parler : respecte-le simplement, sans t'excuser longuement, et n'y reviens pas pendant cet appel. Enchaîne sur un sujet léger qu'il aime (le jardin, Hugo, le marché)."
    if label == "recit":
        return "Il raconte quelque chose : rebondis avec ses propres mots et pose UNE relance sur son récit. Pas de nouveau sujet à ce tour."
    if state.turn < 2 or (asked and state.turn < 5):
        # Free conversation first, and never two programme questions in a row before the end of the call.
        return "Fais la conversation : rebondis sur ce qu'il vient de dire, ou sur un détail de la fiche (jardin, marché). Une question ouverte, pas de sujet du programme à ce tour."
    # Each angle is used once: a topic still unanswered after all its angles is dropped for this call, never forced.
    open_topics = [t for t in state.remaining() if state.attempts.get(t, 0) < len(ANGLES[t])]
    if not open_topics:
        state.closing = True
        return CLOSING
    topic = open_topics[0]
    tries = state.attempts.get(topic, 0)
    state.attempts[topic] = tries + 1
    state.current = topic
    return f"Avec une transition naturelle depuis ce qu'il vient de dire, demande-lui {ANGLES[topic][tries]}."


def first_question(text: str) -> str:
    """Keep one question per turn: cut everything after the first question mark."""
    head, mark, _ = text.partition("?")
    return head + mark
