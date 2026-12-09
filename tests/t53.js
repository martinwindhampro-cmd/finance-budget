// Diagnostic : journal d'erreurs, texte copiable, aucune donnée personnelle
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  const A = await login(S, 'robin', 'uA'); await wait(1200);

  console.log('— 1. Le bouton est dans Paramètres › Profil & app');
  A.eval("go('parametres'); UI.pt = 'profil'; render()"); await wait(300);
  const btn = A.document.querySelector('[data-a=diag]');
  ok('Bouton « Copier le diagnostic » présent', !!btn && /Copier le diagnostic/.test(btn.textContent));

  console.log('— 2. Le texte du diagnostic');
  A.eval("mutate(() => { month().expenses.push({ id: 'secret1', name: 'Cadeau pour Marion', amount: 987.65, date: '5', status: 'Payé', cat: 'Loisirs' }); }, false)"); await wait(2200);
  const t = A.eval('diagText()');
  ok('Contient la version', t.includes(A.eval('APP_VERSION')), t.slice(0, 120));
  ok('Contient l\'état de la synchro', /Synchro : tout est envoyé/.test(t));
  ok('Contient l\'état des sauvegardes', /Sauvegarde :/.test(t));
  ok('Contient le nombre de mois et la taille', /\d+ mois · \d+ Ko/.test(t), t.split('\n').find(l => /^Compte/.test(l)));
  ok('« Erreurs récentes : aucune » au départ', /Erreurs récentes : aucune/.test(t));
  ok('Aucun montant, nom de dépense, ni adresse email', !/987|Cadeau|Marion|@test|robin@/i.test(t), t);

  console.log('— 3. Les erreurs sont gardées, sans email');
  A.eval("logErr('essai', new Error('échec pour robin@test.fr'))");
  A.eval("logErr('essai', new Error('échec pour robin@test.fr'))");
  A.eval("noteErr('autre')({ code: 'permission-denied', message: 'refusé' })");
  const t2 = A.eval('diagText()');
  ok('Erreur affichée', /essai : échec pour …@…/.test(t2) && /autre : permission-denied refusé/.test(t2), t2.split('Erreurs')[1]);
  ok('Les répétitions sont regroupées (×2)', /\(×2\)/.test(t2));
  ok('Pas d\'email dans le journal', !/robin@test/.test(t2));
  A.eval("for (let i = 0; i < 40; i++) logErr('boucle', 'e' + i)");
  ok('Journal limité à 15 lignes', A.eval('ERRS.length') === 15);

  console.log('— 4. Les erreurs de la page et les promesses oubliées sont captées');
  A.eval("window.dispatchEvent(new ErrorEvent('error', { message: 'TEST: Boom page', lineno: 42 }))");
  A.eval("window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: new Error('Promesse perdue') }))");
  const t3 = A.eval('diagText()');
  ok('Erreur de page', /page : TEST: Boom page \(ligne 42\)/.test(t3));
  ok('Promesse rejetée', /promesse : Promesse perdue/.test(t3));

  console.log('— 5. La synchro en échec apparaît dans le diagnostic');
  S.fail = 'unavailable'; A.eval("mutate(() => { S.categories.push('Panne'); }, false)"); await wait(2200);
  ok('ÉCHEC (unavailable)', /Synchro : ÉCHEC \(unavailable\)/.test(A.eval('diagText()')));
  S.fail = ''; A.eval("syncRetry()"); await wait(1500);

  console.log('— 6. Copie');
  A.eval("go('parametres'); UI.pt = 'profil'; render()"); await wait(300);
  A.eval("window.__cp = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__cp = t; return Promise.resolve(); } }, configurable: true })");
  A.document.querySelector('[data-a=diag]').click(); await wait(300);
  ok('Le texte est envoyé au presse-papiers', /Suivi dépenses — diagnostic/.test(A.eval('window.__cp') || ''));
  ok('Message de confirmation', /Diagnostic copié/.test(text(A, '#toast') || A.document.body.textContent));
  end();
});
