from dataclasses import dataclass, field
from datetime import date

import pandas as pd

from backend.signals.trajectory import analyze

CREATININE_CONFOUNDERS = {"creatine", "intense_exercise", "high_protein_diet", "dehydration", "nsaids"}

CONFIRMATION_TESTS = {
    "rein": "rapport albumine/créatinine urinaire (RAC) et contrôle du DFG dans 3 mois",
    "foie": "FibroScan (élastométrie hépatique) ou test ELF",
    "glycemie": "HbA1c (hémoglobine glyquée)",
}

CONTEXT_LABELS = {
    "creatine": "supplémentation en créatine",
    "intense_exercise": "sport intense avant les prélèvements",
    "high_protein_diet": "alimentation très riche en protéines",
    "dehydration": "hydratation insuffisante",
    "nsaids": "prise régulière d'anti-inflammatoires",
    "diabetes_family_history": "antécédents familiaux de diabète",
    "alcohol": "consommation d'alcool",
    "medication_other": "autre traitement",
    "none": "aucun facteur particulier",
}

MARKER_LABELS = {
    "egfr": "DFG estimé (fonction rénale)",
    "creatinine": "créatinine",
    "glucose": "glycémie à jeun",
    "tyg": "indice TyG (résistance à l'insuline)",
    "fib4": "score FIB-4 (fibrose du foie)",
    "alt": "ALAT",
    "ast": "ASAT",
    "platelets": "plaquettes",
    "tg": "triglycérides",
    "hdl": "HDL",
    "sbp": "tension systolique",
}


@dataclass
class PatientSession:
    patient_id: str
    sex: str
    labs: pd.DataFrame
    analysis: dict = field(default_factory=dict)
    context: dict = field(default_factory=dict)
    events: list = field(default_factory=list)

    def __post_init__(self):
        self.analysis = analyze(self.labs, self.sex)


def _adjusted_alerts(session: PatientSession) -> list[dict]:
    confounders = CREATININE_CONFOUNDERS & set(session.context)
    alerts = []
    for alert in session.analysis["alerts"]:
        alert = dict(alert)
        tests = [CONFIRMATION_TESTS[alert["radar"]]]
        if alert["radar"] == "rein" and confounders:
            tests.append("dosage de la cystatine C (non influencée par la masse musculaire ni la créatine)")
            if alert["pattern"] == "saut_recent":
                alert["severity"] = "à recontrôler"
                alert["context_effect"] = "La hausse récente de créatinine s'explique probablement par le contexte déclaré."
            else:
                alert["context_effect"] = (
                    "Le contexte déclaré peut gonfler le dernier bilan, mais pas la baisse progressive sur plusieurs années."
                )
        alert["confirmation_tests"] = tests
        alerts.append(alert)
    return alerts


SIGNAL_SUMMARIES = {
    ("rein", "declin_progressif"): "la fonction des reins baisse régulièrement depuis plusieurs bilans, plus vite que l'âge ne l'explique",
    ("rein", "saut_recent"): "seuls le ou les derniers bilans montrent une hausse soudaine de la créatinine ; avant, les reins étaient stables",
    ("foie", "declin_progressif"): "les enzymes du foie et le score de fibrose montent doucement depuis plusieurs bilans",
    ("glycemie", "declin_progressif"): "la glycémie et les triglycérides montent doucement depuis plusieurs bilans, tout en restant dans la norme",
}


def get_overview(session: PatientSession) -> dict:
    labs = session.labs
    alerts = _adjusted_alerts(session)
    return {
        "resume": "; ".join(SIGNAL_SUMMARIES[(a["radar"], a["pattern"])] for a in alerts)
        or "aucun signal : les bilans sont stables et cohérents avec l'âge, rien à surveiller de particulier",
        "patient_id": session.patient_id,
        "nb_bilans": len(labs),
        "premier_bilan": str(labs["date"].min())[:10],
        "dernier_bilan": str(labs["date"].max())[:10],
        "age_actuel": int(labs["age"].max()),
        "alertes": alerts,
        "contexte_declare": session.context,
    }


def get_trajectory(session: PatientSession, marker: str) -> dict:
    data = session.analysis["markers"][marker]
    session.events.append({"type": "focus", "marker": marker})
    points = data["points"]
    return {
        "marqueur": MARKER_LABELS.get(marker, marker),
        "valeurs": [f"{p['date'][:7]}: {p['value']:.2f}" for p in points],
        "norme_labo": data["range"],
        "baseline_personnelle": data["baseline"],
        "pente_par_an": data["slope"],
        "intervalle_pente_90": data["slope_ci"],
        "tous_dans_la_norme_labo": all(
            (data["range"][0] is None or p["value"] >= data["range"][0])
            and (data["range"][1] is None or p["value"] <= data["range"][1])
            for p in points
        ),
    }


