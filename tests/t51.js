// Synchro : pastille ✓ / ⏳ / ⚠, échec puis « Réessayer », rien n'est perdu
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
const pill = w => { const b = w.document.getElementById('syncp'); return b ? { hidden: b.hidden, st: b.dataset.st, txt: b.textContent, title: b.title } : null; };
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1200);
  const acc = A.eval('active');
  const dep = (nom, m = 'mois') => A.eval(`mutate(() => { month().expenses.push({ id: '${nom}', name: '${nom}', amount: 12.34, date: '5', status: 'Payé', cat: 'Alimentation', isFixed: false, isDivided: false }); }, false)`);
  const enBase = nom => [...S.store.entries()].some(([p, v]) => p.startsWith(`accounts/${acc}/months/`) && JSON.stringify(v).includes(nom));

  console.log('— 1. Tout va bien');
  await wait(500);
  ok('Pastille visible, « ✓ »', pill(A) && !pill(A).hidden && pill(A).st === 'ok' && pill(A).txt === '✓', JSON.stringify(pill(A)));
  dep('normal1');
  ok('Juste après une saisie : « ⏳ » (envoi en attente)', pill(A).st === 'wait', JSON.stringify(pill(A)));
  await wait(2200);
  ok('Puis « ✓ » une fois envoyé', pill(A).st === 'ok' && enBase('normal1'), JSON.stringify(pill(A)));

  console.log('— 2. Le serveur refuse (panne)');
  S.fail = 'unavailable';
  dep('panne1'); await wait(2200);
  ok('La pastille passe à « ⚠ Réessayer »', pill(A).st === 'err' && /Réessayer/.test(pill(A).txt), JSON.stringify(pill(A)));
  ok('La saisie reste en mémoire sur l\'appareil', A.eval("month().expenses.some(e => e.name === 'panne1')") === true);
  ok('Pas encore dans la base', !enBase('panne1'));
  dep('panne2'); await wait(1500);
  ok('Toujours « ⚠ » après une 2e saisie', pill(A).st === 'err');

  console.log('— 3. Réessayer pendant la panne : toujours en échec, rien de perdu');
  A.eval("document.getElementById('syncp').click()"); await wait(1500);
  ok('Toujours « ⚠ »', pill(A).st === 'err', JSON.stringify(pill(A)));

  console.log('— 4. La panne est finie : « Réessayer » renvoie tout');
  S.fail = '';
  A.eval("document.getElementById('syncp').click()"); await wait(2000);
  ok('« ✓ » revenu', pill(A).st === 'ok', JSON.stringify(pill(A)));
  ok('Les deux saisies de la panne sont en base', enBase('panne1') && enBase('panne2'));

  console.log('— 5. Retour du réseau : renvoi automatique');
  S.fail = 'unavailable'; dep('reseau1'); await wait(2200);
  ok('En échec', pill(A).st === 'err');
  S.fail = ''; A.eval("window.dispatchEvent(new Event('online'))"); await wait(2000);
  ok('Renvoyé tout seul, « ✓ »', pill(A).st === 'ok' && enBase('reseau1'), JSON.stringify(pill(A)));

  console.log('— 6. Refus définitif (droits) : pas de boucle d\'essais');
  S.fail = 'permission-denied'; dep('refus1'); await wait(2200);
  const w0 = S.writes || 0; await wait(6500);
  ok('« ⚠ » et aucun essai automatique', pill(A).st === 'err' && (S.writes || 0) === w0, JSON.stringify(pill(A)));
  S.fail = ''; A.eval("document.getElementById('syncp').click()"); await wait(2000);
  ok('La main revient : « ✓ » et la saisie arrive', pill(A).st === 'ok' && enBase('refus1'));

  console.log('— 7. Un autre appareil reçoit bien tout');
  const B = await login(S, 'robin', 'uA'); await wait(1500);
  ok('Le 2e appareil voit les saisies', ['normal1', 'panne1', 'panne2', 'reseau1', 'refus1'].every(n => B.eval(`month().expenses.some(e => e.name === '${n}')`)));

  console.log('— 8. Déconnecté : pas de pastille');
  A.eval("logout()"); await wait(800);
  ok('Pastille cachée', pill(A).hidden === true, JSON.stringify(pill(A)));
  end();
});
