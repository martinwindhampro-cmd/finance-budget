// v54 : catégories de recettes (choix, proposition d'après le nom, liste, classement des anciennes, fusion, détail d'une catégorie)
const { wait, ok, world, login, end, run, click, type, change, J, $q, text } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js);
  ev(`mutate(() => { const m = month(), p = month(shiftK(nowK(), -1)), inc = (id, name, amount, o) => Object.assign({ id, name, amount, date: '1', status: 'Reçu', isFixed: false, isDivided: false }, o);
    p.incomes = [inc('a1', 'Salaire', 2000), inc('a2', 'CAF', 150), inc('a3', 'Truc', 30), inc('a4', 'Virement', 500, { xfer: { kind: 'acc', acc: 'zz', id: 'x1' } }), inc('a5', 'Marie', 20, { debt: 'd1' }), inc('a6', 'Livret', 5, { int: '2026' })];
    m.incomes = []; }, false)`); await wait(100);
  const inc = id => J(A, `Object.values(S.months).flatMap(m => m.incomes).find(x => x.id === '${id}')`);

  console.log('— 1. Anciennes recettes');
  ok('Rien n’est classé tout seul', !inc('a1').icat && ev("incOf(S.months[shiftK(nowK(),-1)].incomes[0])") === '');
  const t0 = Object.fromEntries(J(A, 'incTotals([shiftK(nowK(),-1)])'));
  ok('Total par catégorie : virement entre comptes exclu, remboursement et intérêts reconnus', t0['À classer'] === 2180 && t0['Remboursement'] === 20 && t0['Intérêts et dividendes'] === 5 && Object.keys(t0).length === 3, JSON.stringify(t0));
  ev("go('historique')"); await wait(150);
  ok('Carte dans l’historique avec le bouton « Classer 2 recettes »', text(A, '#recettes-cat [data-a="ic-sort"]').includes('Classer 2 recettes'), text(A, '#recettes-cat'));
  await click(A, '#recettes-cat [data-a="ic-sort"]'); await wait(150);
  ok('Classées d’après leur nom, le reste intact', inc('a1').icat === 'Salaire' && inc('a2').icat === 'Allocations et aides' && !inc('a3').icat && !inc('a4').icat);
  ev('undo()'); await wait(100); ok('Annulable', !inc('a1').icat); ev('incSort()'); await wait(150);

  console.log('— 2. Fiche');
  ev("go('mouvements'); openPanel('incomes')"); await wait(50);
  await type(A, '#pn-a', '40'); await type(A, '#pn-n', 'Cadeau mamie');
  ok('Proposée d’après le nom', $q(A, '#panel [data-p=icat].on')?.dataset.v === 'Cadeau');
  await click(A, '#panel [data-p=icat][data-v="Vente"]'); await type(A, '#pn-n', 'Salaire');
  ok('Un choix à la main n’est plus changé', $q(A, '#panel [data-p=icat].on')?.dataset.v === 'Vente');
  await click(A, '#panel [data-p=addcat]'); $q(A, '#pn-nc').value = 'Pourboires'; await click(A, '#panel [data-p=addcat-ok]');
  await click(A, '#panel [data-p=save]'); await wait(100);
  const n = J(A, 'month().incomes[0]'); ok('Nouvelle catégorie créée et enregistrée', n.icat === 'Pourboires' && n.cat === undefined && J(A, 'incCats()').includes('Pourboires') && !J(A, 'S.categories').includes('Pourboires'), JSON.stringify(n));
  ev(`openPanel('incomes','${n.id}')`); await wait(30); await click(A, '#panel [data-p=icat].on'); await click(A, '#panel [data-p=save]'); await wait(80);
  ok('Toucher la catégorie choisie la retire', !inc(n.id).icat);
  ev("openPanel('expenses')"); await wait(30); await type(A, '#pn-a', '3'); await click(A, '#panel [data-p=save]'); await wait(60);
  ok('Une dépense ne reçoit pas de catégorie de recette', J(A, 'month().expenses[0]').icat === undefined);
  ev("openPanel('incomes', null, { repeat: true })"); await wait(30); await type(A, '#pn-a', '900'); await type(A, '#pn-n', 'Loyer studio'); await click(A, '#panel [data-p=save]'); await wait(80);
  ok('Recette fixe : la catégorie suit les mois suivants', J(A, "S.templates.incomes.find(t => t.name === 'Loyer studio')").icat === 'Loyer perçu' && ev("month(shiftK(nowK(),1)).incomes.find(x => x.name === 'Loyer studio').icat") === 'Loyer perçu');
  ev("bkAdd([{ date: nowK() + '-02', amt: 5000, label: 'VIR SEPA CAF' }])"); await wait(80);
  ok('Ajout depuis le relevé : catégorie proposée', J(A, 'month().incomes[0]').icat === 'Allocations et aides', JSON.stringify(J(A, 'month().incomes[0]')));

  console.log('— 3. Paramètres');
  ev("go('parametres'); UI.pt = 'fixes'; render()"); await wait(80);
  await change(A, '[data-tpl=incomes] [data-f=icat]', 'Autre'); ok('Modifiable dans les recettes fixes', J(A, 'S.templates.incomes[0]').icat === 'Autre');
  await change(A, '[data-tpl=incomes] [data-f=icat]', ''); ok('« À classer » retire la catégorie', J(A, 'S.templates.incomes[0]').icat === undefined);
  ev("UI.pt = 'compte'; render()"); await wait(80);
  ok('Liste affichée', !!$q(A, '#inccats [data-a="ic-edit"]'));
  ok('Doublon refusé', ev("incCatAdd('salaire')") === false && ev("incCatAdd('<b>')") === false);
  ev("incCatRename('Salaire', 'Paie')"); await wait(80);
  ok('Renommer : l’historique suit', inc('a1').icat === 'Paie' && J(A, 'incCats()').includes('Paie'));
  ev("incCatRename('Remboursement', 'Remboursé')"); await wait(80);
  ok('Renommer une catégorie reconnue d’office : elle suit aussi', inc('a5').icat === 'Remboursé');

  console.log('— 4. Détail et recherche');
  ev("catSheet('incomes', 'Paie', [shiftK(nowK(),-1)])"); await wait(40);
  ok('Détail : la bonne recette et le total', text(A, '#cat-dlg').includes('Salaire') && /2.000,00/.test(text(A, '#cat-dlg')), text(A, '#cat-dlg'));
  await click(A, '#cat-dlg [data-a="g-open"]'); await wait(60);
  ok('Toucher la ligne ouvre la fiche', !$q(A, '#cat-dlg').open && ev('P && P.id') === 'a1'); ev('closePanel(true)');
  ok('Recherche par catégorie', ev("matches({ name: 'x', icat: 'Cadeau' }, 'cadeau')"));

  console.log('— 5. Deux appareils');
  const m = J(A, "mergeMeta({}, { incCats: [...DIC, 'Un'] }, { incCats: [...DIC, 'Deux'] })").incCats;
  ok('Un ajout de chaque côté : les deux restent', m.includes('Un') && m.includes('Deux') && m.length === 12, m.join());
  ok('Une suppression d’un côté tient', !J(A, "mergeMeta({}, { incCats: DIC.filter(c => c !== 'Vente') }, {})").incCats.includes('Vente'));
  ok('Jamais touché : rien n’est ajouté aux données', !('incCats' in J(A, 'mergeMeta({}, {}, {})')));
  await wait(1200); const B = await login(S, 'robin', 'uA'); await wait(600);
  ok('Relu sur un autre appareil', J(B, 'incCats()').includes('Pourboires') && J(B, "S.months[shiftK(nowK(),-1)].incomes.find(x => x.id === 'a1')").icat === 'Paie');
  end();
});
