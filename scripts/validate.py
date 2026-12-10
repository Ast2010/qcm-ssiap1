#!/usr/bin/env python3
"""
Validation de data/questions.json : affiche un rapport d'anomalies.
N'effectue AUCUNE correction : le formateur décide.

Usage :
    python scripts/validate.py
Code retour : 0 si aucune anomalie bloquante, 1 sinon.
"""
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
FICHIER = RACINE / "data" / "questions.json"

# Effectifs attendus (d'après l'analyse initiale du fichier)
ATTENDU = {
    "Feu": 34, "ERP": 28, "Classement ERP": 10, "Classement IGH": 10,
    "IGH": 26, "I T": 22, "Les MS": 25, "Le SSI": 27,
    "Rôles et missions des agents": 48,
}
TOTAL_ATTENDU = 230


def norm(s: str) -> str:
    """Forme normalisée pour détecter les doublons (casse, accents, ponctuation)."""
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def main():
    data = json.loads(FICHIER.read_text(encoding="utf-8"))
    qs, meta = data["questions"], data["meta"]
    bloquant = []      # empêchent une question de fonctionner
    a_verifier = []    # contenu à faire valider par le formateur
    cosmetique = []    # majuscules, ponctuation… (corrections permises)

    def ref(q):
        return f"{q['id']} (onglet « {q['theme']} », Q{q['numero']}, ligne {q['_source']['ligne']})"

    # ---------- Comptages
    print("=" * 70)
    print(f"RAPPORT DE VALIDATION — source : {meta['source']}")
    print("=" * 70)
    par_theme = Counter(q["theme"] for q in qs)
    print(f"\nTotal : {len(qs)} questions (attendu {TOTAL_ATTENDU})"
          + ("  ✔" if len(qs) == TOTAL_ATTENDU else "  ✘"))
    print(f"\n{'Thème':32} {'Nb':>4} {'Att.':>5} {'Multi':>6} {'Prévision':>10}")
    prev = {t["theme"]: t["prevision"] for t in meta["themes"]}
    for t, n in par_theme.items():
        multi = sum(1 for q in qs if q["theme"] == t and q["multiple"])
        ok = "✔" if ATTENDU.get(t) == n else "✘"
        p = prev.get(t)
        print(f"{t:32} {n:>4} {ATTENDU.get(t, '?'):>5} {multi:>6} {str(p) if p else '—':>10}  {ok}")
        if ATTENDU.get(t) != n:
            bloquant.append(f"Thème « {t} » : {n} questions au lieu de {ATTENDU.get(t)}")
    print(f"\nQuestions à réponses multiples : {sum(q['multiple'] for q in qs)}")

    # ---------- Contrôles question par question
    for q in qs:
        r = ref(q)
        if not q["question"]:
            bloquant.append(f"{r} : texte de la question vide")
        if len(q["reponses"]) < 2:
            bloquant.append(f"{r} : moins de 2 réponses ({len(q['reponses'])})")
        if not q["correctes"]:
            bloquant.append(f"{r} : aucune bonne réponse valide (brut : « {q['_source']['bonnesBrut']} »)")
        if q["_source"]["indicesInvalides"]:
            bloquant.append(f"{r} : bonne(s) réponse(s) n°{q['_source']['indicesInvalides']} "
                            f"inexistante(s) ou vide(s) dans l'Excel")
        if len(set(q["correctes"])) != len(q["correctes"]):
            a_verifier.append(f"{r} : indice de bonne réponse répété (« {q['_source']['bonnesBrut']} »)")
        if not q["sousTheme"]:
            a_verifier.append(f"{r} : sous-thème n°« {q['sousThemeNum']} » inconnu dans l'en-tête de l'onglet")

        # « Aucune des réponses précédentes » : cohérence
        for i, rep in enumerate(q["reponses"]):
            if norm(rep).startswith("aucune des reponses"):
                if i != len(q["reponses"]) - 1:
                    a_verifier.append(f"{r} : « {rep} » n'est pas la dernière réponse")
                if i in q["correctes"] and len(q["correctes"]) > 1:
                    a_verifier.append(f"{r} : « Aucune des réponses précédentes » cochée "
                                      f"en même temps que d'autres réponses")

        # Réponses en double dans une même question
        vus = Counter(norm(x) for x in q["reponses"])
        for k, n in vus.items():
            if n > 1:
                a_verifier.append(f"{r} : réponse en double « {k} »")

        # Cosmétique : minuscule initiale, double ponctuation
        if q["question"] and q["question"][0].islower():
            cosmetique.append(f"{r} : la question commence par une minuscule")
        if re.search(r"\s+\?$|[^ ]\?$", q["question"] or "") is None and q["question"].endswith("?"):
            pass
        if re.search(r"[.,;:!?]{2,}", q["question"]):
            cosmetique.append(f"{r} : ponctuation répétée dans « {q['question']} »")

    # Numérotation des questions dans chaque onglet
    for t in par_theme:
        nums = [q["numero"] for q in qs if q["theme"] == t]
        attendu = [str(i) for i in range(1, len(nums) + 1)]
        if nums != attendu:
            a_verifier.append(f"Onglet « {t} » : numérotation non continue : {', '.join(nums)}")

    # ---------- Doublons entre questions
    groupes = defaultdict(list)
    for q in qs:
        groupes[norm(q["question"])].append(q)
    doublons = [g for g in groupes.values() if len(g) > 1]
    for g in doublons:
        memes_rep = len({tuple(sorted(norm(x) for x in q["reponses"])) for q in g}) == 1
        memes_ok = len({tuple(sorted(norm(q["reponses"][i]) for i in q["correctes"])) for q in g}) == 1
        statut = ("doublon exact" if memes_rep and memes_ok
                  else "même énoncé, réponses différentes" if not memes_rep
                  else "même énoncé et réponses, MAIS bonnes réponses différentes")
        a_verifier.append("Doublon (" + statut + ") : " + " / ".join(ref(q) for q in g)
                          + f"\n      « {g[0]['question']} »")

    # ---------- Notes d'extraction (en-têtes, colonnes en trop)
    notes = [(t["theme"], n) for t in meta["themes"] for n in t["notes"]]

    # ---------- Affichage
    def section(titre, items):
        print(f"\n--- {titre} : {len(items)}")
        for x in items:
            print("  •", x)

    section("ANOMALIES BLOQUANTES", bloquant)
    section("À FAIRE VÉRIFIER PAR LE FORMATEUR", a_verifier)
    section("COSMÉTIQUE (corrections autorisées, non appliquées)", cosmetique)
    print(f"\n--- NOTES D'EXTRACTION : {len(notes)}")
    for t, n in notes:
        print(f"  • [{t}] {n}")
    print()
    sys.exit(1 if bloquant else 0)


if __name__ == "__main__":
    main()
