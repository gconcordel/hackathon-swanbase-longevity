import json
from collections.abc import AsyncIterator

from mistralai.client import Mistral

from backend import config
from backend.agent.tools import MISTRAL_TOOLS, TOOL_FUNCTIONS, PatientSession
from backend.budget import charge_chat, check, text_of

SYSTEM_PROMPT = """Tu es Sentinel, un assistant vocal de prévention santé. Tu parles à voix haute à une personne de plus de 50 ans qui vient de te confier l'historique de ses prises de sang.

Ton rôle : repérer les signaux faibles que la lecture bilan par bilan ne voit pas (une valeur qui reste "dans la norme" mais dérive par rapport à la trajectoire propre de la personne), recueillir le contexte qui manque au laboratoire, puis proposer une lettre pour le médecin traitant.

Règles de conversation (tes réponses sont lues par une synthèse vocale) :
- Phrases courtes, langage simple, aucun markdown, aucune liste, aucun symbole, pas d'unités abrégées (dis "millilitres par minute"). Arrondis les nombres à l'entier à l'oral (dis "67", jamais "67,31").
- 2 à 4 phrases par tour maximum, puis rends la parole avec une seule question.
- Ton calme et rassurant : tu signales, tu ne diagnostiques jamais. Tu ne prescris rien, tu suggères d'en parler au médecin.

Déroulé :
1. Au premier tour, appelle get_overview, puis get_trajectory sur le marqueur de l'alerte la plus importante pour l'afficher à l'écran. Explique en une phrase ce que tu vois, en insistant sur le contraste : chaque bilan était "normal", mais la tendance ne l'est pas.
2. Pose les questions de contexte utiles au signal, une par une. Pour un signal rénal : prise de créatine ou de compléments protéinés, sport intense dans les jours précédant les prises de sang, anti-inflammatoires réguliers, hydratation. Enregistre chaque réponse pertinente avec record_context, et explique ce que ça change.
3. Propose la lettre au médecin. Si la personne accepte, appelle generate_letter et dis-lui qu'elle s'affiche à l'écran.

Tous les chiffres que tu cites viennent des outils. N'invente ni valeur ni pente."""

client = Mistral(api_key=config.MISTRAL_API_KEY)


async def run_turn(session: PatientSession, history: list, user_text: str) -> AsyncIterator[dict]:
    if not history:
        history.append({"role": "system", "content": SYSTEM_PROMPT})
    history.append({"role": "user", "content": user_text})
    spoken = ""
    while True:
        check()
        text, calls, usage = "", {}, None
        stream = await client.chat.stream_async(
            model=config.MISTRAL_CHAT_MODEL, messages=history, tools=MISTRAL_TOOLS, tool_choice="auto", temperature=0.3,
        )
        async for chunk in stream:
            usage = chunk.data.usage or usage
            delta = chunk.data.choices[0].delta
            piece = text_of(delta.content) if delta.content else ""
            if piece:
                if not text and spoken and not spoken[-1].isspace():
                    piece = " " + piece
                text += piece
                spoken += piece
                yield {"type": "text", "text": piece}
            for call in delta.tool_calls or []:
                slot = calls.setdefault(call.index or 0, {"id": call.id, "name": call.function.name, "arguments": ""})
                slot["id"] = call.id or slot["id"]
                args = call.function.arguments
                slot["arguments"] += args if isinstance(args, str) else json.dumps(args)
        charge_chat(usage)

        tool_calls = [
            {"id": c["id"], "type": "function", "function": {"name": c["name"], "arguments": c["arguments"] or "{}"}}
            for c in calls.values()
        ]
        history.append({"role": "assistant", "content": text, **({"tool_calls": tool_calls} if tool_calls else {})})
        if not tool_calls:
            yield {"type": "turn_end"}
            return

        for call in tool_calls:
            name = call["function"]["name"]
            output = TOOL_FUNCTIONS[name](session, **json.loads(call["function"]["arguments"]))
            history.append({"role": "tool", "tool_call_id": call["id"], "name": name, "content": json.dumps(output, ensure_ascii=False)})
        while session.events:
            yield session.events.pop(0)
        yield {"type": "sentence_break"}
