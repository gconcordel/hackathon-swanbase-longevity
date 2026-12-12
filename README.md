# Sentinel — le radar vocal des maladies silencieuses

Hackathon Swanbase Longévité.

9 malades rénaux chroniques sur 10 ne le savent pas. Le signal est pourtant déjà dans leurs prises de sang :
une fonction rénale (eGFR) qui baisse lentement, bilan après bilan, en restant « dans la norme ».
Sentinel lit l'historique de vos bilans, détecte les dérives par rapport à **votre** trajectoire,
vous pose à voix haute les questions de contexte qui manquent au labo, et vous remet une lettre prête pour votre médecin.

## Stack
- **Détection** : formules cliniques (CKD-EPI 2021, FIB-4, TyG) + pente robuste (Theil-Sen) + CUSUM — Python
- **Raisonnement** : Claude (tool use, le LLM explique, il ne calcule pas)
- **Voix** : Mistral Voxtral (STT + TTS streaming), push-to-talk
- **App** : FastAPI + Next.js

## Lancer
```bash
cp .env.example .env   # remplir les clés
uv sync
uv run python -m backend.eval.run_eval
uv run uvicorn backend.api:app --reload
cd frontend && npm install && npm run dev
```

## Résultats (eval sur cohorte synthétique calibrée NHANES)
_À venir._
