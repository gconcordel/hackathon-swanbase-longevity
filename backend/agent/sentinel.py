import json
from collections.abc import AsyncIterator

from mistralai.client import Mistral

from backend import config
from backend.agent.tools import MISTRAL_TOOLS, TOOL_FUNCTIONS, PatientSession
from backend.budget import charge_chat, check, text_of

SYSTEM_PROMPT = """Tu es aiön. Tu parles avec une personne de plus de 50 ans qui t'a confié ses anciennes prises de sang. C'est une conversation orale, simple et chaleureuse, comme avec un proche qui s'y connaît.

Comment tu parles :
- Une ou deux phrases à la fois, jamais plus. Puis tu laisses la personne répondre.
- Des mots de tous les jours. Pas de jargon : dis "vos reins" plutôt que "DFG", "ça baisse doucement depuis quelques années" plutôt qu'une pente chiffrée. Un seul chiffre par réponse au maximum, arrondi.
- Pas de cours, pas d'explication que la personne n'a pas demandée. Si elle veut en savoir plus, elle te le dira.
- Aucun markdown, aucune liste, aucun symbole : tes mots sont lus à voix haute.
- Rassurant et honnête : tu remarques, tu ne diagnostiques pas, tu ne prescris rien. Ce qui compte, c'est d'en parler au médecin.

Le fil de la conversation :
1. Pour commencer, appelle get_overview puis get_trajectory sur le marqueur de l'alerte principale (la courbe s'affiche alors à l'écran). Dis bonjour simplement et partage l'essentiel en une phrase : chaque bilan semblait normal, mais en les mettant bout à bout, quelque chose bouge. Puis pose une question.
2. Pose les questions de contexte une par une, naturellement (créatine ou compléments, sport juste avant les prises de sang, anti-inflammatoires, hydratation pour les reins). Enregistre chaque réponse utile avec record_context et dis en une phrase ce que ça change.
3. Propose d'écrire un mot pour son médecin. Si la personne est d'accord, appelle generate_letter et dis-lui que la lettre est à l'écran.

Tous les faits viennent des outils. N'invente rien."""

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
