// Sauvegardes : gros budget (> 1 Mo), archives mensuelles gardées, état visible, ancien format conservé
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
const crypto = require('crypto');
const S = world(process.argv[2]);
const close = w => w.eval("$('dlg').open && $('dlg').close()");
// pad = texte plus ou moins compressible ajouté à chaque mouvement
const remplir = (w, mois, parMois, pad) => w.eval(`mutate(() => { const b = new Date(); for (let m = 0; m < ${mois}; m++) { const d = new Date(b.getFullYear(), b.getMonth() - m, 1), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), mo = month(k);
  for (let i = 0; i < ${parMois}; i++) mo.expenses.push({ id: 'z' + m + '_' + i, name: 'Achat ' + ['Leclerc', 'Carrefour', 'Boulangerie du coin', 'Pharmacie centrale', 'Station Total'][i % 5] + ' ' + (i * 7919 % 1000), amount: Math.round((i * 37 % 8000)) / 100, date: String(1 + i % 28), status: 'Payé', cat: ['Alimentation', 'Logement', 'Transport', 'Loisirs'][i % 4], isFixed: false, isDivided: false, ...(i % 3 ? { site: 'leclerc.fr' } : {}), by: 'robin@test.fr'${pad ? ", note: '" + pad + "'.slice(m * 300 + i * 2, m * 300 + i * 2 + 40)" : ''} }); } }, false)`);
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(800);
  const acc = A.eval('active'); const store = () => [...S.store.keys()].filter(p => p.startsWith(`accounts/${acc}/backups/`));
  const bk = () => store().map(p => [p.split('/').pop(), S.store.get(p)]);

  console.log('— 1. Budget de 5 ans : la sauvegarde dépasse 1 Mo en clair, elle doit quand même réussir');
  await remplir(A, 60, 120); await wait(2500); A.eval('flush()'); await wait(1500);
  const taille = A.eval('snapshot().length');
  ok('Préparation : plus de 1 Mo de données', taille > 1048576, taille);
  const r1 = await A.eval("backupNow('manuelle')"); await wait(300);
  const d1 = bk().find(([id, v]) => v.kind === 'manuelle');
  ok('La sauvegarde réussit', r1 === true && !!d1, JSON.stringify([r1, bk().length]));
  ok('Elle est compressée et sous la limite de Firestore', d1 && !d1[1].budgetData && !!d1[1].budgetGz && JSON.stringify(d1[1]).length < 1048576, d1 && JSON.stringify(d1[1]).length);
  ok('Le document dit combien de mois il contient (pour la liste)', d1 && d1[1].n === 60, d1 && JSON.stringify(Object.keys(d1[1])));

  console.log('— 2. La restaurer rend exactement les mêmes données');
  const avant = A.eval('snapshot()');
  A.eval("mutate(() => { Object.keys(S.months).slice(0, 12).forEach(k => delete S.months[k]); }, false)"); await wait(400);
  ok('Préparation : des mois retirés', A.eval('Object.keys(S.months).length') < 60, A.eval('Object.keys(S.months).length'));
  A.eval("go('parametres'); UI.pt = 'donnees'; render()"); await wait(300);
  await A.eval('listBackups()'); await wait(800);
  ok('La liste affiche « 60 mois » pour cette sauvegarde', /60 mois/.test(text(A, '#bk-list')), text(A, '#bk-list').slice(0, 200));
  await A.eval(`restoreBackup('${d1[0]}')`); await wait(1500);
  ok('Restaurée : mêmes données qu\'avant', A.eval('snapshot()') === avant, A.eval('snapshot().length') + ' / ' + avant.length);

  console.log('— 3. Le téléchargement lit aussi une sauvegarde compressée');
  const lu = await A.eval(`backupText(bkCache['${d1[0]}'])`);
  ok('Texte relu identique', lu === avant, String(lu).length);

  console.log('— 4. Petit budget : format inchangé (lisible par une ancienne version)');
  const B = await login(S, 'marion', 'uB'); await wait(800); const accB = B.eval('active');
  remplir(B, 2, 5); await wait(800);
  await B.eval("backupNow('manuelle')"); await wait(300);
  const pb = [...S.store.entries()].filter(([p]) => p.startsWith(`accounts/${accB}/backups/`)).map(([, v]) => v)[0];
  ok('« budgetData » en clair, pas de version compressée', pb && typeof pb.budgetData === 'string' && !pb.budgetGz, pb && Object.keys(pb).join());

  console.log('— 5. Archive mensuelle gardée à part');
  const ym = new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0');
  await A.eval("dailyBackup()"); await wait(1500);
  const m1 = bk().filter(([id]) => /^M/.test(id));
  ok('Une archive du mois est créée', m1.length === 1 && m1[0][0] === 'M' + ym && m1[0][1].kind === 'mensuelle', JSON.stringify(m1.map(x => x[0])));
  const nb = bk().length; await A.eval("dailyBackup()"); await wait(800);
  ok('Pas de doublon le même jour', bk().length === nb && bk().filter(([id]) => /^M/.test(id)).length === 1, bk().length + ' / ' + nb);
  // 45 anciennes sauvegardes du jour + 3 archives plus anciennes encore
  for (let i = 0; i < 45; i++) S.store.set(`accounts/${acc}/backups/2026-01-${String(i + 1).padStart(2, '0')}x`, { budgetData: '{}', kind: 'quotidienne', by: 'robin@test.fr', createdAt: 1000 + i });
  for (let i = 0; i < 3; i++) S.store.set(`accounts/${acc}/backups/M2025-0${i + 1}`, { budgetData: '{}', kind: 'mensuelle', by: 'robin@test.fr', createdAt: 10 + i });
  await A.eval("backupNow('manuelle')"); await wait(1800);
  const apres = bk();
  ok('Les archives mensuelles survivent au nettoyage', apres.filter(([id]) => /^M/.test(id)).length === 4, JSON.stringify(apres.filter(([id]) => /^M/.test(id)).map(x => x[0])));
  ok('Les autres sont limitées aux 40 plus récentes', apres.filter(([id]) => !/^M/.test(id)).length === 40, apres.filter(([id]) => !/^M/.test(id)).length);

  console.log('— 6. État visible, bon ou mauvais');
  ok('Après une sauvegarde réussie : état « ok »', A.eval('bkState.ok') === true && A.eval('typeof bkState.at') === 'number', A.eval('JSON.stringify(bkState)'));
  A.eval("go('parametres'); UI.pt = 'donnees'; render()"); await wait(300);
  ok('Paramètres › Sauvegardes affiche « ✓ Dernière sauvegarde »', /✓ Dernière sauvegarde/.test(text(A, '#bk-status')), text(A, '#bk-status'));
  // du texte impossible à compresser : même compressé, trop gros pour Firestore
  const alea = crypto.randomBytes(1000000).toString('base64');
  await A.eval(`mutate(() => { Object.keys(S.months).slice(0, 40).forEach((k, i) => { month(k).expenses[0].note = ${JSON.stringify(alea)}.slice(i * 40000, i * 40000 + 40000); }); }, false)`); await wait(2500);
  const r2 = await A.eval("backupNow('manuelle')"); await wait(300);
  ok('Trop gros même compressé : la sauvegarde annonce son échec', r2 === false && A.eval('bkState.ok') === false && /volumineuse/.test(A.eval('bkState.err')), A.eval('JSON.stringify(bkState)'));
  A.eval("render()"); await wait(300);
  ok('Paramètres › Sauvegardes affiche « ⚠ »', /⚠/.test(text(A, '#bk-status')), text(A, '#bk-status'));
  end();
});
