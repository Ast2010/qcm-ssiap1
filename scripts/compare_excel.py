#!/usr/bin/env python3
"""
Vérifie que l'application affiche exactement les questions et réponses de l'Excel,
dans le même ordre et avec la même numérotation (Réponse 1, 2, 3…).
Seules différences tolérées : les corrections de fautes validées (data/corrections.json).

Usage : python scripts/compare_excel.py
"""
import json, re, sys
from pathlib import Path
import pandas as pd

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "scripts"))
from extract import trouver_excel, propre  # noqa: E402

def norm(s): return re.sub(r"\s+", " ", s).strip()

# 1) Lecture BRUTE de l'Excel, sans passer par extract.py
excel = trouver_excel()
brut = []
for onglet, df in pd.read_excel(excel, sheet_name=None, header=None, dtype=str).items():
    cour = None
    for row in df.itertuples(index=False):
        a, b = propre(row[0]), propre(row[1]) if len(row) > 1 else ""
        if a.lower() == "question":
            cour = {"theme": onglet.strip(), "numero": b, "question": "", "reponses": {}, "bonnes": ""}
            brut.append(cour)
        elif cour and a.lower().startswith("texte de la question"):
            cour["question"] = b
        elif cour and a.lower().startswith("la (les) bonne"):
            cour["bonnes"] = b
        elif cour and re.match(r"^réponse\s*\d+$", a, re.I):
            cour["reponses"][int(a.split()[-1])] = b

# 2) Données réellement embarquées dans dist/index.html
html = (RACINE / "dist" / "index.html").read_text(encoding="utf-8")
m = re.search(r"window\.QCM_DONNEES = (\{.*?\});</script>", html, re.S)
app = json.loads(m.group(1).replace("<\\/", "</"))["questions"]
corr = [c for c in json.loads((RACINE / "data" / "corrections.json").read_text(encoding="utf-8")) if c.get("appliquer")]

def appliquer(txt, qid, champ):
    """Applique uniquement les corrections validées de CETTE question et de CE champ."""
    for c in corr:
        if c["id"] == qid and c["champ"] == champ and c["avant"] in txt:
            txt = txt.replace(c["avant"], c["apres"])
    return txt

ecarts, trous, corrigees = [], [], 0
assert len(brut) == len(app), (len(brut), len(app))
for x, q in zip(brut, app):
    ref = f"{x['theme']} Q{x['numero']}"
    if (x["theme"], x["numero"]) != (q["theme"], q["numero"]):
        ecarts.append(f"{ref} : ordre des questions différent"); continue
    # Numérotation : une réponse vide AU MILIEU décalerait les numéros
    nums = [k for k in sorted(x["reponses"]) if x["reponses"][k]]
    if nums != list(range(1, len(nums) + 1)):
        trous.append(f"{ref} : réponses non continues dans l'Excel ({nums})")
    if norm(appliquer(x["question"], q["id"], "question")) != norm(q["question"]):
        ecarts.append(f"{ref} : énoncé différent")
    elif x["question"] != q["question"]:
        corrigees += 1
    reps = [x["reponses"][k] for k in nums]
    if len(reps) != len(q["reponses"]):
        ecarts.append(f"{ref} : {len(reps)} réponses dans l'Excel, {len(q['reponses'])} dans l'appli")
    for i, (r1, r2) in enumerate(zip(reps, q["reponses"])):
        if norm(appliquer(r1, q["id"], f"reponses.{i}")) != norm(r2):
            ecarts.append(f"{ref} réponse {i+1} : « {r1} » ≠ « {r2} »")
        elif r1 != r2:
            corrigees += 1
    bonnes_excel = sorted(int(n) for n in re.findall(r"\d+", x["bonnes"]))
    if bonnes_excel != sorted(i + 1 for i in q["correctes"]):
        ecarts.append(f"{ref} : bonnes réponses Excel {bonnes_excel} ≠ appli {[i+1 for i in q['correctes']]}")

print(f"Questions comparées : {len(app)}")
print(f"Textes différents seulement par une correction de faute validée : {corrigees}")
print(f"Numérotation décalée (réponse vide au milieu) : {len(trous)}")
for t in trous: print("  •", t)
print(f"Écarts : {len(ecarts)}")
for e in ecarts: print("  •", e)
sys.exit(1 if ecarts or trous else 0)
