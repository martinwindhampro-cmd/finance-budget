// v75 : une ancienne version de notre propre envoi, reçue en retard, n'est pas « un autre appareil »
const { wait, ok, world, text, login, end, run } = require('./lib.js');
run(async () => {
  const S = world(process.argv[2]), A = await login(S, 'robin', 'uA'); await wait(1000);
  const E = s => A.eval(s), acc = E('active'), K = E('nowK()'), mk = `accounts/${acc}/months/${K}`, ak = `accounts/${acc}`;
  const add = (w, n) => w.eval(`mutate(() => { month(nowK()).expenses.push({ id: 'e_${n}', name: '${n}', amount: 10, date: '1', status: 'Payé', cat: 'Autre', isFixed: false, isDivided: false }); }, 'Dépense ajoutée : ${n}')`);
  const has = (...L) => L.every(n => E(`month(nowK()).expenses.some(e => e.name === '${n}')`)), toast = () => text(A, '#toast'), fake = () => /autre appareil|Modifié par/.test(toast());
  const fire = () => [...S.listeners].filter(L => L.win === A).forEach(L => L.fire());
  const replay = old => { const now = Object.keys(old).map(k => [k, S.store.get(k)]); Object.entries(old).forEach(([k, v]) => S.store.set(k, v)); fire(); return () => { now.forEach(([k, v]) => S.store.set(k, v)); fire(); }; };      // Firestore livre en retard une version dépassée
  const keep = () => ({ [mk]: S.store.get(mk), [ak]: S.store.get(ak) });

  console.log('— 1. Écho en retard, rien en cours');
  add(A, 'un'); await wait(1100); const v1 = keep(); add(A, 'deux'); await wait(1100);
  let back = replay(v1); ok('Rien ne disparaît, pas de faux message', has('un', 'deux') && !fake(), toast()); ok('« Annuler » toujours possible', E('!!undoSnap') && /Annuler/.test(toast())); back();
  ok('Version à jour reçue : rien ne change', has('un', 'deux') && !fake() && E('!!undoSnap'));

  console.log('— 2. Écho en retard pendant un envoi');
  const v2 = keep(); S.txDelay = 300; add(A, 'trois'); await wait(900); ok('Envoi en cours', E('!!flying')); back = replay(v1); back(); back = replay(v2); back();
  E("late['" + K + "'] = { t: " + JSON.stringify(v2[mk].data) + ", st: stampOf(" + JSON.stringify(v2[mk]) + ") }"); await wait(700); S.txDelay = 0;
  ok('Envoi fini : trois lignes, aucun faux message', has('un', 'deux', 'trois') && !fake() && E('!!undoSnap'), toast()); await wait(900);
  E('undo()'); await wait(1100); ok('Annuler retire seulement la dernière', has('un', 'deux') && !has('trois') && !JSON.parse(S.store.get(mk).data).expenses.some(e => e.name === 'trois'));

  console.log('— 3. Un vrai autre appareil est toujours pris en compte');
  const B = await login(S, 'robin', 'uA'); await wait(600); add(B, 'deB'); await wait(1200); ok('Ajout de l’autre appareil affiché', has('un', 'deux', 'deB'));
  B.eval('undo()'); await wait(1200); ok('L’autre appareil revient à un contenu déjà vu : suivi aussi', !has('deB') && has('un', 'deux'));
  S.txDelay = 250; add(A, 'A4'); add(B, 'B4'); await wait(2600); S.txDelay = 0; await wait(600);
  ok('Saisies simultanées : les deux gardées partout', has('A4', 'B4') && ['A4', 'B4'].every(n => B.eval(`month(nowK()).expenses.some(e => e.name === '${n}')`))); ok('Aucune erreur', !E('ERRS.length'), E('JSON.stringify(ERRS)'));
  end();
});
