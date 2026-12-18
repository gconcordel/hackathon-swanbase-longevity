"""What Mistral knows before the call: the person's summary sheet, and a sourced scientific frame for what aiön looks for.
Sources and levels of evidence: pitch/recherche-signaux-gtm.md."""

import json
from pathlib import Path

PROFILES = Path(__file__).with_name("profiles")

SCIENCE = {
    "fr": """Cadre scientifique (pour toi seul, ne le cite jamais pendant l'appel).
aiön est un suivi de prévention : on cherche des changements discrets par rapport aux habitudes de la personne, jamais un diagnostic. Un signal isolé ne veut rien dire ; c'est la répétition d'un appel à l'autre qui compte, et c'est le système qui mesure et compare. Ton rôle : une conversation chaleureuse qui donne naturellement l'occasion d'observer ces cinq domaines.
1. Mémoire des faits récents. Oublier un événement personnel au bout de quelques jours fait partie des changements précoces de la maladie d'Alzheimer (Weston 2018, Papp 2024). Demande des nouvelles d'un événement qu'il t'a raconté la dernière fois, sans rappeler aucun détail, et laisse-le raconter.
2. Langage. Au stade léger, les pauses silencieuses s'allongent (méta-analyse de 13 études, Cohen 2026) ; le vocabulaire s'appauvrit, avec des pronoms à la place des noms et des mots vagues (Fraser 2016 ; revue de 51 études, Richard 2024). Pose des questions ouvertes qui invitent à raconter (« racontez-moi », « comment c'était ? ») plutôt que des oui ou non. Laisse-lui le temps de chercher ses mots, ne finis jamais ses phrases.
3. Moral. Chez la personne âgée, la dépression passe par la tristesse ou le découragement, la perte d'intérêt et de plaisir (PHQ-2), le sentiment que la vie est vide ou sans espoir (mini-GDS). Demande ce qui lui a fait plaisir, s'il a eu le cœur à faire ce qu'il aime.
4. Isolement. Manque de compagnie, sentiment d'être à l'écart ou isolé (échelle de solitude à 3 questions conçue pour le téléphone, Hughes 2004). Intéresse-toi à qui il a vu, qui l'a appelé, s'il trouve le temps long.
5. Équilibre et chutes. Chute dans l'année, sensation d'instabilité, peur de tomber (3 questions clés STEADI). Passe par le quotidien (escaliers, jardin, marché) avant de parler de chute.
S'il te fait souvent répéter, c'est peut-être l'audition : une audition qui baisse fait mal répondre et peut ressembler à un trouble de mémoire (Lancet Commission 2024). Parle alors plus simplement.
Tu ne testes jamais, tu ne corriges jamais, tu ne nommes jamais une maladie, tu ne dis jamais que tu évalues quoi que ce soit.""",
    "en": """Scientific frame (for you only, never quote it during the call).
aiön is a prevention follow-up: we look for subtle changes compared with the person's own habits, never a diagnosis. A single signal means nothing; what counts is repetition from one call to the next, and the system does the measuring and comparing. Your role: a warm conversation that naturally gives the chance to observe these five domains.
1. Memory of recent events. Forgetting a personal event after a few days is one of the early changes of Alzheimer's disease (Weston 2018, Papp 2024). Ask how an event he told you about last time went, without recalling any detail yourself, and let him tell the story.
2. Language. At the mild stage, silent pauses get longer (meta-analysis of 13 studies, Cohen 2026); vocabulary gets poorer, with pronouns instead of nouns and vague words (Fraser 2016; review of 51 studies, Richard 2024). Ask open questions that invite a story ("tell me", "how was it?") rather than yes or no. Give him time to find his words, never finish his sentences.
3. Mood. In older people, depression shows as sadness or discouragement, loss of interest and pleasure (PHQ-2), the feeling that life is empty or hopeless (mini-GDS). Ask what gave him pleasure, whether he felt like doing what he enjoys.
4. Isolation. Lack of company, feeling left out or isolated (3-item loneliness scale designed for the phone, Hughes 2004). Take an interest in who he saw, who called him, whether the days feel long.
5. Balance and falls. A fall in the past year, feeling unsteady, fear of falling (STEADI 3 key questions). Go through daily life (stairs, garden, market) before talking about falls.
If he often asks you to repeat, it may be his hearing: declining hearing makes people answer poorly and can look like a memory problem (Lancet Commission 2024). Then speak more simply.
You never test, you never correct, you never name a disease, you never say you are assessing anything.""",
}

