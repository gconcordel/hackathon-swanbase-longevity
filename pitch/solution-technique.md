# aiön : la solution technique, expliquée

*Hackathon Swanbase Longévité, décembre 2026. Équipe de 3.*

---

## 1. Le problème, en une phrase

En France, environ 300 000 personnes de plus de 75 ans vivent seules à la campagne, sans enfant à proximité. Quand leur mémoire, leur moral ou leur équilibre commencent à décliner, personne ne s'en aperçoit avant la chute ou le diagnostic tardif. Deux malades d'Alzheimer sur trois ne sont jamais diagnostiqués.

## 2. Ce que fait aiön

**Clara**, une voix au téléphone, appelle la personne deux fois par semaine. Pour la personne, c'est une conversation chaleureuse : ses tulipes, le match de rugby de son petit-fils, le marché avec sa voisine.

Pour nous, chaque appel est **une mesure**. Pendant la conversation, aiön observe des signaux faibles dans trois domaines :

- **mémoire et langage** : le déclin cognitif ;
- **moral et lien social** : la dépression et l'isolement ;
- **mobilité et fragilité** : le risque de chute.

Chaque signal est comparé à **la normale de la personne elle-même**, pas à une moyenne de population. Quand plusieurs signaux s'écartent ensemble, aiön prévient un humain : la famille, le médecin ou la centrale de téléassistance. **aiön ne pose aucun diagnostic.**

---

## 3. Entrées et sorties

### Ce qui entre (input)

| Entrée | D'où elle vient |
|---|---|
| **La voix de la personne**, pendant l'appel | Le micro : navigateur pour la démo, téléphone (Twilio) à terme |
| **Une fiche de synthèse de la personne** | Un fichier JSON par personne : prénom, âge, entourage (« Sophie, sa fille, passe le dimanche »), habitudes, sujets qu'elle aime, sujets délicats, personne à prévenir |
| **Les notes de l'appel précédent** | Ce que la personne a raconté la dernière fois, par exemple « Hugo avait un match samedi ». C'est la base du test de rappel. |
| **Sa référence personnelle** | Ses valeurs habituelles, calculées sur ses premiers appels : pause moyenne de 0,8 s, environ 4 proches par semaine, 5 sorties par semaine… |

### Ce qui sort (output)

| Sortie | Pour qui |
|---|---|
| **Une conversation naturelle**, en voix de synthèse française | La personne âgée |
| **7 indicateurs mis à jour** après chaque réponse, avec leur statut (stable / à surveiller / signal) | Le tableau de bord |
| **Une synthèse en langage simple** (« Depuis un mois, Robert cherche davantage ses mots et sort moins… ») | La famille, la centrale |
| **Un SMS prêt à envoyer** au proche | La famille |
| **Un compte rendu PDF pour le médecin traitant** : antécédents, synthèse, tableau des indicateurs avec mini-courbes et zone de normalité | Le médecin |
| **Une alerte immédiate** si la personne évoque une détresse (« je suis tombé et je n'arrive pas à me relever », « envie d'en finir ») | La famille, la centrale |

---

## 4. Comment ça marche, concrètement : un tour de parole

Voici ce qui se passe entre le moment où Robert parle et le moment où Clara lui répond.

```
 Robert parle
     │
     ▼
 [Navigateur] détection de fin de phrase (VAD) + mesure des pauses
     │  audio + durées des pauses
     ▼
 [Serveur] Transcription (Voxtral, Mistral)  ──►  texte de la réponse
     │
     ├──────────────────────────────┐   (en parallèle)
     ▼                              ▼
 [Règles fixes] lisent la réponse   [Extraction] Mistral lit la réponse
 détresse ? refus ? pas entendu ?   et remplit une fiche structurée :
 fin d'appel ?  → consigne du tour  humeur, proches cités, sorties,
     │                              rappel, chute, sujets couverts
     ▼                              │
 [Mistral] écrit la réplique         ▼
 de Clara, mot à mot (streaming)    [Calcul] indicateurs vs référence
     │                              │
     ▼                              ▼
 [Gradium] voix de synthèse         [Tableau de bord] les cartes
 en streaming                       s'allument, les courbes zooment
     │
     ▼
 Clara répond (premier son ≈ 1 s après la fin de la transcription)
```

