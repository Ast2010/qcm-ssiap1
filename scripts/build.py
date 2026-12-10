#!/usr/bin/env python3
"""
Génère dist/index.html : un fichier unique et autonome (HTML + CSS + JS + données).

Usage :
    python scripts/build.py                 # ré-extrait depuis l'Excel puis construit
    python scripts/build.py --sans-extract  # réutilise data/questions.json tel quel

Étapes :
 1. extraction Excel -> data/questions.json  (scripts/extract.py)
 2. application des corrections validées     (data/corrections.json, "appliquer": true)
 3. injection de src/style.css, src/app.js et des données dans src/index.html
"""
import json
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SRC = RACINE / "src"
DATA = RACINE / "data"
DIST = RACINE / "dist" / "index.html"

sys.path.insert(0, str(Path(__file__).resolve().parent))


def appliquer_corrections(donnees: dict) -> int:
    """Applique les corrections marquées "appliquer": true. Retourne leur nombre."""
    fichier = DATA / "corrections.json"
    if not fichier.exists():
        return 0
    corrections = json.loads(fichier.read_text(encoding="utf-8"))
    par_id = {q["id"]: q for q in donnees["questions"]}
    n = 0
    for c in corrections:
        if not c.get("appliquer"):
            continue
        avant, apres = c["avant"], c["apres"]
        if c["id"].startswith("*theme:"):
            # Libellé de sous-thème : dans les métadonnées ET dans chaque question
            theme = c["id"][len("*theme:"):]
            for t in donnees["meta"]["themes"]:
                if t["theme"] == theme:
                    t["sousThemes"] = {k: (apres if v == avant else v) for k, v in t["sousThemes"].items()}
            for q in donnees["questions"]:
                if q["theme"] == theme and q["sousTheme"] == avant:
                    q["sousTheme"] = apres
            n += 1
            continue
        q = par_id.get(c["id"])
        if q is None:
            print(f"  ⚠ correction ignorée : question {c['id']} introuvable")
            continue
        if c["champ"] == "question":
            cible = q["question"]
        else:
            i = int(c["champ"].split(".")[1])
            cible = q["reponses"][i] if i < len(q["reponses"]) else ""
        if avant not in cible:
            print(f"  ⚠ correction ignorée ({c['id']}) : « {avant} » introuvable (Excel modifié ?)")
            continue
        nouveau = cible.replace(avant, apres)
        if c["champ"] == "question":
            q["question"] = nouveau
        else:
            q["reponses"][i] = nouveau
        n += 1
    return n


def charger_explications() -> dict:
    """Explications courtes affichées après chaque réponse (data/explications.json)."""
    f = DATA / "explications.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


def donnees_pour_app(donnees: dict) -> dict:
    """Ne garde que les champs utiles à l'application (allège le fichier)."""
    expl = charger_explications()
    sans = [q["id"] for q in donnees["questions"] if not expl.get(q["id"])]
    if sans:
        print(f"  ⚠ {len(sans)} question(s) sans explication : {', '.join(sans[:10])}")
    questions = [{
        "id": q["id"], "theme": q["theme"], "sousTheme": q["sousTheme"] or "Autres",
        "numero": q["numero"], "question": q["question"], "reponses": q["reponses"],
        "correctes": q["correctes"], "multiple": q["multiple"],
        "explication": expl.get(q["id"], ""),
    } for q in donnees["questions"]]
    themes = [{"theme": t["theme"], "prevision": t["prevision"]} for t in donnees["meta"]["themes"]]
    return {"source": donnees["meta"]["source"], "themes": themes, "questions": questions}


def main():
    if "--sans-extract" not in sys.argv:
        import extract
        sys.argv = [sys.argv[0]] + [a for a in sys.argv[1:] if not a.startswith("--")]
        extract.main()

    donnees = json.loads((DATA / "questions.json").read_text(encoding="utf-8"))
    n = appliquer_corrections(donnees)
    print(f"Corrections appliquées : {n}")

    json_app = json.dumps(donnees_pour_app(donnees), ensure_ascii=False, separators=(",", ":"))
    json_app = json_app.replace("</", "<\\/")   # évite de fermer la balise <script>

    html = (SRC / "index.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    js = (SRC / "app.js").read_text(encoding="utf-8")
    # Données en premier : ainsi un marqueur cité dans un commentaire du JS n'est jamais remplacé
    for marque, contenu in (("/*__DONNEES__*/null", json_app), ("/*__CSS__*/", css), ("/*__JS__*/", js)):
        if marque not in html:
            sys.exit(f"Marqueur {marque} absent de src/index.html")
        html = html.replace(marque, contenu, 1)

    DIST.parent.mkdir(parents=True, exist_ok=True)
    DIST.write_text(html, encoding="utf-8")
    print(f"✔ {DIST.relative_to(RACINE)} généré — {DIST.stat().st_size / 1024:.0f} Ko")


if __name__ == "__main__":
    main()
