# QCM SSIAP 1 — application locale

**👉 Ouvrir l'application : https://ast2010.github.io/qcm-ssiap1/**

<img src="QR-code-QCM-SSIAP1.png" alt="QR code vers l'application" width="220">

Une application de révision du SSIAP 1 en **un seul fichier** : `dist/index.html`.
Aucun serveur, aucune connexion Internet : fonctionne sur PC, Mac, tablette et smartphone.

## Ouvrir l'application
Double-cliquez sur **`dist/index.html`** (Chrome, Edge, Firefox ou Safari).
Pour la distribuer, il suffit de copier ce seul fichier (clé USB, e-mail, Drive…).

- **Entraînement par thème** : onglets comme dans Excel pour choisir un ou plusieurs thèmes (et sous-thèmes), correction immédiate.
- **Révision / fiches** : toutes les questions avec leurs bonnes réponses, filtre par thème + recherche.
- **Examen blanc** : 30 questions tirées au hasard dans tous les thèmes, 40 min, notation tout ou rien, admis ≥ 12/30, impression sujet + corrigé.
- **Statistiques** : historique, réussite par thème, « Mes points faibles » (enregistré sur l'appareil uniquement).
- Clavier : `1`–`7` cocher · `Entrée` valider/suivante · `←` `→` naviguer · `R` à revoir (examen).
- Boutons en haut : mode sombre, **Projection** (grand texte pour vidéoprojecteur), plein écran.

## Modifier la dédicace
Ouvrez `src/app.js`, modifiez les trois lignes du haut :
```js
var NOM_FORMATEUR = "…";   // le formateur
var MESSAGE = "…";
var AUTEUR = "…";          // « Fait par … »
var PROMO = "…";           // facultatif
```
puis régénérez (voir ci-dessous). Dépannage rapide sans Python : ces mêmes lignes se trouvent
dans `dist/index.html` (rechercher `NOM_FORMATEUR`) et peuvent y être modifiées directement.

Les réglages de l'examen (nombre de questions, durée, seuil, répartition par thème) sont juste en dessous, dans `EXAMEN`.

## Régénérer depuis l'Excel (si le fichier de QCM est mis à jour)
1. Placez le nouveau fichier `.xls` à la racine du dossier (à la place de l'ancien).
2. Une seule fois : `python3 -m venv .venv && .venv/bin/pip install pandas xlrd`
3. Lancez :
   ```
   .venv/bin/python scripts/build.py      # extraction + corrections + dist/index.html
   .venv/bin/python scripts/validate.py   # rapport : comptages, anomalies, doublons
   ```

## Corrections de fautes de frappe
Le contenu de l'Excel n'est jamais modifié automatiquement. `data/corrections.json` liste des
corrections proposées (fautes évidentes) : passez `"appliquer": true` sur celles à retenir, puis relancez `build.py`.

## Organisation
```
scripts/extract.py    Excel -> data/questions.json
scripts/validate.py   rapport de contrôle (n'en corrige rien)
scripts/build.py      génère dist/index.html (CSS + JS + données intégrés)
src/                  index.html, style.css, app.js (code source commenté)
data/                 questions.json, corrections.json
tests/                tests unitaires (node) et navigateur (Playwright)
maquette/             maquette de conception
```
Tests : `node tests/test-unitaires.js` puis `cd tests && npm i && node test-navigateur.js` (Google Chrome requis).

## En ligne (GitHub Pages)
Le site est publié automatiquement depuis le dossier `dist/` à chaque mise à jour de la branche `main`.

**Faire une mise à jour** (question corrigée, nouvel Excel, texte modifié) :
```
.venv/bin/python scripts/build.py          # régénère dist/index.html
node tests/test-unitaires.js               # vérification rapide
git add -A && git commit -m "Mise à jour des questions"
git push                                   # en ligne 1 à 2 minutes plus tard
```
