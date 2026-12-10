// Espace administrateur : onglets « Abonnements » (catalogue) et « Suggestions » ; boucle complète avec l'appli
const { wait, ok, world, login, end, run, click, type, J, text, $q } = require('./lib.js');
const APP = world(process.argv[2]);
const ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), APP);
const store = APP.store;
const tab = async (w, v) => click(w, `[data-a="tab"][data-v="${v}"]`);
const fill = async (w, o) => { for (const [id, v] of Object.entries(o)) { const el = $q(w, '#' + id); if (el.type === 'checkbox') el.checked = !!v; else await type(w, '#' + id, v); } };
const save = async w => { await click(w, '#dlg [data-k="1"]'); await wait(600); };
const cat = () => store.get('config/catalog') || { items: [], v: 0 };
run(async () => {
  store.set('admins/uR', { ok: true });
  const A = await login(ADM, 'boss', 'uR'); await wait(700);

  console.log('— 1. Catalogue : ajouter');
  await tab(A, 'abo');
  ok('Catalogue vide : message d’accueil', /Le catalogue est vide/.test(text(A, '#ab')));
  await click(A, '[data-a="abo-add"]');
  await fill(A, { g_name: 'Netflix', g_w: 'netflix', g_price: '13,49', g_every: '1', g_cat: 'Abonnement', g_site: 'https://www.netflix.com/fr' }); await save(A);
  let C = cat();
  ok('Enregistré : v1, auteur = administrateur, prix et site nettoyés', C.v === 1 && C.by === 'uR' && C.items.length === 1 && C.items[0].price === 13.49 && C.items[0].site === 'netflix.com' && C.items[0].every === 1, JSON.stringify(C));
  ok('Apparaît dans la liste avec son prix', /Netflix/.test(text(A, '#ab')) && /13,49/.test(text(A, '#ab')));
  await click(A, '[data-a="abo-add"]'); await fill(A, { g_name: 'Amazon Prime', g_w: 'amazon prime', g_price: '69,90', g_every: '12', g_cat: 'Abonnement', g_site: 'amazon.fr' }); await save(A);
  ok('Annuel enregistré (every = 12)', cat().items.some(i => i.name === 'Amazon Prime' && i.every === 12 && i.price === 69.9));
  await click(A, '[data-a="abo-add"]'); await fill(A, { g_name: 'OVH', g_w: 'ovh', g_price: '', g_cat: 'Abonnement' }); await save(A);
  ok('Prix vide = variable (0)', cat().items.some(i => i.name === 'OVH' && i.price === 0) && /variable/.test(text(A, '#ab')));

  console.log('— 2. Refus de saisies invalides');
  await click(A, '[data-a="abo-add"]'); await fill(A, { g_name: 'X', g_w: 'a' }); await click(A, '#dlg [data-k="1"]');
  ok('Mot trop court refusé', /au moins 2 lettres/.test(text(A, '#g_err')));
  await fill(A, { g_name: '', g_w: 'spotify' }); await click(A, '#dlg [data-k="1"]');
  ok('Nom vide refusé', /Écris le nom/.test(text(A, '#g_err')));
  await fill(A, { g_name: 'Spotify', g_w: 'spotify', g_price: 'abc' }); await click(A, '#dlg [data-k="1"]');
  ok('Prix invalide refusé', /Prix invalide/.test(text(A, '#g_err')));
  await fill(A, { g_name: 'Netflix bis', g_w: 'NETFLIX', g_price: '10' }); await click(A, '#dlg [data-k="1"]');
  ok('Mot déjà présent refusé', /existe déjà/.test(text(A, '#g_err')));
  await click(A, '#dlg [data-k="0"]'); await wait(100);
  ok('Rien d’écrit pendant les refus', cat().items.length === 3 && cat().v === 3);

  console.log('— 3. Modifier, désactiver, rechercher, retirer');
  const nid = cat().items.find(i => i.name === 'Netflix').id;
  await click(A, `[data-a="abo-edit"][data-id="${nid}"]`); await fill(A, { g_price: '15,49' }); await save(A);
  ok('Prix modifié', cat().items.find(i => i.id === nid).price === 15.49 && cat().v === 4);
  await click(A, `[data-a="abo-toggle"][data-id="${nid}"]`); await wait(500);
  ok('Désactivé', cat().items.find(i => i.id === nid).on === false);
  await type(A, '#aq', 'prime'); await wait(100);
  ok('La recherche filtre', /Amazon Prime/.test(text(A, '#ab')) && !/Netflix/.test(text(A, '#ab')));
  await type(A, '#aq', ''); await wait(100);
  await click(A, `[data-a="abo-toggle"][data-id="${nid}"]`); await wait(500);

  console.log('— 4. L’appli reçoit le catalogue en direct');
  const U = await login(APP, 'robin', 'uA'); await wait(1300);
  ok('Utilisateur : 3 entrées actives reçues', U.eval('CATA.n') === 3 && U.eval('catFind("PRLV NETFLIX.COM").price') === 15.49, U.eval('JSON.stringify(CATA)'));
  await click(A, `[data-a="abo-del"][data-id="${cat().items.find(i => i.name === 'OVH').id}"]`); await click(A, '#dlg [data-k="1"]'); await wait(600);
  ok('Retiré après confirmation', !cat().items.some(i => i.name === 'OVH') && cat().items.length === 2);
  await wait(500);
  ok('L’utilisateur voit le retrait', U.eval('CATA.n') === 2 && U.eval('catFind("ovh hosting")') === null, U.eval('JSON.stringify(CATA)'));

  console.log('— 5. Suggestions : de l’utilisateur à l’administrateur');
  U.eval(`mutate(() => { const m = month(nowK()); ['Boulangerie Dupont', 'Boulangerie Dupont', 'Garage Martin'].forEach((n, i) => m.expenses.push({ id: uid(), name: n + ' ' + (1000 + i), amount: 5, date: '2', status: 'Payé', cat: i < 2 ? 'Alimentation' : 'Autre', isFixed: false, isDivided: false })); }, false)`);
  await U.eval('helpSend(helpCandidates())'); await wait(700);
  const B = await login(APP, 'marie', 'uC'); await wait(900);
  B.eval(`mutate(() => { month(nowK()).expenses.push({ id: uid(), name: 'Boulangerie Dupont', amount: 3, date: '4', status: 'Payé', cat: 'Alimentation', isFixed: false, isDivided: false }); }, false)`);
  await B.eval('helpSend(helpCandidates())'); await wait(700);
  await tab(A, 'sug'); await wait(700);
  const L = text(A, '#sl');
  ok('L’administrateur voit les libellés, sans montant ni identité', /Boulangerie Dupont/.test(L) && /Garage Martin/.test(L) && !/uA|robin|marie/.test(L));
  ok('Classés par nombre de propositions (Dupont = 2 d’abord)', L.indexOf('Dupont') < L.indexOf('Garage'), L);
  ok('Le compteur de Dupont vaut 2', (store.get('suggestions/boulangerie_dupont') || {}).n === 2);

  console.log('— 6. Créer la règle depuis une suggestion');
  await click(A, '[data-a="sug-rule"][data-id="boulangerie_dupont"]');
  ok('La fenêtre est pré-remplie (catégorie suggérée)', $q(A, '#s_cat').value === 'Alimentation' && /boulangerie dupont/.test($q(A, '#s_w').value));
  await fill(A, { s_w: 'dupont', s_nom: 'Boulangerie Dupont' }); await click(A, '#dlg [data-k="1"]'); await wait(900);
  const T = store.get('config/mapping');
  ok('Règle ajoutée à la table partagée', T && T.items.some(i => i.w === 'dupont' && i.cat === 'Alimentation' && i.nom === 'Boulangerie Dupont'), JSON.stringify(T));
  ok('La suggestion traitée a disparu (base et liste)', !store.has('suggestions/boulangerie_dupont') && !/Dupont/.test(text(A, '#sl')));
  await wait(400);
  ok('L’utilisateur reconnaît maintenant ce libellé (plus proposé)', U.eval('mapCat("Boulangerie Dupont 77")') === 'Alimentation' && !J(U, 'helpCandidates()').some(x => /Dupont/.test(x.label)));

  console.log('— 7. « C’est un abonnement » et « Ignorer »');
  await click(A, '[data-a="sug-abo"][data-id="garage_martin"]');
  ok('La fiche abonnement s’ouvre pré-remplie', $q(A, '#g_name').value === 'Garage Martin' && $q(A, '#g_w').value === 'garage martin');
  await fill(A, { g_name: 'Garage Martin Entretien', g_price: '30' }); await save(A);
  ok('Abonnement ajouté au catalogue, suggestion retirée', cat().items.some(i => i.name === 'Garage Martin Entretien' && i.price === 30) && !store.has('suggestions/garage_martin'));
  U.eval(`mutate(() => { month(nowK()).expenses.push({ id: uid(), name: 'Pizzeria Luigi', amount: 5, date: '2', status: 'Payé', cat: 'Autre', isFixed: false, isDivided: false }); }, false)`);
  U.eval('localStorage.removeItem("helpSent")'); await U.eval('helpSend(helpCandidates())'); await wait(600);
  await tab(A, 'dash'); await tab(A, 'sug'); await click(A, '[data-a="sug-reload"]'); await wait(700);
  await click(A, '[data-a="sug-del"][data-id="pizzeria_luigi"]'); await click(A, '#dlg [data-k="1"]'); await wait(600);
  ok('« Ignorer » supprime la suggestion', !store.has('suggestions/pizzeria_luigi'));

  console.log('— 8. Droits');
  const N = await login(ADM, 'bruno', 'uB'); await wait(500);
  ok('Un utilisateur ordinaire n’accède ni au catalogue ni aux suggestions', $q(N, '#adm').hidden === true && $q(N, '#pane').innerHTML === '');
  end();
});
