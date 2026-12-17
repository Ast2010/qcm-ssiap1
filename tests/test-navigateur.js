// Tests de bout en bout dans Chrome, en file:// et SANS réseau : node tests/test-navigateur.js
const { chromium } = require("playwright-core");
const path = require("path");
const assert = require("assert");
const URL = "file://" + path.resolve(__dirname, "../dist/index.html");
const CAPTURES = process.env.CAPTURES || path.join(__dirname, "captures");
require("fs").mkdirSync(CAPTURES, { recursive: true });

(async () => {
  const navigateur = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  const erreurs = [], reseau = [];
  async function nouvellePage(opts) {
    const ctx = await navigateur.newContext(Object.assign({ offline: true }, opts || {}));
    const p = await ctx.newPage();
    p.on("console", m => { if (m.type() === "error") erreurs.push(m.text()); });
    p.on("pageerror", e => erreurs.push(e.message));
    p.on("request", r => { if (!r.url().startsWith("file:") && !r.url().startsWith("data:")) reseau.push(r.url()); });
    return p;
  }
  let ok = 0;
  const test = async (nom, f) => { await f(); ok++; console.log("  ✔", nom); };

  /** Coche les bonnes réponses de la question affichée (via les données embarquées). */
  async function repondreJuste(p, juste = true) {
    await p.evaluate((juste) => {
      const texte = document.querySelector(".enonce").textContent;
      const libelles = [...document.querySelectorAll(".reponse")].map(l => l.querySelector(".texte").textContent);
      const pastille = document.querySelector(".pastille").textContent;
      const q = window.QCM_DONNEES.questions.find(q => q.question === texte && pastille.startsWith(q.theme) &&
        q.reponses.length === libelles.length && libelles.every(l => q.reponses.includes(l)));
      const bonnes = q.correctes.map(i => q.reponses[i]);
      document.querySelectorAll(".reponse").forEach(l => {
        const b = bonnes.includes(l.querySelector(".texte").textContent);
        if (juste ? b : !b) l.querySelector("input").click();
      });
    }, juste);
  }

  const p = await nouvellePage({ viewport: { width: 1280, height: 900 } });
  await p.goto(URL);

  await test("accueil : titre, 230 questions, dédicace", async () => {
    assert.strictEqual(await p.textContent("h1"), "QCM SSIAP 1");
    assert((await p.textContent(".chiffres")).includes("230"));
    assert(await p.isVisible(".dedicace"));
    await p.screenshot({ path: CAPTURES + "/1-accueil.png", fullPage: true });
  });

  await test("entraînement : onglets façon Excel, sélection Feu + ERP", async () => {
    await p.click('[data-action="entrainement"]');
    assert.strictEqual(await p.locator(".onglet").count(), 10);
    await p.click('[data-onglet="Feu"]');
    await p.click('[data-onglet="ERP"]');
    assert((await p.textContent(".total")).startsWith("62 "));
    await p.click('[data-st="Feu|La combustion"]');   // décoche un sous-thème
    const n = parseInt(await p.textContent(".total"));
    assert(n < 62 && n > 0);
    await p.screenshot({ path: CAPTURES + "/2-config-entrainement.png", fullPage: true });
    await p.click('[data-st="Feu|La combustion"]');
    await p.click('[data-onglet="ERP"]');
    assert((await p.textContent(".total")).startsWith("34 "));
  });

  await test("entraînement : clavier 1-7 + Entrée, correction verte/rouge", async () => {
    await p.click('[data-action="go"]');
    // Q1 Feu (ordre du fichier) : bonnes réponses 2 3 4
    for (const k of ["2", "3", "4"]) await p.keyboard.press(k);
    await p.keyboard.press("Enter");
    assert(await p.isVisible(".bilan.ok"));
    assert((await p.textContent(".explication")).includes("triangle du feu"));
    assert.strictEqual(await p.locator(".reponse.juste").count(), 3);
    await p.keyboard.press("Enter");                       // question suivante
    assert((await p.textContent(".compteur")).includes("Question 2 / 34"));
    await repondreJuste(p, false);                          // mauvaises réponses
    await p.click('[data-action="valider"]');
    assert(await p.isVisible(".bilan.ko"));
    assert(await p.isVisible(".explication"));
    assert(await p.locator(".reponse.manquee, .reponse.fausse").count() > 0);
    await p.screenshot({ path: CAPTURES + "/3-entrainement-corrige.png", fullPage: true });
    await p.keyboard.press("ArrowLeft");
    assert((await p.textContent(".compteur")).includes("Question 1 / 34"));
  });

  await test("fiches : onglet + recherche plein texte (insensible aux accents)", async () => {
    await p.click("#b-accueil");
    await p.click('[data-action="fiches"]');
    assert.strictEqual(await p.locator(".fiche").count(), 230);
    // Mode « avec les réponses » (défaut) : bonnes réponses visibles, explications cachées
    assert(await p.locator(".fiche .etat:visible").count() > 200);
    assert.strictEqual(await p.locator(".fiche .explication:visible").count(), 0);
    await p.locator("[data-voir]").first().click();
    assert.strictEqual(await p.locator(".fiche .explication:visible").count(), 1);
    // Mode « sans les réponses » : rien de visible tant qu'on n'a pas cliqué
    await p.click('[data-mode="sans"]');
    assert.strictEqual(await p.locator(".fiche .etat:visible").count(), 0);
    assert.strictEqual(await p.locator(".fiche .explication:visible").count(), 0);
    await p.locator("[data-voir]").first().click();
    assert(await p.locator(".fiche").first().locator(".etat:visible").count() > 0);
    assert.strictEqual(await p.locator(".fiche .explication:visible").count(), 1);
    await p.click('[data-mode="avec"]');
    await p.click('[data-onglet="IGH"]');
    assert.strictEqual(await p.locator(".fiche").count(), 26);
    await p.fill("#recherche", "desenfumage");
    await p.waitForTimeout(400);
    const n = await p.locator(".fiche").count();
    assert(n > 0 && n < 26, "résultats : " + n);
    assert(await p.locator(".fiche mark").count() > 0);
    await p.screenshot({ path: CAPTURES + "/4-fiches.png", fullPage: false });
  });

  await test("examen : 30 questions, 1 min par question, sans retour, réponses dans l'ordre de l'Excel", async () => {
    await p.click("#b-accueil");
    await p.click('[data-action="examen"]');
    assert.strictEqual(await p.locator("#opt-mel").count(), 0);          // plus d'option de mélange
    await p.click('[data-action="go"]');
    assert.strictEqual(await p.locator(".grille-q button").count(), 30);
    assert.strictEqual(await p.textContent("#chrono"), "01:00");
    assert.strictEqual(await p.locator('[data-action="prec"]').count(), 0);   // pas de retour en arrière
    assert.strictEqual(await p.locator('[data-action="revoir"]').count(), 0);
    // Les réponses affichées sont exactement celles de l'Excel, dans le même ordre
    const memeOrdre = await p.evaluate(() => {
      const t = document.querySelector(".enonce").textContent;
      const aff = [...document.querySelectorAll(".reponse .texte")].map(x => x.textContent);
      return window.QCM_DONNEES.questions.some(q => q.question === t && JSON.stringify(q.reponses) === JSON.stringify(aff));
    });
    assert(memeOrdre, "ordre des réponses différent de l'Excel");
    await p.screenshot({ path: CAPTURES + "/5-examen.png", fullPage: true });
    // 18 bonnes réponses sur 30 -> 12/20 = ADMIS (seuil)
    for (let i = 0; i < 30; i++) {
      await repondreJuste(p, i < 18);
      if (i < 29) await p.click('[data-action="suiv"]');
    }
    await p.keyboard.press("ArrowLeft");                                   // ignoré
    assert((await p.textContent(".compteur")).includes("Question 30 / 30"));
    await p.click('aside [data-action="terminer"]');
    await p.click('dialog [value="oui"]');
    assert.strictEqual((await p.textContent(".verdict .note")).trim(), "12 / 20");
    assert.strictEqual((await p.textContent(".verdict .mention")).trim(), "ADMIS");
    assert((await p.textContent(".verdict")).includes("18 bonnes réponses sur 30"));
    assert.strictEqual(await p.locator(".correction-item").count(), 30);
    assert.strictEqual(await p.locator(".correction-item .explication").count(), 30);
    await p.screenshot({ path: CAPTURES + "/6-resultat.png" });
  });

  await test("refaire uniquement mes erreurs (12)", async () => {
    await p.click('[data-action="erreurs"]');
    assert((await p.textContent(".compteur")).includes("/ 12"));
  });

  await test("statistiques, historique, points faibles", async () => {
    await p.click("#b-accueil");
    assert((await p.textContent(".chiffres")).includes("12/20"));
    await p.click('[data-action="stats"]');
    assert(await p.locator("text=Admis").count() >= 1);
    assert(await p.isVisible('[data-action="faibles"]'));
    await p.screenshot({ path: CAPTURES + "/7-stats.png", fullPage: true });
    await p.click('[data-action="reset"]');
    await p.click('dialog [value="oui"]');
    assert(await p.isVisible("text=Aucun examen blanc"));
  });

  await test("mode sombre + projection mémorisés", async () => {
    await p.click("#b-sombre"); await p.click("#b-proj");
    await p.reload();
    assert(await p.evaluate(() => document.documentElement.className.includes("sombre") && document.documentElement.className.includes("projection")));
    await p.screenshot({ path: CAPTURES + "/8-sombre-projection.png" });
    await p.click("#b-sombre"); await p.click("#b-proj");
  });

  await test("chrono : 1 min par question, passage auto, fin auto après la 30e", async () => {
    const q = await nouvellePage();
    await q.clock.install();
    await q.goto(URL);
    await q.click('[data-action="examen"]');
    await q.click('[data-action="go"]');
    await q.clock.runFor(50 * 1000);
    assert.strictEqual(await q.textContent("#chrono"), "00:10");
    assert(await q.evaluate(() => document.getElementById("chrono").classList.contains("alerte")));
    await q.clock.runFor(11 * 1000);
    assert((await q.textContent(".compteur")).includes("Question 2 / 30"));
    assert.strictEqual(await q.textContent("#chrono"), "00:59");          // passage à 60 s, puis 1 s écoulée
    await q.click('[data-action="suiv"]');                                  // passer avant la fin du temps
    assert((await q.textContent(".compteur")).includes("Question 3 / 30"));
    assert.strictEqual(await q.textContent("#chrono"), "01:00");
    await q.clock.runFor(28 * 61 * 1000);
    assert(await q.isVisible(".verdict"));
    assert((await q.textContent(".sous-titre")).includes("Temps écoulé"));
    assert.strictEqual((await q.textContent(".verdict .note")).trim(), "0 / 20");
  });

  await test("smartphone (390 px) : pas de débordement horizontal", async () => {
    const m = await nouvellePage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await m.goto(URL);
    for (const etape of [null, "examen"]) {
      if (etape) { await m.click('[data-action="examen"]'); await m.click('[data-action="go"]'); }
      const w = await m.evaluate(() => document.documentElement.scrollWidth);
      assert(w <= 390, "largeur " + w + " px");
      await m.screenshot({ path: CAPTURES + "/9-mobile-" + (etape || "accueil") + ".png", fullPage: true });
    }
  });

  /** Joue un défi complet : nbJustes bonnes réponses puis des fausses. Renvoie les énoncés vus. */
  async function jouerDefi(page, nbJustes) {
    const vus = [];
    const n = await page.locator(".grille-q button").count();
    for (let i = 0; i < n; i++) {
      vus.push(await page.textContent(".enonce"));
      await repondreJuste(page, i < nbJustes);
      if (i < n - 1) await page.click('[data-action="suiv"]');
    }
    await page.click('aside [data-action="terminer"]');
    await page.click('dialog [value="oui"]');
    return vus;
  }

  await test("défi du jour : 20 questions, score officiel, badges, partage", async () => {
    const d = await nouvellePage({ viewport: { width: 1280, height: 900 } });
    await d.goto(URL);
    await d.click('[data-action="defis"]');
    await d.fill("#pseudo", "Sarah");
    await d.click('[data-action="jour"]');
    assert.strictEqual(await d.locator(".grille-q button").count(), 20);
    assert(/^\d\d:\d\d$/.test(await d.textContent("#chrono")));
    await jouerDefi(d, 20);
    assert.strictEqual((await d.textContent(".verdict .note")).trim(), "20 / 20");
    assert((await d.textContent(".verdict")).includes("score officiel"));
    assert((await d.textContent(".nouveaux-badges")).includes("Sans faute"));
    assert((await d.textContent(".partage .apercu")).includes("20/20"));
    assert.strictEqual(await d.locator(".correction-item").count(), 20);
    await d.screenshot({ path: CAPTURES + "/11-defi-resultat.png" });
    // Un 2e essai le même jour n'écrase pas le score officiel
    await d.click('[data-action="defis"]');
    assert((await d.textContent(".resultat-jour")).includes("20/20"));
    await d.screenshot({ path: CAPTURES + "/12-defis.png", fullPage: true });
    await d.click('[data-action="rejouer"]');
    await jouerDefi(d, 3);
    assert((await d.textContent(".verdict")).includes("non compté"));
    await d.click('[data-action="defis"]');
    assert((await d.textContent(".resultat-jour")).includes("20/20"));
    assert((await d.textContent(".records")).includes("🔥 1"));
  });

  await test("duel par lien : mêmes questions chez l'adversaire, comparaison des scores", async () => {
    const a = await nouvellePage({ viewport: { width: 1280, height: 900 } });
    await a.goto(URL);
    await a.click('[data-action="defis"]');
    await a.fill("#pseudo", "Hélène");
    await a.click('[data-action="duel"]');
    const vusA = await jouerDefi(a, 12);
    assert.strictEqual((await a.textContent(".verdict .note")).trim(), "12 / 20");
    const wa = decodeURIComponent((await a.getAttribute(".btn-whatsapp", "href")).split("text=")[1]);
    const code = wa.match(/#duel=([A-Za-z0-9_-]+)/)[1];

    const b = await nouvellePage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await b.goto(URL + "#duel=" + code);
    assert((await b.textContent("h1")).includes("Hélène te défie"));
    assert((await b.textContent(".score-a-battre")).includes("12/20"));
    await b.screenshot({ path: CAPTURES + "/13-duel-recu.png" });
    await b.fill("#pseudo", "Karim");
    await b.click('[data-action="go"]');
    const vusB = await jouerDefi(b, 15);
    assert.deepStrictEqual(vusB, vusA, "les deux joueurs doivent avoir les mêmes questions dans le même ordre");
    assert((await b.textContent(".duel-face")).includes("Tu gagnes"));
    assert((await b.textContent(".nouveaux-badges")).includes("Vainqueur"));
    await b.screenshot({ path: CAPTURES + "/14-duel-gagne.png" });
    await b.click('[data-action="defis"]');
    assert((await b.textContent("body")).includes("contre Hélène"));
  });

  await test("impression : sujet + corrigé sur pages séparées", async () => {
    const i = await nouvellePage();
    await i.goto(URL);
    await i.evaluate(() => { window.print = () => {}; });   // pas de vraie boîte d'impression
    await i.click('[data-action="examen"]');
    await i.click('[data-action="imprimer"]');
    await i.emulateMedia({ media: "print" });
    assert.strictEqual(await i.locator("#impression > .q").count(), 30);
    assert.strictEqual(await i.locator("#impression .corrige .q").count(), 30);
    assert(!(await i.isVisible("#app")));
    await i.pdf({ path: CAPTURES + "/10-sujet-imprime.pdf", format: "A4" });
  });

  await navigateur.close();
  assert.deepStrictEqual(erreurs, [], "erreurs console : " + erreurs.join(" | "));
  assert.deepStrictEqual(reseau, [], "requêtes réseau : " + reseau.join(" | "));
  console.log("  ✔ aucune erreur console, aucune requête réseau");
  console.log(`\n${ok + 1} tests navigateur réussis — captures dans ${CAPTURES}`);
})().catch(e => { console.error("✘", e.message); process.exit(1); });
