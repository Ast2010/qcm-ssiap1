// Tests des fonctions pures : node tests/test-unitaires.js
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const A = require(path.join(__dirname, "../src/app.js"));
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/questions.json"), "utf8"));
const Q = D.questions;
let ok = 0;
function test(nom, f) { f(); ok++; console.log("  ✔", nom); }

test("la répartition par défaut fait bien 30 questions", () => {
  assert.strictEqual(Object.values(A.EXAMEN.repartition).reduce((a, b) => a + b, 0), A.EXAMEN.nbQuestions);
  Object.keys(A.EXAMEN.repartition).forEach(t => assert(Q.some(q => q.theme === t), "thème inconnu : " + t));
});

test("tirage : toujours 30 questions, sans doublon, tous les thèmes (2000 tirages)", () => {
  for (let k = 0; k < 2000; k++) {
    const t = A.tirageExamen(Q, A.EXAMEN.repartition, 30);
    assert.strictEqual(t.length, 30);
    assert.strictEqual(new Set(t.map(q => q.id)).size, 30);
    for (const [theme, n] of Object.entries(A.EXAMEN.repartition))
      assert.strictEqual(t.filter(q => q.theme === theme).length, n);
  }
});

test("tirage : complète au hasard si un thème manque de questions", () => {
  const t = A.tirageExamen(Q, { "Classement IGH": 50, "Feu": 2 }, 30);
  assert.strictEqual(t.length, 30);
  assert.strictEqual(new Set(t.map(q => q.id)).size, 30);
  assert.strictEqual(t.filter(q => q.theme === "Classement IGH").length, 10);
});

test("tirage : l'ordre varie d'un examen à l'autre", () => {
  const a = A.tirageExamen(Q, A.EXAMEN.repartition, 30).map(q => q.id).join();
  const b = A.tirageExamen(Q, A.EXAMEN.repartition, 30).map(q => q.id).join();
  assert.notStrictEqual(a, b);
});

test("note sur 20 : 18/30 = 12/20 (admis), 17/30 = 11,3/20", () => {
  assert.strictEqual(A.noteSur20(18, 30), 12);
  assert.strictEqual(A.noteSur20(17, 30), 11.3);
  assert.strictEqual(A.noteSur20(30, 30), 20);
  assert.strictEqual(A.noteSur20(0, 30), 0);
  assert.strictEqual(A.noteSur20(15, 20), 15);
  assert.strictEqual(A.bonnesPourAdmis(30), 18);
});

test("défi : réponses dans l'ordre de l'Excel (aucun mélange)", () => {
  const t = A.tirageDefi(Q, "jour-2026-12-17");
  t.questions.forEach((q, k) => assert.deepStrictEqual(t.ordres[k], q.reponses.map((_, i) => i)));
});

test("notation tout ou rien", () => {
  assert.strictEqual(A.estJuste([1, 2, 3], [3, 1, 2]), true);
  assert.strictEqual(A.estJuste([1, 2, 3], [1, 2]), false);        // oubli
  assert.strictEqual(A.estJuste([1, 2, 3], [1, 2, 3, 4]), false);  // case en trop
  assert.strictEqual(A.estJuste([0], [0]), true);
  assert.strictEqual(A.estJuste([0], []), false);                  // sans réponse
  assert.strictEqual(A.estJuste([4], [3]), false);
});

test("chrono : décompte puis s'arrête à 0, jamais négatif", () => {
  const d = 40 * 60, t0 = 1e12;
  assert.strictEqual(A.tempsRestant(t0, d, t0), 2400);
  assert.strictEqual(A.tempsRestant(t0, d, t0 + 61000), 2339);
  assert.strictEqual(A.tempsRestant(t0, d, t0 + d * 1000), 0);
  assert.strictEqual(A.tempsRestant(t0, d, t0 + d * 5000), 0);
});

test("mélange des réponses : permutation complète, « Aucune… » reste à la fin", () => {
  for (const q of Q) {
    for (let k = 0; k < 5; k++) {
      const o = A.ordreReponses(q, true);
      assert.deepStrictEqual(o.slice().sort((a, b) => a - b), q.reponses.map((_, i) => i));
      const aucunes = q.reponses.map((r, i) => A.estAucune(r) ? i : -1).filter(i => i >= 0);
      aucunes.forEach(i => assert(o.indexOf(i) >= o.length - aucunes.length, q.id));
    }
    assert.deepStrictEqual(A.ordreReponses(q, false), q.reponses.map((_, i) => i));
  }
});

test("défi : même graine = mêmes questions et même ordre des réponses", () => {
  const a = A.tirageDefi(Q, "jour-2026-12-11"), b = A.tirageDefi(Q, "jour-2026-12-11");
  assert.deepStrictEqual(a.questions.map(q => q.id), b.questions.map(q => q.id));
  assert.deepStrictEqual(a.ordres, b.ordres);
  assert.strictEqual(a.questions.length, 20);
  assert.strictEqual(new Set(a.questions.map(q => q.id)).size, 20);
  const c = A.tirageDefi(Q, "jour-2026-12-12");
  assert.notDeepStrictEqual(a.questions.map(q => q.id), c.questions.map(q => q.id));
  assert.strictEqual(Object.values(A.DEFI.repartition).reduce((x, y) => x + y, 0), A.DEFI.nbQuestions);
});

test("lien de duel : encodage / décodage (accents compris), lien abîmé refusé", () => {
  const d = { graine: "dabc123", nom: "Hélène-Zoé", score: 17, temps: 245, total: 20 };
  const r = A.decoderDuel(A.encoderDuel(d));
  assert.deepStrictEqual(r, d);
  assert.strictEqual(A.decoderDuel("n'importe-quoi!!"), null);
  assert.strictEqual(A.decoderDuel(""), null);
});

test("séries de jours et comparaison des duels", () => {
  const j = { "2026-12-08": 1, "2026-12-09": 1, "2026-12-10": 1, "2026-12-05": 1 };
  assert.strictEqual(A.serieActuelle(j, "2026-12-10"), 3);
  assert.strictEqual(A.serieActuelle(j, "2026-12-11"), 3);   // pas encore joué aujourd'hui : série conservée
  assert.strictEqual(A.serieActuelle(j, "2026-12-12"), 0);
  assert.strictEqual(A.meilleureSerie(j), 3);
  assert.strictEqual(A.serieActuelle({ "2026-12-31": 1, "2027-01-01": 1 }, "2027-01-01"), 2);  // changement d'année
  assert.strictEqual(A.comparerResultats({ score: 15, temps: 300 }, { score: 14, temps: 100 }), 1);
  assert.strictEqual(A.comparerResultats({ score: 15, temps: 300 }, { score: 15, temps: 200 }), -1);
  assert.strictEqual(A.comparerResultats({ score: 15, temps: 200 }, { score: 15, temps: 200 }), 0);
});

console.log(`\n${ok} tests unitaires réussis`);
