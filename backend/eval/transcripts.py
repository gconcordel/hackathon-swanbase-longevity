import asyncio
from pathlib import Path

from backend.agent.sentinel import run_turn
from backend.agent.tools import _adjusted_alerts
from backend.api import OPENING, session_for

SCENARIOS = {
    "P-HERO": ("Vraie baisse rénale lente + créatine récente", [
        "Non, je n'ai rien remarqué, je me sens bien.",
        "Oui, je prends de la créatine depuis l'année dernière pour la salle de sport.",
        "Non, pas d'anti-inflammatoires.",
        "D'accord, préparez la lettre pour mon médecin.",
    ]),
    "P-084": ("Faux positif : créatine seule, reins sains", [
        "Non, rien de spécial.",
        "Oui, je prends de la créatine depuis quelques mois.",
        "Est-ce que c'est grave ?",
        "Oui, faites la lettre.",
    ]),
    "P-003": ("Patient en bonne santé, aucune alerte", [
        "Ah bon, donc tout va bien ?",
        "Est-ce que je dois faire quelque chose ?",
    ]),
}

OUT = Path(__file__).resolve().parents[2] / "pitch" / "transcripts.md"


async def run(patient_id: str, title: str, replies: list[str]) -> str:
    session = session_for(patient_id)
    session.context.clear()
    history: list = []
    letter = None
    lines = [f"## {patient_id} — {title}", ""]
    for user_text in [OPENING, *replies]:
        if user_text != OPENING:
            lines.append(f"**Patient :** {user_text}  ")
        text, tools = "", []
        async for event in run_turn(session, history, user_text):
            if event["type"] == "text":
                text += event["text"]
            if event["type"] == "letter":
                letter = event["text"]
            if event["type"] in ("focus", "context", "letter"):
                tools.append(event["type"] + (f":{event.get('marker') or event.get('factor')}" if event["type"] != "letter" else ""))
        lines.append(f"**aiön :** {text.strip()}" + (f"  \n_outils : {', '.join(tools)}_" if tools else "") + "  ")
        lines.append("")
    alerts = [(a["radar"], a["severity"], a["pattern"]) for a in _adjusted_alerts(session)]
    lines += [f"_Alertes finales : {alerts or 'aucune'}_", ""]
    if letter:
        lines += ["<details><summary>Lettre générée</summary>", "", "```", letter, "```", "</details>", ""]
    return "\n".join(lines)


async def main():
    parts = await asyncio.gather(*(run(pid, title, replies) for pid, (title, replies) in SCENARIOS.items()))
    OUT.write_text("# Conversations à relire (crédibilité médicale)\n\n" + "\n---\n\n".join(parts))
    print(OUT)


if __name__ == "__main__":
    asyncio.run(main())
