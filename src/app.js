/* =====================================================================
   QCM SSIAP 1 — application (vanilla JS, aucun accès réseau)
   ===================================================================== */

/* ---------------------------------------------------------------------
   DÉDICACE — modifiez librement ces trois textes
   --------------------------------------------------------------------- */
var NOM_FORMATEUR = "El Mahdi";
var MESSAGE = "Merci pour votre patience, votre pédagogie et votre passion du métier. " +
              "Ce QCM est ma façon de vous dire merci, et d'aider les promotions suivantes.";
var AUTEUR = "Astrel Telemaque";
var PROMO = "SSIAP 1 — décembre 2026";   // facultatif (laisser "" pour ne rien afficher)

/* ---------------------------------------------------------------------
   RÉGLAGES DE L'EXAMEN BLANC
   --------------------------------------------------------------------- */
var EXAMEN = {
  nbQuestions: 30,
  dureeMinutes: 40,
  seuilAdmis: 12,            // note minimale pour être « admis »
  melangerReponses: true,    // valeur par défaut de l'option
  // Nombre de questions tirées par thème (tous les thèmes sont représentés).
  // Si un thème n'en a pas assez, le reste est complété au hasard.
  repartition: {
    "Feu": 3,
    "ERP": 6,
    "Classement ERP": 1,
    "Classement IGH": 1,
    "IGH": 3,
    "I T": 3,
    "Les MS": 4,
    "Le SSI": 4,
    "Rôles et missions des agents": 5
  }
};

/* =====================================================================
   1. FONCTIONS PURES (testées par tests/test.js)
   ===================================================================== */

/** Mélange de Fisher-Yates (renvoie une copie). */
function melanger(tab, alea) {
  alea = alea || Math.random;
  var t = tab.slice();
  for (var i = t.length - 1; i > 0; i--) {
    var j = Math.floor(alea() * (i + 1));
    var x = t[i]; t[i] = t[j]; t[j] = x;
  }
  return t;
}

/** Tire les questions d'un examen blanc : renvoie une liste de questions sans doublon. */
function tirageExamen(questions, repartition, nb, alea) {
  var choisies = [];
  var pris = {};
  Object.keys(repartition).forEach(function (theme) {
    var dispo = melanger(questions.filter(function (q) { return q.theme === theme; }), alea);
    dispo.slice(0, repartition[theme]).forEach(function (q) { choisies.push(q); pris[q.id] = true; });
  });
  // Complément au hasard (thème trop petit, répartition incomplète…)
  var reste = melanger(questions.filter(function (q) { return !pris[q.id]; }), alea);
  while (choisies.length < nb && reste.length) choisies.push(reste.shift());
  return melanger(choisies.slice(0, nb), alea);
}

/** Notation tout ou rien : 1 si les cases cochées sont exactement les bonnes. */
function estJuste(correctes, cochees) {
  if (correctes.length !== cochees.length) return false;
  var c = correctes.slice().sort(), k = cochees.slice().sort();
  for (var i = 0; i < c.length; i++) if (c[i] !== k[i]) return false;
  return true;
}

/** Temps restant en secondes (jamais négatif). */
function tempsRestant(debutMs, dureeSec, maintenantMs) {
  return Math.max(0, dureeSec - Math.floor((maintenantMs - debutMs) / 1000));
}

/** « Aucune des réponses précédentes » (et variantes) : doit rester en dernier. */
function estAucune(texte) {
  return /^aucune( des| r[ée]ponse|\.?$)/i.test(texte.trim());
}

/** Ordre d'affichage des réponses (indices d'origine). Les « Aucune… » restent à la fin. */
function ordreReponses(q, doitMelanger, alea) {
  var idx = q.reponses.map(function (_, i) { return i; });
  if (!doitMelanger) return idx;
  var fin = idx.filter(function (i) { return estAucune(q.reponses[i]); });
  var autres = idx.filter(function (i) { return !estAucune(q.reponses[i]); });
  return melanger(autres, alea).concat(fin);
}

function formatDuree(sec) {
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
}

/* Export pour les tests (Node) */
if (typeof module !== "undefined") {
  module.exports = { melanger: melanger, tirageExamen: tirageExamen, estJuste: estJuste,
    tempsRestant: tempsRestant, estAucune: estAucune, ordreReponses: ordreReponses, EXAMEN: EXAMEN };
}

/* =====================================================================
   2. APPLICATION (navigateur uniquement)
   ===================================================================== */
