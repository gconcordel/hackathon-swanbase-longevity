# Medical credibility — working kit (Gabriel)

## 1. What aiön claims, and what it is based on

| What aiön does | Medical basis | To check / source |
|---|---|---|
| Computes the GFR (glomerular filtration rate of the kidneys) from creatinine | CKD-EPI 2021 equation (without race criterion), KDIGO standard | In France, many labs still print CKD-EPI 2009; Europe is pushing the EKFC equation. Be able to say so. |
| Looks at the GFR **slope** rather than each value | Natural decline ≈ 1 mL/min/year after age 40; KDIGO 2024: a change > 20% between two tests warrants a work-up | Our threshold: slope ≤ −3.25 mL/min/year, tuned on synthetic data. **Not a validated clinical threshold.** |
| Alerts before the threshold of 60 | Stage 3 kidney disease = GFR < 60 for > 3 months | The stage is also defined by albuminuria (protein in the urine), which we don't have. Hence the recommendation of the ACR test. |
| Creatine ⇒ suggests cystatin C | Creatine (supplement) and muscle mass raise creatinine without kidney damage; KDIGO recommends cystatin C when creatinine is unreliable | Good point to highlight: it is a real guideline recommendation. |
| Liver: FIB-4 | Validated fibrosis screening score (threshold 1.3); recommended as first line by EASL and AFEF | We use it as a trend, not a threshold: needs explaining. |
| Blood sugar: TyG index | Published marker of insulin resistance | Less established in clinical practice than HbA1c; that is why aiön recommends HbA1c. |

## 2. Limitations to own (the jury respects honesty)

- **Synthetic data**: the figures validate the method, not clinical performance. Next step: a real retrospective cohort (partner lab or a database such as SNDS, the French national health data system, or UK Biobank).
- **No diagnosis**: aiön flags a trend and refers to the doctor. It never says "you have kidney disease".
- **Regulatory**: software that supports a medical decision is a **medical device** under the European MDR 2017/745 regulation (rule 11 → class IIa at minimum, CE marking). Health data: certified **HDS** hosting in France, and GDPR article 9. Answer to the jury: "V1 as a prevention tool with a doctor in the loop, CE marking pathway for class IIa in parallel."
- **Possible biases**: age, muscle mass, pregnancy and undernutrition alter creatinine.

## 3. Review grid for the conversations (`pitch/transcripts.md`)

For each aiön line, tick:
- [ ] No diagnostic words ("disease", "failure", "you have")
- [ ] No prescription (no "take", "stop"), only "talk to your doctor about it"
- [ ] The facts are correct (dates, direction of the trend, effect of creatine)
- [ ] Reassuring tone, one idea at a time, understandable by a 70-year-old
- [ ] The **no-alert** case does not create unnecessary worry
- [ ] The **false positive** case (creatine only) is not frightening
- [ ] If the person mentions serious symptoms, aiön refers them to the doctor or to 15 (French emergency medical number)

## 4. Concrete actions

1. Reread `pitch/transcripts.md` with the grid and note every problem.
2. **Get 1 validation from a real doctor** (nephrologist or GP): a 15-minute call. It is the strongest sentence in the pitch: "validated by Dr X".
3. Prepare the answers to the jury's questions (section 5).

## 5. Likely jury questions

| Question | Short answer |
|---|---|
| Who validated it medically? | (To be obtained) + KDIGO 2024 guidelines, published equations, an LLM that invents no figures |
| What about false positives? | Precision of 0.82 on kidneys (synthetic); creatine is handled through the conversation + cystatin C |
| What if the LLM hallucinates? | All figures come from tested Python functions; the LLM only rephrases |
| Why not let the lab do it? | The lab reads one test at a time; aiön reads 10 years from several different labs |
| Regulatory status? | Section 2 |
| Why voice? | Audience over 50; context (creatine, sport, medication) is better collected orally |
