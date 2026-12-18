# aiön — what the literature says, how to make the monitoring robust, GTM (2026-12-12)

Read on 2026-12-12. [TC] = figure read in the full text; [P] = poster or supplement of the article (paywalled article); [R] = abstract only; [calc] = our own calculation. Nothing here is a result of aiön.

## 1. Figures usable in the pitch

| Claim | Figure | Source |
|---|---|---|
| Silent pauses are the most consistent marker at the mild stage | MCI vs controls: d = 0.62 [0.35, 0.89], 9 studies, I² 39% [P] | Cohen et al., JINS 32(1), 2026, doi 10.1017/S1355617725101677 (paywalled; ISCTM poster + supplement read) |
| Speech rate alone is weak | MCI: d = 0.27 [0.06, 0.47]; Alzheimer's: 0.66 [−0.02, 1.34], **not significant** [P] | same |
| What works and what doesn't (51 studies) | Consistent: content vocabulary, informativeness, parts of speech, silent pauses (> 200 ms). "Uh"s: little or no significance. No study on truly spontaneous speech [TC] | Richard et al., JSLHR 67(12), 2024 |
| Speech predicts progression from MCI to Alzheimer's | 166 MCI, 6-year horizon: AUC 0.78 on the interview text, versus 0.61 for the MMSE; no external cohort [TC] | Amini et al., Alzheimer's & Dementia 20(8), 2024 (PMC11350035) |
| By phone, verbal fluency carries the signal | 91 older adults: AUC 0.78, free speech adds almost nothing [TC] | Diaz-Asper et al., Cortex 2022 |
| Fluency can be administered automatically by phone | Test-retest r = 0.72 at 3 months (n = 29) [TC] | Tröger et al. (ki:e), Digital Biomarkers 2022 |
| Measuring each person often requires fewer subjects than an annual test | Individual thresholds: 26 to 34 subjects versus about 2,000 [TC] | Dodge et al., PLoS One 2015 |
| 2 out of 3 patients are not diagnosed | ~1.41 M with Alzheimer's and related diseases, 34% diagnosed [read] | Fondation Recherche Alzheimer / BVA, 2025 |
| Isolation | 2.5 M people aged 60 and over feel lonely every day or almost; 750,000 in "social death" [read] | Petits Frères des Pauvres (French charity for older people), 2025 barometer |

## 2. What not to say

- **No AUC, accuracy or sensitivity for aiön.** The 82% (Fraser 2016) and 89.6% (Yuan 2020) come from group comparisons, on a picture described in a clinical setting ("Cookie Theft"), with manual transcription; the 89.6% is based on 48 subjects and the contribution of pauses amounts to 2 subjects.
- **"Tracking the person against their own baseline works"**: none of the articles read demonstrates this (no longitudinal study in the reviews). It is our hypothesis.
- **"Free conversation is enough"**: in free speech, the session-to-session reliability of language variables is close to zero (median ICC 0.02, Stegmann 2020 [TC]).
- **"Detects Alzheimer's"**: that is a medical device use (MDR rule 11, class IIa at least), and the pitch is part of the stated intended use.
- **"Screen in order to treat"**: Leqembi and Kisunla are authorized in the EU but the HAS (French National Authority for Health) rates their medical benefit as insufficient (2025-10-22 and 2026-05-06).

## 3. Making the monitoring statistically robust (8 rules)

