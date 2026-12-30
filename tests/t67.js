// v55 : camembert des dépenses (accueil et historique), détail d'une part
const { wait, ok, world, login, end, run, click, change, J, $q, text } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js);
  const C = [['Logement', 700], ['Alimentation', 200], ['Transport', 50], ['Loisirs', 20], ['Santé', 12], ['Énergie', 10], ['Banque', 5], ['Autre', 3]];
  ev(`mutate(() => { const e = (o) => Object.assign({ id: uid(), name: 'x', amount: 1, date: '1', status: 'Payé', isFixed: false, isDivided: false }, o);
    month().expenses = ${JSON.stringify(C)}.map(([cat, amount]) => e({ cat, amount, name: 'Achat ' + cat })).concat([e({ cat: 'Loisirs', amount: 100, share: 30, name: 'Concert' }), e({ cat: 'Logement', amount: 999, isFixed: true, tmplId: 't', status: 'Prévu', name: 'Pas payé' }), e({ cat: 'Virement', amount: 400, xfer: { kind: 'acc', acc: 'z' }, name: 'Vers épargne' })]);
    month(shiftK(nowK(), -1)).expenses = [e({ cat: 'Santé', amount: 60, name: 'Dentiste' })]; }, false)`); await wait(100);
  const arcs = s => [...A.document.querySelectorAll(s + ' .pie circle')];

  console.log('— 1. Accueil');
  ev("go('accueil')"); await wait(60);
  ok('Six parts et « Le reste »', arcs('#pie-home').length === 7 && text(A, '#pie-home').includes('Le reste · 2 catégories'), arcs('#pie-home').length);
  ok('Total = ma part, sans les prévues ni les virements entre comptes', /1.030/.test(text(A, '#pie-home .piec')), text(A, '#pie-home .piec'));
  const sum = arcs('#pie-home').reduce((s, c) => s + parseFloat(c.getAttribute('stroke-dasharray')) + 1.6, 0);
  ok('Les parts font le tour complet', Math.abs(sum - 2 * Math.PI * 42) < 0.2, sum);
  ok('Sur l’accueil avec les prochains prélèvements', !!$q(A, '.hometop #pie-home') && !!$q(A, '.hometop [aria-label="Prochains prélèvements"]'));
  await click(A, '#pie-home .catline[data-a="pie-all"]'); await wait(40);
  ok('« Le reste » se déplie', text(A, '#pie-home .piemore').includes('Banque') && text(A, '#pie-home .piemore').includes('Autre'));
  await click(A, arcs('#pie-home').find(c => c.dataset.v === 'Loisirs')); await wait(40);
  ok('Toucher une part : ses dépenses', $q(A, '#cat-dlg').open && text(A, '#cat-dlg').includes('Concert') && text(A, '#cat-dlg').includes('50,00') && !text(A, '#cat-dlg').includes('Logement'), text(A, '#cat-dlg'));
  await click(A, '#cat-dlg [data-x]');
  ev('cur = keyDate(shiftK(nowK(), -1)); render()'); await wait(40);
  ok('Suit le mois affiché', text(A, '#pie-home').includes('Santé') && arcs('#pie-home').length === 1);
  ev('cur = keyDate(shiftK(nowK(), -5)); render()'); await wait(40); ok('Mois vide : message', text(A, '#pie-home').includes('Rien de dépensé'));

  console.log('— 2. Historique');
  ev("cur = keyDate(nowK()); go('historique')"); await wait(80);
  ok('Toute la période', /1.090/.test(text(A, '#pie-hist .piec')), text(A, '#pie-hist .piec'));
  await change(A, '#pie-m', ev('shiftK(nowK(),-1)'));
  ok('Un seul mois au choix', /60/.test(text(A, '#pie-hist .piec')) && arcs('#pie-hist').length === 1, text(A, '#pie-hist .piec'));
  await change(A, '#pie-m', ''); ok('Retour à la période', /1.090/.test(text(A, '#pie-hist .piec')));
  ok('Montants masqués : aucun montant dans le dessin', arcs('#pie-hist').every(c => !c.textContent.includes('€')));
  end();
});
