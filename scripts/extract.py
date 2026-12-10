#!/usr/bin/env python3
"""
Extraction des questions du fichier Excel de QCM SSIAP 1 vers data/questions.json.

Usage :
    python scripts/extract.py [chemin_du_fichier.xls]

Par défaut, le premier fichier .xls/.xlsx du dossier racine dont le nom
ne contient pas « Sansreponses » est utilisé.

Règle : le contenu des questions/réponses n'est JAMAIS modifié, à part
le nettoyage des espaces (espaces multiples, espaces en début/fin).
Toute autre correction éventuelle est à décider par le formateur.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

import pandas as pd

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "data" / "questions.json"

# Libellés de la colonne A qui structurent chaque bloc de question
LBL_QUESTION = "question"
LBL_TEXTE = "texte de la question"
LBL_BONNES = "la (les) bonne(s) réponses"
RE_REPONSE = re.compile(r"^réponse\s*(\d+)$", re.I)
RE_PREVISION = re.compile(r"prévision\s*:\s*(\d+)\s*questions?\s*(\d+)?", re.I)


def trouver_excel() -> Path:
    if len(sys.argv) > 1:
        return Path(sys.argv[1])
    candidats = [
        p for p in sorted(RACINE.glob("*.xls*"))
        if "sansreponse" not in p.name.lower().replace(" ", "")
    ]
    if not candidats:
        sys.exit("Aucun fichier Excel trouvé à la racine du projet.")
    return candidats[0]


def propre(v) -> str:
    """Convertit une cellule en texte nettoyé (espaces uniquement)."""
    if v is None:
        return ""
    s = str(v)
    if s.lower() == "nan":
        return ""
    s = s.replace(" ", " ")          # espaces insécables
    s = re.sub(r"\s+", " ", s).strip()    # espaces multiples / retours ligne
    # Les nombres lus en str peuvent arriver sous la forme "3.0"
    if re.fullmatch(r"\d+\.0", s):
        s = s[:-2]
    return s


def slug(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")


def lire_onglet(nom: str, df: pd.DataFrame):
    """Retourne (sous_themes, prevision, questions, notes) pour un onglet."""
    lignes = [[propre(v) for v in row] for row in df.itertuples(index=False)]
    sous_themes: dict[str, str] = {}
    prevision = None
    notes = []          # informations brutes utiles au rapport de validation
    questions = []

    # --- 1) En-tête : liste des sous-thèmes jusqu'au premier « Question »
    i = 0
    while i < len(lignes) and lignes[i][0].lower() != LBL_QUESTION:
        a, b = lignes[i][0], lignes[i][1] if len(lignes[i]) > 1 else ""
        m = RE_PREVISION.search(a)
        if m:
            prevision = int(m.group(1))
            a = m.group(2) or ""       # n° de sous-thème collé dans la même cellule
        if a.isdigit():
            if b:
                sous_themes[a] = b
            else:
                notes.append(f"ligne {i + 1} : sous-thème n°{a} sans libellé (ignoré)")
        i += 1

    # --- 2) Blocs de questions
    courante = None
    for idx in range(i, len(lignes)):
        row = lignes[idx]
        a = row[0].lower()
        b = row[1] if len(row) > 1 else ""
        c = row[2] if len(row) > 2 else ""
        # Colonnes supplémentaires (ex. 4e colonne de « Le SSI »)
        for col in range(3, len(row)):
            if row[col]:
                notes.append(f"ligne {idx + 1}, colonne {col + 1} : « {row[col]} »")

        if a == LBL_QUESTION:
            courante = {
                "_numero": b,
                "_ligne": idx + 1,
                "_sousThemeNum": c,
                "question": "",
                "_brut_reponses": {},
                "_brut_correctes": "",
            }
            questions.append(courante)
        elif courante is None:
            continue
        elif a.startswith(LBL_TEXTE):
            courante["question"] = b
            # Col C de la ligne « Texte » répète en général le n° de sous-thème
            if not courante["_sousThemeNum"] and c:
                courante["_sousThemeNum"] = c
        elif a.startswith(LBL_BONNES):
            courante["_brut_correctes"] = b
        else:
            m = RE_REPONSE.match(row[0])
            if m:
                courante["_brut_reponses"][int(m.group(1))] = b

    return sous_themes, prevision, questions, notes


def main():
    excel = trouver_excel()
    print(f"Lecture de : {excel.name}")
    onglets = pd.read_excel(excel, sheet_name=None, header=None, dtype=str)

    resultat = []
    meta = {"source": excel.name, "themes": []}

    for nom, df in onglets.items():
        theme = nom.strip()
        sous_themes, prevision, brutes, notes = lire_onglet(theme, df)
        meta["themes"].append({
            "theme": theme,
            "prevision": prevision,
            "sousThemes": sous_themes,
            "notes": notes,
        })

        for n, q in enumerate(brutes, start=1):
            # Réponses : on garde l'ordre 1..7 et on supprime les vides,
            # en conservant la correspondance ancien n° -> nouvel indice.
            reponses, mapping = [], {}
            for num in sorted(q["_brut_reponses"]):
                txt = q["_brut_reponses"][num]
                if txt:
                    mapping[num] = len(reponses)
                    reponses.append(txt)

            nums = [int(x) for x in re.findall(r"\d+", q["_brut_correctes"])]
            correctes = [mapping[x] for x in nums if x in mapping]
            # Indices introuvables : conservés à part pour le rapport
            invalides = [x for x in nums if x not in mapping]

            st_num = q["_sousThemeNum"]
            item = {
                "id": f"{slug(theme)}-{n:02d}",
                "theme": theme,
                "sousTheme": sous_themes.get(st_num, ""),
                "sousThemeNum": st_num,
                "numero": q["_numero"],
                "question": q["question"],
                "reponses": reponses,
                "correctes": correctes,
                "multiple": len(correctes) > 1,
                "_source": {
                    "ligne": q["_ligne"],
                    "bonnesBrut": q["_brut_correctes"],
                    "indicesInvalides": invalides,
                },
            }
            resultat.append(item)

    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump({"meta": meta, "questions": resultat}, f, ensure_ascii=False, indent=1)
    print(f"{len(resultat)} questions écrites dans {SORTIE.relative_to(RACINE)}")


if __name__ == "__main__":
    main()
