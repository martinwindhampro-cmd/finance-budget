// Règles de catégories · abonnements détectés · santé des données
const { wait, ok, world, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1200);
  const ev = js => A.eval(js), D = () => A.document;
  const seed = `mutate(() => {
    const nk = nowK(), add = (d, name, amount, day, cat) => { const m = month(shiftK(nk, d)); m.expenses.push({ id: uid(), name, amount, date: String(day), status: 'Payé', cat: cat || 'Autre', isFixed: false, isDivided: false }); };
    for (const d of [-4, -3, -2, -1, 0]) add(d, 'Netflix', 13.49, 8);                          // abonnement mensuel
    for (const d of [-5, -3, -1]) add(d, 'Boulangerie', 4 + d * -1.7, 3);                       // montants qui varient
    [[-3, 2], [-2, 14], [-1, 25]].forEach(([d, j]) => add(d, 'Café du coin', 2.4, j));         // même prix mais jours très différents : un achat habituel, pas un abonnement
    for (const d of [-12, 0]) add(d, 'Assurance auto annuelle', 480, 20);                       // annuel (2 fois à un an)
    for (const d of [-3, -2, -1]) add(d, 'Salle de sport CB 1234', 29.9, 5);                    // libellé bancaire avec chiffres
    for (const d of [-3, -2, -1]) { add(d, 'Resto', 25, 2); add(d, 'Resto', 25, 9); add(d, 'Resto', 25, 16); }   // 3 fois par mois : pas un abonnement
    add(-1, 'Carrefour City Paris', 42.5, 11); add(-2, 'CARREFOUR MARKET', 18, 14); add(-1, 'Pharmacie', 9, 12);
    S.templates.expenses.push({ tmplId: uid(), name: 'Musique en ligne', amount: 9.99, date: '3', cat: 'Abonnement', isDivided: false });
    for (const d of [-3, -2, -1]) add(d, 'Musique en ligne', 9.99, 3);                          // déjà en charge fixe : pas proposé
  }, false)`;
  ev(seed); await wait(300);

  console.log('— 1. Abonnements détectés');
  const subs = ev('JSON.stringify(detectSubs().map(s => [s.name, s.every, s.amount, s.day, s.n]))');
  const L = JSON.parse(subs);
  ok('Netflix détecté, chaque mois, 13,49 €, vers le 8', L.some(x => x[0] === 'Netflix' && x[1] === 1 && x[2] === 13.49 && x[3] === '8'), subs);
  ok('Salle de sport détectée malgré les chiffres du libellé', L.some(x => /Salle de sport/.test(x[0]) && x[1] === 1), subs);
  ok('Assurance annuelle détectée (tous les 12 mois)', L.some(x => /Assurance auto/.test(x[0]) && x[1] === 12), subs);
  ok('Montants variables : pas proposé', !L.some(x => x[0] === 'Boulangerie'), subs);
  ok('Même prix mais jours très différents : pas proposé', !L.some(x => /Café du coin/.test(x[0])), subs);
  ok('3 achats par mois : pas proposé', !L.some(x => x[0] === 'Resto'), subs);
  ok('Déjà en charge fixe : pas proposé', !L.some(x => /Musique/.test(x[0])), subs);
  ok('Classé du plus cher par an', JSON.parse(ev('JSON.stringify(detectSubs().map(s => s.yearly))')).every((v, i, a) => !i || a[i - 1] >= v));
  ev("go('parametres'); UI.pt = 'fixes'; render()"); await wait(300);
  ok('« Charges fixes » : plus de carte d\'abonnements avant le tableau, un bouton « + Abonnement » avec le nombre', !D().querySelector('#v-parametres #detsubs') && !D().querySelector('#v-parametres #catpick') && /\+ Abonnement \d/.test((D().querySelector('#subs-btn') || {}).textContent || ''));
  D().querySelector('#subs-btn').dispatchEvent(new A.window.MouseEvent('click', { bubbles: true })); await wait(100);
  ok('Le bouton ouvre la fenêtre avec les abonnements détectés', !!D().querySelector('#subs-dlg[open] #detsubs') && /Netflix/.test(D().querySelector('#subs-dlg #detsubs').textContent));
  const nbT = ev('S.templates.expenses.length');
  D().querySelector('[data-a=sub-add][data-id="netflix"]').dispatchEvent(new A.window.MouseEvent('click', { bubbles: true })); await wait(300);
  ok('Ajouter → une charge fixe de plus', ev('S.templates.expenses.length') === nbT + 1);
  ok('La fenêtre se ferme après l\'ajout (le message « Annuler » est accessible)', !D().querySelector('#subs-dlg[open]'));
  ok('Charge fixe correcte (nom, montant, jour, catégorie)', ev("S.templates.expenses.some(t => t.name === 'Netflix' && t.amount === 13.49 && t.date === '8')"));
  ok('Déjà noté ce mois-ci : commence le mois suivant (pas de doublon)', ev("month().expenses.filter(e => e.name === 'Netflix').length") === 1);
  ok('N\'est plus proposé ensuite', !JSON.parse(ev('JSON.stringify(detectSubs().map(s => s.name))')).includes('Netflix'));
  ev("subAdd('assurance auto annuelle')"); await wait(300);
  ok('Charge annuelle : fréquence tous les 12 mois', ev("S.templates.expenses.some(t => /Assurance auto/.test(t.name) && t.every === 12 && !!t.anchor)"));
  ev("subIgnore('salle de sport')"); await wait(300);
  ok('« Ignorer » : plus proposé, mémorisé', !JSON.parse(ev('JSON.stringify(detectSubs().map(s => s.name))')).some(n => /Salle/.test(n)) && ev("S.subIgn.includes('salle de sport')"));

  console.log('— 2. Règles de catégories');
  ok('Sans règle : rien', ev("autoCat('Carrefour Express')") === null || ev("autoCat('Carrefour Express')") === 'Autre');
  ev("document.body.insertAdjacentHTML('beforeend', '<input id=\"rule-w\"><select id=\"rule-c\"><option>Alimentation</option><option>Transport</option></select>'); document.getElementById('rule-w').value = 'carrefour'; document.getElementById('rule-c').value = 'Alimentation'; ruleAdd()"); await wait(300);
  ok('Règle enregistrée', ev("S.catRules.length === 1 && S.catRules[0].w === 'carrefour'"));
  ok('Le libellé contenant le mot est classé (casse et accents ignorés)', ev("autoCat('CARREFOUR Market 1234')") === 'Alimentation' && ev("autoCat('Carréfour')") === 'Alimentation');
  ev("document.getElementById('rule-w').value = 'carrefour city'; document.getElementById('rule-c').value = 'Transport'; ruleAdd()"); await wait(200);
  ok('Le mot le plus long gagne', ev("autoCat('Carrefour City Paris')") === 'Transport' && ev("autoCat('Carrefour Market')") === 'Alimentation');
  ev("document.getElementById('rule-w').value = 'a'; ruleAdd()"); await wait(100);
  ok('Mot trop court refusé', ev('S.catRules.length') === 2);
  ev("document.getElementById('rule-w').value = 'Carrefour'; document.getElementById('rule-c').value = 'Transport'; ruleAdd()"); await wait(200);
  ok('Même mot : remplacé, pas de doublon', ev('S.catRules.length') === 2 && ev("S.catRules.find(r => r.w === 'Carrefour').cat") === 'Transport');
  ev("document.getElementById('rule-w').value = 'Carrefour'; document.getElementById('rule-c').value = 'Alimentation'; ruleAdd()"); await wait(200);
  ev("S.catRules = S.catRules.filter(r => r.w !== 'carrefour city'); save()");
  ok('Anciens mouvements « Autre » à classer repérés', ev('ruleTargets().length') === 2 && ev('ruleTargets().every(t => t.cat === "Alimentation")'));
  ev("window.__askUI = false; ruleApply()"); await wait(500);       // jsdom : ask → confirm simulé
  ok('Application : les 2 mouvements sont classés', ev("Object.values(S.months).flatMap(m => m.expenses).filter(e => /carrefour/i.test(e.name)).every(e => e.cat === 'Alimentation')"));
  ok('« Pharmacie » (sans règle) reste en « Autre »', ev("Object.values(S.months).flatMap(m => m.expenses).find(e => e.name === 'Pharmacie').cat") === 'Autre');
  ev("go('parametres'); UI.pt = 'compte'; render()"); await wait(300);
  ok('Carte « Règles de catégories » affichée avec la règle', !!D().querySelector('#catrules') && /Carrefour/.test(D().querySelector('#catrules').textContent));
  ev("ev1 = S.catRules[0].id; ruleDel(ev1)"); await wait(200);
  ok('Règle supprimée', ev('S.catRules === undefined || S.catRules.length === 0'));
  ev("document.getElementById('rule-w').value = 'sncf'; document.getElementById('rule-c').value = 'Transport'; ruleAdd()"); await wait(200);
  ev("renameCategory('Transport', 'Déplacements')"); await wait(300);
  ok('Renommer la catégorie met la règle à jour', ev("S.catRules.some(r => r.w === 'sncf' && r.cat === 'Déplacements')") && ev("autoCat('Billet SNCF')") === 'Déplacements');
  ev("S.categories = S.categories.filter(c => c !== 'Déplacements'); save()");
  ok('Catégorie supprimée : la règle est ignorée', ev("autoCat('Billet SNCF')") !== 'Déplacements');

  console.log('— 3. Les règles se synchronisent entre appareils');
  const B = await login(S, 'robin', 'uA'); await wait(1500);
  ok('Un 2e appareil reçoit les règles', B.eval("(S.catRules || []).some(r => r.w === 'sncf')"));
  ev("document.getElementById('rule-w').value = 'lidl'; document.getElementById('rule-c').value = 'Alimentation'; ruleAdd()"); await wait(1800);
  B.eval("document.body.insertAdjacentHTML('beforeend', '<input id=\"rule-w\"><select id=\"rule-c\"><option>Alimentation</option></select>'); document.getElementById('rule-w').value = 'leclerc'; document.getElementById('rule-c').value = 'Alimentation'; ruleAdd()"); await wait(2200);
  const both = x => x.eval("(S.catRules || []).map(r => r.w).sort().join()");
  ok('Deux ajouts presque simultanés : les 2 règles sont gardées', both(A) === both(B) && /leclerc/.test(both(A)) && /lidl/.test(both(A)), both(A) + ' | ' + both(B));

  console.log('— 4. Santé des données');
  ev("S.categories.includes('Autre') || S.categories.push('Autre')");
  const H = JSON.parse(ev('JSON.stringify(healthChecks().map(x => [x.id, x.st]))'));
  const st = id => (H.find(x => x[0] === id) || [])[1];
  ok('Synchro / sauvegarde / version présentes', ['sync', 'bk', 'ver', 'size', 'bal'].every(id => st(id)), JSON.stringify(H));
  ok('Aucun paiement en retard au départ', st('late') === 'ok');
  ok('Solde jamais vérifié → à regarder', st('bal') === 'info');
  ok('Mouvements « Autre » signalés', st('cat') === 'info');
  ev("mutate(() => { month(shiftK(nowK(), -1)).expenses.push({ id: uid(), name: 'Facture eau', amount: 40, date: '4', status: 'Prévu', cat: 'Énergie', isFixed: false, isDivided: false }); }, false)"); await wait(200);
  ok('Paiement passé non coché → en retard', JSON.parse(ev('JSON.stringify(healthChecks().map(x => [x.id, x.st]))')).some(x => x[0] === 'late' && x[1] === 'warn'));
  ev("mutate(() => { const m = month(); m.expenses.push({ id: uid(), name: 'Café', amount: 3.5, date: '2', status: 'Payé', cat: 'Loisirs' }, { id: uid(), name: 'Café', amount: 3.5, date: '2', status: 'Payé', cat: 'Loisirs' }); }, false)"); await wait(200);
  ok('Doublon probable repéré (même libellé, montant, jour)', JSON.parse(ev('JSON.stringify(healthChecks().map(x => [x.id, x.st]))')).some(x => x[0] === 'dup' && x[1] === 'warn'));
  ev("mutate(() => { month().bankBalance = 4000; }, false)"); await wait(200);
  ok('Solde saisi → vérifié', JSON.parse(ev('JSON.stringify(healthChecks().map(x => [x.id, x.st]))')).some(x => x[0] === 'bal' && x[1] === 'ok'));
  ev("go('parametres'); UI.pt = 'sante'; render()"); await wait(300);
  const hv = D().querySelector('#health');
  ok('L\'écran s\'affiche avec des points à regarder en premier', !!hv && /point.* à regarder/.test(hv.textContent) && hv.querySelector('.hrow.warn'));
  ok('Les boutons d\'action existent', hv.querySelectorAll('.hrow button[data-a],.hrow button[data-view]').length >= 2);
  ok('Quatre onglets seulement, « Mes données · N » réunit santé et sauvegardes', D().querySelectorAll('.ptabs [data-a=ptab]').length === 4 && [...D().querySelectorAll('.ptabs [data-a=ptab]')].some(b => /Mes données · \d+/.test(b.textContent)) && /Données & sauvegardes/.test(D().getElementById('v-parametres').textContent));
  ok('Aucun montant ni nom envoyé ailleurs : texte local seulement', !/fetch|http/i.test(hv.innerHTML.replace(/data-[a-z-]+="[^"]*"/g, '')));
  end();
});
