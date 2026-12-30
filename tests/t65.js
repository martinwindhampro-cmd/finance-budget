// Aucune saisie perdue : hors ligne, application fermée, deux appareils sur le même mois
const { wait, ok, world, $q, J, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
const add = (w, n, x = '') => w.eval(`mutate(() => { month(nowK()).expenses.push({ id: 'e_${n}', name: '${n}', amount: 10, date: '1', status: 'Payé', cat: 'Autre', isFixed: false, isDivided: false${x} }); }, false)`);
const off = (w, v) => { w.__offline = v; Object.defineProperty(w.navigator, 'onLine', { value: !v, configurable: true }); w.dispatchEvent(new w.Event(v ? 'offline' : 'online')); if (!v) S.notify(); };
const kill = w => { w.dispatchEvent(new w.Event('pagehide')); const ls = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); ls[k] = w.localStorage.getItem(k); } [...S.listeners].forEach(L => { if (L.win === w) S.listeners.delete(L); }); w.__offline = true; return ls; };
const outs = w => Object.keys(w.localStorage).filter(k => k.startsWith('out_'));
async function reopen(ls, offline) { const w = S.client('robin'); Object.entries(ls).forEach(([k, v]) => w.localStorage.setItem(k, v)); await wait(20); w.__login({ uid: 'uA', email: 'robin@test.fr', emailVerified: true }); await wait(600); return w; }
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1000);
  const acc = A.eval('active'), K = A.eval('nowK()'), key = `accounts/${acc}/months/${K}`;
  const srv = () => JSON.parse(S.store.get(key).data).expenses, noms = () => srv().map(e => e.name).sort().join(',');
  A.eval(`mutate(() => { tplAdd('expenses', { tmplId: 'tLoyer', name: 'Loyer', amount: 700, date: '4', cat: 'Logement' }, nowK()); }, false)`);
  add(A, 'depart'); await wait(1200);
  ok('Départ : saisie en base, file d’attente vide', noms() === 'Loyer,depart' && !outs(A).length, noms());

  console.log('— 1. A hors ligne ; B saisit puis se ferme ; A revient');
  off(A, true); add(A, 'A1'); await wait(1000);
  ok('Gardé sur l’appareil, rien envoyé', outs(A).length === 1 && !noms().includes('A1') && A.eval('syncState()') === 'wait');
  let B = await login(S, 'robin', 'uA'); add(B, 'B1'); await wait(1200); kill(B);
  off(A, false); await wait(1200);
  ok('Les deux saisies sont en base', noms() === 'A1,B1,Loyer,depart', noms());
  ok('A affiche les deux, « ✓ », file vide', A.eval("['A1','B1'].every(n => month(nowK()).expenses.some(e => e.name === n))") && A.eval('syncState()') === 'ok' && !outs(A).length);

  console.log('— 2. A hors ligne, application fermée puis rouverte plus tard');
  off(A, true); add(A, 'A2'); A.eval("mutate(() => { month(nowK()).expenses = month(nowK()).expenses.filter(e => e.name !== 'depart'); }, false)");
  const ls = kill(A);
  B = await login(S, 'robin', 'uA'); add(B, 'B2'); B.eval("mutate(() => { month(nowK()).expenses.find(e => e.name === 'B1').amount = 99; }, false)"); await wait(1200); kill(B);
  const A2 = await reopen(ls); await wait(1200);
  ok('Ajout, suppression et modification des deux appareils respectés', noms() === 'A1,A2,B1,B2,Loyer' && srv().find(e => e.name === 'B1').amount === 99, noms());
  ok('File vide après la reprise', !outs(A2).length, outs(A2).join());

  console.log('— 3. Même dépense : modifiée sur A hors ligne, autre dépense sur B');
  off(A2, true); A2.eval("mutate(() => { month(nowK()).expenses.find(e => e.name === 'A1').amount = 55; month(nowK()).bankBalance = 1234; }, false)"); await wait(900);
  B = await login(S, 'robin', 'uA'); add(B, 'B3'); await wait(1200); kill(B); off(A2, false); await wait(1200);
  ok('Montant, solde du 1er et ajout conservés', srv().find(e => e.name === 'A1').amount === 55 && JSON.parse(S.store.get(key).data).bankBalance === 1234 && noms().includes('B3'), noms());

  console.log('— 4. Mois suivant ouvert séparément : pas de charge fixe en double');
  const K1 = A2.eval('shiftK(nowK(), 1)'), key1 = `accounts/${acc}/months/${K1}`;
  const addNext = (w, n) => w.eval(`mutate(() => { month('${K1}').expenses.push({ id: 'n_${n}', name: '${n}', amount: 5, date: '1', status: 'Prévu', cat: 'Autre', isFixed: false }); }, false)`);
  off(A2, true); addNext(A2, 'N_A'); A2.eval(`mutate(() => { month('${K1}').expenses.find(e => e.name === 'Loyer').status = 'Payé'; }, false)`); await wait(900);
  B = await login(S, 'robin', 'uA'); addNext(B, 'N_B'); await wait(1200); kill(B); off(A2, false); await wait(1200);
  const n1 = JSON.parse(S.store.get(key1).data).expenses;
  ok('Un seul loyer, celui qui est payé, et les deux ajouts', n1.filter(e => e.name === 'Loyer').length === 1 && n1.find(e => e.name === 'Loyer').status === 'Payé' && ['N_A', 'N_B'].every(n => n1.some(e => e.name === n)), JSON.stringify(n1.map(e => [e.name, e.status])));

  console.log('— 5. Saisie pendant un envoi lent');
  S.txDelay = 500; add(A2, 'lent1'); await wait(1000); add(A2, 'lent2'); A2.eval("mutate(() => { month(nowK()).expenses.find(e => e.name === 'lent1').amount = 77; }, false)"); await wait(3000); S.txDelay = 0; await wait(800);
  ok('Les deux saisies et la correction arrivent', srv().find(e => e.name === 'lent1')?.amount === 77 && noms().includes('lent2') && A2.eval('syncState()') === 'ok', noms());

  console.log('— 6. Changement de compte sans réseau : envoyé même sans rouvrir le compte');
  const id2 = await A2.eval("createAccount({ name: 'Second' })"); await wait(500);
  off(A2, true); add(A2, 'quitte'); A2.eval(`openAccount('${id2}')`); await wait(500);
  ok('Encore sur l’appareil seulement', !noms().includes('quitte') && outs(A2).length === 1);
  off(A2, false); await wait(1500);
  ok('Envoyé en arrière-plan', noms().includes('quitte') && !outs(A2).length, noms());

  console.log('— 7. Deux appareils en même temps, en ligne');
  A2.eval(`openAccount('${acc}')`); await wait(500); B = await login(S, 'robin', 'uA'); await wait(400);
  add(A2, 'sim_A'); add(B, 'sim_B'); await wait(2000);
  ok('Les deux sont en base et affichées partout', ['sim_A', 'sim_B'].every(n => noms().includes(n) && [A2, B].every(w => w.eval(`month(nowK()).expenses.some(e => e.name === '${n}')`))), noms());
  ok('Aucun doublon', new Set(srv().map(e => e.id)).size === srv().length);
  end();
});
