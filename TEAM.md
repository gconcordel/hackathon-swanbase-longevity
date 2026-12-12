# Équipe — où on en est, qui fait quoi

## Démarrer (5 min)
```bash
git clone https://github.com/gconcordel/hackathon-swanbase-longevity && cd hackathon-swanbase-longevity
cp .env.example .env          # mettre SA clé Mistral (jamais dans le chat ni sur git)
uv sync
uv run uvicorn backend.api:app --port 8000 --reload --reload-dir backend
cd frontend && npm install && npm run dev   # http://localhost:3000 → démo d'appel (0 €) ; /bilans → ancien parcours bilans PDF
```
Plafond de dépense local : 30 $ (`backend/config.py`, `MISTRAL_BUDGET_USD`), suivi dans `.mistral_spend.json`.

## Ce qui marche aujourd'hui (v1, sur `main`)
- Upload de bilans sanguins PDF → extraction Mistral OCR (430/430 champs justes sur 43 PDF).
- Détection n-of-1 sur reins / foie / glycémie (eval : `uv run python -m backend.eval.run_eval`).
- Agent vocal Voxtral (push-to-talk) : questions de contexte (créatine…), lettre au médecin.
- UI « orbe » ivoire, conversationnelle.
- Relecture médicale : `pitch/medical-review.md`, conversations dans `pitch/transcripts.md`
  (régénérer : `uv run python -m backend.eval.transcripts`).

## Pivot en cours : aiön vous appelle deux fois par semaine
L'agent appelle la personne âgée et discute naturellement. Sa voix et ses réponses deviennent le signal, comparées à SA propre référence.

**Les 3 signaux faibles suivis :**
| Signal | Mesuré pendant l'appel |
|---|---|
| Déclin cognitif (type Alzheimer) | pauses et débit (mesurés dans le navigateur sur le micro, car la transcription Voxtral supprime les « euh »), richesse du vocabulaire, rappel d'un détail de l'appel précédent |
| Dépression / isolement | ton, personnes vues dans la semaine, envie de faire des choses |
| Fragilité / chute | sorties, activités, chutes ou vertiges |

Aucun diagnostic : aiön dit « quelque chose change, parlez-en à votre médecin ».

**Démo cible (1 min 15) :**
1. Écran de téléphone « aiön — appel du mardi » qui sonne → on décroche.
2. Conversation mains libres (détection automatique de fin de parole), 3 questions.
3. Le tableau d'analyse se met à jour après chaque réponse.
4. L'appel du jour devient le 24ᵉ point sur la courbe de 12 semaines de « Jacques, 78 ans » (historique synthétique qui dérive).

**Plus tard (flag off)** : vrai appel téléphonique via Twilio (compte d'essai, numéro vérifié, tunnel Cloudflare).

## Répartition
| Qui | Rôle | Fichiers |
|---|---|---|
| Gabriel | Crédibilité médicale : relecture des conversations, validation par un médecin, limites et réglementaire (DM classe IIa, HDS) | `pitch/medical-review.md`, prompts de `backend/agent/` |
| Personne 2 | Produit / démo : écran d'appel, tableau d'analyse en direct, vidéo de secours, son en salle | `frontend/` |
| Personne 3 | Pitch / business : récit, slides, modèle (B2C, mutuelles, Ehpad / services à domicile), questions du jury | `pitch/` |

**Règles** : une branche par personne (`git checkout -b <rôle>`), merge sur `main` toutes les 2-3 h, une clé Mistral par machine dans `.env`.
