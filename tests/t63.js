// « Signaler un problème » : message + diagnostic envoyés à l'administrateur, 5 en attente au plus ; liste côté administrateur
const { wait, ok, world, login, end, run, click, type, J, text, $q } = require('./lib.js');
const APP = world(process.argv[2]);
const ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), APP);
const store = APP.store;
const reps = () => [...store.keys()].filter(k => k.startsWith('reports/')).sort();
run(async () => {
  store.set('admins/uR', { ok: true });
  const A = await login(APP, 'robin', 'uA'); await wait(1300);
  const D = A.document;
  const send = async (msg, diag = true) => {
    await click(A, '[data-a="report"]'); await wait(80);
    await type(A, '#rp_text', msg);
    if (!diag) { const c = $q(A, '#rp_diag'); c.checked = false; c.dispatchEvent(new A.Event('change', { bubbles: true })); }
    await click(A, '#report-dlg [data-r="1"]'); await wait(500);
  };
  A.eval("go('parametres'); UI.pt = 'profil'; render()"); await wait(120);

  console.log('— 1. Depuis l’appli');
  ok('Carte « Un souci ? » : bouton « Signaler un problème »', !!$q(A, '[data-a="report"]') && /Signaler un problème/.test($q(A, '[data-a="report"]').textContent));
  await click(A, '[data-a="report"]'); await wait(80);
  ok('La fenêtre montre ce qui part : adresse email et diagnostic lisible', /adresse email/.test(text(A, '#report-dlg')) && /Version/.test(text(A, '#report-dlg pre')));
  await click(A, '#report-dlg [data-r="1"]'); await wait(200);
  ok('Message vide : rien n’est envoyé', reps().length === 0 && $q(A, '#report-dlg').open);
  await click(A, '#report-dlg [data-r="0"]');
  A.eval(`logErr('test', 'panne pour robin@test.fr')`);
  await send('Le bouton <img src=x onerror=alert(1)> ne répond pas');
  const r = store.get('reports/uA_0');
  ok('Envoyé : message, diagnostic, email, version, date', !!r && JSON.stringify(Object.keys(r).sort()) === JSON.stringify(['at', 'diag', 'email', 'text', 'v']) && r.email === 'robin@test.fr' && /Version/.test(r.diag) && typeof r.at === 'number', JSON.stringify(r));
  ok('Le diagnostic ne contient pas d’adresse email', !/@test/.test(r.diag), r.diag);
  await send('Deuxième souci', false);
  ok('Case décochée : pas de diagnostic', store.get('reports/uA_1')?.diag === '');
  for (let i = 3; i <= 5; i++) await send('Souci numéro ' + i);
  ok('Cinq signalements en attente au plus', reps().length === 5);
  A.__askUI = true;
  await send('Souci numéro 6');
  ok('Le sixième est refusé avec une explication', reps().length === 5 && /déjà 5 signalements/.test(text(A, '#ask-dlg')), text(A, '#ask-dlg'));
  A.eval("$('ask-dlg').close()");

  console.log('— 2. Côté administrateur');
  const B = await login(ADM, 'boss', 'uR'); await wait(900);
  ok('L’onglet « Problèmes » affiche le nombre', /Problèmes \(5\)/.test(text(B, '#tabs')), text(B, '#tabs'));
  ok('Le tableau de bord signale 5 problèmes à traiter', /À traiter/.test(text(B, '#pane')) && /5 problèmes signalés/.test(text(B, '#pane')), text(B, '#pane').slice(0, 200));
  await click(B, '[data-a="tab"][data-v="rep"]'); await wait(200);
  ok('La liste montre message, email et diagnostic', /ne répond pas/.test(text(B, '#pane')) && /robin@test\.fr/.test(text(B, '#pane')) && !!$q(B, '#pane pre'));
  ok('Le texte d’un utilisateur n’est jamais exécuté', !$q(B, '#pane img'));
  ok('Un lien pour répondre par email', /^mailto:robin%40test\.fr|^mailto:robin@test\.fr/.test($q(B, '#pane a[href^="mailto:"]')?.getAttribute('href') || ''));
  await click(B, '[data-a="rep-done"][data-id="uA_0"]'); await wait(80); await click(B, '#dlg [data-k="1"]'); await wait(400);
  ok('« Traité » efface le signalement et le compteur baisse', !store.has('reports/uA_0') && /Problèmes \(4\)/.test(text(B, '#tabs')), text(B, '#tabs'));
  await send('Après le ménage');
  ok('Une place s’est libérée : on peut signaler à nouveau', store.get('reports/uA_0')?.text === 'Après le ménage');

  console.log('— 3. Droits et ménage');
  const C = await login(APP, 'marie', 'uC'); await wait(900);
  const read = await C.eval("db.collection('reports').doc('uA_0').get().then(() => 'lu', e => e.code)"), all = await C.eval("db.collection('reports').get().then(q => q.docs.length)");
  ok('Un utilisateur ordinaire ne peut pas lire les signalements (contrôlé aussi sur l’émulateur)', read === 'permission-denied' && all === 0, read + ' / ' + all);
  await A.eval('reportsWipe(currentUser.uid)'); await wait(300);
  ok('Suppression de profil : mes signalements sont effacés', reps().length === 0, reps().join());
  end();
});
