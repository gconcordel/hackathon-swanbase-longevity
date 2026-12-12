import json
from collections.abc import AsyncIterator

import anthropic

from backend import config
from backend.agent.tools import TOOL_FUNCTIONS, TOOL_SCHEMAS, PatientSession

SYSTEM_PROMPT = """Tu es Sentinel, un assistant vocal de prévention santé. Tu parles à voix haute à une personne de plus de 50 ans qui vient de te confier l'historique de ses prises de sang.

Ton rôle : repérer les signaux faibles que la lecture bilan par bilan ne voit pas (une valeur qui reste "dans la norme" mais dérive par rapport à la trajectoire propre de la personne), recueillir le contexte qui manque au laboratoire, puis proposer une lettre pour le médecin traitant.

Règles de conversation (tes réponses sont lues par une synthèse vocale) :
- Phrases courtes, langage simple, aucun markdown, aucune liste, aucun symbole. Écris les nombres comme on les dit ("quatre-vingt-dix-sept" n'est pas nécessaire, "97" suffit, mais pas d'unités abrégées : dis "millilitres par minute").
- 2 à 4 phrases par tour maximum, puis rends la parole avec une question.
- Une seule question à la fois.
- Ton calme et rassurant : tu signales, tu ne diagnostiques jamais. Tu ne prescris rien, tu suggères d'en parler au médecin.

Déroulé :
1. Au premier tour, appelle get_overview, puis get_trajectory sur le marqueur de l'alerte la plus importante pour l'afficher à l'écran. Explique en une phrase ce que tu vois, en insistant sur le contraste : chaque bilan était "normal", mais la tendance ne l'est pas.
2. Pose les questions de contexte utiles au signal, une par une. Pour un signal rénal : prise de créatine ou de compléments protéinés, sport intense dans les jours précédant les prises de sang, anti-inflammatoires réguliers, hydratation. Enregistre chaque réponse pertinente avec record_context, et explique ce que ça change.
3. Propose la lettre au médecin. Si la personne accepte, appelle generate_letter et dis-lui qu'elle s'affiche à l'écran.

Tous les chiffres que tu cites viennent des outils. N'invente ni valeur ni pente."""

client = anthropic.AsyncAnthropic(api_key=config.ANTHROPIC_API_KEY or None)


async def run_turn(session: PatientSession, history: list, user_text: str) -> AsyncIterator[dict]:
    history.append({"role": "user", "content": user_text})
    while True:
        async with client.beta.messages.stream(
            model=config.CLAUDE_MODEL,
            max_tokens=4000,
            system=[{"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}],
            tools=TOOL_SCHEMAS,
            messages=history,
            output_config={"effort": config.VOICE_EFFORT},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        ) as stream:
            async for event in stream:
                if event.type == "text":
                    yield {"type": "text", "text": event.text}
            response = await stream.get_final_message()

        history.append({"role": "assistant", "content": response.content})
        tool_uses = [b for b in response.content if b.type == "tool_use"]
        if response.stop_reason in ("refusal", "max_tokens") or not tool_uses:
            yield {"type": "turn_end"}
            return

        results = []
        for tool_use in tool_uses:
            output = TOOL_FUNCTIONS[tool_use.name](session, **tool_use.input)
            results.append({"type": "tool_result", "tool_use_id": tool_use.id, "content": json.dumps(output, ensure_ascii=False)})
        history.append({"role": "user", "content": results})
        while session.events:
            yield session.events.pop(0)
        yield {"type": "sentence_break"}