### Étape par étape

1. **Écoute et fin de phrase.** Le navigateur mesure le volume du micro toutes les 50 ms. Il considère que Robert a fini quand il s'est tu pendant 1,4 s. Au passage, il note **chaque silence de plus de 250 ms** à l'intérieur de sa réponse : ce sont les « pauses », notre marqueur principal.
2. **Transcription.** L'audio part au serveur, qui le transcrit avec Voxtral (Mistral).
3. **Analyse et réponse, en parallèle.** Deux traitements partent en même temps pour gagner du temps :
   - l'**extraction** : un appel Mistral à sortie strictement structurée (JSON imposé) transforme la phrase en données. Exemple : « Elle m'a appelé. Sinon… pas grand monde. » devient `people: ["fille"]`, `mood: "low"` ;
   - la **réponse de Clara** : Mistral écrit sa réplique, guidé par la fiche de la personne, un cadre scientifique et une consigne du tour (voir plus bas).
4. **Voix.** La réplique part mot à mot vers Gradium, qui renvoie l'audio en continu. Clara commence donc à parler avant d'avoir fini d'écrire sa phrase.
5. **Tableau de bord.** Les indicateurs concernés s'allument, et leur courbe zoome sur les 3 dernières semaines pour montrer l'écart du jour.

### Le « cerveau » de la conversation : un programme, pas un questionnaire

Un appel suit un **agenda de 5 sujets** : le quotidien et les sorties, un souvenir de l'appel précédent, le moral, les proches, l'équilibre et les chutes. Mais Clara ne les pose pas comme une liste. À chaque tour :

- une **couche de règles déterministes**, du code classique et pas l'IA, lit la réponse et décide la consigne :
  - « *détresse* » : on arrête tout et on prévient ;
  - « *refus* » : on respecte et on change de sujet ;
  - « *pas entendu* » : on répète plus simplement ;
  - « *récit* » : on rebondit sur ce qu'il raconte, sans changer de sujet ;
  - sinon : on aborde le prochain sujet restant, **par l'angle le plus indirect** (« vous êtes bien stable dans les escaliers ? » avant « vous êtes tombé ? ») ;
- un sujet n'est marqué « couvert » que si la réponse apporte vraiment l'information. Pour **les chutes**, il faut une question directe : c'est un sujet de sécurité, on ne le déduit jamais ;
- **une seule question par réplique** : le code coupe tout ce qui suit le premier point d'interrogation ;
- l'appel se conclut tout seul quand tous les sujets sont couverts, ou au bout de 9 échanges.

**Pourquoi des règles fixes en plus de l'IA ?** Parce que tout ce qui touche à la sécurité (détresse, chute, refus) doit être **prévisible et testable**. Ces règles ont leurs propres tests automatiques. L'IA s'occupe de ce qu'elle fait bien : une conversation naturelle.

---

## 5. Les 7 signaux, et comment on les mesure

| Domaine | Signal | Comment il est mesuré | Ce qui le justifie |
|---|---|---|---|
| Mémoire & langage | **Pauses en parlant** | **Mesure acoustique** : durée des silences de plus de 250 ms dans la réponse | Le marqueur le plus constant au stade léger (méta-analyse 2026 : d = 0,62) |
| Mémoire & langage | **Richesse du vocabulaire** | **Calcul sur le texte** : nombre de mots différents / nombre de mots, comparé à sa référence | Revue de 51 études (2024) |
| Mémoire & langage | **Rappel de l'appel précédent** | On demande des nouvelles d'un événement raconté la dernière fois, sans donner aucun détail. L'IA classe la réponse : se souvient / vague / oublié | L'oubli sur plusieurs jours est un changement précoce |
| Moral & lien social | **Moral exprimé** | Classé par l'IA à partir de ce qu'il dit (positif / neutre / bas) | Questions validées de dépression du sujet âgé |
| Moral & lien social | **Proches mentionnés** | L'IA liste les personnes vues ou appelées | Échelle de solitude conçue pour le téléphone |
| Mobilité & fragilité | **Sorties dans la semaine** | Estimées par l'IA à partir du récit | Comparé à sa propre référence |
| Mobilité & fragilité | **Chute ou vertige** | Question directe en fin d'appel si besoin | 3 questions clés STEADI |

