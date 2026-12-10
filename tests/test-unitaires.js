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

console.log(`\n${ok} tests unitaires réussis`);
