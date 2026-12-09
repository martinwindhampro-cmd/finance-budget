// Nouvelle version en ligne → bandeau « Recharger » ; appareil trop ancien pour le compte → avertissement
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
const bar = w => { const b = w.document.getElementById('upd-bar'); return b ? b.textContent.replace(/\s+/g, ' ') : null; };
const enLigne = (w, n) => { w.fetch = u => String(u).includes('version.json') ? Promise.resolve({ ok: true, json: () => Promise.resolve({ v: 'x · v' + n, n }) }) : Promise.resolve({ ok: false }); };
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1200);
  const num = A.eval('APP_NUM');
  ok('Numéro de version lu dans APP_VERSION', num >= 43, num);

  console.log('— 1. Rien de nouveau en ligne');
  enLigne(A, num); await A.eval('checkVersion(true)'); await wait(200);
  ok('Pas de bandeau', bar(A) === null, bar(A));

  console.log('— 2. Version plus récente en ligne');
  enLigne(A, num + 1); await A.eval('checkVersion(true)'); await wait(200);
  ok('Bandeau « nouvelle version »', /nouvelle version/i.test(bar(A) || ''), bar(A));
  ok('Avec un bouton Recharger', !!A.document.querySelector('#upd-bar [data-a=reload]'));
  A.eval("render()"); await wait(100);
  ok('Un seul bandeau après un réaffichage', A.document.querySelectorAll('#upd-bar').length === 1);
  let rl = 0; A.eval("window.__rl = 0; reloadApp = function () { window.__rl++; }");
  A.document.querySelector('#upd-bar [data-a=reload]').click(); await wait(200);
  ok('Le bouton lance le rechargement', A.eval('window.__rl') === 1);
  enLigne(A, num); await A.eval('checkVersion(true)'); await wait(100);
  ok('Version en ligne = la mienne : le bandeau disparaît', bar(A) === null || (A.eval('remoteNum') === num && bar(A) === null), bar(A));

  console.log('— 3. Réseau absent / réponse illisible : silence');
  A.fetch = () => Promise.reject(new Error('hors ligne')); await A.eval('checkVersion(true)'); await wait(100);
  ok('Pas de bandeau, pas d\'erreur', bar(A) === null);
  A.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); await A.eval('checkVersion(true)'); await wait(100);
  ok('Réponse sans numéro ignorée', bar(A) === null);

  console.log('— 4. Les données portent la version minimale');
  A.eval("mutate(() => { S.categories.push('Test4'); }, false)"); await wait(2200);
  const acc = A.eval('active'), meta = JSON.parse(S.store.get('accounts/' + acc).meta);
  ok('minV écrit dans le compte (à la première modification)', meta.minV === A.eval('MIN_COMPAT'), meta.minV);

  console.log('— 5. Un compte exige une version plus récente que celle de cet appareil');
  const M2 = Object.assign({}, meta, { minV: num + 5 });
  S.store.set('accounts/' + acc, Object.assign({}, S.store.get('accounts/' + acc), { meta: JSON.stringify(M2) })); S.notify(); await wait(1500);
  ok('Avertissement « trop ancienne »', /trop ancienne/.test(bar(A) || ''), bar(A));
  ok('Les données restent utilisables (pas de blocage)', A.eval("mutate(() => { S.categories.push('Test5'); }, false), S.categories.includes('Test5')") === true);
  await wait(2200);
  const m3 = JSON.parse(S.store.get('accounts/' + acc).meta);
  ok('Mon écriture ne fait pas baisser minV', m3.minV === num + 5 && m3.categories.includes('Test5'), m3.minV);

  console.log('— 6. Déconnecté : pas de bandeau');
  A.eval('logout()'); await wait(600);
  ok('Aucun bandeau', bar(A) === null);
  end();
});
