# aiön — ce que dit la littérature, comment rendre le suivi solide, GTM (12/12/2026)

Lu le 12/12/2026. [TC] = chiffre lu dans le texte complet ; [P] = poster ou supplément de l'article (article payant) ; [R] = résumé seulement ; [calc] = calcul de notre part. Rien de ce qui est ici n'est un résultat d'aiön.

## 1. Chiffres utilisables au pitch

| Affirmation | Chiffre | Source |
|---|---|---|
| Les pauses silencieuses sont le marqueur le plus constant au stade léger | MCI contre témoins : d = 0,62 [0,35 ; 0,89], 9 études, I² 39 % [P] | Cohen et al., JINS 32(1), 2026, doi 10.1017/S1355617725101677 (payant ; poster ISCTM + supplément lus) |
| Le débit seul est faible | MCI : d = 0,27 [0,06 ; 0,47] ; Alzheimer : 0,66 [−0,02 ; 1,34], **non significatif** [P] | idem |
| Ce qui marche et ce qui ne marche pas (51 études) | Constants : vocabulaire de contenu, informativité, catégories grammaticales, pauses silencieuses (> 200 ms). Les « euh » : peu ou pas significatifs. Aucune étude en discours vraiment spontané [TC] | Richard et al., JSLHR 67(12), 2024 |
| La parole prédit la progression MCI → Alzheimer | 166 MCI, horizon 6 ans : AUC 0,78 sur le texte des entretiens, contre 0,61 pour le MMSE ; pas de cohorte externe [TC] | Amini et al., Alzheimer's & Dementia 20(8), 2024 (PMC11350035) |
| Par téléphone, la fluence porte le signal | 91 personnes âgées : AUC 0,78, la parole libre n'ajoute presque rien [TC] | Diaz-Asper et al., Cortex 2022 |
| La fluence se passe automatiquement par téléphone | Test-retest r = 0,72 à 3 mois (n = 29) [TC] | Tröger et al. (ki:e), Digital Biomarkers 2022 |
| Mesurer souvent chaque personne coûte moins de sujets qu'un test annuel | Seuils individuels : 26 à 34 sujets contre environ 2 000 [TC] | Dodge et al., PLoS One 2015 |
| 2 malades sur 3 ne sont pas diagnostiqués | ~1,41 M d'Alzheimer et maladies apparentées, 34 % diagnostiqués [lu] | Fondation Recherche Alzheimer / BVA, 2025 |
| Isolement | 2,5 M de 60 ans et plus se sentent seuls tous les jours ou presque ; 750 000 en « mort sociale » [lu] | Petits Frères des Pauvres, baromètre 2025 |

## 2. À ne pas dire

- **Aucune AUC, précision ou sensibilité pour aiön.** Les 82 % (Fraser 2016) et 89,6 % (Yuan 2020) viennent de comparaisons de groupes, sur une image décrite en clinique (« Cookie Theft »), avec transcription manuelle ; le 89,6 % porte sur 48 sujets et l'apport des pauses y vaut 2 sujets.
- **« Suivre la personne contre sa propre référence marche »** : aucun des articles lus ne le démontre (aucune étude longitudinale dans les revues). C'est notre hypothèse.
- **« La conversation libre suffit »** : en parole libre, la fidélité d'une séance à l'autre des variables de langage est quasi nulle (ICC médian 0,02, Stegmann 2020 [TC]).
- **« Détecte Alzheimer »** : c'est un usage de dispositif médical (MDR règle 11, classe IIa au moins), et le pitch fait partie de l'usage annoncé.
- **« Repérer pour traiter »** : Leqembi et Kisunla sont autorisés dans l'UE mais la HAS les juge à service médical rendu insuffisant (22/10/2025 et 06/05/2026).

## 3. Rendre le suivi statistiquement solide (8 règles)

