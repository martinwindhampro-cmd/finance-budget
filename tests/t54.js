// Lot interface : pastille compacte, bloc « dépense commune » replié, boîte de confirmation de l'appli
const { wait, ok, world, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1200);
  const D = () => A.document;

  console.log('— 1. Mouvements : pastille de statut compacte');
  A.eval("go('mouvements')"); await wait(300);
  A.eval("mutate(() => { const m = month(); m.expenses.push({ id: 'p1', name: 'Assurance habitation longue', amount: 18, date: '10', status: 'Prévu', cat: 'Logement' }, { id: 'p2', name: 'Courses', amount: 30, date: '2', status: 'Payé', cat: 'Alimentation', isFixed: true }); }, false)"); await wait(300);
  A.eval('UI.showPaid = true; render()'); await wait(200);
  const dots = [...D().querySelectorAll('[data-a=tst].dot')];
  ok('Des pastilles compactes existent', dots.length >= 2, dots.length);
  ok('Payé = ✓, prévu = ○', dots.some(b => b.textContent.trim() === '✓') && dots.some(b => b.textContent.trim() === '○'));
  ok('La pastille garde un nom pour les lecteurs d\'écran', dots.every(b => /toucher pour changer/.test(b.getAttribute('aria-label') || '')));
  ok('Plus de pastille « Prévu » en toutes lettres', ![...D().querySelectorAll('[data-a=tst]')].some(b => /^Prévu$/.test(b.textContent.trim())));

  console.log('— 2. Fiche : bloc « dépense commune » replié sans connexion');
  A.eval("openPanel('expenses')"); await wait(300);
  const alone = A.eval('linkedPeople().length === 0 && !isShared()');
  if (alone) {
    ok('Seul le lien est affiché', !!D().querySelector('#cmbox [data-p=cmopen]') && !D().querySelector('#cmbox [data-p=cm]'));
    D().querySelector('[data-p=cmopen]').click(); await wait(200);
    ok('Un clic déplie le bloc complet', !!D().querySelector('#cmbox [data-p=cm]'));
  } else console.log('  (compte avec connexions : bloc toujours affiché)');
  A.eval("closePanel(true)");

  console.log('— 3. Boîte de confirmation (remplace confirm / prompt)');
  A.eval('window.__askUI = true; window.__r = undefined;');
  A.eval("ask('Supprimer ceci ?', { ok: 'Supprimer', danger: 1 }).then(v => { window.__r = v; })"); await wait(100);
  const dlg = D().getElementById('ask-dlg');
  ok('La boîte s\'ouvre avec le texte et les 2 boutons', !!dlg && dlg.open && /Supprimer ceci/.test(dlg.textContent) && dlg.querySelectorAll('[data-ask]').length === 2);
  ok('Le focus est sur « Annuler » (Entrée ne détruit rien)', D().activeElement && D().activeElement.dataset.ask === '0');
  dlg.querySelector('[data-ask="0"]').click(); await wait(50);
  ok('Annuler → faux, boîte fermée', A.eval('window.__r') === false && !dlg.open);
  A.eval("ask('Supprimer ceci ?', { ok: 'Supprimer' }).then(v => { window.__r = v; })"); await wait(50);
  dlg.querySelector('[data-ask="1"]').click(); await wait(50);
  ok('Confirmer → vrai', A.eval('window.__r') === true && !dlg.open);

  console.log('— 4. Mot à retaper');
  A.eval("ask('Tape SUPPRIMER', { ok: 'Supprimer', type: 'SUPPRIMER' }).then(v => { window.__r = v; })"); await wait(50);
  const yes = dlg.querySelector('[data-ask="1"]'), inp = dlg.querySelector('#ask-in');
  ok('Bouton bloqué au départ', yes.disabled);
  inp.value = 'supp'; inp.dispatchEvent(new A.window.Event('input')); ok('Toujours bloqué avec un mot incomplet', yes.disabled);
  inp.value = 'supprimer'; inp.dispatchEvent(new A.window.Event('input')); ok('Débloqué avec le bon mot', !yes.disabled);
  yes.click(); await wait(50); ok('Réponse vraie', A.eval('window.__r') === true);

  console.log('— 5. Message d\'information (un seul bouton)');
  A.eval("ask('Fini.', { info: 1 }).then(v => { window.__r = v; })"); await wait(50);
  ok('Un seul bouton', dlg.querySelectorAll('[data-ask]').length === 1);
  dlg.querySelector('[data-ask="1"]').click(); await wait(50);

  console.log('— 6. « Tout effacer » passe par la boîte');
  const n0 = A.eval('Object.keys(S.months).length');
  A.eval("const b = document.createElement('button'); b.dataset.a = 'reset'; b.id = 'tb'; document.body.append(b)");
  D().getElementById('tb').click(); await wait(100);
  ok('La boîte s\'ouvre', dlg.open && /Effacer TOUT/.test(dlg.textContent));
  dlg.querySelector('[data-ask="0"]').click(); await wait(200);
  ok('Annuler : rien n\'est effacé', A.eval('Object.keys(S.months).length') === n0 && A.eval("month().expenses.some(e => e.id === 'p2')"));
  D().getElementById('tb').click(); await wait(100);
  dlg.querySelector('[data-ask="1"]').click(); await wait(400);
  ok('Confirmer : budget remis à zéro', !A.eval("month().expenses.some(e => e.id === 'p2')"));
  end();
});