**Ce qu'on dit honnêtement :**
- deux signaux sont **mesurés** (pauses, vocabulaire) ;
- les cinq autres sont **extraits par l'IA** de ce que la personne raconte ;
- le « moral » est lu dans les mots, pas dans le ton de la voix. On évite le terme « reconnaissance des émotions », que l'AI Act européen classe à haut risque.

### La référence personnelle (« n-of-1 »)

On ne compare pas Robert à « un homme de 78 ans moyen » : on le compare **à lui-même**.

- **La référence** : ses 12 premiers points de mesure définissent sa zone de normalité.
- **Une dérive** est signalée quand **deux mesures consécutives** sortent de cette zone. Une seule mauvaise journée ne déclenche rien.
- **Sur le tableau de bord**, les trois domaines sont superposés sur un même graphique. Chacun est exprimé en « nombre d'écarts-types par rapport à sa normale », lissé sur 3 points. C'est ce qui permet de voir que **trois signaux s'écartent ensemble** : c'est ça le vrai signal, pas un indicateur isolé.

---

## 6. La stack

| Brique | Techno | Pourquoi |
|---|---|---|
| Interface | **Next.js 16 + React 19 + Tailwind 4** | Rapide à construire, animations fluides (courbes qui se dessinent, zoom) |
| Orbe animée | **Canvas HTML**, 720 points sur une sphère | Elle réagit au volume de la voix en temps réel |
| Serveur | **Python, FastAPI**, WebSocket pour l'appel | Un seul canal bidirectionnel pour l'audio et le texte |
| Transcription | **Voxtral** (Mistral) | Français, européen |
| Raisonnement | **Mistral** : `mistral-small` pendant l'appel (vitesse), `mistral-medium` pour le reste | Acteur français : argument RGPD pour la santé |
| Voix | **Gradium** (TTS en streaming, voix française « Tiphaine ») | Beaucoup moins robotique, premier son en environ 0,1 s |
| Compte rendu médecin | **reportlab** (PDF généré côté serveur) | Un vrai PDF, pas une impression de page web |
| Téléphone (à venir) | **Twilio** | Appeler un vrai numéro fixe |

### Quelques chiffres mesurés
- **Premier son de Clara** : environ 1 s après la transcription. Un tour complet prend 3 à 5 s.
- **Blanc entre deux phrases de Clara** : 0,3 s, contre 1,5 s avant optimisation (voir plus bas).
- **Coût de développement total** en IA (Mistral) : environ **1,20 $** pour tout le hackathon. L'offre gratuite de Gradium suffit.
- **Coût estimé par appel** : quelques centimes.

---

## 7. Comment on a développé

### L'organisation
- Une **équipe de 3**, avec un rôle « crédibilité médicale » : choisir les signaux, sourcer chaque affirmation, et savoir ce qu'on n'a **pas** le droit de dire.
- Un **travail de recherche** en parallèle du code : littérature voix et Alzheimer, règles de solidité statistique, marché français. Chaque chiffre du pitch est noté selon sa source : texte complet lu, résumé seulement, ou calcul de notre part.
- **Du code écrit avec Claude Code**, un agent de programmation, en mode « eval-first » : on fixe d'abord ce qu'on veut mesurer, puis on code.