| # | Règle | Pourquoi | Dans le POC |
|---|---|---|---|
| 1 | Mesurer sur des micro-tâches, pas sur la conversation | ICC quasi nul en parole libre ; la fluence porte le signal par téléphone | Chaque appel contient un « rituel » de 2 min ; la conversation sert au lien et aux facteurs confondants |
| 2 | Peu de marqueurs, déclarés à l'avance | Fidélités très variables (ICC de −0,06 à 0,97 chez les âgés, van den Berg 2024 [TC]) | 4 marqueurs : pauses silencieuses (seuil fixe), fluence, rappel différé, débit ; le reste est exploratoire et n'alerte jamais |
| 3 | Fluence avec formes parallèles | Animaux, villes, fruits-légumes donnent des scores comparables (Cunje 2007 [R]) ; changer de stimulus réduit le nombre d'enregistrements nécessaires (van den Berg [TC]) | « Citez le plus de … en 60 s », catégorie qui tourne ; score = mots uniques valides |
| 4 | Rappel différé contrôlé | L'oubli sur plusieurs jours se dégrade avant l'oubli immédiat (Weston 2018 [R]) ; courbes d'apprentissage plus plates chez les porteurs d'amyloïde (Papp 2024 [R]) | 3 éléments donnés en fin d'appel (un nom, un lieu, un nombre), rappelés à l'appel suivant, notés de 0 à 6 |
| 5 | Rodage, puis référence | Les scores progressent avec la répétition (Thompson 2024 [TC]) ; ne pas progresser est déjà un signal (Papp [R]) | Appels 1 à 4 = rodage ; référence = appels 5 à 10 |
| 6 | Alerte sur une fenêtre, jamais sur un appel | Fidélité qui monte avec le nombre de mesures ; EWMA meilleur que CUSUM en suivi à domicile (Baldewijns 2016 [TC]) | Moyenne sur 4 appels (un ICC de 0,5 par appel donne 0,75 sur 3 appels [calc]) ; EWMA λ = 0,2, seuil simulé pour au plus 0,25 fausse alerte par personne et par an ; alerte si 2 fenêtres de suite |
| 7 | Verrouiller le canal | Le téléphone (100-3 700 Hz) déforme la plupart des mesures de qualité vocale, pas la F0 ni le jitter (Pommée 2022 [TC]) | Mesures temporelles seulement ; rapport signal/bruit noté, appel exclu s'il est trop bas ; nouvel appareil = nouvelle référence courte |
| 8 | Capter les confondants | La dépression ralentit la parole et allonge les pauses (Martínez-Nicolás 2025 [R]) ; une perte auditive fait chuter le rappel (Füllgrabe [TC]) | Check-in de 30 s : humeur (PHQ-2), sommeil, maladie, nouveau médicament, appareil auditif ; règle de profil : « parle plus lentement » (humeur) ≠ « retient moins » (cognition) |

**La « granularité »** : quand un marqueur dérive, l'agent ajoute au rituel une forme parallèle (autre catégorie de fluence, rappel indicé) pour confirmer avant d'alerter. C'est un test de confirmation qui fait baisser les fausses alertes.

**Le trou à combler, à dire au jury** : aucune fidélité publiée pour une passation par téléphone avec un agent conversationnel. Le premier pilote la mesure.

## 4. GTM France

