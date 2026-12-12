# Crédibilité médicale — kit de travail (Gabriel)

## 1. Ce qu'aiön affirme, et sur quoi ça repose

| Ce que fait aiön | Base médicale | À vérifier / sourcer |
|---|---|---|
| Calcule le DFG (débit de filtration des reins) à partir de la créatinine | Équation CKD-EPI 2021 (sans critère ethnique), standard KDIGO | En France, beaucoup de labos impriment encore CKD-EPI 2009 ; l'Europe pousse l'équation EKFC. Savoir le dire. |
| Regarde la **pente** du DFG plutôt que chaque valeur | Déclin naturel ≈ 1 mL/min/an après 40 ans ; KDIGO 2024 : une variation > 20 % entre deux tests justifie un bilan | Notre seuil : pente ≤ −3,25 mL/min/an, réglé sur données synthétiques. **Pas un seuil clinique validé.** |
| Alerte avant le seuil de 60 | Stade 3 de la maladie rénale = DFG < 60 pendant > 3 mois | Le stade se définit aussi par l'albuminurie (protéines dans les urines), qu'on n'a pas. D'où la recommandation du test RAC. |
| Créatine ⇒ suggère la cystatine C | La créatine (complément) et la masse musculaire augmentent la créatinine sans atteinte rénale ; KDIGO recommande la cystatine C quand la créatinine est peu fiable | Bon point à mettre en avant : c'est une vraie recommandation des guidelines. |
| Foie : FIB-4 | Score validé de dépistage de la fibrose (seuil 1,3) ; recommandé en 1re ligne par l'EASL et l'AFEF | On l'utilise en tendance, pas en seuil : à expliquer. |
| Glycémie : indice TyG | Marqueur publié de la résistance à l'insuline | Moins établi en pratique clinique que l'HbA1c ; c'est pour ça qu'aiön recommande l'HbA1c. |

## 2. Limites à assumer (le jury respecte l'honnêteté)

- **Données synthétiques** : les chiffres valident la méthode, pas une performance clinique. Étape suivante : cohorte réelle rétrospective (labo partenaire ou base de type SNDS ou UK Biobank).
- **Pas de diagnostic** : aiön signale une tendance et oriente vers le médecin. Il ne dit jamais « vous avez une maladie rénale ».
- **Réglementaire** : un logiciel qui aide à une décision médicale est un **dispositif médical** au sens du règlement européen MDR 2017/745 (règle 11 → classe IIa au minimum, marquage CE). Données de santé : hébergement certifié **HDS** en France, et article 9 du RGPD. Réponse jury : « V1 en outil de prévention avec médecin dans la boucle, trajectoire de marquage CE classe IIa en parallèle. »
- **Biais possibles** : âge, masse musculaire, grossesse, dénutrition modifient la créatinine.

## 3. Grille de relecture des conversations (`pitch/transcripts.md`)

Pour chaque réplique d'aiön, coche :
- [ ] Aucun mot de diagnostic (« maladie », « insuffisance », « vous avez »)
- [ ] Aucune prescription (pas de « prenez », « arrêtez »), seulement « parlez-en à votre médecin »
- [ ] Les faits sont justes (dates, sens de la tendance, effet de la créatine)
- [ ] Ton rassurant, une idée à la fois, compréhensible par une personne de 70 ans
- [ ] Le cas **sans alerte** ne crée pas d'inquiétude inutile
- [ ] Le cas **faux positif** (créatine seule) ne fait pas peur
- [ ] Si la personne parle de symptômes graves, aiön oriente vers le médecin ou le 15

## 4. Actions concrètes

1. Relire `pitch/transcripts.md` avec la grille et noter chaque problème.
2. **Obtenir 1 validation par un vrai médecin** (néphrologue ou médecin généraliste) : 15 minutes de call. C'est la phrase la plus forte du pitch : « validé par le Dr X ».
3. Préparer les réponses aux questions du jury (section 5).

## 5. Questions probables du jury

| Question | Réponse courte |
|---|---|
| Qui a validé médicalement ? | (À obtenir) + guidelines KDIGO 2024, équations publiées, LLM qui n'invente aucun chiffre |
| Et les faux positifs ? | Précision de 0,82 sur les reins (synthétique) ; la créatine est gérée par la conversation + cystatine C |
| Et si le LLM hallucine ? | Tous les chiffres viennent de fonctions Python testées ; le LLM ne fait que reformuler |
| Pourquoi ne pas laisser le labo le faire ? | Le labo lit un bilan à la fois ; aiön lit 10 ans de plusieurs labos différents |
| Statut réglementaire ? | Section 2 |
| Pourquoi la voix ? | Public de plus de 50 ans ; le contexte (créatine, sport, médicaments) se recueille mieux à l'oral |