### Le parcours
1. **Première idée**, abandonnée : « Sentinel », qui lisait l'historique des prises de sang pour repérer des maladies silencieuses (rein, foie, prédiabète). Le problème était réel, mais la démo était moins forte et l'usage moins quotidien. On a pivoté vers la voix, où **le canal (un appel) est aussi l'intervention (le lien social)**.
2. **Le pipeline vocal** : micro, transcription, Mistral, voix. D'abord la voix Voxtral de Mistral, puis Gradium, beaucoup plus naturelle.
3. **La conversation** : au début, Clara enchaînait les questions comme un formulaire. On a ajouté les notes de l'appel précédent, un agenda, des relances sur ce que dit la personne, puis la couche de règles de sécurité.
4. **Le tableau de bord**, puis la page de décisions : SMS, PDF médecin, prise de rendez-vous.
5. **Une démo enregistrée** en secours, pour ne jamais dépendre du wifi le jour J. Le script est « joué » par deux voix de synthèse (Clara et une voix d'homme pour Robert), avec des pauses réalistes insérées.

### Comment on a testé
- **Un faux Robert joué par une IA** : un second modèle Mistral joue Robert avec un scénario (il a oublié le match, il a eu un vertige mardi, il refuse de parler de sa santé…). On fait tourner des appels entiers et on vérifie que Clara pose bien la question de la chute, respecte un refus, ne repose pas une question déjà répondue.
- **Des tests automatiques** sur les règles de sécurité (détresse, refus, fin d'appel, une question par tour).
- **Un navigateur automatisé** (Chrome sans écran, son coupé) qui joue la démo de bout en bout et prend des captures d'écran à des moments précis, pour vérifier la mise en page.
- **Des mesures audio** : par exemple la longueur des silences dans la voix générée.

### Trois bugs instructifs
1. **Les silences entre les phrases.** Pour faire parler Clara vite, on « forçait » la voix de synthèse après chaque phrase. Résultat : Gradium terminait chaque phrase comme une fin de prise de parole, avec 1 à 1,5 s de silence. En envoyant le texte en continu, on est passés à 0,3 s.
2. **Le micro qui s'ouvrait trop tôt.** On ouvrait le micro dès que la voix de Clara se taisait 0,2 s. Mais une virgule fait parfois 0,25 s de blanc… Correction : comme on reçoit tout l'audio avant de le jouer, on calcule **exactement** quand tombe son dernier mot.
3. **Les fausses pauses de la démo.** La voix de synthèse ajoute du silence au début et à la fin de chaque phrase. Robert semblait faire 2,6 s de pause au lieu de 1,1 s. On a découpé ces silences avant de mesurer.

### Garde-fous
- **Budget plafonné dans le code** : au-delà d'un montant fixé, les appels à Mistral s'arrêtent d'eux-mêmes.
- **Les clés d'API** ne sont jamais écrites dans le code ni partagées.
- **Aucune vraie donnée de santé** : Robert et son historique sont fictifs.

---

## 8. Limites, et ce qu'il reste à faire

**Ce qui est vrai aujourd'hui :**
- l'appel live fonctionne, dans le navigateur, avec un micro ;
- les 12 semaines d'historique de Robert sont **synthétiques**, générées pour la démo ;
- **aucune validation clinique** : on ne donne aucun chiffre de précision pour aiön. Les chiffres scientifiques viennent de la littérature.

**La suite :**
1. **Twilio** pour appeler de vrais numéros de téléphone fixe.
2. **Des micro-tâches standardisées** dans chaque appel : par exemple « citez le plus d'animaux possible en 60 s », et un rappel de 3 éléments d'un appel à l'autre. La littérature montre que la conversation libre seule est trop variable d'une séance à l'autre pour une mesure fiable.
3. **Des alertes calculées sur plusieurs appels** (moyennes glissantes), avec un taux de fausses alertes réglé par simulation : au plus 0,25 par personne et par an.
4. **Un pilote** de 200 à 500 seniors avec un opérateur de téléassistance. On y mesure le décroché, la rétention à 3 mois et les alertes jugées utiles.
5. **Le réglementaire** :
   - V1 = appel de convivialité plus alerte à un humain, sans promesse médicale ;
   - V2 = module de repérage cognitif avec marquage CE (dispositif médical), construit sur les données des pilotes ;
   - hébergement certifié pour les données de santé (HDS).

---

## 9. Le modèle, en bref

- **Client** : les opérateurs de téléassistance (Présence Verte, Filien ADMR, Vitaris…), qui suivent déjà environ 600 000 seniors. Le marché est concentré : 5 groupes font plus de 70 % des abonnements.
- **Utilisateur** : la personne âgée isolée, comme Robert.
- **Bénéficiaire de l'alerte** : la famille et la centrale de téléassistance.
- **Prix visé** : 8 € par senior et par mois vendu à l'opérateur, contre 26 €/mois pour une option à capteurs qui vise le même besoin.

*Le dépôt : `github.com/gconcordel/hackathon-swanbase-longevity`.*