def record_context(session: PatientSession, factor: str, present: bool, details: str = "") -> dict:
    if not present:
        return {"contexte_enregistre": None, "alertes_mises_a_jour": _adjusted_alerts(session)}
    session.context[factor] = details
    session.events.append({"type": "context", "factor": factor})
    return {"contexte_enregistre": factor, "alertes_mises_a_jour": _adjusted_alerts(session)}


def generate_letter(session: PatientSession) -> dict:
    alerts = _adjusted_alerts(session)
    overview = get_overview(session)
    lines = [
        f"Paris, le {date.today():%d/%m/%Y}",
        "",
        "Docteur,",
        "",
        f"aiön a analysé {overview['nb_bilans']} bilans biologiques de votre patient(e) "
        f"({overview['premier_bilan'][:4]}–{overview['dernier_bilan'][:4]}), en comparant chaque marqueur "
        "à sa propre trajectoire plutôt qu'aux seules normes de laboratoire.",
        "",
    ]
    for alert in alerts:
        lines.append(f"• Signal {alert['radar']} ({alert['severity']}) : {alert['reason']}")
        if alert.get("projected_stage3"):
            lines.append(f"  Projection linéaire du DFG sous 60 mL/min/1,73m² : {alert['projected_stage3'][:7]}.")
        if alert.get("context_effect"):
            lines.append(f"  Contexte : {alert['context_effect']}")
        lines.append(f"  Examen de confirmation suggéré : {' ; '.join(alert['confirmation_tests'])}.")
    if session.context:
        lines += ["", "Contexte déclaré par le patient : " + ", ".join(CONTEXT_LABELS[f] for f in session.context) + "."]
    lines += [
        "",
        "Ces éléments sont des signaux de dépistage, pas un diagnostic. Ils sont transmis pour votre appréciation clinique.",
        "",
        "Bien confraternellement,",
        "aiön — synthèse générée à la demande du patient",
    ]
    letter = "\n".join(lines)
    session.events.append({"type": "letter", "text": letter})
    return {"lettre_generee": True, "nb_signaux": len(alerts)}


TOOL_SCHEMAS = [
    {
        "name": "get_overview",
        "description": "Vue d'ensemble du patient : nombre de bilans, période couverte, alertes actuelles (déjà ajustées au contexte déclaré). Appeler en premier.",
        "input_schema": {"type": "object", "properties": {}, "required": [], "additionalProperties": False},
    },
    {
        "name": "get_trajectory",
        "description": "Série complète d'un marqueur : valeurs datées, norme labo, baseline personnelle, pente annuelle robuste. Affiche aussi la courbe à l'écran du patient.",
        "input_schema": {
            "type": "object",
            "properties": {"marker": {"type": "string", "enum": list(MARKER_LABELS)}},
            "required": ["marker"],
            "additionalProperties": False,
        },
    },
    {
        "name": "record_context",
        "description": "Enregistre la réponse du patient sur un facteur qui peut fausser un marqueur, et renvoie les alertes recalculées. present=true seulement si la personne CONFIRME le facteur ; si elle dit non ou ne sait pas, present=false.",
        "input_schema": {
            "type": "object",
            "properties": {
                "factor": {
                    "type": "string",
                    "enum": sorted(CREATININE_CONFOUNDERS) + ["none", "diabetes_family_history", "alcohol", "medication_other"],
                },
                "present": {"type": "boolean"},
                "details": {"type": "string"},
            },
            "required": ["factor", "present", "details"],
            "additionalProperties": False,
        },
    },
    {
        "name": "generate_letter",
        "description": "Génère la lettre destinée au médecin traitant (courbes, signaux, examens de confirmation). À appeler quand le patient l'accepte.",
        "input_schema": {"type": "object", "properties": {}, "required": [], "additionalProperties": False},
    },
]

TOOL_FUNCTIONS = {
    "get_overview": get_overview,
    "get_trajectory": get_trajectory,
    "record_context": record_context,
    "generate_letter": generate_letter,
}


MISTRAL_TOOLS = [
    {"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["input_schema"]}}
    for t in TOOL_SCHEMAS
]