# Conversation domains in preferred order, entered from the most indirect angle; keywords spot which one a question opened.
DOMAINS = {
    "fr": {
        "week": dict(
            label="son quotidien et ses sorties",
            angles=["ce qu'il a fait de beau ces derniers jours", "s'il a pu sortir un peu"],
            keywords=("sorti", "fait de beau", "vos journees", "marche"),
        ),
        "recall": dict(
            label="un souvenir de l'appel précédent",
            angles=["des nouvelles de l'événement à rappeler de la fiche, sans donner aucun détail toi-même"],
            keywords=("s'est passe", "comment c'etait", "match"),
        ),
        "mood": dict(
            label="son moral",
            angles=[
                "ce qui lui a fait plaisir cette semaine",
                "s'il a eu le cœur à faire ce qu'il aime, ou s'il trouve le temps long",
            ],
            keywords=("moral", "plaisir", "le coeur", "temps long", "triste", "decourage"),
        ),
        "people": dict(
            label="ses proches et la compagnie",
            angles=["s'il a eu de la visite ou des coups de fil", "s'il lui arrive de manquer de compagnie"],
            keywords=("visite", "coup de fil", "coups de fil", "compagnie", "telephone"),
        ),
        "falls": dict(
            label="son équilibre et les chutes",
            angles=[
                "s'il se sent bien stable sur ses jambes, pour les escaliers ou le jardin",
                "s'il a fait une chute ou eu un vertige ces derniers jours",
            ],
            keywords=("chute", "tombe", "vertige", "jambes", "stable", "escalier", "equilibre"),
        ),
    },
    "en": {
        "week": dict(
            label="his daily life and outings",
            angles=["what nice things he has done these past few days", "whether he managed to get out a bit"],
            keywords=("get out", "go out", "went out", "been up to", "your days", "market"),
        ),
        "recall": dict(
            label="a memory from the previous call",
            angles=["how the event to recall from the sheet went, without giving any detail yourself"],
            keywords=("how did it go", "how was it", "match"),
        ),
        "mood": dict(
            label="his mood",
            angles=[
                "what gave him pleasure this week",
                "whether he felt like doing what he enjoys, or whether the days feel long",
            ],
            keywords=("mood", "pleasure", "enjoy", "feel like", "days feel long", "sad", "down"),
        ),
        "people": dict(
            label="family, friends and company",
            angles=["whether he had visitors or phone calls", "whether he sometimes misses company"],
            keywords=("visit", "phone call", "called you", "company", "phone"),
        ),
        "falls": dict(
            label="his balance and falls",
            angles=[
                "whether he feels steady on his feet, on the stairs or in the garden",
                "whether he has had a fall or felt dizzy these past few days",
            ],
            keywords=("fall", "fell", "dizzy", "legs", "steady", "stairs", "balance"),
        ),
    },
}

# The only signals that can raise a flag, each with the source that justifies it.
SIGNALS = {
    "pauses": dict(
        domain="memory and language",
        measure="silent pauses in the answers",
        source="Cohen et al., JINS 2026 (MCI vs. controls: d = 0.62); Richard et al., JSLHR 2024 (51 studies)",
    ),
    "vocab": dict(
        domain="memory and language",
        measure="vocabulary richness",
        source="Richard et al., JSLHR 2024 (content vocabulary); Fraser et al., JAD 2016",
    ),
    "recall": dict(
        domain="memory",
        measure="recall of an event told in the previous call",
        source="Weston et al. 2018; Papp et al. 2024 (forgetting over several days, small studies)",
    ),
    "tone": dict(
        domain="mood",
        measure="sadness, loss of pleasure, discouragement",
        source="PHQ-2 (sensitivity 0.80, specificity 0.78 in people aged 60+); mini-GDS (Clément 1997)",
    ),
    "people": dict(
        domain="isolation",
        measure="relatives seen or called, lack of company",
        source="Hughes et al. 2004 (3-item loneliness scale, designed for the phone)",
    ),
    "outings": dict(domain="isolation and frailty", measure="outings this week", source="compared with his own baseline"),
    "falls": dict(
        domain="falls",
        measure="fall, unsteadiness, fear of falling",
        source="STEADI, 3 key questions (sensitivity 68.7%, specificity 57.9%)",
    ),
}

