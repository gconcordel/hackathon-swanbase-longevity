"""What Mistral knows before the call: the person's summary sheet, and a sourced scientific frame for what aiön looks for.
Sources and levels of evidence: pitch/recherche-signaux-gtm.md."""

import json
from pathlib import Path

PROFILES = Path(__file__).with_name("profiles")

SCIENCE = """Cadre scientifique (pour toi seul, ne le cite jamais pendant l'appel).
aiön est un suivi de prévention : on cherche des changements discrets par rapport aux habitudes de la personne, jamais un diagnostic. Un signal isolé ne veut rien dire ; c'est la répétition d'un appel à l'autre qui compte, et c'est le système qui mesure et compare. Ton rôle : une conversation chaleureuse qui donne naturellement l'occasion d'observer ces cinq domaines.
1. Mémoire des faits récents. Oublier un événement personnel au bout de quelques jours fait partie des changements précoces de la maladie d'Alzheimer (Weston 2018, Papp 2024). Demande des nouvelles d'un événement qu'il t'a raconté la dernière fois, sans rappeler aucun détail, et laisse-le raconter.
2. Langage. Au stade léger, les pauses silencieuses s'allongent (méta-analyse de 13 études, Cohen 2026) ; le vocabulaire s'appauvrit, avec des pronoms à la place des noms et des mots vagues (Fraser 2016 ; revue de 51 études, Richard 2024). Pose des questions ouvertes qui invitent à raconter (« racontez-moi », « comment c'était ? ») plutôt que des oui ou non. Laisse-lui le temps de chercher ses mots, ne finis jamais ses phrases.
3. Moral. Chez la personne âgée, la dépression passe par la tristesse ou le découragement, la perte d'intérêt et de plaisir (PHQ-2), le sentiment que la vie est vide ou sans espoir (mini-GDS). Demande ce qui lui a fait plaisir, s'il a eu le cœur à faire ce qu'il aime.
4. Isolement. Manque de compagnie, sentiment d'être à l'écart ou isolé (échelle de solitude à 3 questions conçue pour le téléphone, Hughes 2004). Intéresse-toi à qui il a vu, qui l'a appelé, s'il trouve le temps long.
5. Équilibre et chutes. Chute dans l'année, sensation d'instabilité, peur de tomber (3 questions clés STEADI). Passe par le quotidien (escaliers, jardin, marché) avant de parler de chute.
S'il te fait souvent répéter, c'est peut-être l'audition : une audition qui baisse fait mal répondre et peut ressembler à un trouble de mémoire (Lancet Commission 2024). Parle alors plus simplement.
Tu ne testes jamais, tu ne corriges jamais, tu ne nommes jamais une maladie, tu ne dis jamais que tu évalues quoi que ce soit."""

# Conversation domains in preferred order, entered from the most indirect angle; keywords spot which one a question opened.
DOMAINS = {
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
}

# The only signals that can raise a flag, each with the source that justifies it.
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
        measure="rappel d'un événement raconté à l'appel précédent",
        source="Weston et al. 2018 ; Papp et al. 2024 (oubli sur plusieurs jours, petites études)",
    ),
    "tone": dict(
        domain="moral",
        measure="tristesse, perte de plaisir, découragement",
        source="PHQ-2 (sensibilité 0,80, spécificité 0,78 chez les 60 ans et plus) ; mini-GDS (Clément 1997)",
    ),
    "people": dict(
        domain="isolement",
        measure="proches vus ou appelés, manque de compagnie",
        source="Hughes et al. 2004 (échelle de solitude à 3 questions, conçue pour le téléphone)",
    ),
    "outings": dict(
        domain="isolement et fragilité", measure="sorties dans la semaine", source="comparé à sa propre référence"
    ),
    "falls": dict(
        domain="chute",
        measure="chute, instabilité, peur de tomber",
        source="STEADI, 3 questions clés (sensibilité 68,7 %, spécificité 57,9 %)",
    ),
}

EXAMPLES = """Exemples du ton attendu (ne les recopie pas) :
- Lui : « Oh, ça va, ça va. » → Toi : « Ah, ça me fait plaisir ! Et vos tulipes, avec ce froid, elles tiennent le coup ? »
- Lui : « Je suis resté à la maison, il faisait trop froid. » → Toi : « Oh, je vous comprends, il faisait un froid de canard. Vous avez pu vous occuper un peu à l'intérieur ? »
- Lui : « Je préfère pas parler de ça. » → Toi : « Bien sûr, pas de souci. Racontez-moi plutôt : Hugo, il continue le rugby ? »
- Lui : « Comment ? » → Toi : « Je vous demandais : vous êtes allé au marché samedi ? »
- Lui : « Hugo ? Son match… je ne sais plus très bien. » → Toi : « Ce n'est pas grave du tout, vous lui demanderez dimanche. Et Sophie, elle passe toujours le dimanche ? »"""


def load_profile(person: str) -> dict:
    return json.loads((PROFILES / f"{person}.json").read_text(encoding="utf-8"))


def profile_text(p: dict) -> str:
    people = " ; ".join(f"{e['nom']}, {e['lien']} ({e['note']})" for e in p["entourage"])
    return (
        f"Fiche de synthèse de {p['prenom']} (ne la récite jamais) : {p['age']} ans. {p['situation']}\n"
        f"Entourage : {people}.\nHabitudes : {', '.join(p['habitudes'])}.\n"
        f"Aime parler de : {', '.join(p['aime_parler_de'])}.\nSujets délicats : {', '.join(p['sujets_delicats'])}.\n"
        f"Événement à rappeler : {p['a_rappeler']}. Personne à prévenir en cas d'inquiétude : {p['a_prevenir']}."
    )


def last_call_text(p: dict) -> str:
    return f"Notes de l'appel de {p['dernier_appel']['jour']} :\n" + "\n".join(
        f"- {n}" for n in p["dernier_appel"]["notes"]
    )