- **Premier canal** : les opérateurs de téléassistance. Plus de 600 000 personnes équipées (Afrata), 25,90 € par mois, 12,95 € après crédit d'impôt de 50 % ; Présence Verte (MSA) : 145 000 abonnés et une option « Convivialité » faite par des humains. aiön automatise ces appels et y ajoute un signal ; la centrale ouverte 24 h sur 24 reçoit l'alerte.
- **Qui finance déjà** : APA (GIR 1 à 4), caisses de retraite (Agirc-Arrco : 339,1 M€ d'action sociale en 2025 ; CNAV : 170 242 retraités en actions de prévention en 2024), conférences des financeurs, crédit d'impôt.
- **Preuve que le modèle existe** : CLOVA CareCall (Naver, Corée), environ 50 000 seniors et 150 institutions, payé par les collectivités (étude commandée par Naver : −44,2 % de décès solitaires dans les zones équipées).
- **Concurrent direct en France** : inTouch (Paris), appels IA aux seniors payés par les familles (24,90 £ par mois au Royaume-Uni). Notre différence : un signal mesuré et réglé statistiquement, vendu par la téléassistance.
- **Zoï** étudie déjà un score de déclin cognitif à partir de ses bilans (note d'information publique) : le bilan Zoï pose la référence, aiön suit la personne entre deux bilans.
- **Prix (hypothèses à tester)** : 6 à 10 € par senior et par mois vendu à l'opérateur ; 12 à 15 € en option grand public.
- **Réglementaire** : V1 = appel de convivialité qui signale à un humain un changement d'habitudes, sans promesse médicale ; V2 = module de repérage avec marquage CE IIa, construit sur les données des pilotes. AI Act : la reconnaissance des émotions est à haut risque (annexe III) — prudence sur « humeur ». Hébergement HDS ; statut HDS de l'API Mistral non trouvé.
- **18 mois** : (1) deux pilotes de 200 à 500 seniors (un opérateur, un département), HDS, analyse d'impact RGPD ; on mesure le décroché, la rétention à 3 mois, les alertes jugées utiles et notre propre fidélité ; (2) contrat opérateur, étude avec un centre mémoire ; (3) dossier CE IIa, offre pour les médecins et le bilan prévention des 70-75 ans.

## 5. Les 3 questions dures du jury

1. **« Vous faites du diagnostic sans marquage CE ? »** Non : la V1 fait de la convivialité et signale un changement à un humain ; le dossier CE se construit avec les pilotes.
2. **« Pourquoi repérer tôt si la HAS refuse les traitements ? »** Deux malades sur trois n'ont pas de diagnostic ; l'isolement, la dépression et le risque de chute se traitent aujourd'hui ; le test sanguin p-tau217 (~100 €, non remboursé) a besoin d'une raison d'être prescrit.
3. **« Vos chiffres de précision ? »** Nous n'en annonçons pas : nous réglons le taux de fausses alertes par simulation et nous mesurerons la sensibilité en pilote. Les marqueurs choisis sont ceux que la littérature retrouve le plus constamment.

## Sources lues
- Cohen et al. 2026 (résumé) : https://www.cambridge.org/core/journals/journal-of-the-international-neuropsychological-society/article/speech-pause-and-speech-rate-for-evaluating-alzheimers-and-mild-cognitive-impairment-a-metaanalysis/26ADD29A52BE763FF3A87C6F6F8EFEDB ; poster : https://isctm.org/public_access/22nd_Annual/Poster/Cohen_Poster.pdf
- Richard et al. 2024 : https://pubs.asha.org/doi/full/10.1044/2024_JSLHR-24-00274
- Martínez-Nicolás et al. 2021 : https://www.frontiersin.org/articles/10.3389/fpsyg.2021.620251/full
- Fraser et al. 2016 : https://www.cs.utoronto.ca/~kfraser/Fraser15-JAD.pdf
- ADReSS 2020 : https://arxiv.org/pdf/2004.06833 ; Yuan 2020 : https://www.isca-archive.org/interspeech_2020/yuan20_interspeech.pdf ; ADReSSo 2021 : https://www.isca-archive.org/interspeech_2021/luz21_interspeech.pdf
- Ding et al. 2023 (Framingham, voix et IRM) : https://pmc.ncbi.nlm.nih.gov/articles/PMC11192548/ ; Amini et al. 2024 : https://pmc.ncbi.nlm.nih.gov/articles/PMC11350035/
- Stegmann et al. 2020 : https://karger.com/dib/article/4/3/109/108425/Repeatability-of-Commonly-Used-Speech-and-Language
- van den Berg et al. 2024 : https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11293000/fullTextXML
- Diaz-Asper et al. 2022 : https://ckchandler.github.io/files/publications/diazasper_cortex2022.pdf
- Tröger et al. 2022 (ki:e) : https://karger.com/dib/article/6/3/107/823131/Validation-of-the-Remote-Automated-ki-e-Speech
- Dodge et al. 2015 : https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0138095
- Baldewijns et al. 2016 : https://bmcmedresmethodol.biomedcentral.com/track/pdf/10.1186/s12874-016-0124-4
- Pommée & Morsomme 2022 : https://orbi.uliege.be/bitstream/2268/298163/1/Pomm%C3%A9e%26Morsomme%5B2022%5DVoice_Quality_Telephone_Interviews.pdf
- Martínez-Nicolás et al. 2025 (dépression) : https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12740927/fullTextXML
- Füllgrabe : https://discovery.ucl.ac.uk/10161533/2/Fullgrabe_CFullgrabe_JAD_5thRevision_accepted%20version.pdf
- Diagnostic en France (BVA 2025) : https://alzheimer-recherche.org/wp-content/uploads/2025/10/Etude-Diagnostic-et-Aidants-Maladie-dAlzheimer-apparentees-2025-V2.pdf
- Isolement : https://www.petitsfreresdespauvres.fr/wp-content/uploads/2025/09/SYNTHESE-BAROMETRE-10_BD.pdf
- HAS Leqembi : https://www.has-sante.fr/jcms/p_3702487/fr/leqembi-lecanemab-maladie-d-alzheimer ; HAS Kisunla : https://www.has-sante.fr/jcms/p_3995811/fr/kisunla-donanemab-maladie-d-alzheimer
- Téléassistance : https://www.labanquepostale.fr/particulier/solutions-retraites/list-actu/teleassistance-seniors.html ; Présence Verte : https://www.presenceverte.fr/wp-content/uploads/2025/07/Leaflet_trois-offres-2025-Version-Web.pdf ; crédit d'impôt : https://www.service-public.gouv.fr/particuliers/vosdroits/F12
- Agirc-Arrco : https://www.agirc-arrco.fr/storage/2025/04/Chiffres-cles_2025.pdf ; CNAV : https://www.lassuranceretraite.fr/portail-info/hors-menu/actualites-nationales/institutionnel/2025/lutte-isolement-senior-un-defi.html
- CareCall : https://byline.network/2026/03/19-605/ ; https://www.navercorp.com/en/media/naverReportsDetail?seq=34419
- inTouch : https://lespepitestech.com/startup-de-la-french-tech/intouch
- Zoï : https://res.cloudinary.com/zoi-prod/image/upload/note-information-score-declin-cognitif.pdf
- MDR règle 11 : https://blog.johner-institute.com/regulatory-affairs/mdr-rule-11/ ; AI Act annexe III : https://artificialintelligenceact.eu/annex/3/