if (typeof document !== "undefined") (function () {
  "use strict";

  var D = window.QCM_DONNEES;
  var QUESTIONS = D.questions;
  var PAR_ID = {};
  QUESTIONS.forEach(function (q) { PAR_ID[q.id] = q; });
  var THEMES = D.themes.map(function (t) { return t.theme; });

  // Sous-thèmes de chaque thème, dans l'ordre d'apparition
  var SOUS_THEMES = {};
  THEMES.forEach(function (t) { SOUS_THEMES[t] = []; });
  QUESTIONS.forEach(function (q) {
    if (SOUS_THEMES[q.theme].indexOf(q.sousTheme) < 0) SOUS_THEMES[q.theme].push(q.sousTheme);
  });
  THEMES.forEach(function (t) {   // « Autres » toujours en dernier
    var l = SOUS_THEMES[t], i = l.indexOf("Autres");
    if (i >= 0 && i !== l.length - 1) { l.splice(i, 1); l.push("Autres"); }
  });

  var app = document.getElementById("app");

  /* ---------------- Stockage local (protégé par try/catch) ---------------- */
  var CLE = "qcm-ssiap1-v1";
  function lireStock() {
    var defaut = { examens: [], questions: {}, prefs: {} };
    try {
      var s = JSON.parse(localStorage.getItem(CLE));
      if (s && typeof s === "object") {
        s.examens = s.examens || []; s.questions = s.questions || {}; s.prefs = s.prefs || {};
        return s;
      }
    } catch (e) { /* stockage indisponible ou corrompu */ }
    return defaut;
  }
  var STOCK = lireStock();
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(STOCK)); } catch (e) { /* ignoré */ } }
  function enregistrerReponse(id, juste) {
    var s = STOCK.questions[id] || (STOCK.questions[id] = { n: 0, ok: 0 });
    s.n++; if (juste) s.ok++;
  }

  /* ---------------- Utilitaires d'affichage ---------------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function jauge(p) {
    return '<div class="jauge ' + (p >= 70 ? "bon" : p < 40 ? "faible" : "") + '"><span style="width:' + p + '%"></span></div>';
  }
  function dateFr(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString("fr-FR") + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }

  /* ---------------- Navigation entre écrans ---------------- */
  var ecranCourant = null;   // { clavier: fn, quitter: fn }
  var minuteur = null;
  function changerEcran(html, options) {
    if (ecranCourant && ecranCourant.quitter) ecranCourant.quitter();
    if (minuteur) { clearInterval(minuteur); minuteur = null; }
    ecranCourant = options || {};
    app.innerHTML = html;
    window.scrollTo(0, 0);
    var t = app.querySelector("h1, .enonce");
    if (t) { t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); }
  }

  /** Petite boîte de confirmation (jamais d'alert()/confirm() natifs). */
  function confirmer(message, libelleOui, surOui) {
    var d = document.createElement("dialog");
    d.innerHTML = '<p>' + message + '</p><div class="actions">' +
      '<button class="btn" value="non">Annuler</button>' +
      '<button class="btn btn-principal" value="oui">' + esc(libelleOui) + '</button></div>';
    document.body.appendChild(d);
    d.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      d.close(); d.remove();
      if (b.value === "oui") surOui();
    });
    d.addEventListener("cancel", function () { d.remove(); });
    d.showModal();
    d.querySelector('[value="oui"]').focus();
  }

  /* ---------------- En-tête : sombre, projection, plein écran ---------------- */
  function appliquerPrefs() {
    document.documentElement.classList.toggle("sombre", !!STOCK.prefs.sombre);
    document.documentElement.classList.toggle("projection", !!STOCK.prefs.projection);
    document.getElementById("b-sombre").setAttribute("aria-pressed", !!STOCK.prefs.sombre);
    document.getElementById("b-proj").setAttribute("aria-pressed", !!STOCK.prefs.projection);
  }
  function construireEntete() {
    var h = document.createElement("header");
    h.className = "entete";
    h.innerHTML =
      '<button class="logo" id="b-accueil" aria-label="Retour à l\'accueil">' +
        '<span class="logo-marque"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 3-1 5-2.5 6.5C8 10 7 11.6 7 14a5 5 0 0 0 10 0c0-2-1-3.6-2-5 0 1.5-.8 2.6-2 3 .5-2.5-.2-5.6-1-10z"/></svg></span>' +
        '<span>QCM SSIAP 1</span></button>' +
      '<span class="espace"></span>' +
      '<button class="btn-icone" id="b-sombre" title="Mode sombre"><span aria-hidden="true">◐</span><span class="libelle-long"> Sombre</span></button>' +
      '<button class="btn-icone" id="b-proj" title="Grand texte pour vidéoprojecteur">A+<span class="libelle-long"> Projection</span></button>' +
      '<button class="btn-icone" id="b-plein" title="Plein écran" aria-label="Plein écran">⛶</button>';
    document.body.insertBefore(h, app);
    h.querySelector("#b-accueil").onclick = function () {
      if (ecranCourant && ecranCourant.examenEnCours) {
        confirmer("L'examen en cours sera abandonné et ne sera pas noté.", "Abandonner", accueil);
      } else accueil();
    };
    h.querySelector("#b-sombre").onclick = function () { STOCK.prefs.sombre = !STOCK.prefs.sombre; sauver(); appliquerPrefs(); };
    h.querySelector("#b-proj").onclick = function () { STOCK.prefs.projection = !STOCK.prefs.projection; sauver(); appliquerPrefs(); };
    h.querySelector("#b-plein").onclick = function () {
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen();
      } catch (e) { /* non supporté */ }
    };
  }

  /* ---------------- Onglets de thèmes « façon Excel » ---------------- */
  function compteTheme(t) { return QUESTIONS.filter(function (q) { return q.theme === t; }).length; }
  /** multi = true : chaque onglet se coche/décoche ; sinon un seul onglet actif. */
  function htmlOnglets(selection, multi) {
    var tous = multi ? selection.length === THEMES.length : selection === null;
    var attr = multi ? "aria-pressed" : "aria-selected";
    var h = '<div class="onglets" role="' + (multi ? "group" : "tablist") + '" aria-label="Thèmes">';
    h += '<button class="onglet tous" data-onglet="*" ' + attr + '="' + tous + '"' + (multi ? "" : ' role="tab"') + '>Tous les thèmes<span class="nb">' + QUESTIONS.length + '</span></button>';
    THEMES.forEach(function (t) {
      var actif = multi ? selection.indexOf(t) >= 0 : selection === t;
      h += '<button class="onglet" data-onglet="' + esc(t) + '" ' + attr + '="' + actif + '"' + (multi ? "" : ' role="tab"') + '>' +
        esc(t) + '<span class="nb">' + compteTheme(t) + '</span></button>';
    });
    return h + "</div>";
  }

  /* =====================================================================
     ÉCRAN : ACCUEIL
     ===================================================================== */
  function accueil() {
    var nbMulti = QUESTIONS.filter(function (q) { return q.multiple; }).length;
    var nbSous = THEMES.reduce(function (a, t) { return a + SOUS_THEMES[t].length; }, 0);
    var dernier = STOCK.examens[STOCK.examens.length - 1];
    var faibles = pointsFaibles().length;

    var h = '<main class="page">' +
      '<h1>QCM SSIAP 1</h1>' +
      '<p class="sous-titre">Agent de service de sécurité incendie et d\'assistance à personnes — préparation à l\'épreuve écrite</p>' +
      '<div class="chiffres"><span><strong>' + QUESTIONS.length + '</strong> questions</span>' +
      '<span><strong>' + THEMES.length + '</strong> thèmes</span>' +
      '<span><strong>' + nbMulti + '</strong> à réponses multiples</span>' +
      (dernier ? '<span>Dernier examen blanc : <strong>' + dernier.note + '/' + dernier.total + '</strong> — ' + (dernier.admis ? "admis" : "ajourné") + '</span>' : "") +
      '</div>' +
      '<div class="grille grille-3">' +
        carteMode("entrainement", "", '<path d="M4 4h16v2H4zm0 5h10v2H4zm0 5h16v2H4zm0 5h10v2H4z"/>',
          "Entraînement par thème", "Choisissez les thèmes à réviser. Correction immédiate après chaque question.",
          THEMES.length + " thèmes · " + nbSous + " sous-thèmes") +
        carteMode("fiches", "", '<path d="M6 2h9l5 5v15H6zm8 1.5V8h4.5zM8 12h10v1.5H8zm0 4h10v1.5H8z"/>',
          "Révision / fiches", "Toutes les questions avec leurs bonnes réponses. Filtre par thème et recherche.",
          "Idéal pour réviser la veille") +
        carteMode("examen", "principal", '<path d="M9 1h6v2H9zm3 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 9.4V7h-2v7.2l4.3 2.6 1-1.7z"/>',
          "Examen blanc", "Tous les thèmes, questions tirées au hasard, sans correction pendant l'épreuve.",
          "<strong>" + EXAMEN.nbQuestions + " questions · " + EXAMEN.dureeMinutes + " min</strong> · admis à partir de <strong>" + EXAMEN.seuilAdmis + "/" + EXAMEN.nbQuestions + "</strong>") +
      '</div>' +
      '<div class="grille grille-2" style="margin-top:1rem">' +
        '<button class="carte mode" data-action="faibles"><h3>Mes points faibles</h3><p>' +
          (faibles ? "Les " + faibles + " questions que vous ratez le plus souvent." : "Disponible après vos premiers entraînements.") + '</p></button>' +
        '<button class="carte mode" data-action="stats"><h3>Statistiques &amp; historique</h3><p>Réussite par thème, historique des examens blancs.</p></button>' +
      '</div>' +
      '<section class="carte dedicace" style="margin-top:1.5rem">' +
        '<svg viewBox="0 0 24 24" width="28" height="28" style="flex:none;fill:var(--rouge)" aria-hidden="true"><path d="M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6.6 5.3 5.3 0 0 1 21.3 12C19 16.6 12 21 12 21z"/></svg>' +
        '<div><h3>Merci, ' + esc(NOM_FORMATEUR) + '</h3><blockquote>' + esc(MESSAGE) + '</blockquote>' +
        '<div class="signature">Fait par <strong>' + esc(AUTEUR) + '</strong>' + (PROMO ? ' — ' + esc(PROMO) : '') + '</div></div>' +
      '</section>' +
      '</main>';
    changerEcran(h);
    lierActions({ entrainement: configEntrainement, fiches: ouvrirFiches,
      examen: configExamen, faibles: lancerPointsFaibles, stats: stats });
  }
  function carteMode(action, cls, icone, titre, texte, meta) {
    return '<button class="carte mode ' + cls + '" data-action="' + action + '">' +
      '<span class="icone"><svg viewBox="0 0 24 24" aria-hidden="true">' + icone + '</svg></span>' +
      '<h2>' + titre + '</h2><p>' + texte + '</p><span class="meta">' + meta + '</span></button>';
  }
  function lierActions(actions) {
    app.querySelectorAll("[data-action]").forEach(function (el) {
      var f = actions[el.getAttribute("data-action")];
      if (f) el.addEventListener("click", function (e) { f(el, e); });
    });
  }

  /* =====================================================================
     ÉCRAN : CONFIGURATION DE L'ENTRAÎNEMENT
     ===================================================================== */
  var configEntr = { themes: [], sous: {}, aleatoire: false, melanger: false };

  function configEntrainement() {
    var c = configEntr;
    var h = '<main class="page"><h1>Entraînement par thème</h1>' +
      '<p class="sous-titre">Cliquez sur les onglets pour choisir un ou plusieurs thèmes, puis affinez par sous-thème si besoin.</p>' +
      htmlOnglets(c.themes, true) + '<div class="sous-onglets">';

    if (!c.themes.length) {
      h += '<p class="vide">Sélectionnez au moins un thème dans les onglets ci-dessus.</p>';
    } else {
      h += '<p class="aide">Sous-thèmes inclus (décochez ceux que vous ne voulez pas réviser).</p>';
      c.themes.forEach(function (t) {
        h += '<div class="groupe-st"><h3>' + esc(t) + ' <button class="lien" data-action="toutst" data-theme="' + esc(t) + '">tout cocher / décocher</button></h3><div class="puces">';
        SOUS_THEMES[t].forEach(function (st) {
          var n = QUESTIONS.filter(function (q) { return q.theme === t && q.sousTheme === st; }).length;
          var coche = !(c.sous[t + "|" + st] === false);
          h += '<label class="puce"><input type="checkbox" data-st="' + esc(t + "|" + st) + '"' + (coche ? " checked" : "") + '> ' +
            esc(st) + ' <span class="nb" style="color:var(--texte-2)">(' + n + ')</span></label>';
        });
        h += '</div></div>';
      });
    }
    var n = selectionEntrainement().length;
    h += '<div class="options">' +
      '<label><input type="radio" name="ordre" value="0"' + (c.aleatoire ? "" : " checked") + '> Ordre du fichier</label>' +
      '<label><input type="radio" name="ordre" value="1"' + (c.aleatoire ? " checked" : "") + '> Ordre aléatoire</label>' +
      '<label><input type="checkbox" id="opt-mel"' + (c.melanger ? " checked" : "") + '> Mélanger les réponses</label></div>' +
      '<div class="pied-config"><span class="total">' + n + ' question' + (n > 1 ? "s" : "") + ' sélectionnée' + (n > 1 ? "s" : "") + '</span>' +
      '<button class="btn btn-principal" data-action="go"' + (n ? "" : " disabled") + '>Commencer →</button></div>' +
      '</div></main>';
    changerEcran(h);

    app.querySelectorAll("[data-onglet]").forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute("data-onglet");
        if (t === "*") c.themes = c.themes.length === THEMES.length ? [] : THEMES.slice();
        else if (c.themes.indexOf(t) >= 0) c.themes.splice(c.themes.indexOf(t), 1);
        else c.themes.push(t);
        c.themes.sort(function (a, b) { return THEMES.indexOf(a) - THEMES.indexOf(b); });
        rafraichir(b);
      };
    });
    app.querySelectorAll("[data-st]").forEach(function (i) {
      i.onchange = function () { c.sous[i.getAttribute("data-st")] = i.checked; rafraichir(i); };
    });
    app.querySelectorAll('[name="ordre"]').forEach(function (r) { r.onchange = function () { c.aleatoire = r.value === "1"; }; });
    app.querySelector("#opt-mel").onchange = function () { c.melanger = this.checked; };
    lierActions({
      toutst: function (el) {
        var t = el.getAttribute("data-theme");
        var tousCoches = SOUS_THEMES[t].every(function (st) { return c.sous[t + "|" + st] !== false; });
        SOUS_THEMES[t].forEach(function (st) { c.sous[t + "|" + st] = !tousCoches; });
        rafraichir(el);
      },
      go: function () {
        var qs = selectionEntrainement();
        if (c.aleatoire) qs = melanger(qs);
        var titre = c.themes.length === 1 ? c.themes[0] : c.themes.length === THEMES.length ? "Tous les thèmes" : c.themes.length + " thèmes";
        lancerQuiz({ mode: "entrainement", titre: "Entraînement · " + titre, questions: qs, melanger: c.melanger });
      }
    });
  }
  /** Re-dessine l'écran de configuration en gardant le focus sur l'élément équivalent. */
  function rafraichir(el) {
    var sel = el.hasAttribute("data-onglet") ? '[data-onglet="' + el.getAttribute("data-onglet") + '"]'
      : el.hasAttribute("data-st") ? '[data-st="' + el.getAttribute("data-st") + '"]'
      : el.hasAttribute("data-theme") ? '[data-theme="' + el.getAttribute("data-theme") + '"]' : null;
    var x = window.scrollX, y = window.scrollY;
    var sc = app.querySelector(".onglets") ? app.querySelector(".onglets").scrollLeft : 0;
    configEntrainement();
    window.scrollTo(x, y);
    if (app.querySelector(".onglets")) app.querySelector(".onglets").scrollLeft = sc;
    var cible = sel && app.querySelector(sel);
    if (cible) cible.focus({ preventScroll: true });
  }
  function selectionEntrainement() {
    return QUESTIONS.filter(function (q) {
      return configEntr.themes.indexOf(q.theme) >= 0 && configEntr.sous[q.theme + "|" + q.sousTheme] !== false;
    });
  }

  /* =====================================================================
     ÉCRAN : QUIZ (entraînement, examen blanc, points faibles, erreurs)
     ===================================================================== */
  /**
   * session = {
   *   mode: "entrainement" | "examen", titre,
   *   items: [{ q, ordre:[indices d'origine], coches:[indices d'origine], valide, revoir }],
   *   index, debut (ms), duree (s)
   * }
   */
  var session = null;

  function lancerQuiz(opts) {
    if (!opts.questions.length) return;
    session = {
      mode: opts.mode, titre: opts.titre, index: 0,
      items: opts.questions.map(function (q) {
        return { q: q, ordre: ordreReponses(q, opts.melanger), coches: [], valide: false, revoir: false };
      })
    };
    if (opts.mode === "examen") { session.debut = Date.now(); session.duree = EXAMEN.dureeMinutes * 60; }
    afficherQuestion();
  }

  function nbRepondues() { return session.items.filter(function (it) { return it.coches.length > 0; }).length; }
  function scoreEntr() {
    var v = session.items.filter(function (it) { return it.valide; });
    return { ok: v.filter(function (it) { return estJuste(it.q.correctes, it.coches); }).length, n: v.length };
  }

  /** Classe de correction d'une réponse (indice d'origine i). */
  function etatReponse(it, i) {
    var bonne = it.q.correctes.indexOf(i) >= 0, cochee = it.coches.indexOf(i) >= 0;
    if (bonne && cochee) return { cls: "juste", txt: "✓ Juste" };
    if (!bonne && cochee) return { cls: "fausse", txt: "✗ Fausse" };
    if (bonne && !cochee) return { cls: "manquee", txt: "○ Oubliée" };
    return { cls: "", txt: "" };
  }
  /** Liste des réponses (cases à cocher). corrige = afficher les couleurs de correction. */
  function htmlReponses(it, corrige, interactif) {
    var h = '<ul class="reponses">';
    it.ordre.forEach(function (i, pos) {
      var cochee = it.coches.indexOf(i) >= 0;
      var e = corrige ? etatReponse(it, i) : { cls: cochee ? "cochee" : "", txt: "" };
      h += '<li><label class="reponse ' + e.cls + '">' +
        '<input type="checkbox" data-rep="' + i + '"' + (cochee ? " checked" : "") + (interactif && !corrige ? "" : " disabled") + '>' +
        '<span class="touche" aria-hidden="true">' + (pos + 1) + '</span>' +
        '<span class="texte">' + esc(it.q.reponses[i]) + '</span>' +
        (e.txt ? '<span class="etat">' + e.txt + '</span>' : "") + '</label></li>';
    });
    return h + "</ul>";
  }
  /** Encadré « À retenir » (explication courte de la bonne réponse). */
  function htmlExplication(q) {
    return q.explication ? '<div class="explication"><strong>💡 À retenir</strong> ' + esc(q.explication) + '</div>' : "";
  }
  function numerosBonnes(it) {
    return it.ordre.map(function (i, pos) { return it.q.correctes.indexOf(i) >= 0 ? pos + 1 : null; })
      .filter(function (x) { return x; }).join(", ");
  }

  function afficherQuestion() {
    var s = session, it = s.items[s.index], examen = s.mode === "examen";
    var corrige = !examen && it.valide;
    var n = s.items.length;
    var compteur = "Question " + (s.index + 1) + " / " + n + " · ";
    if (examen) compteur += nbRepondues() + " répondue" + (nbRepondues() > 1 ? "s" : "");
    else { var sc = scoreEntr(); compteur += "score " + sc.ok + " / " + sc.n; }

    var h = '<main class="page"><div class="barre-quiz"><span class="titre">' + esc(s.titre) + '</span>' +
      '<span class="compteur" aria-live="polite">' + compteur + '</span>' +
      (examen ? '<span class="chrono" id="chrono" role="timer" aria-label="Temps restant">' +
        formatDuree(tempsRestant(s.debut, s.duree, Date.now())) + '</span>' : "") +
      '</div><div class="progression" aria-hidden="true"><span style="width:' + pct(s.index + 1, n) + '%"></span></div>' +
      (examen ? '<div class="examen">' : "") +
      '<section class="carte"' + (examen ? "" : ' style="max-width:820px"') + '>' +
      '<span class="pastille">' + esc(it.q.theme) + ' · ' + esc(it.q.sousTheme) + '</span>' +
      '<p class="enonce">' + esc(it.q.question) + '</p>' +
      '<p class="consigne">Cochez la ou les bonnes réponses.</p>' +
      htmlReponses(it, corrige, true);

    if (corrige) {
      var ok = estJuste(it.q.correctes, it.coches);
      h += '<div class="bilan ' + (ok ? "ok" : "ko") + '" role="status">' +
        (ok ? "✓ Bonne réponse" : "✗ Réponse incorrecte — bonne(s) réponse(s) : " + numerosBonnes(it)) + '</div>' +
        htmlExplication(it.q);
    }

    h += '<div class="actions"><button class="btn" data-action="prec"' + (s.index ? "" : " disabled") + '>← Précédente</button>';
    if (examen) h += '<button class="btn" data-action="revoir" aria-pressed="' + it.revoir + '">' + (it.revoir ? "★ À revoir" : "☆ À revoir") + '</button>';
    h += '<div class="droite">';
    if (!examen && !it.valide) h += '<button class="btn btn-principal" data-action="valider"' + (it.coches.length ? "" : " disabled") + '>Valider</button>';
    else if (s.index < n - 1) h += '<button class="btn btn-principal" data-action="suiv">Suivante →</button>';
    else if (examen) h += '<button class="btn btn-principal" data-action="terminer">Terminer l\'examen</button>';
    else h += '<button class="btn btn-principal" data-action="bilan">Voir mon score →</button>';
    h += '</div></div><p class="raccourcis">Clavier : <kbd>1</kbd>–<kbd>' + it.ordre.length + '</kbd> cocher · ' +
      (examen ? "<kbd>Entrée</kbd> suivante · <kbd>R</kbd> à revoir" : "<kbd>Entrée</kbd> valider / suivante") +
      ' · <kbd>←</kbd> <kbd>→</kbd> naviguer</p></section>';

    if (examen) {
      h += '<aside class="carte"><h3>Questions</h3><div class="grille-q">';
      s.items.forEach(function (x, k) {
        var cls = (x.coches.length ? "repondue " : "") + (x.revoir ? "revoir " : "") + (k === s.index ? "courante" : "");
        var etat = (x.coches.length ? "répondue" : "non répondue") + (x.revoir ? ", à revoir" : "");
        h += '<button class="' + cls + '" data-aller="' + k + '" aria-label="Question ' + (k + 1) + ', ' + etat + '">' + (k + 1) + '</button>';
      });
      h += '</div><div class="legende"><span class="l-rep">Répondue</span><span>Non répondue</span><span class="l-revoir">Marquée « à revoir »</span></div>' +
        '<button class="btn btn-sombre" data-action="terminer" style="width:100%;margin-top:1rem">Terminer l\'examen</button></aside></div>';
    }
    h += '</main>';

    // Le focus reste sur l'énoncé sauf si on vient de cocher une case
    changerEcran(h, { clavier: clavierQuiz, examenEnCours: examen });

    app.querySelectorAll("[data-rep]").forEach(function (inp) {
      inp.onchange = function () { basculer(+inp.getAttribute("data-rep"), inp.checked); };
    });
    app.querySelectorAll("[data-aller]").forEach(function (b) {
      b.onclick = function () { allerA(+b.getAttribute("data-aller")); };
    });
    lierActions({
      prec: function () { allerA(s.index - 1); }, suiv: function () { allerA(s.index + 1); },
      valider: valider, revoir: basculerRevoir, terminer: demanderFin, bilan: bilanEntrainement
    });
    if (examen) demarrerChrono();
  }

  /** Coche/décoche la réponse d'indice d'origine i, sans tout redessiner (garde le focus). */
  function basculer(i, etat) {
    var it = session.items[session.index];
    if (it.valide) return;
    var p = it.coches.indexOf(i);
    if (etat && p < 0) it.coches.push(i);
    if (!etat && p >= 0) it.coches.splice(p, 1);
    var inp = app.querySelector('[data-rep="' + i + '"]');
    if (inp) { inp.checked = etat; inp.closest(".reponse").classList.toggle("cochee", etat); }
    var bv = app.querySelector('[data-action="valider"]');
    if (bv) bv.disabled = !it.coches.length;
    if (session.mode === "examen") {
      var g = app.querySelector('[data-aller="' + session.index + '"]');
      if (g) g.classList.toggle("repondue", it.coches.length > 0);
      var c = app.querySelector(".compteur");
      var nr = nbRepondues();
      if (c) c.textContent = "Question " + (session.index + 1) + " / " + session.items.length + " · " + nr + " répondue" + (nr > 1 ? "s" : "");
    }
  }
  function allerA(k) {
    if (k < 0 || k >= session.items.length) return;
    session.index = k; afficherQuestion();
  }
  function valider() {
    var it = session.items[session.index];
    if (it.valide || !it.coches.length) return;
    it.valide = true;
    enregistrerReponse(it.q.id, estJuste(it.q.correctes, it.coches)); sauver();
    afficherQuestion();
    var suiv = app.querySelector('[data-action="suiv"], [data-action="bilan"]');
    if (suiv) suiv.focus();
  }
  function basculerRevoir() {
    var it = session.items[session.index];
    it.revoir = !it.revoir; afficherQuestion();
  }

  function clavierQuiz(e) {
    var it = session.items[session.index], examen = session.mode === "examen";
    if (e.key >= "1" && e.key <= "9") {
      var pos = +e.key - 1;
      if (pos < it.ordre.length && !it.valide) {
        var i = it.ordre[pos];
        basculer(i, it.coches.indexOf(i) < 0);
        e.preventDefault();
      }
    } else if (e.key === "Enter") {
      // Laisse le bouton focalisé faire son travail
      if (e.target.closest && e.target.closest("button")) return;
      e.preventDefault();
      if (!examen && !it.valide) valider();
      else if (session.index < session.items.length - 1) allerA(session.index + 1);
      else if (examen) demanderFin(); else bilanEntrainement();
    } else if (e.key === "ArrowRight") { e.preventDefault(); allerA(session.index + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); allerA(session.index - 1); }
    else if ((e.key === "r" || e.key === "R") && examen) { e.preventDefault(); basculerRevoir(); }
  }

  /* ---------------- Chronomètre de l'examen ---------------- */
  function demarrerChrono() {
    var el = document.getElementById("chrono");
    function tic() {
      var r = tempsRestant(session.debut, session.duree, Date.now());
      if (el) { el.textContent = formatDuree(r); el.classList.toggle("alerte", r <= 300); }
      if (r <= 0) { clearInterval(minuteur); minuteur = null; finExamen(true); }
    }
    tic();
    if (session && session.mode === "examen" && !session.fini) minuteur = setInterval(tic, 1000);
  }

  function demanderFin() {
    var nr = session.items.length - nbRepondues();
    var rv = session.items.filter(function (x) { return x.revoir; }).length;
    var msg = "Terminer l'examen et voir la note ?";
    if (nr || rv) msg = "<strong>" + (nr ? nr + " question" + (nr > 1 ? "s" : "") + " sans réponse" : "") +
      (nr && rv ? " et " : "") + (rv ? rv + " marquée" + (rv > 1 ? "s" : "") + " « à revoir »" : "") + "</strong>. " + msg;
    confirmer(msg, "Terminer", function () { finExamen(false); });
  }

  /* =====================================================================
     ÉCRAN : RÉSULTATS
     ===================================================================== */
  function finExamen(tempsEcoule) {
    if (!session || session.fini) return;
    var s = session;
    s.fini = true;
    var ouverte = document.querySelector("dialog[open]");
    if (ouverte) { ouverte.close(); ouverte.remove(); }
    var note = 0, parTheme = {};
    s.items.forEach(function (it) {
      var ok = estJuste(it.q.correctes, it.coches);
      it.juste = ok; if (ok) note++;
      var t = parTheme[it.q.theme] || (parTheme[it.q.theme] = { ok: 0, n: 0 });
      t.n++; if (ok) t.ok++;
      enregistrerReponse(it.q.id, ok);
    });
    var utilise = Math.min(s.duree, Math.round((Date.now() - s.debut) / 1000));
    var res = { date: new Date().toISOString(), note: note, total: s.items.length,
      admis: note >= EXAMEN.seuilAdmis, duree: utilise, parTheme: parTheme };
    STOCK.examens.push(res); sauver();
    afficherResultats(res, tempsEcoule);
  }

  function afficherResultats(res, tempsEcoule) {
    var s = session;
    var erreurs = s.items.filter(function (it) { return !it.juste; });
    var h = '<main class="page"><h1>Résultat de l\'examen blanc</h1>' +
      (tempsEcoule ? '<p class="sous-titre">⏱ Temps écoulé : l\'examen a été terminé automatiquement.</p>' : '<p class="sous-titre">' + dateFr(res.date) + '</p>') +
      '<div class="verdict ' + (res.admis ? "admis" : "ajourne") + '" role="status">' +
        '<div class="note">' + res.note + ' / ' + res.total + '</div>' +
        '<div class="mention">' + (res.admis ? "ADMIS" : "AJOURNÉ") + '</div>' +
        '<div>Seuil : ' + EXAMEN.seuilAdmis + '/' + res.total + ' · temps utilisé : ' + formatDuree(res.duree) + ' sur ' + EXAMEN.dureeMinutes + ' min</div>' +
      '</div>' +
      '<div class="actions no-print" style="margin-bottom:1rem">' +
        (erreurs.length ? '<button class="btn btn-principal" data-action="erreurs">Refaire uniquement mes erreurs (' + erreurs.length + ')</button>' : "") +
        '<button class="btn" data-action="nouveau">Nouvel examen blanc</button>' +
        '<button class="btn" data-action="accueil">Accueil</button></div>' +
      '<section class="carte" style="margin-bottom:1rem"><h2>Score par thème</h2><table class="tableau"><thead><tr><th>Thème</th><th class="num">Score</th><th>Réussite</th></tr></thead><tbody>';
    THEMES.forEach(function (t) {
      var x = res.parTheme[t]; if (!x) return;
      h += '<tr><td>' + esc(t) + '</td><td class="num">' + x.ok + ' / ' + x.n + '</td><td>' + jauge(pct(x.ok, x.n)) + '</td></tr>';
    });
    h += '</tbody></table></section><h2>Correction détaillée</h2>';
    s.items.forEach(function (it, k) {
      h += '<section class="carte correction-item"><div class="entete-q"><span class="pastille">Q' + (k + 1) + ' · ' + esc(it.q.theme) + ' · ' + esc(it.q.sousTheme) + '</span>' +
        '<span class="badge ' + (it.juste ? "admis" : "ajourne") + '">' + (it.juste ? "✓ 1 pt" : (it.coches.length ? "✗ 0 pt" : "— sans réponse")) + '</span></div>' +
        '<p class="enonce">' + esc(it.q.question) + '</p>' + htmlReponses(it, true, false) + htmlExplication(it.q) + '</section>';
    });
    h += '</main>';
    changerEcran(h);
    lierActions({
      erreurs: function () {
        lancerQuiz({ mode: "entrainement", titre: "Mes erreurs de l'examen", melanger: false,
          questions: erreurs.map(function (it) { return it.q; }) });
      },
      nouveau: configExamen, accueil: accueil
    });
  }

  function bilanEntrainement() {
    var s = session, sc = scoreEntr(), parTheme = {};
    s.items.forEach(function (it) {
      if (!it.valide) return;
      var t = parTheme[it.q.theme] || (parTheme[it.q.theme] = { ok: 0, n: 0 });
      t.n++; if (estJuste(it.q.correctes, it.coches)) t.ok++;
    });
    var erreurs = s.items.filter(function (it) { return it.valide && !estJuste(it.q.correctes, it.coches); });
    var p = pct(sc.ok, sc.n);
    var h = '<main class="page"><h1>' + esc(s.titre) + ' — terminé</h1>' +
      '<div class="verdict ' + (p >= 40 ? "admis" : "ajourne") + '"><div class="note">' + sc.ok + ' / ' + sc.n + '</div>' +
      '<div>' + p + ' % de bonnes réponses' + (sc.n < s.items.length ? " (" + (s.items.length - sc.n) + " question(s) non validée(s))" : "") + '</div></div>' +
      '<section class="carte"><table class="tableau"><thead><tr><th>Thème</th><th class="num">Score</th><th>Réussite</th></tr></thead><tbody>';
    THEMES.forEach(function (t) {
      var x = parTheme[t]; if (!x) return;
      h += '<tr><td>' + esc(t) + '</td><td class="num">' + x.ok + ' / ' + x.n + '</td><td>' + jauge(pct(x.ok, x.n)) + '</td></tr>';
    });
    h += '</tbody></table></section><div class="actions">' +
      (erreurs.length ? '<button class="btn btn-principal" data-action="erreurs">Refaire mes erreurs (' + erreurs.length + ')</button>' : "") +
      '<button class="btn" data-action="config">Autre entraînement</button><button class="btn" data-action="accueil">Accueil</button></div></main>';
    changerEcran(h);
    lierActions({
      erreurs: function () { lancerQuiz({ mode: "entrainement", titre: "Mes erreurs", melanger: false, questions: erreurs.map(function (it) { return it.q; }) }); },
      config: configEntrainement, accueil: accueil
    });
  }

  /* =====================================================================
     ÉCRAN : AVANT L'EXAMEN BLANC
     ===================================================================== */
  function configExamen() {
    var rep = EXAMEN.repartition;
    var h = '<main class="page"><h1>Examen blanc</h1><p class="sous-titre">Conditions de l\'épreuve écrite du SSIAP 1.</p>' +
      '<div class="grille grille-2"><section class="carte"><h2>Règles</h2><ul>' +
      '<li><strong>' + EXAMEN.nbQuestions + ' questions</strong> tirées au hasard dans <strong>tous les thèmes</strong></li>' +
      '<li><strong>' + EXAMEN.dureeMinutes + ' minutes</strong> — l\'examen se termine automatiquement à 0</li>' +
      '<li>Une ou plusieurs bonnes réponses par question (le nombre n\'est pas indiqué)</li>' +
      '<li>Notation <strong>tout ou rien</strong> : 1 point si toutes les bonnes cases sont cochées et aucune mauvaise</li>' +
      '<li>Aucune correction pendant l\'épreuve ; vous pouvez revenir sur chaque question</li>' +
      '<li><strong>Admis à partir de ' + EXAMEN.seuilAdmis + '/' + EXAMEN.nbQuestions + '</strong></li></ul>' +
      '<div class="options"><label><input type="checkbox" id="opt-mel"' + (EXAMEN.melangerReponses ? " checked" : "") + '> Mélanger l\'ordre des réponses</label></div>' +
      '<div class="actions"><button class="btn btn-principal" data-action="go">Commencer l\'examen →</button>' +
      '<button class="btn" data-action="imprimer">🖨 Imprimer un sujet + corrigé</button></div></section>' +
      '<section class="carte"><h2>Répartition des questions</h2><table class="tableau"><tbody>';
    Object.keys(rep).forEach(function (t) { h += '<tr><td>' + esc(t) + '</td><td class="num">' + rep[t] + '</td></tr>'; });
    h += '</tbody></table></section></div></main>';
    changerEcran(h);
    lierActions({
      go: function () {
        EXAMEN.melangerReponses = app.querySelector("#opt-mel").checked;
        lancerQuiz({ mode: "examen", titre: "Examen blanc", melanger: EXAMEN.melangerReponses,
          questions: tirageExamen(QUESTIONS, rep, EXAMEN.nbQuestions) });
      },
      imprimer: function () { imprimerSujet(app.querySelector("#opt-mel").checked); }
    });
  }

  /** Imprime un examen blanc : sujet (cases vides), puis corrigé sur une nouvelle page. */
  function imprimerSujet(doitMelanger) {
    var qs = tirageExamen(QUESTIONS, EXAMEN.repartition, EXAMEN.nbQuestions);
    var ordres = qs.map(function (q) { return ordreReponses(q, doitMelanger); });
    var lettres = "ABCDEFGHIJ";
    var h = '<h1>QCM SSIAP 1 — Examen blanc</h1><div class="cartouche"><div>Nom : ……………………………</div><div>Prénom : ……………………………</div>' +
      '<div>Date : ……………………</div><div>Note : ……… / ' + qs.length + '</div></div>' +
      '<p>Durée : ' + EXAMEN.dureeMinutes + ' minutes. Cochez la ou les bonnes réponses. Notation tout ou rien. Admis à partir de ' + EXAMEN.seuilAdmis + '/' + qs.length + '.</p>';
    qs.forEach(function (q, k) {
      h += '<div class="q"><p>' + (k + 1) + '. ' + esc(q.question) + '</p><ol>';
      ordres[k].forEach(function (i, pos) { h += '<li>' + lettres[pos] + '. ' + esc(q.reponses[i]) + '</li>'; });
      h += '</ol></div>';
    });
    h += '<div class="saut"></div><h1>Corrigé</h1><div class="corrige">';
    qs.forEach(function (q, k) {
      var b = ordres[k].map(function (i, pos) { return q.correctes.indexOf(i) >= 0 ? lettres[pos] + ". " + esc(q.reponses[i]) : null; }).filter(Boolean);
      h += '<div class="q"><p>' + (k + 1) + '. ' + esc(q.question) + ' <span style="font-weight:400">(' + esc(q.theme) + ')</span></p><div class="bonne">→ ' + b.join(" · ") + '</div></div>';
    });
    h += '</div>';
    var zone = document.getElementById("impression");
    zone.innerHTML = h;
    document.body.classList.add("imprime");
    var fin = function () { document.body.classList.remove("imprime"); zone.innerHTML = ""; window.removeEventListener("afterprint", fin); };
    window.addEventListener("afterprint", fin);
    window.print();
  }

  /* =====================================================================
     ÉCRAN : FICHES DE RÉVISION
     ===================================================================== */
  function normaliser(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function surligner(texte, terme) {
    var t = esc(texte);
    if (!terme) return t;
    // Recherche insensible aux accents : on repère les positions sur la version normalisée
    var n = normaliser(texte), m = normaliser(terme), res = "", dep = 0, p;
    if (n.length !== texte.length) return t;
    while ((p = n.indexOf(m, dep)) >= 0) {
      res += esc(texte.slice(dep, p)) + "<mark>" + esc(texte.slice(p, p + m.length)) + "</mark>";
      dep = p + m.length;
    }
    return res + esc(texte.slice(dep));
  }
  // Deux façons de réviser :
  //  - "avec" : bonnes réponses affichées, seule l'explication est cachée (bouton « Voir l'explication »)
  //  - "sans" : réponses ET explication cachées (bouton « Voir la réponse »), pour projeter sans spoiler
  var fichesVues = {}, fichesMode = "avec";
  function ouvrirFiches() { fichesVues = {}; fichesMode = "avec"; fiches(null, ""); }
  function libelleVoir(vue) {
    if (fichesMode === "avec") return vue ? "Masquer l'explication" : "💡 Voir l'explication";
    return vue ? "Masquer la réponse" : "👁 Voir la réponse";
  }

  function fiches(theme, recherche) {
    var terme = recherche.trim();
    var nt = normaliser(terme);
    var liste = QUESTIONS.filter(function (q) {
      if (theme && q.theme !== theme) return false;
      if (!nt) return true;
      return normaliser(q.question + " " + q.reponses.join(" ") + " " + q.sousTheme).indexOf(nt) >= 0;
    });
    var h = '<main class="page"><h1>Révision / fiches</h1><p class="sous-titre">Révisez avec les réponses affichées, ou sans pour vous tester (idéal en projection).</p>' +
      htmlOnglets(theme, false) + '<div class="sous-onglets">' +
      '<label class="sr-only" for="recherche">Rechercher</label>' +
      '<input class="champ" id="recherche" type="search" placeholder="🔍 Rechercher un mot (ex. : désenfumage, BAES, extincteur…)" value="' + esc(recherche) + '">' +
      '<div class="barre-fiches"><p class="aide" aria-live="polite">' + liste.length + ' question' + (liste.length > 1 ? "s" : "") + '</p>' +
      '<div class="choix-mode" role="group" aria-label="Mode de révision">' +
        '<button class="btn" data-mode="avec" aria-pressed="' + (fichesMode === "avec") + '">✓ Avec les réponses</button>' +
        '<button class="btn" data-mode="sans" aria-pressed="' + (fichesMode === "sans") + '">Sans les réponses</button>' +
      '</div></div></div>' +
      '<div id="liste-fiches" style="margin-top:1rem">';
    if (!liste.length) h += '<p class="vide">Aucune question ne correspond.</p>';
    liste.forEach(function (q) {
      // Grand numéro de question (numérotation de l'Excel, propre à chaque thème)
      var vue = !!fichesVues[q.id];
      h += '<article class="carte fiche mode-' + fichesMode + (vue ? " revelee" : "") + '" data-fiche="' + esc(q.id) + '"><div class="fiche-tete">' +
        '<span class="num-question" aria-label="Question ' + esc(q.numero) + '">Q' + esc(q.numero) + '</span>' +
        '<span class="pastille">' + esc(q.theme) + ' · ' + esc(q.sousTheme) + '</span></div>' +
        '<p class="enonce">' + surligner(q.question, terme) + '</p><ul>';
      q.reponses.forEach(function (r, i) {
        var bonne = q.correctes.indexOf(i) >= 0;
        h += '<li class="' + (bonne ? "bonne" : "") + '"><span class="touche" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="texte">' + surligner(r, terme) + '</span>' +
          (bonne ? '<span class="etat">✓<span class="mot"> Bonne réponse</span></span>' : "") + '</li>';
      });
      h += '</ul><button class="btn btn-voir" data-voir="' + esc(q.id) + '" aria-expanded="' + vue + '">' +
        libelleVoir(vue) + '</button>' + htmlExplication(q) + '</article>';
    });
    h += '</div></main>';
    changerEcran(h);
    var champ = app.querySelector("#recherche");
    if (recherche) { champ.focus(); champ.setSelectionRange(champ.value.length, champ.value.length); }
    var tempo = null;
    champ.oninput = function () {
      clearTimeout(tempo);
      tempo = setTimeout(function () { fiches(theme, champ.value); }, 200);
    };
    // « Voir la réponse » : bascule une seule fiche, sans tout redessiner
    app.querySelectorAll("[data-voir]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-voir");
        var vue = !app.querySelector('[data-fiche="' + id + '"]').classList.contains("revelee");
        fichesVues[id] = vue;
        b.closest(".fiche").classList.toggle("revelee", vue);
        b.setAttribute("aria-expanded", vue);
        b.textContent = libelleVoir(vue);
      };
    });
    app.querySelectorAll("[data-mode]").forEach(function (b) {
      b.onclick = function () {
        if (fichesMode === b.getAttribute("data-mode")) return;
        fichesMode = b.getAttribute("data-mode"); fichesVues = {};
        var y = window.scrollY;
        fiches(theme, champ.value);
        window.scrollTo(0, y);
        app.querySelector('[data-mode="' + fichesMode + '"]').focus({ preventScroll: true });
      };
    });
    app.querySelectorAll("[data-onglet]").forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute("data-onglet");
        fiches(t === "*" ? null : t, champ.value);
        var o = app.querySelector('[data-onglet="' + t + '"]'); if (o) o.focus();
      };
    });
  }

  /* =====================================================================
     ÉCRAN : STATISTIQUES & POINTS FAIBLES
     ===================================================================== */
  /** Questions ratées au moins une fois, de la plus ratée à la moins ratée (20 max). */
  function pointsFaibles() {
    return QUESTIONS.filter(function (q) {
      var s = STOCK.questions[q.id]; return s && s.n > s.ok;
    }).sort(function (a, b) {
      var sa = STOCK.questions[a.id], sb = STOCK.questions[b.id];
      return ((sb.n - sb.ok) / sb.n - (sa.n - sa.ok) / sa.n) || (sb.n - sb.ok) - (sa.n - sa.ok);
    }).slice(0, 20);
  }
  function lancerPointsFaibles() {
    var l = pointsFaibles();
    if (!l.length) { stats(); return; }
    lancerQuiz({ mode: "entrainement", titre: "Mes points faibles", melanger: true, questions: l });
  }

  function stats() {
    var ex = STOCK.examens;
    var h = '<main class="page"><h1>Statistiques &amp; historique</h1><p class="sous-titre">Données enregistrées uniquement sur cet appareil.</p>' +
      '<div class="grille grille-2"><section class="carte"><h2>Réussite par thème</h2><table class="tableau"><thead><tr><th>Thème</th><th class="num">Vues</th><th class="num">Réussite</th><th></th></tr></thead><tbody>';
    THEMES.forEach(function (t) {
      var n = 0, ok = 0, vues = 0, total = 0;
      QUESTIONS.forEach(function (q) {
        if (q.theme !== t) return;
        total++;
        var s = STOCK.questions[q.id]; if (s) { vues++; n += s.n; ok += s.ok; }
      });
      h += '<tr><td>' + esc(t) + '</td><td class="num">' + vues + '/' + total + '</td><td class="num">' + (n ? pct(ok, n) + " %" : "—") + '</td><td>' + jauge(n ? pct(ok, n) : 0) + '</td></tr>';
    });
    h += '</tbody></table></section><section class="carte"><h2>Examens blancs</h2>';
    if (!ex.length) h += '<p class="vide">Aucun examen blanc passé pour l\'instant.</p>';
    else {
      var admis = ex.filter(function (e) { return e.admis; }).length;
      var moy = ex.reduce(function (a, e) { return a + e.note; }, 0) / ex.length;
      h += '<p>' + ex.length + ' examen' + (ex.length > 1 ? "s" : "") + ' · moyenne <strong>' + moy.toFixed(1).replace(".", ",") + '/' + EXAMEN.nbQuestions + '</strong> · ' + admis + ' admis</p>' +
        '<table class="tableau"><thead><tr><th>Date</th><th class="num">Note</th><th class="num">Temps</th><th>Résultat</th></tr></thead><tbody>';
      ex.slice().reverse().forEach(function (e) {
        h += '<tr><td>' + dateFr(e.date) + '</td><td class="num">' + e.note + '/' + e.total + '</td><td class="num">' + formatDuree(e.duree) + '</td>' +
          '<td><span class="badge ' + (e.admis ? "admis" : "ajourne") + '">' + (e.admis ? "Admis" : "Ajourné") + '</span></td></tr>';
      });
      h += '</tbody></table>';
    }
    h += '</section></div>';

    var pf = pointsFaibles();
    h += '<section class="carte" style="margin-top:1rem"><h2>Questions les plus ratées</h2>';
    if (!pf.length) h += '<p class="vide">Rien à signaler : entraînez-vous pour voir apparaître vos points faibles.</p>';
    else {
      h += '<table class="tableau"><tbody>';
      pf.slice(0, 10).forEach(function (q) {
        var s = STOCK.questions[q.id];
        h += '<tr><td>' + esc(q.question) + '<br><small style="color:var(--texte-2)">' + esc(q.theme) + '</small></td><td class="num">' + (s.n - s.ok) + ' erreur' + (s.n - s.ok > 1 ? "s" : "") + ' / ' + s.n + '</td></tr>';
      });
      h += '</tbody></table><div class="actions"><button class="btn btn-principal" data-action="faibles">S\'entraîner sur mes points faibles (' + pf.length + ')</button></div>';
    }
    h += '</section><div class="actions"><button class="btn" data-action="accueil">← Accueil</button>' +
      '<button class="btn" data-action="reset" style="margin-left:auto">Réinitialiser les statistiques</button></div></main>';
    changerEcran(h);
    lierActions({
      faibles: lancerPointsFaibles, accueil: accueil,
      reset: function () {
        confirmer("Effacer tout l'historique et les statistiques de cet appareil ?", "Effacer", function () {
          STOCK.examens = []; STOCK.questions = {}; sauver(); stats();
        });
      }
    });
  }

  /* =====================================================================
     DÉMARRAGE
     ===================================================================== */
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target.tagName;
    if (tag === "INPUT" && e.target.type !== "checkbox" && e.target.type !== "radio") return;
    if (ecranCourant && ecranCourant.clavier) ecranCourant.clavier(e);
  });
  construireEntete();
  var imp = document.createElement("div"); imp.id = "impression"; document.body.appendChild(imp);
  appliquerPrefs();
  accueil();
})();
