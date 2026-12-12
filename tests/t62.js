// Modèle de départ : onglet administrateur, puis création d’un nouveau profil ; les profils existants ne changent pas
const { wait, ok, world, login, end, run, click, type, J, text, $q } = require('./lib.js');
const APP = world(process.argv[2]);
const ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), APP);
const store = APP.store;
const tab = async (w, v) => click(w, `[data-a="tab"][data-v="${v}"]`);
const set = async (w, id, v) => type(w, '#' + id, v);
const save = async w => { await click(w, '[data-a="dep-save"]'); await wait(600); };
run(async () => {
  store.set('admins/uR', { ok: true });
  const old = await login(APP, 'marie', 'uC'); await wait(1300);
  const oldCats = old.eval('JSON.stringify(S.categories)');
  const A = await login(ADM, 'boss', 'uR'); await wait(700);

  console.log('— 1. Onglet « Nouveaux utilisateurs »');
  await tab(A, 'dep'); await wait(500);
  ok('Le formulaire part des catégories habituelles, non appliqué', /Logement/.test($q(A, '#d_cats').value) && !$q(A, '#d_on').checked && A.document.querySelectorAll('[data-df]').length === 5);
  await set(A, 'd_bud', 'Inconnue ; 10'); await save(A);
  ok('Budget sur une catégorie absente : refusé', /n’est pas dans la liste/.test(text(A, '#d_err')) && !store.has('config/starter'));
  await set(A, 'd_cats', 'Logement\nAlimentation\nAnimaux'); await set(A, 'd_bud', 'Alimentation ; abc'); await save(A);
  ok('Montant invalide : refusé', /montant invalide/.test(text(A, '#d_err')) && !store.has('config/starter'));
  await set(A, 'd_bud', 'Alimentation ; 300\nAnimaux ; 45,50');
  $q(A, '[data-df="voyages"]').checked = false; $q(A, '[data-df="partage"]').checked = false; $q(A, '#d_on').checked = true; await save(A);
  const s = store.get('config/starter');
  ok('Enregistré : catégories, budgets, fonctions éteintes, auteur', s && s.on === true && s.by === 'uR' && s.cats.length === 3 && s.budgets[1].amount === 45.5 && JSON.stringify(s.off) === JSON.stringify(['voyages', 'partage']), JSON.stringify(s));
  await tab(A, 'dash'); await tab(A, 'dep'); await wait(300);
  ok('Rouvert : le modèle enregistré est affiché', /Animaux/.test($q(A, '#d_cats').value) && $q(A, '#d_on').checked && !$q(A, '[data-df="voyages"]').checked);

  console.log('— 2. Un tout nouveau profil le reçoit');
  const N = await login(APP, 'nina', 'uN'); await wait(2500);
  ok('Catégories du modèle (+ « Autre » ajouté)', N.eval('JSON.stringify(S.categories)') === JSON.stringify(['Logement', 'Alimentation', 'Animaux', 'Autre']), N.eval('JSON.stringify(S.categories)'));
  ok('Budgets du modèle pour le mois', N.eval("JSON.stringify(month(nowK()).budgets.map(b => [b.cat, b.amount]))") === JSON.stringify([['Alimentation', 300], ['Animaux', 45.5]]), N.eval('JSON.stringify(month(nowK()).budgets)'));
  ok('Fonctions éteintes au départ', N.eval("!featOn('voyages') && !featOn('partage') && featOn('credits')"), N.eval('JSON.stringify(U.off)'));

  console.log('— 3. Les profils existants ne changent pas');
  const again = await login(APP, 'marie', 'uC'); await wait(1600);
  ok('Mêmes catégories, aucune fonction éteinte', again.eval('JSON.stringify(S.categories)') === oldCats && again.eval("featOn('voyages') && featOn('partage')") && again.eval('S.templates.budgets.length') === 0);

  console.log('— 4. Modèle désactivé');
  await set(A, 'd_cats', 'Logement'); await set(A, 'd_bud', ''); $q(A, '#d_on').checked = false; await save(A);
  const P = await login(APP, 'paul', 'uP'); await wait(2500);
  ok('Nouveau profil : démarrage habituel', P.eval('S.categories.length') === 10 && P.eval('S.templates.budgets.length') === 0 && P.eval("featOn('voyages')"), P.eval('JSON.stringify(S.categories)'));

  console.log('— 5. Droits');
  const B = await login(ADM, 'bruno', 'uB'); await wait(500);
  ok('Un utilisateur ordinaire n’accède pas au modèle', $q(B, '#adm').hidden === true && $q(B, '#pane').innerHTML === '');
  end();
});
