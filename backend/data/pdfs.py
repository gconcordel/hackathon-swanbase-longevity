import json
from datetime import date
from pathlib import Path

import pandas as pd
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

OUT = Path(__file__).parent / "out"
PDFS = OUT / "pdfs"
FIELDS = {
    "creatinine_mg_dl": "creatinine", "alt": "alt", "ast": "ast",
    "platelets": "platelets", "glucose_mg_dl": "glucose",
    "tg_mg_dl": "tg", "hdl_mg_dl": "hdl",
}
TEMPLATES = [
    ("Laboratoire BioSeine", "Helvetica", "#006869", (0, 1, 2, 3, 4)),
    ("Biologie des Ormes", "Times-Roman", "#293F76", (0, 4, 1, 2, 3)),
    ("Laboratoire Valdor", "Courier", "#762D4C", (0, 1, 2, 4, 3)),
]


def analyses(row, model):
    def measure(value, divisor, limit, comparison):
        return (value / divisor, "g/L" if divisor == 100 else "mmol/L",
                comparison + decimal(limit / divisor), 2)

    return {
        "Créatinine": (row.creatinine * 88.4, "µmol/L", "44 à 88", 2)
        if model else (row.creatinine, "mg/dL", "0,50 à 1,00", 2),
        "DFG (CKD-EPI)": (row.egfr, "mL/min/1,73 m²", ">= 60", 0),
        "Glycémie à jeun": (row.glucose / 18.016, "mmol/L", "3,89 à 6,11", 2)
        if model == 1 else (row.glucose / 100, "g/L", "0,70 à 1,10", 2),
        "Triglycérides": measure(row.tg, 88.57 if model else 100, 150, "< "),
        "Cholestérol HDL": measure(row.hdl, 38.67 if model == 2 else 100, 50, "> "),
        "ALAT": (row.alt, "UI/L", "< 35", 1),
        "ASAT": (row.ast, "UI/L", "< 35", 1),
        "Sodium": (140, "mmol/L", "136 à 145", 0),
        "Potassium": (4.2, "mmol/L", "3,5 à 5,0", 1),
        "Hémoglobine": (13.6, "g/dL", "12,0 à 16,0", 1),
        "Leucocytes": (6.4, "G/L", "4,0 à 10,0", 1),
        "Plaquettes": (row.platelets, "G/L", "150 à 400", 1),
    }


def decimal(value, digits=2):
    return f"{value:.{digits}f}".replace(".", ",")


def french_date(row):
    return date.fromisoformat(row.date).strftime("%d/%m/%Y")


def report(path, name, row, previous, model, birth, sex):
    lab, font, accent, order = TEMPLATES[model]
    bold = font.split("-")[0] + "-Bold"
    page = Canvas(str(path), pagesize=A4, invariant=1)
    page.setTitle(f"{lab} — {row.patient_id} — {row.date}")
    page.setStrokeColor("#CCD6DA")
    widths = (136, 68, 96, 123, 92)

    def label(x, y, text, size=10, face=font, color="#213345"):
        page.setFillColor(color)
        page.setFont(face, size)
        page.drawString(x, y, text)

    def line(y, cells, header=False):
        x = 47
        for i in order:
            face = bold if header or i == 1 else font
            label(x, y, cells[i], 9 if header else 10, face, accent if i == 1 else "#213345")
            x += widths[i]

    label(40, 782, lab + " — fictif", 21, bold, accent)
    label(40, 754, "Compte rendu d’analyses de biologie médicale", 15, font)
    page.line(40, 733, 555, 733)
    label(40, 708, f"Patient : {name}", 12, bold)
    label(320, 708, f"Date de prélèvement : {french_date(row)}")
    label(40, 686, f"Né(e) le {birth:%d/%m/%Y} — Sexe : {'Féminin' if sex == 'F' else 'Masculin'}")
    label(40, 664, f"Dossier : {row.patient_id} / {row.date.replace('-', '')}")
    if previous:
        label(320, 686, f"Antériorité du {french_date(previous)}")

    line(644, ("Analyse", "Résultat", "Unité", "Valeurs de référence", "Antériorité"), True)
    prior = analyses(previous, model) if previous else {}
    y = 610
    for test, (value, unit, reference, digits) in analyses(row, model).items():
        if test in ("Créatinine", "Hémoglobine"):
            section = "BIOCHIMIE" if test == "Créatinine" else "HÉMATOLOGIE — NFS"
            page.setFillColor(accent)
            page.rect(40, y - 7, 515, 23, stroke=0, fill=1)
            label(47, y, section, 10, bold, "#FFFFFF")
            y -= 30
        old = decimal(prior[test][0], digits) if prior else "—"
        line(y, (test, decimal(value, digits), unit, reference, old))
        page.line(40, y - 9, 555, y - 9)
        y -= 32

    page.line(40, 83, 555, 83)
    label(40, 61, "Document fictif généré pour démonstration — aucune donnée réelle", 9, bold, accent)
    label(517, 61, "1 / 1", 9)
    page.save()


def main():
    patients = pd.read_csv(OUT / "patients.csv")
    labs = pd.read_csv(OUT / "labs.csv")
    first = patients.drop_duplicates("scenario").set_index("scenario").patient_id
    names = {
        "P-HERO": "Claire D.", first["rapid_ckd"]: "M. B.",
        first["masld"]: "L. R.", first["prediabetes"]: "A. V.",
        first["creatine_confounder"]: "S. T.",
    }
    truth = []
    for patient_id, name in names.items():
        (PDFS / patient_id).mkdir(parents=True, exist_ok=True)
        previous = None
        visits = labs[labs.patient_id == patient_id].sort_values("date")
        start = visits.iloc[0]
        birth = (pd.Timestamp(start.date) - pd.Timedelta(days=round(start.age * 365.25))).date()
        sex = patients.set_index("patient_id").loc[patient_id, "sex"]
        for i, row in enumerate(visits.itertuples()):
            file = f"{patient_id}/{row.date}.pdf"
            report(PDFS / file, name, row, previous, i % 3, birth, sex)
            truth.append({
                "file": file, "patient_id": patient_id, "date": row.date,
                "birth_date": birth.isoformat(), "sex": sex,
                "values": {key: getattr(row, field) for key, field in FIELDS.items()},
            })
            previous = row
    (PDFS / "ground_truth.json").write_text(json.dumps(truth, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
