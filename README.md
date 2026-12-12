# Sentinel — le radar vocal des maladies silencieuses

Hackathon Swanbase Longévité.

9 malades rénaux chroniques sur 10 ne le savent pas. Le signal est pourtant déjà dans leurs prises de sang :
une fonction rénale (eGFR) qui baisse lentement, bilan après bilan, en restant « dans la norme ».
Sentinel lit l'historique de vos bilans, détecte les dérives par rapport à **votre** trajectoire,
vous pose à voix haute les questions de contexte qui manquent au labo, et vous remet une lettre prête pour votre médecin.

## Stack
- **Détection** : formules cliniques (CKD-EPI 2021, FIB-4, TyG) + pente robuste (Theil-Sen) + CUSUM — Python
- **Raisonnement** : Mistral Large avec appels d'outils (le LLM explique, il ne calcule pas)
- **Lecture des bilans** : Mistral OCR + extraction JSON stricte, conversion d'unités en Python
- **Voix** : Mistral Voxtral (STT + TTS streaming), push-to-talk
- **100 % Mistral** côté app : stack française, plafond de dépense codé en dur (`backend/budget.py`)
- **Construit avec** Claude Code (orchestration, conception) et Codex (calculs, eval)
- **App** : FastAPI + Next.js

## Lancer
```bash
cp .env.example .env   # MISTRAL_API_KEY
uv sync
uv run python -m backend.eval.run_eval
uv run uvicorn backend.api:app --reload
cd frontend && npm install && npm run dev
```

## Résultats (eval sur cohorte synthétique calibrée NHANES)
Jeu de test (patients jamais vus pendant le réglage des seuils) :

| Radar | Précision | Rappel | Avance médiane |
|---|---|---|---|
| Reins (Sentinel) | 0,82 | 0,94 | 2,4 ans |
| Reins (lecture classique < 60) | 0,86 | 0,53 | −0,4 an |
| Foie | 1,00 | 0,94 | — |
| Glycémie | 1,00 | 0,92 | — |

Cohorte synthétique : ces chiffres valident la méthode, pas une performance clinique.