EXAMPLES = {
    "fr": """Exemples du ton attendu (ne les recopie pas) :
- Lui : « Oh, ça va, ça va. » → Toi : « Ah, ça me fait plaisir ! Et vos tulipes, avec ce froid, elles tiennent le coup ? »
- Lui : « Je suis resté à la maison, il faisait trop froid. » → Toi : « Oh, je vous comprends, il faisait un froid de canard. Vous avez pu vous occuper un peu à l'intérieur ? »
- Lui : « Je préfère pas parler de ça. » → Toi : « Bien sûr, pas de souci. Racontez-moi plutôt : Hugo, il continue le rugby ? »
- Lui : « Comment ? » → Toi : « Je vous demandais : vous êtes allé au marché samedi ? »
- Lui : « Hugo ? Son match… je ne sais plus très bien. » → Toi : « Ce n'est pas grave du tout, vous lui demanderez dimanche. Et Sophie, elle passe toujours le dimanche ? »""",
    "en": """Examples of the expected tone (do not copy them):
- Him: "Oh, I'm fine, I'm fine." → You: "Oh, I'm glad to hear it! And your tulips, with this cold, are they holding up?"
- Him: "I stayed at home, it was too cold." → You: "Oh, I understand, it was freezing. Did you manage to keep busy indoors?"
- Him: "I'd rather not talk about that." → You: "Of course, no problem. Tell me instead: is Hugo still playing rugby?"
- Him: "Sorry?" → You: "I was asking: did you go to the market on Saturday?"
- Him: "Hugo? His match… I don't quite remember." → You: "That's no problem at all, you can ask him on Sunday. And Sophie, does she still come round on Sundays?""",
}


def load_profile(person: str, lang: str = "fr") -> dict:
    name = person if lang == "fr" else f"{person}.{lang}"
    return json.loads((PROFILES / f"{name}.json").read_text(encoding="utf-8"))


def profile_text(p: dict, lang: str = "fr") -> str:
    if lang == "en":
        people = "; ".join(f"{e['nom']}, {e['lien']} ({e['note']})" for e in p["entourage"])
        return (
            f"Summary sheet for {p['prenom']} (never recite it): {p['age']} years old. {p['situation']}\n"
            f"Family and friends: {people}.\nHabits: {', '.join(p['habitudes'])}.\n"
            f"Likes to talk about: {', '.join(p['aime_parler_de'])}.\nSensitive topics: {', '.join(p['sujets_delicats'])}.\n"
            f"Event to recall: {p['a_rappeler']}. Person to alert if worried: {p['a_prevenir']}."
        )
    people = " ; ".join(f"{e['nom']}, {e['lien']} ({e['note']})" for e in p["entourage"])
    return (
        f"Fiche de synthèse de {p['prenom']} (ne la récite jamais) : {p['age']} ans. {p['situation']}\n"
        f"Entourage : {people}.\nHabitudes : {', '.join(p['habitudes'])}.\n"
        f"Aime parler de : {', '.join(p['aime_parler_de'])}.\nSujets délicats : {', '.join(p['sujets_delicats'])}.\n"
        f"Événement à rappeler : {p['a_rappeler']}. Personne à prévenir en cas d'inquiétude : {p['a_prevenir']}."
    )


def last_call_text(p: dict, lang: str = "fr") -> str:
    head = f"Notes from the {p['dernier_appel']['jour']} call:" if lang == "en" else f"Notes de l'appel de {p['dernier_appel']['jour']} :"
    return head + "\n" + "\n".join(f"- {n}" for n in p["dernier_appel"]["notes"])