| # | Rule | Why | In the POC |
|---|---|---|---|
| 1 | Measure on micro-tasks, not on the conversation | Near-zero ICC in free speech; fluency carries the signal by phone | Each call contains a 2-min "ritual"; the conversation serves the relationship and the confounding factors |
| 2 | Few markers, declared in advance | Highly variable reliabilities (ICC from −0.06 to 0.97 in older adults, van den Berg 2024 [TC]) | 4 markers: silent pauses (fixed threshold), fluency, delayed recall, speech rate; the rest is exploratory and never alerts |
| 3 | Fluency with parallel forms | Animals, cities, fruits-vegetables give comparable scores (Cunje 2007 [R]); changing the stimulus reduces the number of recordings needed (van den Berg [TC]) | "Name as many … as you can in 60 s", rotating category; score = valid unique words |
| 4 | Controlled delayed recall | Forgetting over several days degrades before immediate forgetting (Weston 2018 [R]); flatter learning curves in amyloid carriers (Papp 2024 [R]) | 3 items given at the end of the call (a name, a place, a number), recalled at the next call, scored from 0 to 6 |
| 5 | Run-in, then baseline | Scores improve with repetition (Thompson 2024 [TC]); not improving is already a signal (Papp [R]) | Calls 1 to 4 = run-in; baseline = calls 5 to 10 |
| 6 | Alert on a window, never on a single call | Reliability increases with the number of measurements; EWMA better than CUSUM in home monitoring (Baldewijns 2016 [TC]) | Average over 4 calls (an ICC of 0.5 per call gives 0.75 over 3 calls [calc]); EWMA λ = 0.2, threshold simulated for at most 0.25 false alert per person per year; alert if 2 windows in a row |
| 7 | Lock the channel | The telephone (100-3,700 Hz) distorts most voice quality measures, but not F0 or jitter (Pommée 2022 [TC]) | Temporal measures only; signal-to-noise ratio recorded, call excluded if it is too low; new device = new short baseline |
| 8 | Capture the confounders | Depression slows speech and lengthens pauses (Martínez-Nicolás 2025 [R]); hearing loss makes recall drop (Füllgrabe [TC]) | 30-s check-in: mood (PHQ-2), sleep, illness, new medication, hearing aid; profile rule: "speaks more slowly" (mood) ≠ "retains less" (cognition) |

**"Granularity"**: when a marker drifts, the agent adds a parallel form to the ritual (another fluency category, cued recall) to confirm before alerting. It is a confirmation test that lowers false alerts.

**The gap to fill, to tell the jury**: no published reliability for phone administration with a conversational agent. The first pilot measures it.

## 4. GTM France

- **First channel**: telecare operators. More than 600,000 people equipped (Afrata), €25.90 per month, €12.95 after the 50% tax credit; Présence Verte (MSA, the agricultural social security fund): 145,000 subscribers and a "Convivialité" (friendly check-in) option done by humans. aiön automates these calls and adds a signal to them; the monitoring center, open 24 hours a day, receives the alert.
- **Who already funds this**: APA (personal autonomy allowance, GIR 1 to 4 dependency levels), pension funds (Agirc-Arrco, the supplementary pension scheme: €339.1M in social action in 2025; CNAV, the national old-age pension fund: 170,242 retirees in prevention actions in 2024), conférences des financeurs (departmental prevention funding boards), tax credit.
- **Proof that the model exists**: CLOVA CareCall (Naver, Korea), about 50,000 seniors and 150 institutions, paid for by local authorities (study commissioned by Naver: −44.2% solitary deaths in equipped areas).
- **Direct competitor in France**: inTouch (Paris), AI calls to seniors paid for by families (£24.90 per month in the United Kingdom). Our difference: a measured, statistically tuned signal, sold through telecare.
- **Zoï** is already studying a cognitive decline score based on its check-ups (public information note): the Zoï check-up sets the baseline, aiön follows the person between two check-ups.
- **Price (hypotheses to test)**: €6 to €10 per senior per month sold to the operator; €12 to €15 as a consumer option.
- **Regulatory**: V1 = friendly check-in call that flags a change in habits to a human, with no medical promise; V2 = screening module with CE IIa marking, built on pilot data. AI Act: emotion recognition is high risk (Annex III) — caution with "mood". HDS hosting (certified health data hosting); HDS status of the Mistral API not found.
- **18 months**: (1) two pilots with 200 to 500 seniors (one operator, one département), HDS, GDPR impact assessment; we measure pick-up rate, 3-month retention, alerts judged useful and our own reliability; (2) operator contract, study with a memory clinic; (3) CE IIa file, offer for doctors and for the prevention check-up at ages 70-75.

## 5. The jury's 3 hard questions

1. **"You do diagnosis without CE marking?"** No: V1 does friendly check-ins and flags a change to a human; the CE file is built with the pilots.
2. **"Why screen early if the HAS rejects the treatments?"** Two patients out of three have no diagnosis; isolation, depression and fall risk can be treated today; the p-tau217 blood test (~€100, not reimbursed) needs a reason to be prescribed.
3. **"Your accuracy figures?"** We don't announce any: we tune the false-alert rate by simulation and we will measure sensitivity in the pilot. The chosen markers are those the literature finds most consistently.

