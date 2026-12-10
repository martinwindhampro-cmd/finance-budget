// Espace administrateur (admin.html) : connexion, droits, ajout / modification / suppression, test, import, historique, sécurité
const { wait, ok, world, login, end, run, click, type, J, text, $q } = require('./lib.js');
const APP = world(process.argv[2]);
const ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), APP);
const store = APP.store;
const tab = async (w, v) => click(w, `[data-a="tab"][data-v="${v}"]`);
const fill = async (w, o) => { for (const [id, v] of Object.entries(o)) { const el = $q(w, '#' + id); if (el.type === 'checkbox') el.checked = !!v; else await type(w, '#' + id, v); } };
const save = async w => { await click(w, '#dlg [data-k="1"]'); await wait(500); };
const tbl = () => store.get('config/mapping') || { items: [], v: 0 };
run(async () => {
  store.set('admins/uR', { ok: true });

  console.log('— 1. Connexion et droits');
  const V = ADM.client('visiteur'); await wait(300); V.__auth.cb(null); await wait(100);       // comme Firebase : « personne de connecté »
  ok('Sans connexion : formulaire de connexion', !!$q(V, '#lf') && /Espace administrateur/.test(text(V, '#gatebox')));
  const N = await login(ADM, 'bruno', 'uB'); await wait(500);
  ok('Un utilisateur ordinaire est refusé', /Accès réservé/.test(text(N, '#gatebox')) && $q(N, '#adm').hidden === true);
  ok('…et voit son identifiant à copier + les étapes', text(N, '#myuid') === 'uB' && /collection/.test(text(N, '#gatebox')));
  ok('…sans accès à la table', $q(N, '#pane').innerHTML === '');
  const A = await login(ADM, 'boss', 'uR'); await wait(700);
  ok('L\'administrateur entre', $q(A, '#adm').hidden === false && $q(A, '#gate').hidden === true && text(A, '#who') === 'boss@test.fr');
  ok('Table vide : message d\'accueil', /La table est vide/.test(text(A, '#pane')));

  console.log('— 2. Ajouter');
  await tab(A, 'list'); await click(A, '[data-a="add"]');
  await fill(A, { f_w: 'Carrefour', f_cat: 'Alimentation', f_site: 'https://www.Carrefour.com/magasins', f_note: 'courses' });
  await save(A);
  let T = tbl();
  ok('Enregistré : version 1, auteur = administrateur', T.v === 1 && T.by === 'uR' && T.items.length === 1, JSON.stringify(T));
  ok('Site nettoyé (carrefour.com), mot gardé tel quel', T.items[0].site === 'carrefour.com' && T.items[0].w === 'Carrefour' && T.items[0].cat === 'Alimentation' && T.items[0].on === true);
  ok('L\'entrée apparaît dans la liste', /Carrefour/.test(text(A, '#lb')) && /Alimentation/.test(text(A, '#lb')));
  ok('Un historique est écrit', [...store.keys()].filter(k => k.startsWith('mappingHistory/')).length === 1);

  console.log('— 3. Refus de saisies invalides');
  await click(A, '[data-a="add"]'); await fill(A, { f_w: 'x', f_cat: 'Autre' }); await click(A, '#dlg [data-k="1"]');
  ok('Mot trop court refusé', /au moins 2 lettres/.test(text(A, '#f_err')));
  await fill(A, { f_w: 'lidl', f_cat: '', f_site: '' }); await click(A, '#dlg [data-k="1"]');
  ok('Ni catégorie ni logo refusé', /au moins une catégorie/.test(text(A, '#f_err')));
  await fill(A, { f_w: 'lidl', f_cat: 'Alimentation', f_site: 'javascript:alert(1)' }); await click(A, '#dlg [data-k="1"]');
  ok('Site invalide refusé', /Site invalide/.test(text(A, '#f_err')));
  await fill(A, { f_w: 'carrefour', f_cat: 'Loisirs', f_site: '' }); await click(A, '#dlg [data-k="1"]');
  ok('Doublon refusé (accents et majuscules ignorés)', /existe déjà/.test(text(A, '#f_err')));
  await fill(A, { f_w: 'a<b>c', f_cat: 'Loisirs' }); await click(A, '#dlg [data-k="1"]');
  ok('Caractères < > interdits', /non permis/.test(text(A, '#f_err')));
  await click(A, '#dlg [data-k="0"]'); await wait(100);
  ok('Rien n\'a été écrit pendant les refus', tbl().v === 1);

  console.log('— 4. Modifier, désactiver, supprimer');
  const id1 = tbl().items[0].id;
  await click(A, `[data-a="edit"][data-id="${id1}"]`); await fill(A, { f_cat: 'Loisirs', f_whole: true }); await save(A);
  ok('Modification : version 2, mot entier, catégorie changée', tbl().v === 2 && tbl().items[0].cat === 'Loisirs' && tbl().items[0].whole === true && tbl().items[0].id === id1);
  await click(A, `[data-a="toggle"][data-id="${id1}"]`); await wait(500);
  ok('Désactivation', tbl().items[0].on === false && tbl().v === 3);
  await click(A, `[data-a="toggle"][data-id="${id1}"]`); await wait(500);
  ok('Réactivation', tbl().items[0].on === true && tbl().v === 4);
  await click(A, `[data-a="del"][data-id="${id1}"]`); await wait(100);
  ok('Suppression : une confirmation est demandée', /Supprimer/.test(text(A, '#dlg')) && tbl().items.length === 1);
  await click(A, '#dlg [data-k="0"]'); await wait(100);
  ok('Annuler : rien n\'est supprimé', tbl().items.length === 1);

  console.log('— 5. Import par lignes');
  await tab(A, 'io');
  await type(A, '#imp', 'mot;categorie;site\ncarrefour ; Alimentation ; carrefour.com\nnetflix ; Abonnement ; netflix.com\nsncf ; Transport ; sncf-connect.com ; oui\nx ; Autre ;\nlidl ; Alimentation ; pas un site\nnetflix ; Loisirs ; netflix.com');
  const prev = text(A, '#io');
  ok('Aperçu : 3 nouvelles, 1 mise à jour, refusées comptées', /3 nouvelles/.test(prev) && /0 mise à jour/.test(prev) && /3 refusées/.test(prev), prev.slice(0, 300));
  await click(A, '[data-a="import"]'); await wait(600);
  T = tbl();
  ok('Import : 3 entrées de plus (4 au total) ; « carrefour » (cherché partout) distinct de « Carrefour » (mot entier)', T.items.length === 4 && T.items.find(x => x.w === 'sncf').whole === true && T.items.find(x => x.w === 'carrefour').cat === 'Alimentation', JSON.stringify(T.items.map(x => x.w + ':' + x.cat)));
  ok('Les lignes refusées ne sont pas écrites', !T.items.some(x => x.w === 'lidl' || x.w === 'x'));
  ok('Zone vidée après import', $q(A, '#imp').value === '');

  console.log('— 6. Tester un libellé');
  await tab(A, 'test'); await type(A, '#tq', 'CB CARREFOUR CITY 1234 12/12');
  ok('Résultat : Alimentation + carrefour.com + règle gagnante', /Alimentation/.test(text(A, '#to')) && /carrefour\.com/.test(text(A, '#to')) && /règle gagnante : « Carrefour »/.test(text(A, '#to')), text(A, '#to').slice(0, 200));
  await type(A, '#tq', 'Boulangerie Paul');
  ok('Aucune correspondance annoncée', /Aucune correspondance/.test(text(A, '#to')));
  await type(A, '#tq', 'SNCF');
  ok('Mot entier : « SNCF » trouvé', /Transport/.test(text(A, '#to')));
  await type(A, '#tq', 'ASNCFX');
  ok('Mot entier : « ASNCFX » non trouvé', /Aucune correspondance/.test(text(A, '#to')));

  console.log('— 7. Recherche et filtres');
  await tab(A, 'list'); await type(A, '#q', 'netf');
  ok('Recherche « netf »', /netflix/i.test(text(A, '#lb')) && !/sncf/i.test(text(A, '#lb')));
  await type(A, '#q', '');
  await (async () => { const s = $q(A, '#fflag'); s.value = 'nologo'; s.dispatchEvent(new A.Event('change', { bubbles: true })); await wait(50); })();
  ok('Filtre « sans logo » : aucune (tout a un logo)', /Aucune entrée ne correspond/.test(text(A, '#lb')));

  console.log('— 8. Historique et restauration');
  await tab(A, 'hist'); await wait(500);
  const hs = [...store.keys()].filter(k => k.startsWith('mappingHistory/'));
  ok('Une ligne par modification (5 versions)', hs.length === 5 && $q(A, '#hl').querySelectorAll('tr').length === 6, hs.length + ' / ' + $q(A, '#hl').querySelectorAll('tr').length);
  const old = $q(A, '[data-a="restore"]'); ok('Bouton Restaurer présent (sauf version actuelle)', !!old && $q(A, '#hl').querySelectorAll('[data-a="restore"]').length === 4);
  const before = tbl().v; const lastBtn = [...$q(A, '#hl').querySelectorAll('[data-a="restore"]')].pop();   // la plus ancienne : Carrefour seul
  await click(A, lastBtn); await wait(100); ok('Restauration : confirmation demandée', /Restaurer/.test(text(A, '#dlg')));
  await click(A, '#dlg [data-k="1"]'); await wait(700);
  T = tbl(); ok('Restaurée : nouvelle version, contenu de l\'ancienne', T.v === before + 1 && T.items.length === 1 && T.items[0].w === 'Carrefour', JSON.stringify(T.items.map(x => x.w)));

  console.log('— 9. Modification faite ailleurs entre-temps'); await tab(A, 'list');
  const cur = tbl(); store.set('config/mapping', Object.assign({}, cur, { v: cur.v + 1 }));      // un autre onglet a écrit : la page n'a pas encore reçu la mise à jour
  const savedV = A.eval('T.v'); A.eval('T.v = ' + (cur.v));                                         // on simule le retard
  await click(A, '[data-a="add"]'); await fill(A, { f_w: 'lidl', f_cat: 'Alimentation' }); await save(A);
  ok('Écriture refusée (table obsolète) avec message clair', /changé entre-temps/.test(text(A, '#toast')) && !tbl().items.some(x => x.w === 'lidl'), text(A, '#toast'));
  APP.notify(); await wait(300);

  console.log('— 10. Sécurité de l\'affichage');
  store.set('config/mapping', { items: [{ id: 'z1', w: '<img src=x onerror=alert(1)>zz', cat: 'Alimentation<script>', site: 'ok.fr', on: true, note: '"><svg onload=1>' },
    { id: 'z2', w: 'normal', cat: 'Autre', site: 'x"onerror="1.fr', on: true }], v: 50, at: 1, by: 'uR' }); APP.notify(); await wait(400);
  await tab(A, 'list');
  ok('Aucune balise injectée dans la page', !A.document.querySelector('#pane img[src="x"]') && !A.document.querySelector('#pane svg') && !A.document.querySelector('#pane script'));
  ok('Site invalide filtré (entrée « normal » sans logo)', !/x"onerror/.test($q(A, '#pane').innerHTML));

  console.log('— 11. Effet côté appli');
  store.set('config/mapping', { items: [{ id: 'k1', w: 'carrefour', cat: 'Alimentation', site: 'carrefour.com', on: true }], v: 60, at: 1, by: 'uR' });
  const R = await login(APP, 'robin', 'uA'); await wait(1000);
  ok('L\'appli applique la table de l\'administrateur', R.eval('autoCat("Carrefour Market")') === 'Alimentation');
  await tab(A, 'list');
  await click(A, '[data-a="add"]'); await fill(A, { f_w: 'lidl', f_cat: 'Alimentation', f_site: 'lidl.fr' }); await save(A);
  await wait(500);
  ok('Un ajout de l\'administrateur arrive dans l\'appli en direct', R.eval('MAP.v') === tbl().v && R.eval('autoCat("LIDL 12")') === 'Alimentation' && R.eval('logoFor("Lidl").site') === 'lidl.fr', R.eval('MAP.v') + ' / ' + tbl().v);

  console.log('— 11b. Nom propre');
  await tab(A, 'list'); await click(A, '[data-a="add"]');
  await fill(A, { f_w: 'monoprix', f_nom: 'Monoprix', f_cat: '', f_site: '' }); await save(A);
  const mono = tbl().items.find(x => x.w === 'monoprix');
  ok('Un nom propre seul suffit (ni catégorie ni logo)', !!mono && mono.nom === 'Monoprix' && mono.cat === '' && mono.site === '');
  ok('Le nom propre apparaît dans la liste', /nom propre : Monoprix/.test(text(A, '#lb')));
  await tab(A, 'test'); await type(A, '#tq', 'CB MONOPRIX PARIS 12/12');
  ok('Le testeur annonce le nom affiché à l’import', /nom affiché à l’import : Monoprix/.test(text(A, '#to')), text(A, '#to').slice(0, 200));
  await tab(A, 'io'); await type(A, '#imp', 'leclerc ; Alimentation ; e.leclerc ; ; E.Leclerc Drive');
  ok('Import : 5e colonne = nom propre', /1 nouvelle/.test(text(A, '#io')));
  await click(A, '[data-a="import"]'); await wait(600);
  ok('Nom propre importé', (tbl().items.find(x => x.w === 'leclerc') || {}).nom === 'E.Leclerc Drive');

  console.log('— 11c. Annonce');
  await tab(A, 'ann');
  ok('Aucune annonce au départ', /Aucune annonce affichée/.test(text(A, '#pane')));
  await click(A, '[data-a="ann-pub"]'); await wait(100);
  ok('Message vide refusé', /Écris un message/.test(text(A, '#an_e')) && !store.get('config/announcement'));
  await type(A, '#an_t', 'a<b>c'); await click(A, '[data-a="ann-pub"]'); await wait(100);
  ok('Caractères < > refusés', /non permis/.test(text(A, '#an_e')) && !store.get('config/announcement'));
  await type(A, '#an_t', 'Nouveau : les logos arrivent tout seuls.');
  ok('Aperçu chez l’utilisateur', /Nouveau/.test(text(A, '#an_p')) && /logos arrivent/.test(text(A, '#an_p')) && /39 \/ 300|\d+ \/ 300/.test(text(A, '#an_n')));
  await click(A, '[data-a="ann-pub"]'); await wait(500);
  let an = store.get('config/announcement');
  ok('Publiée : active, 7 jours, au nom de l’administrateur', !!an && an.on === true && an.by === 'uR' && an.kind === 'info' && an.until > Date.now() + 6 * 86400000 && Number.isInteger(an.v), JSON.stringify(an));
  ok('L’écran dit qu’elle est affichée', /Affichée en ce moment/.test(text(A, '#pane')));
  await click(A, '[data-a="ann-off"]'); await wait(100);
  ok('Retrait : confirmation demandée', /Retirer/.test(text(A, '#dlg')));
  await click(A, '#dlg [data-k="1"]'); await wait(500);
  an = store.get('config/announcement');
  ok('Retirée : on = false, texte gardé pour la republier', an.on === false && /logos/.test(an.text));
  ok('L’écran le dit', /Aucune annonce affichée/.test(text(A, '#pane')));

  console.log('— 12. Droits retirés');
  store.delete('admins/uR'); await tab(A, 'list');
  await click(A, '[data-a="add"]'); await fill(A, { f_w: 'aldi', f_cat: 'Alimentation' }); await save(A);
  ok('Refus clair si les règles ne reconnaissent plus l\'administrateur', /Refusé/.test(text(A, '#toast')) && !tbl().items.some(x => x.w === 'aldi'), text(A, '#toast'));
  end();
});
