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
  secondesParQuestion: 60,   // chrono sur chaque question (à 0 : question suivante, sans retour en arrière)
                             // mettre 0 pour revenir à un chrono global de « dureeMinutes »
  dureeMinutes: 40,          // utilisé uniquement si secondesParQuestion = 0
  noteSur: 20,               // la note est toujours ramenée sur 20, même avec 30 questions
  seuilAdmis: 12,            // note minimale sur 20 pour être « admis »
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

/** Convertit un nombre de bonnes réponses en note sur 20 (arrondie au dixième). Ex. : 18/30 -> 12. */
function noteSur20(bonnes, total) {
  return total ? Math.round(bonnes * EXAMEN.noteSur / total * 10) / 10 : 0;
}
/** Nombre minimal de bonnes réponses pour atteindre le seuil d'admission. */
function bonnesPourAdmis(total) {
  for (var b = 0; b <= total; b++) if (noteSur20(b, total) >= EXAMEN.seuilAdmis) return b;
  return total;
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

/* ---------------------------------------------------------------------
   DÉFIS (sans serveur) : tout le monde obtient les mêmes questions à
   partir d'une même « graine » (la date pour le défi du jour, un code
   aléatoire pour un duel). Le lien de duel transporte graine + score.
   --------------------------------------------------------------------- */
var DEFI = {
  nbQuestions: 20,
  repartition: {
    "Feu": 2, "ERP": 4, "Classement ERP": 1, "Classement IGH": 1, "IGH": 2,
    "I T": 2, "Les MS": 3, "Le SSI": 2, "Rôles et missions des agents": 3
  }
};
// Adresse du site, utilisée dans les liens partagés quand l'appli est ouverte en fichier local
var URL_SITE = "https://ast2010.github.io/qcm-ssiap1/";

/** Hachage FNV-1a d'une chaîne (graine -> nombre). */
function hashChaine(s) {
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Générateur pseudo-aléatoire reproductible (mulberry32) : même graine = même suite. */
function aleaGraine(graine) {
  var a = hashChaine(String(graine));
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Tirage d'un défi : mêmes questions dans le même ordre pour une même graine.
 *  Les réponses restent dans l'ordre de l'Excel (Réponse 1, 2, 3…). */
function tirageDefi(questions, graine) {
  var qs = tirageExamen(questions, DEFI.repartition, DEFI.nbQuestions, aleaGraine(graine));
  return { questions: qs, ordres: qs.map(function (q) { return ordreReponses(q, false); }) };
}
/** Date locale au format AAAA-MM-JJ. */
function dateJour(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}
function jourPrecedent(j) {
  var p = j.split("-"), t = Date.UTC(+p[0], +p[1] - 1, +p[2]) - 86400000, d = new Date(t);
  return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
}
/** Série en cours : jours consécutifs de défi du jour (aujourd'hui pas encore joué ne casse pas la série). */
function serieActuelle(jours, aujourdhui) {
  var j = jours[aujourdhui] ? aujourdhui : jourPrecedent(aujourdhui), n = 0;
  while (jours[j]) { n++; j = jourPrecedent(j); }
  return n;
}
function meilleureSerie(jours) {
  var max = 0;
  Object.keys(jours).forEach(function (j) {
    if (jours[jourPrecedent(j)]) return;           // pas le début d'une série
    var n = 0, k = j;
    while (jours[k]) { n++; var p = k.split("-"), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) + 86400000);
      k = d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2); }
    if (n > max) max = n;
  });
  return max;
}
/** Lien de duel : JSON compact encodé en base64 « URL-safe » (accents compris). */
function encoderDuel(d) {
  var json = JSON.stringify({ g: d.graine, n: d.nom, s: d.score, t: d.temps, q: d.total });
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decoderDuel(code) {
  try {
    var b = code.replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    var o = JSON.parse(decodeURIComponent(escape(atob(b))));
    if (typeof o.g !== "string" || !o.g || o.g.length > 40) return null;
    return { graine: o.g, nom: String(o.n || "Un ami").slice(0, 20), score: Math.max(0, Math.min(+o.s || 0, 99)),
      temps: Math.max(0, +o.t || 0), total: +o.q || DEFI.nbQuestions };
  } catch (e) { return null; }
}
/** Comparaison de deux résultats : score d'abord, puis temps. 1 = A gagne, -1 = B gagne, 0 = égalité. */
function comparerResultats(a, b) {
  if (a.score !== b.score) return a.score > b.score ? 1 : -1;
  if (a.temps !== b.temps) return a.temps < b.temps ? 1 : -1;
  return 0;
}

function formatDuree(sec) {
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
}

/* Export pour les tests (Node) */
if (typeof module !== "undefined") {
  module.exports = { melanger: melanger, tirageExamen: tirageExamen, estJuste: estJuste,
    tempsRestant: tempsRestant, estAucune: estAucune, ordreReponses: ordreReponses, EXAMEN: EXAMEN,
    noteSur20: noteSur20, bonnesPourAdmis: bonnesPourAdmis,
    DEFI: DEFI, aleaGraine: aleaGraine, tirageDefi: tirageDefi, serieActuelle: serieActuelle,
    meilleureSerie: meilleureSerie, encoderDuel: encoderDuel, decoderDuel: decoderDuel,
    comparerResultats: comparerResultats, jourPrecedent: jourPrecedent };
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
    var defaut = { examens: [], questions: {}, prefs: {}, defis: { pseudo: "", jours: {}, duels: [], badges: {} } };
    try {
      var s = JSON.parse(localStorage.getItem(CLE));
      if (s && typeof s === "object") {
        s.examens = s.examens || []; s.questions = s.questions || {}; s.prefs = s.prefs || {};
        s.defis = s.defis || {}; s.defis.pseudo = s.defis.pseudo || ""; s.defis.jours = s.defis.jours || {};
        s.defis.duels = s.defis.duels || []; s.defis.badges = s.defis.badges || {};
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
  /** Note sur 20 d'un examen enregistré (les anciens résultats sont recalculés). */
  function note20(e) { return e.note20 != null ? e.note20 : noteSur20(e.note, e.total); }
  function estAdmis(e) { return note20(e) >= EXAMEN.seuilAdmis; }
  function fmtNote(n) { return String(n).replace(".", ","); }
  function libelleDuree() {
    return EXAMEN.secondesParQuestion ? "1 min par question" : EXAMEN.dureeMinutes + " min";
  }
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
        confirmer("L'épreuve en cours sera abandonnée et ne sera pas notée.", "Abandonner", accueil);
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
      (dernier ? '<span>Dernier examen blanc : <strong>' + fmtNote(note20(dernier)) + '/20</strong> — ' + (estAdmis(dernier) ? "admis" : "ajourné") + '</span>' : "") +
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
          "<strong>" + EXAMEN.nbQuestions + " questions · " + libelleDuree() + "</strong> · admis à partir de <strong>" + EXAMEN.seuilAdmis + "/20</strong>") +
      '</div>' +
      '<div class="grille grille-3" style="margin-top:1rem">' +
        '<button class="carte mode defi-accueil" data-action="defis"><h3>🏆 Défis &amp; duels</h3><p>' +
          (STOCK.defis.jours[dateJour()] ? "Défi du jour fait : <strong>" + STOCK.defis.jours[dateJour()].score + "/" + DEFI.nbQuestions + "</strong>. Défie un ami !"
            : "Le défi du jour t'attend : les mêmes " + DEFI.nbQuestions + " questions pour tous.") +
          (serieActuelle(STOCK.defis.jours, dateJour()) ? ' · 🔥 ' + serieActuelle(STOCK.defis.jours, dateJour()) + ' j' : "") + '</p></button>' +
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
      examen: configExamen, faibles: lancerPointsFaibles, stats: stats, defis: function () { defis(); } });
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
  var configEntr = { themes: [], sous: {}, aleatoire: false };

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
      '<label><input type="radio" name="ordre" value="1"' + (c.aleatoire ? " checked" : "") + '> Ordre aléatoire</label>' + '</div>' +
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
        lancerQuiz({ mode: "entrainement", titre: "Entraînement · " + titre, questions: qs });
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
      items: opts.questions.map(function (q, k) {
        return { q: q, ordre: opts.ordres ? opts.ordres[k] : ordreReponses(q, false) /* ordre de l'Excel */, coches: [], valide: false, revoir: false };
      })
    };
    if (opts.mode === "examen") {
      session.debut = Date.now();
      session.parQuestion = EXAMEN.secondesParQuestion;          // 0 = chrono global
      session.debutQ = Date.now();
      session.duree = session.parQuestion ? session.parQuestion * session.items.length : EXAMEN.dureeMinutes * 60;
    }
    if (opts.mode === "defi") { session.debut = Date.now(); session.defi = opts.defi; }
    afficherQuestion();
  }

  /** Examen blanc et défis : pas de correction pendant l'épreuve. */
  function estEpreuve() { return session.mode === "examen" || session.mode === "defi"; }
  /** Examen avec une minute par question : on avance seulement, sans retour possible. */
  function sensUnique() { return session.mode === "examen" && session.parQuestion > 0; }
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
    var s = session, it = s.items[s.index], examen = estEpreuve(), defi = s.mode === "defi";
    var corrige = !examen && it.valide;
    var n = s.items.length;
    var compteur = "Question " + (s.index + 1) + " / " + n + " · ";
    if (examen) compteur += nbRepondues() + " répondue" + (nbRepondues() > 1 ? "s" : "");
    else { var sc = scoreEntr(); compteur += "score " + sc.ok + " / " + sc.n; }

    var h = '<main class="page"><div class="barre-quiz"><span class="titre">' + esc(s.titre) + '</span>' +
      '<span class="compteur" aria-live="polite">' + compteur + '</span>' +
      (examen ? '<span class="chrono" id="chrono" role="timer" aria-label="' + (defi ? "Temps écoulé" : sensUnique() ? "Temps restant pour cette question" : "Temps restant") + '">' +
        formatDuree(defi ? Math.floor((Date.now() - s.debut) / 1000) : sensUnique() ? tempsRestant(s.debutQ, s.parQuestion, Date.now()) : tempsRestant(s.debut, s.duree, Date.now())) + '</span>' : "") +
      '</div><div class="progression" aria-hidden="true"><span style="width:' + pct(s.index + 1, n) + '%"></span></div>' +
      (sensUnique() ? '<div class="temps-q" aria-hidden="true"><span id="barre-q" style="width:' + pct(tempsRestant(s.debutQ, s.parQuestion, Date.now()), s.parQuestion) + '%"></span></div>' : "") +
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

    h += '<div class="actions">';
    if (!sensUnique()) h += '<button class="btn" data-action="prec"' + (s.index ? "" : " disabled") + '>← Précédente</button>';
    if (examen && !sensUnique()) h += '<button class="btn" data-action="revoir" aria-pressed="' + it.revoir + '">' + (it.revoir ? "★ À revoir" : "☆ À revoir") + '</button>';
    h += '<div class="droite">';
    if (!examen && !it.valide) h += '<button class="btn btn-principal" data-action="valider"' + (it.coches.length ? "" : " disabled") + '>Valider</button>';
    else if (s.index < n - 1) h += '<button class="btn btn-principal" data-action="suiv">Suivante →</button>';
    else if (examen) h += '<button class="btn btn-principal" data-action="terminer">' + (defi ? "Terminer le défi" : "Terminer l\'examen") + '</button>';
    else h += '<button class="btn btn-principal" data-action="bilan">Voir mon score →</button>';
    h += '</div></div><p class="raccourcis">Clavier : <kbd>1</kbd>–<kbd>' + it.ordre.length + '</kbd> cocher · ' +
      (sensUnique() ? "<kbd>Entrée</kbd> question suivante (pas de retour en arrière)"
        : (examen ? "<kbd>Entrée</kbd> suivante · <kbd>R</kbd> à revoir" : "<kbd>Entrée</kbd> valider / suivante") + ' · <kbd>←</kbd> <kbd>→</kbd> naviguer') +
      '</p>' + (sensUnique() ? '<p class="consigne-temps">⏱ ' + s.parQuestion + ' secondes par question : à 0, on passe automatiquement à la suivante.</p>' : "") + '</section>';

    if (examen) {
      h += '<aside class="carte"><h3>Questions</h3><div class="grille-q">';
      s.items.forEach(function (x, k) {
        var cls = (x.coches.length ? "repondue " : "") + (x.revoir ? "revoir " : "") + (k === s.index ? "courante" : "");
        var etat = (x.coches.length ? "répondue" : "non répondue") + (x.revoir ? ", à revoir" : "");
        h += '<button class="' + cls + '" data-aller="' + k + '" aria-label="Question ' + (k + 1) + ', ' + etat + '"' +
          (sensUnique() ? " disabled" : "") + '>' + (k + 1) + '</button>';
      });
      h += '</div><div class="legende"><span class="l-rep">Répondue</span><span>Non répondue</span>' +
        (sensUnique() ? "" : '<span class="l-revoir">Marquée « à revoir »</span>') + '</div>' +
        '<button class="btn btn-sombre" data-action="terminer" style="width:100%;margin-top:1rem">' + (defi ? "Terminer le défi" : "Terminer l\'examen") + '</button></aside></div>';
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
    if (estEpreuve()) {
      var g = app.querySelector('[data-aller="' + session.index + '"]');
      if (g) g.classList.toggle("repondue", it.coches.length > 0);
      var c = app.querySelector(".compteur");
      var nr = nbRepondues();
      if (c) c.textContent = "Question " + (session.index + 1) + " / " + session.items.length + " · " + nr + " répondue" + (nr > 1 ? "s" : "");
    }
  }
  function allerA(k) {
    if (k < 0 || k >= session.items.length) return;
    if (sensUnique()) {
      if (k <= session.index) return;          // pas de retour en arrière
      session.debutQ = Date.now();             // le chrono repart à 1 minute
    }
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
    if (sensUnique()) return;
    var it = session.items[session.index];
    it.revoir = !it.revoir; afficherQuestion();
  }

  function clavierQuiz(e) {
    var it = session.items[session.index], examen = estEpreuve();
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
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (sensUnique() && session.index === session.items.length - 1) demanderFin(); else allerA(session.index + 1);
    }
    else if (e.key === "ArrowLeft") { e.preventDefault(); allerA(session.index - 1); }
    else if ((e.key === "r" || e.key === "R") && examen) { e.preventDefault(); basculerRevoir(); }
  }

  /* ---------------- Chronomètre de l'examen ---------------- */
  function demarrerChrono() {
    var el = document.getElementById("chrono");
    function tic() {
      if (session.mode === "defi") {          // défi : le chrono compte le temps passé, sans limite
        if (el) el.textContent = formatDuree(Math.floor((Date.now() - session.debut) / 1000));
        return;
      }
      if (sensUnique()) {                     // examen : une minute par question
        var rq = tempsRestant(session.debutQ, session.parQuestion, Date.now());
        if (el) { el.textContent = formatDuree(rq); el.classList.toggle("alerte", rq <= 10); }
        var bq = document.getElementById("barre-q");
        if (bq) { bq.style.width = pct(rq, session.parQuestion) + "%"; bq.parentNode.classList.toggle("alerte", rq <= 10); }
        if (rq <= 0) {
          if (session.index < session.items.length - 1) allerA(session.index + 1);   // redessine + relance le chrono
          else { clearInterval(minuteur); minuteur = null; finExamen(true); }
        }
        return;
      }
      var r = tempsRestant(session.debut, session.duree, Date.now());
      if (el) { el.textContent = formatDuree(r); el.classList.toggle("alerte", r <= 300); }
      if (r <= 0) { clearInterval(minuteur); minuteur = null; finExamen(true); }
    }
    tic();
    if (session && estEpreuve() && !session.fini) minuteur = setInterval(tic, 1000);
  }

  function demanderFin() {
    var nr = session.items.length - nbRepondues();
    var rv = session.items.filter(function (x) { return x.revoir; }).length;
    var msg = session.mode === "defi" ? "Terminer le défi et voir ton score ?" : "Terminer l'examen et voir la note ?";
    if (nr || rv) msg = "<strong>" + (nr ? nr + " question" + (nr > 1 ? "s" : "") + " sans réponse" : "") +
      (nr && rv ? " et " : "") + (rv ? rv + " marquée" + (rv > 1 ? "s" : "") + " « à revoir »" : "") + "</strong>. " + msg;
    confirmer(msg, "Terminer", function () { finExamen(false); });
  }

  /* =====================================================================
     ÉCRAN : RÉSULTATS
     ===================================================================== */
  function finExamen(tempsEcoule) {
    if (!session || session.fini) return;
    if (session.mode === "defi") { finDefi(); return; }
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
    var n20 = noteSur20(note, s.items.length);
    var res = { date: new Date().toISOString(), note: note, total: s.items.length, note20: n20,
      admis: n20 >= EXAMEN.seuilAdmis, duree: utilise, parTheme: parTheme };
    STOCK.examens.push(res); sauver();
    res.nouveauxBadges = verifierBadges();
    afficherResultats(res, tempsEcoule);
  }

  function afficherResultats(res, tempsEcoule) {
    var s = session;
    var erreurs = s.items.filter(function (it) { return !it.juste; });
    var h = '<main class="page"><h1>Résultat de l\'examen blanc</h1>' +
      (tempsEcoule ? '<p class="sous-titre">⏱ Temps écoulé : l\'examen a été terminé automatiquement.</p>' : '<p class="sous-titre">' + dateFr(res.date) + '</p>') +
      '<div class="verdict ' + (res.admis ? "admis" : "ajourne") + '" role="status">' +
        '<div class="note">' + fmtNote(res.note20) + ' / 20</div>' +
        '<div class="mention">' + (res.admis ? "ADMIS" : "AJOURNÉ") + '</div>' +
        '<div><strong>' + res.note + ' bonne' + (res.note > 1 ? "s" : "") + ' réponse' + (res.note > 1 ? "s" : "") + ' sur ' + res.total + '</strong></div>' +
        '<div>Admis à partir de ' + EXAMEN.seuilAdmis + '/20 (soit ' + bonnesPourAdmis(res.total) + ' bonnes réponses) · temps utilisé : ' + formatDuree(res.duree) + '</div>' +
      '</div>' + htmlNouveauxBadges(res.nouveauxBadges) +
      '<div class="actions no-print" style="margin-bottom:1rem">' +
        (erreurs.length ? '<button class="btn btn-principal" data-action="erreurs">Refaire uniquement mes erreurs (' + erreurs.length + ')</button>' : "") +
        '<button class="btn" data-action="nouveau">Nouvel examen blanc</button>' +
        '<button class="btn" data-action="accueil">Accueil</button></div>' +
      '<section class="carte" style="margin-bottom:1rem"><h2>Score par thème</h2><table class="tableau"><thead><tr><th>Thème</th><th class="num">Score</th><th>Réussite</th></tr></thead><tbody>';
    THEMES.forEach(function (t) {
      var x = res.parTheme[t]; if (!x) return;
      h += '<tr><td>' + esc(t) + '</td><td class="num">' + x.ok + ' / ' + x.n + '</td><td>' + jauge(pct(x.ok, x.n)) + '</td></tr>';
    });
    h += '</tbody></table></section>' + htmlCorrection(s.items) + '</main>';
    changerEcran(h);
    lierActions({
      erreurs: function () {
        lancerQuiz({ mode: "entrainement", titre: "Mes erreurs de l'examen",
          questions: erreurs.map(function (it) { return it.q; }) });
      },
      nouveau: configExamen, accueil: accueil
    });
  }

  /** Correction détaillée question par question (examen blanc et défis). */
  function htmlCorrection(items) {
    var h = '<h2>Correction détaillée</h2>';
    items.forEach(function (it, k) {
      h += '<section class="carte correction-item"><div class="entete-q"><span class="pastille">Q' + (k + 1) + ' · ' + esc(it.q.theme) + ' · ' + esc(it.q.sousTheme) + '</span>' +
        '<span class="badge ' + (it.juste ? "admis" : "ajourne") + '">' + (it.juste ? "✓ 1 pt" : (it.coches.length ? "✗ 0 pt" : "— sans réponse")) + '</span></div>' +
        '<p class="enonce">' + esc(it.q.question) + '</p>' + htmlReponses(it, true, false) + htmlExplication(it.q) + '</section>';
    });
    return h;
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
      '<div>soit <strong>' + fmtNote(noteSur20(sc.ok, sc.n)) + '/20</strong> · ' + p + ' % de bonnes réponses' + (sc.n < s.items.length ? " (" + (s.items.length - sc.n) + " question(s) non validée(s))" : "") + '</div></div>' +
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
      erreurs: function () { lancerQuiz({ mode: "entrainement", titre: "Mes erreurs", questions: erreurs.map(function (it) { return it.q; }) }); },
      config: configEntrainement, accueil: accueil
    });
  }

  /* =====================================================================
     DÉFIS : défi du jour, duels par lien, séries, badges (tout en local)
     ===================================================================== */
  var DEF = STOCK.defis;

  /** Liste des badges : id, emoji, nom, condition (lue dans le stockage local). */
  var BADGES = [
    { id: "premier-defi", e: "🎯", nom: "Premier défi", txt: "Terminer un premier défi",
      ok: function () { return Object.keys(DEF.jours).length > 0 || DEF.duels.length > 0; } },
    { id: "sans-faute", e: "💯", nom: "Sans faute", txt: "Faire 20/20 à un défi",
      ok: function () { return DEF.meilleur >= DEFI.nbQuestions; } },
    { id: "eclair", e: "⚡", nom: "Éclair", txt: "Au moins 16/20 en moins de 5 min",
      ok: function () { return !!DEF.eclair; } },
    { id: "serie-3", e: "🔥", nom: "En feu", txt: "Défi du jour 3 jours de suite",
      ok: function () { return meilleureSerie(DEF.jours) >= 3; } },
    { id: "serie-5", e: "🚒", nom: "Inarrêtable", txt: "Défi du jour 5 jours de suite",
      ok: function () { return meilleureSerie(DEF.jours) >= 5; } },
    { id: "duelliste", e: "⚔️", nom: "Duelliste", txt: "Relever un duel",
      ok: function () { return DEF.duels.some(function (d) { return d.adversaire; }); } },
    { id: "vainqueur", e: "🏆", nom: "Vainqueur", txt: "Gagner un duel",
      ok: function () { return DEF.duels.some(function (d) { return d.resultat === 1; }); } },
    { id: "admis", e: "🎓", nom: "Admis !", txt: "Réussir un examen blanc",
      ok: function () { return STOCK.examens.some(estAdmis); } },
    { id: "expert", e: "🧯", nom: "Expert", txt: "Au moins 16/20 à un examen blanc",
      ok: function () { return STOCK.examens.some(function (x) { return note20(x) >= 16; }); } },
    { id: "assidu", e: "📚", nom: "Assidu", txt: "Passer 5 examens blancs",
      ok: function () { return STOCK.examens.length >= 5; } },
    { id: "encyclopedie", e: "🧠", nom: "Encyclopédie", txt: "Répondre au moins une fois aux " + QUESTIONS.length + " questions",
      ok: function () { return QUESTIONS.every(function (q) { return STOCK.questions[q.id]; }); } }
  ];
  /** Débloque les badges dont la condition est remplie ; renvoie les nouveaux. */
  function verifierBadges() {
    var nouveaux = [];
    BADGES.forEach(function (b) {
      if (!DEF.badges[b.id] && b.ok()) { DEF.badges[b.id] = new Date().toISOString(); nouveaux.push(b); }
    });
    if (nouveaux.length) sauver();
    return nouveaux;
  }
  function htmlNouveauxBadges(liste) {
    if (!liste || !liste.length) return "";
    return '<div class="nouveaux-badges" role="status">' + liste.map(function (b) {
      return '<span class="badge-gagne"><span class="emoji" aria-hidden="true">' + b.e + '</span> Nouveau badge : <strong>' + esc(b.nom) + '</strong></span>';
    }).join("") + '</div>';
  }
  function htmlBadges() {
    var h = '<div class="grille-badges">';
    BADGES.forEach(function (b) {
      var a = !!DEF.badges[b.id];
      h += '<div class="badge-carte' + (a ? " obtenu" : "") + '"><span class="emoji" aria-hidden="true">' + (a ? b.e : "🔒") + '</span>' +
        '<strong>' + esc(b.nom) + '</strong><small>' + esc(b.txt) + '</small><span class="sr-only">' + (a ? "obtenu" : "pas encore obtenu") + '</span></div>';
    });
    return h + '</div>';
  }

  /* ---------------- Partage (WhatsApp, SMS…) ---------------- */
  function urlSite() {
    return /^https?:$/.test(location.protocol) ? location.origin + location.pathname : URL_SITE;
  }
  function lienDuel(graine, score, temps, total) {
    return urlSite() + "#duel=" + encoderDuel({ graine: graine, nom: DEF.pseudo || "Un ami", score: score, temps: temps, total: total });
  }
  function copierTexte(t, bouton) {
    function fini() { if (bouton) { var a = bouton.textContent; bouton.textContent = "✓ Copié !"; setTimeout(function () { bouton.textContent = a; }, 2000); } }
    function secours() {
      var z = document.createElement("textarea"); z.value = t; z.setAttribute("readonly", "");
      z.style.position = "fixed"; z.style.opacity = "0"; document.body.appendChild(z); z.select();
      try { document.execCommand("copy"); } catch (e) { /* ignoré */ }
      z.remove(); fini();
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(fini, secours);
    else secours();
  }
  /** Bloc de partage : bouton natif du téléphone, WhatsApp, copier. */
  function htmlPartage(texte, url, titre) {
    var complet = texte + "\n" + url;
    return '<section class="carte partage"><h2>' + titre + '</h2><p class="apercu">' + esc(texte) + '</p>' +
      '<div class="actions">' +
      (navigator.share ? '<button class="btn btn-principal" data-partage="natif">📤 Partager</button>' : "") +
      '<a class="btn btn-whatsapp" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(complet) + '">WhatsApp</a>' +
      '<button class="btn" data-partage="copier">📋 Copier le message</button></div></section>';
  }
  function lierPartage(texte, url) {
    var n = app.querySelector('[data-partage="natif"]');
    if (n) n.onclick = function () { navigator.share({ title: "QCM SSIAP 1", text: texte, url: url }).catch(function () {}); };
    var c = app.querySelector('[data-partage="copier"]');
    if (c) c.onclick = function () { copierTexte(texte + "\n" + url, c); };
  }

  /* ---------------- Écran principal des défis ---------------- */
  function htmlPseudo() {
    return '<label class="pseudo"><span>Ton prénom ou pseudo <small>(affiché à tes adversaires)</small></span>' +
      '<input class="champ" id="pseudo" maxlength="20" autocomplete="nickname" placeholder="Ex. : Sarah" value="' + esc(DEF.pseudo) + '"></label>';
  }
  function lierPseudo() {
    var p = app.querySelector("#pseudo");
    if (p) p.oninput = function () { DEF.pseudo = p.value.trim().slice(0, 20); sauver(); };
  }

  function defis() {
    var auj = dateJour(), fait = DEF.jours[auj];
    var serie = serieActuelle(DEF.jours, auj), meil = meilleureSerie(DEF.jours);
    var gagnes = DEF.duels.filter(function (d) { return d.resultat === 1; }).length;
    var joues = DEF.duels.filter(function (d) { return d.adversaire; }).length;
    var dateTxt = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

    var h = '<main class="page"><h1>Défis</h1><p class="sous-titre">Mesure-toi aux autres stagiaires : mêmes questions, meilleur score… et le plus rapide gagne.</p>' +
      '<section class="carte" style="margin-bottom:1rem">' + htmlPseudo() + '</section>' +
      '<div class="grille grille-2">' +
      '<section class="carte defi-jour"><span class="pastille">📅 ' + esc(dateTxt) + '</span><h2>Défi du jour</h2>' +
      '<p>' + DEFI.nbQuestions + ' questions de tous les thèmes, <strong>les mêmes pour tout le monde aujourd\'hui</strong>. Pas de limite de temps, mais le chrono départage les ex æquo.</p>';
    if (fait) {
      h += '<div class="resultat-jour"><span class="gros">' + fait.score + '/' + fait.total + '</span> en ' + formatDuree(fait.temps) + '<br><small>Ton score officiel du jour (1er essai)</small></div>' +
        '<div class="actions"><button class="btn btn-principal" data-action="partager-jour">📤 Partager mon score</button>' +
        '<button class="btn" data-action="rejouer">Rejouer (non compté)</button></div>';
    } else {
      h += '<div class="actions"><button class="btn btn-principal" data-action="jour">Relever le défi du jour →</button></div>';
    }
    h += '</section>' +
      '<section class="carte"><span class="pastille">⚔️ 1 contre 1</span><h2>Duel</h2>' +
      '<p>Réponds à ' + DEFI.nbQuestions + ' questions tirées au hasard, puis envoie le lien à un ami : il aura <strong>exactement les mêmes questions</strong> et devra battre ton score.</p>' +
      '<div class="actions"><button class="btn btn-principal" data-action="duel">Lancer un duel →</button></div></section>' +
      '</div>' +
      '<section class="carte" style="margin-top:1rem"><h2>Mes records</h2><div class="records">' +
        '<div><span class="gros">🔥 ' + serie + '</span><small>jour' + (serie > 1 ? "s" : "") + ' de suite</small></div>' +
        '<div><span class="gros">' + meil + '</span><small>meilleure série</small></div>' +
        '<div><span class="gros">' + (DEF.meilleur != null ? DEF.meilleur + "/" + DEFI.nbQuestions : "—") + '</span><small>meilleur défi</small></div>' +
        '<div><span class="gros">' + gagnes + ' / ' + joues + '</span><small>duels gagnés</small></div>' +
      '</div></section>' +
      '<section class="carte" style="margin-top:1rem"><h2>Badges <small style="color:var(--texte-2);font-weight:400">' +
        Object.keys(DEF.badges).length + ' / ' + BADGES.length + '</small></h2>' + htmlBadges() + '</section>';

    var hist = DEF.duels.filter(function (d) { return d.adversaire; }).slice(-5).reverse();
    if (hist.length) {
      h += '<section class="carte" style="margin-top:1rem"><h2>Derniers duels</h2><table class="tableau"><tbody>';
      hist.forEach(function (d) {
        h += '<tr><td>contre <strong>' + esc(d.adversaire) + '</strong><br><small style="color:var(--texte-2)">' + dateFr(d.date) + '</small></td>' +
          '<td class="num">' + d.monScore + ' – ' + d.sonScore + '</td><td><span class="badge ' + (d.resultat === 1 ? "admis" : d.resultat === -1 ? "ajourne" : "") + '">' +
          (d.resultat === 1 ? "Gagné" : d.resultat === -1 ? "Perdu" : "Égalité") + '</span></td></tr>';
      });
      h += '</tbody></table></section>';
    }
    h += '</main>';
    changerEcran(h);
    lierPseudo();
    lierActions({
      jour: function () { lancerDefi({ type: "jour", graine: "jour-" + auj, jour: auj }); },
      rejouer: function () { lancerDefi({ type: "jour", graine: "jour-" + auj, jour: auj, rejeu: true }); },
      duel: function () { lancerDefi({ type: "duel", graine: "d" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36) }); },
      "partager-jour": function () { afficherPartageJour(fait); }
    });
  }

  function lancerDefi(info) {
    var t = tirageDefi(QUESTIONS, info.graine);
    var titre = info.type === "jour" ? "Défi du jour" + (info.rejeu ? " (rejeu)" : "")
      : info.adversaire ? "Duel contre " + info.adversaire.nom : "Duel";
    lancerQuiz({ mode: "defi", titre: titre, questions: t.questions, ordres: t.ordres, defi: info });
  }

  /** Fin d'un défi : score, temps, enregistrement, badges, comparaison et partage. */
  function finDefi() {
    var s = session; s.fini = true;
    var ouverte = document.querySelector("dialog[open]");
    if (ouverte) { ouverte.close(); ouverte.remove(); }
    var info = s.defi, score = 0, total = s.items.length;
    var temps = Math.round((Date.now() - s.debut) / 1000);
    s.items.forEach(function (it) {
      it.juste = estJuste(it.q.correctes, it.coches); if (it.juste) score++;
      enregistrerReponse(it.q.id, it.juste);
    });
    var moi = { score: score, temps: temps };
    var officiel = false, resultat = null;
    if (info.type === "jour" && !info.rejeu && !DEF.jours[info.jour]) {
      DEF.jours[info.jour] = { score: score, total: total, temps: temps }; officiel = true;
    }
    if (DEF.meilleur == null || score > DEF.meilleur) DEF.meilleur = score;
    if (score >= 16 && temps < 300) DEF.eclair = true;
    if (info.type === "duel") {
      if (info.adversaire) resultat = comparerResultats(moi, info.adversaire);
      DEF.duels.push({ date: new Date().toISOString(), graine: info.graine, adversaire: info.adversaire ? info.adversaire.nom : "",
        sonScore: info.adversaire ? info.adversaire.score : null, monScore: score, resultat: resultat });
    }
    sauver();
    var nouveaux = verifierBadges();

    var h = '<main class="page"><h1>' + esc(s.titre) + ' — résultat</h1>';
    if (info.adversaire) {
      var a = info.adversaire;
      h += '<div class="duel-face ' + (resultat === 1 ? "gagne" : resultat === -1 ? "perdu" : "egal") + '" role="status">' +
        '<div class="joueur"><small>' + esc(DEF.pseudo || "Toi") + '</small><span class="gros">' + score + '</span><small>' + formatDuree(temps) + '</small></div>' +
        '<div class="vs">' + (resultat === 1 ? "🏆<br>Tu gagnes !" : resultat === -1 ? "😤<br>" + esc(a.nom) + " gagne" : "🤝<br>Égalité parfaite") + '</div>' +
        '<div class="joueur"><small>' + esc(a.nom) + '</small><span class="gros">' + a.score + '</span><small>' + formatDuree(a.temps) + '</small></div></div>';
    } else {
      h += '<div class="verdict ' + (score >= total * 0.4 ? "admis" : "ajourne") + '" role="status"><div class="note">' + score + ' / ' + total + '</div>' +
        '<div>en ' + formatDuree(temps) + (info.type === "jour" ? (officiel ? " · score officiel du jour" : " · rejeu, non compté") : "") + '</div></div>';
    }
    h += htmlNouveauxBadges(nouveaux);

    var texte, url = urlSite(), titrePartage;
    if (info.type === "jour") {
      var j = DEF.jours[info.jour] || { score: score, temps: temps };
      texte = "🔥 Défi SSIAP 1 du " + new Date().toLocaleDateString("fr-FR") + " : " + j.score + "/" + total + " en " + formatDuree(j.temps) + " ! Mêmes questions pour tous aujourd'hui, à toi de jouer 👇";
      url = urlSite() + "#defi"; titrePartage = "Partage ton score";
    } else if (info.adversaire) {
      texte = resultat === 1 ? "🏆 J'ai battu ton score au duel SSIAP 1 : " + score + "/" + total + " contre " + info.adversaire.score + ". Revanche ? Mêmes questions 👇"
        : "⚔️ Duel SSIAP 1 : j'ai fait " + score + "/" + total + " en " + formatDuree(temps) + ". Mêmes questions, fais mieux 👇";
      url = lienDuel(info.graine, score, temps, total); titrePartage = "Renvoyer le défi";
    } else {
      texte = "⚔️ Je te défie au QCM SSIAP 1 ! J'ai fait " + score + "/" + total + " en " + formatDuree(temps) + ". Mêmes questions pour toi : fais mieux 👇";
      url = lienDuel(info.graine, score, temps, total); titrePartage = "Envoie ton défi à un ami";
    }
    if (!DEF.pseudo && info.type !== "jour") h += '<section class="carte" style="margin-bottom:1rem">' + htmlPseudo() + '</section>';
    h += htmlPartage(texte, url, titrePartage);
    // Défier un ami sur les mêmes questions que le défi du jour
    if (info.type === "jour") h += '<div class="actions"><button class="btn" data-action="defier-jour">⚔️ Défier un ami sur ces questions</button></div>';
    h += '<div class="actions"><button class="btn" data-action="defis">← Défis</button><button class="btn" data-action="accueil">Accueil</button></div>' +
      htmlCorrection(s.items) + '</main>';
    changerEcran(h);
    lierPseudo();
    lierPartage(texte, url);
    // Le pseudo saisi après coup doit apparaître dans le lien envoyé
    var champ = app.querySelector("#pseudo");
    if (champ) champ.addEventListener("input", function () {
      var u = lienDuel(info.graine, score, temps, total);
      lierPartage(texte, u);
      var w = app.querySelector(".btn-whatsapp"); if (w) w.href = "https://wa.me/?text=" + encodeURIComponent(texte + "\n" + u);
    });
    lierActions({
      defis: defis, accueil: accueil,
      "defier-jour": function () {
        var u = lienDuel(info.graine, score, temps, total);
        var t2 = "⚔️ Je te défie sur le défi SSIAP 1 du jour ! J'ai fait " + score + "/" + total + " en " + formatDuree(temps) + ". Fais mieux 👇";
        var zone = document.createElement("div"); zone.innerHTML = htmlPartage(t2, u, "Défier un ami");
        app.querySelector('[data-action="defier-jour"]').closest(".actions").replaceWith(zone.firstChild);
        lierPartage(t2, u);
      }
    });
  }

  function afficherPartageJour(fait) {
    var texte = "🔥 Défi SSIAP 1 du " + new Date().toLocaleDateString("fr-FR") + " : " + fait.score + "/" + fait.total + " en " + formatDuree(fait.temps) + " ! Mêmes questions pour tous aujourd'hui, à toi de jouer 👇";
    var url = urlSite() + "#defi";
    var h = '<main class="page"><h1>Partager mon défi du jour</h1>' + htmlPartage(texte, url, "Ton message") +
      '<div class="actions"><button class="btn" data-action="defis">← Défis</button></div></main>';
    changerEcran(h);
    lierPartage(texte, url);
    lierActions({ defis: defis });
  }

  /** Arrivée par un lien de duel : écran d'accueil du défi. */
  function duelRecu(d) {
    var h = '<main class="page"><section class="carte duel-recu">' +
      '<div class="emoji-grand" aria-hidden="true">⚔️</div><h1>' + esc(d.nom) + ' te défie !</h1>' +
      '<p class="score-a-battre">Score à battre : <strong>' + d.score + '/' + d.total + '</strong> en <strong>' + formatDuree(d.temps) + '</strong></p>' +
      '<p>Tu vas répondre aux <strong>mêmes ' + d.total + ' questions</strong>. Pas de correction pendant le défi. En cas d\'égalité, le plus rapide gagne.</p>' +
      htmlPseudo() +
      '<div class="actions" style="justify-content:center"><button class="btn btn-principal" data-action="go">Relever le défi →</button>' +
      '<button class="btn" data-action="accueil">Plus tard</button></div></section></main>';
    changerEcran(h);
    lierPseudo();
    lierActions({
      go: function () { lancerDefi({ type: "duel", graine: d.graine, adversaire: d }); },
      accueil: accueil
    });
  }

  /** Lit l'adresse : #duel=… ouvre un duel, #defi ouvre les défis. */
  function routerAdresse() {
    var h = location.hash;
    if (h.indexOf("#duel=") === 0) {
      var d = decoderDuel(h.slice(6));
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignoré */ }
      if (d) { duelRecu(d); return true; }
    } else if (h === "#defi") {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignoré */ }
      defis(); return true;
    }
    return false;
  }

  /* =====================================================================
     ÉCRAN : AVANT L'EXAMEN BLANC
     ===================================================================== */
  function configExamen() {
    var rep = EXAMEN.repartition;
    var h = '<main class="page"><h1>Examen blanc</h1><p class="sous-titre">Conditions de l\'épreuve écrite du SSIAP 1.</p>' +
      '<div class="grille grille-2"><section class="carte"><h2>Règles</h2><ul>' +
      '<li><strong>' + EXAMEN.nbQuestions + ' questions</strong> tirées au hasard dans <strong>tous les thèmes</strong></li>' +
      (EXAMEN.secondesParQuestion
        ? '<li><strong>1 minute par question</strong> — à 0, on passe automatiquement à la suivante, <strong>sans retour en arrière</strong></li>'
        : '<li><strong>' + EXAMEN.dureeMinutes + ' minutes</strong> — l\'examen se termine automatiquement à 0</li>') +
      '<li>Une ou plusieurs bonnes réponses par question (le nombre n\'est pas indiqué)</li>' +
      '<li>Notation <strong>tout ou rien</strong> : 1 point si toutes les bonnes cases sont cochées et aucune mauvaise</li>' +
      '<li>Aucune correction pendant l\'épreuve' + (EXAMEN.secondesParQuestion ? "" : " ; vous pouvez revenir sur chaque question") + '</li>' +
      '<li>Note <strong>sur 20</strong> : <strong>admis à partir de ' + EXAMEN.seuilAdmis + '/20</strong>, soit ' + bonnesPourAdmis(EXAMEN.nbQuestions) + ' bonnes réponses sur ' + EXAMEN.nbQuestions + '</li></ul>' +
      '<div class="actions"><button class="btn btn-principal" data-action="go">Commencer l\'examen →</button>' +
      '<button class="btn" data-action="imprimer">🖨 Imprimer un sujet + corrigé</button></div></section>' +
      '<section class="carte"><h2>Répartition des questions</h2><table class="tableau"><tbody>';
    Object.keys(rep).forEach(function (t) { h += '<tr><td>' + esc(t) + '</td><td class="num">' + rep[t] + '</td></tr>'; });
    h += '</tbody></table></section></div></main>';
    changerEcran(h);
    lierActions({
      go: function () {
        lancerQuiz({ mode: "examen", titre: "Examen blanc", questions: tirageExamen(QUESTIONS, rep, EXAMEN.nbQuestions) });
      },
      imprimer: function () { imprimerSujet(); }
    });
  }

  /** Imprime un examen blanc : sujet (cases vides), puis corrigé sur une nouvelle page. */
  function imprimerSujet() {
    var qs = tirageExamen(QUESTIONS, EXAMEN.repartition, EXAMEN.nbQuestions);
    var ordres = qs.map(function (q) { return ordreReponses(q, false); });   // ordre de l'Excel
    var lettres = "ABCDEFGHIJ";
    var h = '<h1>QCM SSIAP 1 — Examen blanc</h1><div class="cartouche"><div>Nom : ……………………………</div><div>Prénom : ……………………………</div>' +
      '<div>Date : ……………………</div><div>Bonnes réponses : ……… / ' + qs.length + ' &nbsp; Note : ……… / 20</div></div>' +
      '<p>Durée : ' + (EXAMEN.secondesParQuestion ? Math.round(qs.length * EXAMEN.secondesParQuestion / 60) + ' minutes (1 minute par question)' : EXAMEN.dureeMinutes + ' minutes') +
      '. Cochez la ou les bonnes réponses. Notation tout ou rien. Note sur 20 : admis à partir de ' + EXAMEN.seuilAdmis + '/20 (' + bonnesPourAdmis(qs.length) + ' bonnes réponses sur ' + qs.length + ').</p>';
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
    lancerQuiz({ mode: "entrainement", titre: "Mes points faibles", questions: l });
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
      var admis = ex.filter(estAdmis).length;
      var moy = ex.reduce(function (a, e) { return a + note20(e); }, 0) / ex.length;
      h += '<p>' + ex.length + ' examen' + (ex.length > 1 ? "s" : "") + ' · moyenne <strong>' + moy.toFixed(1).replace(".", ",") + '/20</strong> · ' + admis + ' admis</p>' +
        '<table class="tableau"><thead><tr><th>Date</th><th class="num">Note</th><th class="num">Temps</th><th>Résultat</th></tr></thead><tbody>';
      ex.slice().reverse().forEach(function (e) {
        h += '<tr><td>' + dateFr(e.date) + '</td><td class="num">' + fmtNote(note20(e)) + '/20<br><small style="color:var(--texte-2)">' + e.note + '/' + e.total + ' bonnes</small></td><td class="num">' + formatDuree(e.duree) + '</td>' +
          '<td><span class="badge ' + (estAdmis(e) ? "admis" : "ajourne") + '">' + (estAdmis(e) ? "Admis" : "Ajourné") + '</span></td></tr>';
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
  if (!routerAdresse()) accueil();
  // Un lien de duel ouvert alors que l'appli est déjà affichée
  window.addEventListener("hashchange", function () {
    if (ecranCourant && ecranCourant.examenEnCours) return;
    routerAdresse();
  });
})();