## Sources read
- Cohen et al. 2026 (abstract): https://www.cambridge.org/core/journals/journal-of-the-international-neuropsychological-society/article/speech-pause-and-speech-rate-for-evaluating-alzheimers-and-mild-cognitive-impairment-a-metaanalysis/26ADD29A52BE763FF3A87C6F6F8EFEDB ; poster: https://isctm.org/public_access/22nd_Annual/Poster/Cohen_Poster.pdf
- Richard et al. 2024: https://pubs.asha.org/doi/full/10.1044/2024_JSLHR-24-00274
- Martínez-Nicolás et al. 2021: https://www.frontiersin.org/articles/10.3389/fpsyg.2021.620251/full
- Fraser et al. 2016: https://www.cs.utoronto.ca/~kfraser/Fraser15-JAD.pdf
- ADReSS 2020: https://arxiv.org/pdf/2004.06833 ; Yuan 2020: https://www.isca-archive.org/interspeech_2020/yuan20_interspeech.pdf ; ADReSSo 2021: https://www.isca-archive.org/interspeech_2021/luz21_interspeech.pdf
- Ding et al. 2023 (Framingham, voice and MRI): https://pmc.ncbi.nlm.nih.gov/articles/PMC11192548/ ; Amini et al. 2024: https://pmc.ncbi.nlm.nih.gov/articles/PMC11350035/
- Stegmann et al. 2020: https://karger.com/dib/article/4/3/109/108425/Repeatability-of-Commonly-Used-Speech-and-Language
- van den Berg et al. 2024: https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11293000/fullTextXML
- Diaz-Asper et al. 2022: https://ckchandler.github.io/files/publications/diazasper_cortex2022.pdf
- Tröger et al. 2022 (ki:e): https://karger.com/dib/article/6/3/107/823131/Validation-of-the-Remote-Automated-ki-e-Speech
- Dodge et al. 2015: https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0138095
- Baldewijns et al. 2016: https://bmcmedresmethodol.biomedcentral.com/track/pdf/10.1186/s12874-016-0124-4
- Pommée & Morsomme 2022: https://orbi.uliege.be/bitstream/2268/298163/1/Pomm%C3%A9e%26Morsomme%5B2022%5DVoice_Quality_Telephone_Interviews.pdf
- Martínez-Nicolás et al. 2025 (depression): https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12740927/fullTextXML
- Füllgrabe: https://discovery.ucl.ac.uk/10161533/2/Fullgrabe_CFullgrabe_JAD_5thRevision_accepted%20version.pdf
- Diagnosis in France (BVA 2025): https://alzheimer-recherche.org/wp-content/uploads/2025/10/Etude-Diagnostic-et-Aidants-Maladie-dAlzheimer-apparentees-2025-V2.pdf
- Isolation: https://www.petitsfreresdespauvres.fr/wp-content/uploads/2025/09/SYNTHESE-BAROMETRE-10_BD.pdf
- HAS Leqembi: https://www.has-sante.fr/jcms/p_3702487/fr/leqembi-lecanemab-maladie-d-alzheimer ; HAS Kisunla: https://www.has-sante.fr/jcms/p_3995811/fr/kisunla-donanemab-maladie-d-alzheimer
- Telecare: https://www.labanquepostale.fr/particulier/solutions-retraites/list-actu/teleassistance-seniors.html ; Présence Verte: https://www.presenceverte.fr/wp-content/uploads/2025/07/Leaflet_trois-offres-2025-Version-Web.pdf ; tax credit: https://www.service-public.gouv.fr/particuliers/vosdroits/F12
- Agirc-Arrco: https://www.agirc-arrco.fr/storage/2025/04/Chiffres-cles_2025.pdf ; CNAV: https://www.lassuranceretraite.fr/portail-info/hors-menu/actualites-nationales/institutionnel/2025/lutte-isolement-senior-un-defi.html
- CareCall: https://byline.network/2026/03/19-605/ ; https://www.navercorp.com/en/media/naverReportsDetail?seq=34419
- inTouch: https://lespepitestech.com/startup-de-la-french-tech/intouch
- Zoï: https://res.cloudinary.com/zoi-prod/image/upload/note-information-score-declin-cognitif.pdf
- MDR rule 11: https://blog.johner-institute.com/regulatory-affairs/mdr-rule-11/ ; AI Act Annex III: https://artificialintelligenceact.eu/annex/3/

