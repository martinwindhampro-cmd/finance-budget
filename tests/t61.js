// « Mes fonctions » : masquer sans rien supprimer ; ce qui est en cours reste visible ; suit d’un appareil à l’autre
const { wait, ok, world, login, end, run, click, J, $q } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1300);
  const ev = js => A.eval(js), D = A.document;
  const sw = async (k, on) => { ev("go('parametres'); UI.pt = 'profil'; render()"); await wait(80); const c = $q(A, `[data-feat="${k}"]`); c.checked = on; c.dispatchEvent(new A.Event('change', { bubbles: true })); await wait(900); };
  const budgets = async () => { ev("go('budgets')"); await wait(150); return D.getElementById('v-budgets'); };
  const nav = () => D.getElementById('navlist').textContent;
  ev(`mutate(() => { [-1, 0].forEach(d => { const m = month(shiftK(nowK(), d)); [1, 2, 3].forEach(i => m.expenses.push({ id: uid(), name: 'Achat ' + i, amount: 10 + i, date: '2', status: 'Payé', cat: 'Loisirs', isFixed: false, isDivided: false })); }); }, false)`);

  console.log('— 1. Par défaut tout est affiché');
  ev("go('parametres'); UI.pt = 'profil'; render()"); await wait(100);
  ok('La carte « Mes fonctions » montre 5 interrupteurs allumés', D.querySelectorAll('[data-feat]').length === 5 && [...D.querySelectorAll('[data-feat]')].every(c => c.checked));
  let B = await budgets();
  ok('Budgets : remboursements, crédits, voyages', /Remboursements/.test(B.textContent) && /Mes crédits/.test(B.textContent) && !!B.querySelector('#voyages-branche'));
  ok('Onglet Épargne présent', /Épargne/.test(nav()));
  ev("go('mouvements')"); await wait(100);
  ok('Mouvements : bouton « Relevés & pointage »', !!$q(A, '[data-a="bank-check"]'));

  console.log('— 2. Tout éteindre');
  for (const k of ['voyages', 'credits', 'epargne', 'releve', 'partage']) await sw(k, false);
  ok('Préférence enregistrée sur le profil', JSON.stringify([...(S.store.get('users/uA').off || [])].sort()) === JSON.stringify(['credits', 'epargne', 'partage', 'releve', 'voyages']), JSON.stringify(S.store.get('users/uA').off));
  B = await budgets();
  ok('Budgets : plus de remboursements, crédits ni voyages', !/Remboursements|Mes crédits/.test(B.textContent) && !B.querySelector('#voyages-branche'), B.textContent.slice(0, 200));
  ok('Plus d’onglet Épargne', !/Épargne/.test(nav()), nav());
  ev("UI.view = 'epargne'; render()"); await wait(80);
  ok('Un ancien lien vers Épargne ramène à l’accueil', ev('UI.view') === 'accueil');
  ev("go('mouvements')"); await wait(100);
  ok('Plus de bouton « Relevés & pointage »', !$q(A, '[data-a="bank-check"]'));
  ok('Plus de rappel de relevé (santé et messagerie)', !J(A, 'healthChecks().map(x => x.id)').includes('stm') && ev('stmAlerts().length') === 0);
  ev("openPanel('expenses', null)"); await wait(150);
  ok('Nouvelle dépense : pas de bloc « Dépense commune »', !/Dépense commune|Dépense partagée/.test(D.body.querySelector('.pbody, #panel, aside')?.textContent || D.getElementById('cmbox')?.textContent || ''));
  ev('closePanel()'); await wait(80);
  ok('Aucune donnée supprimée', ev('Object.values(S.months).flatMap(m => m.expenses).filter(e => /^Achat/.test(e.name)).length') === 6);

  console.log('— 3. Ce qui est en cours reste visible');
  ev(`mutate(() => { S.loans = [{ id: uid(), name: 'Prêt auto', kind: 'auto', capital: 5000, rate: 3, months: 48, start: shiftK(nowK(), -2), ins: 0, day: 5 }]; }, false)`); await wait(300);
  B = await budgets();
  ok('Un crédit en cours reste affiché même fonction éteinte', /Mes crédits/.test(B.textContent) && /Prêt auto/.test(B.textContent), B.textContent.slice(0, 300));
  ev("go('parametres'); UI.pt = 'profil'; render()"); await wait(100);
  ok('Le réglage explique pourquoi', /reste affiché : 1 crédit en cours/.test($q(A, '#feats').textContent), $q(A, '#feats').textContent);
  ev(`mutate(() => { const t = todayISO(); S.trips = [{ id: uid(), name: 'Rome', from: t, to: t, cur: 'EUR', budget: 0, self: 'm', people: [{ id: 'm', name: 'Moi' }], ext: [] }]; }, false)`); await wait(300);
  B = await budgets();
  ok('Un voyage en cours reste affiché', !!B.querySelector('#voyages-branche') && /Rome/.test(B.textContent));

  ok('Éteint mais en cours : la carte reste, sans bouton pour créer', !B.querySelector('[data-a="loan-new"]') && !B.querySelector('#voyages-branche [data-a="trip-new"]') && !!B.querySelector('#voyages-branche'));

  console.log('— 4. Rallumer, et suivre sur un autre appareil');
  await sw('credits', true); await sw('epargne', true);
  ok('Rallumé : l’onglet Épargne revient', /Épargne/.test(nav()));
  const A2 = await login(S, 'robin', 'uA'); await wait(1600);
  ok('Un deuxième appareil reçoit les mêmes réglages', A2.eval("!featOn('voyages') && !featOn('releve') && featOn('epargne') && featOn('credits')"), A2.eval('JSON.stringify(U.off)'));
  await sw('releve', true); await wait(900);
  ok('Un changement arrive en direct sur le deuxième appareil', A2.eval("featOn('releve')"), A2.eval('JSON.stringify(U.off)'));
  const C = await login(S, 'marie', 'uC'); await wait(1300);
  ok('Les réglages d’une personne ne touchent pas les autres', C.eval("['voyages', 'partage', 'releve'].every(featOn)"));
  end();
});
