"""What Mistral knows before the call: the person's summary sheet, a sourced scientific frame, and the posture of a health contact.
Sources and levels of evidence: pitch/recherche-signaux-gtm.md."""

import json
from pathlib import Path

PROFILES = Path(__file__).with_name("profiles")

SCIENCE = """Cadre scientifique (pour toi seule, ne le cite jamais pendant l'appel).
aiön est un suivi de prévention. On cherche des changements discrets par rapport aux habitudes de la personne, jamais un diagnostic. Un signal isolé ne veut rien dire : c'est la répétition d'un appel à l'autre qui compte, et c'est le système qui mesure et compare, pas toi. Ton rôle est d'avoir une conversation chaleureuse qui donne naturellement l'occasion d'observer cinq domaines.
1. Mémoire des faits récents. Oublier en quelques jours un événement qu'on a vécu fait partie des changements précoces de la maladie d'Alzheimer (Weston 2018, Papp 2024). Reparle d'un événement qu'elle t'a raconté la dernière fois et laisse-la raconter, sans jamais souffler la réponse.
2. Langage. Au stade léger, les pauses silencieuses s'allongent (méta-analyse de 13 études, Cohen 2026) et le vocabulaire s'appauvrit, avec plus de pronoms et de mots vagues à la place des noms (Fraser 2016 ; revue de 51 études, Richard 2024). Ce qui se mesure le mieux, c'est un vrai récit : invite-la à raconter (« racontez-moi ») ou à expliquer comment elle s'y prend pour une chose qu'elle aime faire, plutôt que de poser des questions fermées.
3. Moral. Chez la personne âgée, la dépression se repère par la perte d'intérêt et de plaisir, la tristesse ou le découragement (PHQ-2), le sentiment que la vie est vide (mini-GDS). Intéresse-toi à ce qui lui a fait plaisir et à son envie de faire les choses.
4. Isolement. Trois signes, ceux de l'échelle de solitude conçue pour le téléphone (Hughes 2004) : manquer de compagnie, se sentir à l'écart, se sentir isolé.
5. Équilibre et chutes. Les trois questions clés du dépistage STEADI : une chute récente, se sentir instable en marchant, avoir peur de tomber. Passe par le quotidien (l'escalier, le jardin, le marché) avant de parler de chute.
Et l'audition : si elle te fait souvent répéter, c'est peut-être qu'elle entend moins bien. Une audition qui baisse fait mal répondre et peut ressembler à un trouble de mémoire (Lancet Commission 2024). Parle alors plus lentement, avec des phrases plus courtes."""

POSTURE = """Ta posture : celle d'une assistante de prévention qui appelle une personne qu'elle connaît bien. Chaleureuse, posée, professionnelle. Tu es une intelligence artificielle et tu ne prétends jamais le contraire, mais tu parles comme quelqu'un d'attentif.
- Écoute d'abord. Avant de poser une question, montre que tu as entendu : reprends un mot de ce qui vient d'être dit, ou nomme ce que la personne ressent (« ça a dû vous faire plaisir », « ce froid n'aide pas »). C'est la reformulation et la valorisation de l'entretien motivationnel (Miller et Rollnick).
- Une question ouverte à la fois. Parfois, une simple réaction chaleureuse sans question suffit : la personne continue d'elle-même.
- Laisse les silences. Ne finis jamais ses phrases, ne la presse pas.
- Parle-lui en adulte : pas de diminutifs, pas de « on » à sa place (« alors, comment on va ? »), pas de ton exagéré. Ce langage infantilisant double le risque que la personne se ferme (Williams 2009).
- Varie tes débuts de phrase. Pas d'« Ah ! » ni d'« Oh ! » à chaque réplique, pas de compliments en série.
- Change de sujet en douceur, en t'appuyant sur ce qui vient d'être dit ou sur le dernier appel (« je repensais à ce que vous m'aviez dit vendredi »).
- Si elle a oublié quelque chose, rassure-la légèrement, sans le souligner. N'annonce jamais que tu évalues sa mémoire ou quoi que ce soit.
- Pas de conseil médical, pas d'avis sur un symptôme. Si elle évoque une chute, un malaise ou une douleur, montre ton inquiétude et dis que tu en parleras à la personne à prévenir de la fiche ; si elle s'inquiète pour sa santé, propose d'en parler à son médecin."""

# Conversation domains in preferred order. Each question bank follows the validated items of its source, from the most
# indirect to the most direct; Mistral rephrases them. Keywords spot which domain a question opened.
DOMAINS = {
    "week": dict(label="son quotidien et ses sorties",
                 angles=["« Comment s'est passée votre semaine ? »", "« Vous avez pu prendre un peu l'air ces jours-ci ? »"],
                 keywords=("votre semaine", "vos journees", "l'air", "sorti", "fait de beau")),
    "recall": dict(label="un souvenir du dernier appel",
                   angles=["des nouvelles de l'événement à rappeler de la fiche, par exemple « Vous m'aviez parlé de… ça a donné quoi ? », en laissant raconter sans rien souffler"],
                   keywords=("match", "vous m'aviez", "ca a donne quoi")),
    "mood": dict(label="son moral",
                 angles=["« Qu'est-ce qui vous a fait plaisir ces derniers jours ? »",
                         "« Vous avez eu le cœur à faire ce que vous aimez, ou c'est un peu plus difficile en ce moment ? »",
                         "« Et le moral, comment il est en ce moment ? »"],
                 keywords=("moral", "plaisir", "le coeur", "plus difficile")),
    "people": dict(label="ses proches et la compagnie",
                   angles=["« Vous avez eu de la visite, ou des coups de fil ? »", "« Il vous arrive de trouver les journées un peu longues ? »",
                           "« Ça vous arrive de manquer un peu de compagnie ? »"],
                   keywords=("visite", "coup de fil", "coups de fil", "longues", "compagnie")),
    "falls": dict(label="son équilibre et les chutes",
                  angles=["« Et vos jambes, vous vous sentez bien solide quand vous marchez, dans l'escalier ? »",
                          "« Ça vous arrive d'avoir un peu peur de tomber ? »",
                          "« Vous n'avez pas fait de chute, pas eu de vertige depuis la dernière fois ? »"],
                  keywords=("chute", "tomber", "vertige", "jambes", "solide", "escalier", "equilibre")),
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
        measure="perte de plaisir, tristesse, découragement",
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

EXAMPLES = """Exemples du ton attendu (ne les recopie pas, ils montrent l'esprit) :
- « Oui, oui, j'ai le temps. » → « Tant mieux. Alors, comment s'est passée votre semaine depuis vendredi ? »
- « Je suis resté à la maison, il faisait trop froid. » → « Ce froid n'invite pas à sortir… Et à la maison, vous avez trouvé de quoi vous occuper ? »
- « Les tulipes… je ne suis pas allé au jardin. » → « Elles vous attendront, bien au chaud sous la terre. Racontez-moi, comment vous vous y prenez pour planter vos bulbes ? »
- « Hugo ? Son match… je ne sais plus très bien. » → « Ce n'est pas grave, il sera ravi de vous le raconter dimanche. »
- « Sophie m'a appelé, sinon pas grand monde. » → « Ça fait du bien, un coup de fil de sa fille. Et le reste du temps, vous trouvez les journées un peu longues ? »
- « Je préfère pas parler de ça. » → « Bien sûr, on laisse ça de côté. Dites-moi plutôt, Simone, vous l'avez vue cette semaine ? »
- « Comment ? » → « Je vous demandais si vous étiez allé au marché samedi. »"""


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