## 6. Second round (12/12 afternoon): new leads

### Product
- **Hearing module**: "digits in noise" test by phone, about 3 min, every quarter. Smits 2004 (Dutch, by phone): sensitivity 0.91, specificity 0.93 [R]; French phone version: Jansen 2010 (test-retest 0.7 dB, r = 0.77 with the audiogram) [R]. Hearing loss accounts for 7% of dementias, on a par with LDL: these are the two largest shares among the 14 factors (Lancet Commission 2024) [read]. In France, about 2 out of 3 people with disabling hearing loss had no hearing aid at ages 65-75 (CONSTANCES 2012-2019) [TC]; 100% Santé (France's zero out-of-pocket scheme) = no out-of-pocket cost since 2021-01-01 [TC]. Dual use: a signal that is useful right away, and a control (declining hearing looks like cognitive decline). **Do not say "hearing aids prevent dementia"**: ACHIEVE (Lancet 2023) is negative on its primary endpoint; −48% decline only in an at-risk subgroup (n = 238) [TC].
- **Validated anchors for signals 2 and 3**: 3-question loneliness scale, designed for the telephone (Hughes 2004, r = 0.82 with the 20-item UCLA) [TC]; 4-item mini-GDS in French (sensitivity 69%, specificity 80%) [R]; 3 STEADI fall questions, validated online or by phone (sensitivity 68.7%, specificity 57.9%) [TC]. Specificities are low: an alert goes to a human.
- **Channel hygiene**: on VoLTE, jitter management can add or remove 20-ms silence frames (ETSI TS 26.448) [TC]. Track pause percentage and long pauses, not mean pause; record the codec; same line for every call.
- **Agent rhythm frozen and versioned**: speakers align their pauses (correlation ≥ 0.88, ten Bosch) [TC]; if the agent's voice changes rhythm, the person's silences shift with it. Separate pauses within a turn from pauses between two turns.
- **Bridge with blood tests**: LDL (7%), diabetes and blood pressure are among the 14 factors; the blood test reading from v1 can track them.

### Narrative (single-person cases)
- Reagan (Berisha 2015): drop in unique words and rise in "uh"s over about 7 years of press conferences, at least 5 years before the 1994 diagnosis; nothing in Bush senior [R].
- Iris Murdoch (Garrard 2005): markedly poorer vocabulary in the last novel, syntax intact [R].
- Mundt 2012: by phone (8 kHz), pause time decreases in depressed patients who respond to treatment, not in the others [TC]. This is the best evidence of tracking the same person by phone.
- No study yet shows home voice monitoring that detects decline before diagnosis: aiön's value is to build this dataset, with Zoï check-ups as ground truth.

### ⚠️ Revision (12/12, 2:15 pm): who pays for what
The CCAS (municipal social welfare center) pays for social connection and safety during alerts, **never for cognitive screening**: that is not its mission, it is a medical purpose, and the people on the register are enrolled automatically (measuring their memory without explicit consent = a CNIL problem, the French data protection authority). The table below therefore applies to the **isolation / fall module**. For **cognitive monitoring**, there is no direct payer in France today (treatments not reimbursed): families (inTouch proves ~€30/month), prevention clinics like Zoï (baseline + validation), then pharma for clinical trial recruitment (to be checked). Pitch: "Between two Zoï check-ups, aiön calls. We start with families and prevention clinics; public money will come for the isolation component."

### GTM: 5 ranked channels (isolation / fall module)
| # | Channel | Why | Who signs / how much | First step |
|---|---|---|---|---|
| 1 | **CCAS (heatwave and extreme-cold register)** | Decree of 2026-07-04: automatic enrollment of recipients of APA, PCH (disability compensation benefit) and pension funds, target ×4 by 2027 [read]; 96% of CCAS run phone chains [read]; Grenoble has been calling by automated system since 2018 [read] | CCAS director or deputy mayor for seniors; Alençon: "telecare and friendly check-in" framework agreement capped at €50,000 excl. VAT per year [read] | "Extreme cold" pilot on 100 registered people with Niort or Grenoble |
| 2 | **White-label telecare** | Présence Verte: Convivialité option €1.10 per month, 360 option (activity sensors) €26 per month [read]: the market pays for weak signals, not for conversation; end of copper and 2G = devices to replace | Innovation team at Présence Verte or Filien; aim for €5 to €10 per month | Sensor-free "voice 360 option", offered to a departmental federation |
| 3 | **Conférences des financeurs** | €159M for "other prevention actions" in 2025 [ext.] | Applicant = CCAS or association | Indre-et-Loire "isolation 2027-2029" call for expressions of interest (AMI), closing 2027-01-08 [read] |
| 4 | **Mutual insurers and pension funds** | Big budgets, slow decisions (48-month tenders); Kalixia Audio (VYV, Malakoff Humanis) for the hearing module | — | Silver IA program (Klesia + INCO) [read] |
| 5 | **Employers of caregivers** | 26% of employees are caregivers [read] | Via Responsage or Tilia; price not found | "Calls to the parent" module |

Ruled out: hearing aid providers (100% Santé fraud sanctioned at €88M in 2025, aggressive canvassing denounced by the Académie de médecine [read]); pharmacies (they prescribe but don't pay: the prevention check-up is paid €30, no follow-up is remunerated [read]).

**Competition**: inTouch, €29.90 per month, one call per day, summary to the family; already says it analyzes the voice and shares with doctors [read / ext.]. AlloMamy (Silver IA winner). Our difference must be rigor (micro-tasks, own baseline, false-alert budget), the public channel (CCAS, telecare) rather than families, and the hearing module.

**Regulatory**: guiding without diagnosing does not escape the medical device regulation. Without CE, we sell the contact and an alert to a human, with no health score. So: V1 paid for by the CCAS for connection and alerts; voice measurements collected under a research protocol (consent, clinical partner); V2 with CE marking.

Second-round sources: https://pubmed.ncbi.nlm.nih.gov/14974624/ · https://pubmed.ncbi.nlm.nih.gov/20380611/ · https://www.eurekalert.org/news-releases/1052982 · https://pmc.ncbi.nlm.nih.gov/articles/PMC10529382 · https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-04/CS24%20-%20Fiche%2024%20-%20La%20prise%20en%20charge%20des%20proth%C3%A8ses%20auditives%20%28MAJ%29_1.pdf · https://pmc.ncbi.nlm.nih.gov/articles/PMC9206187 · https://pmc.ncbi.nlm.nih.gov/articles/PMC2394670 · https://pubmed.ncbi.nlm.nih.gov/9264935/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC10543920 · https://pubmed.ncbi.nlm.nih.gov/25633673/ · https://pubmed.ncbi.nlm.nih.gov/15574466/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC3409931 · https://www.etsi.org/deliver/etsi_ts/126400_126499/126448/13.00.00_60/ts_126448v130000p.pdf · https://pure.mpg.de/rest/items/item_57675/component/file_57676/content · https://www.weka.fr/actualite/?p=216560 · https://www.banquedesterritoires.fr/les-ccas-pendant-la-canicule-une-mobilisation-massive-mais-sous-tension · https://www.grenoble.fr/uploads/Presse/pse_fichier/93/646_218_canicule-automate-d-appel.pdf · https://www.boamp.fr/telechargements/FILES/PDF/2025/07/25-77102.pdf · https://gironde.generations-mouvement.org/wp-content/uploads/2026/03/Info-Tarifaires-Activzen.pdf · https://demarche.numerique.gouv.fr/commencer/appel-a-manifestation-d-interet-prevention-et-lutt · https://www.actuia.com/actualite/ia-et-bien-vieillir-klesia-et-inco-devoilent-les-10-laureats-de-la-1ere-promotion-de-leur-programme-dacceleration/ · https://www.academie-medecine.fr/les-derives-du-100-sante/ · https://www.ordre.pharmacien.fr/les-communications/focus-sur/les-actualites/mon-bilan-prevention-generalisation-du-dispositif-en-janvier-2024 · https://www.clubic.com/actualite-562413-pour-seulement-30-euros-par-mois-cette-ia-donne-de-vos-nouvelles-a-vos-proches.html
