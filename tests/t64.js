// Administrateur : « À traiter » (suggestions en attente) et liste de départ du catalogue d'abonnements (sans prix inventés)
const { wait, ok, world, login, end, run, click, J, text, $q } = require('./lib.js');
const APP = world(process.argv[2]);
const ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), APP);
const store = APP.store;
run(async () => {
  store.set('admins/uR', { ok: true });
  ['aaa', 'bbb', 'ccc'].forEach((k, i) => store.set('suggestions/' + k, { label: 'Libellé ' + k, cat: '', n: i + 1, at: 1 }));
  store.set('config/catalog', { items: [{ id: 'n1', w: 'netflix', whole: false, name: 'Netflix perso', price: 13.49, every: 1, cat: 'Abonnement', site: 'netflix.com', on: true, note: '' }], v: 1, at: 1, by: 'uR' });
  const B = await login(ADM, 'boss', 'uR'); await wait(900);

  console.log('— 1. À traiter');
  ok('Onglet « Suggestions (3) »', /Suggestions \(3\)/.test(text(B, '#tabs')), text(B, '#tabs'));
  ok('Tableau de bord : 3 libellés proposés', /3 libellés proposés/.test(text(B, '#pane')), text(B, '#pane').slice(0, 200));
  await click(B, '#pane [data-a="tab"][data-v="sug"]'); await wait(300);
  ok('Le bouton ouvre l’onglet Suggestions', /Libellé ccc/.test(text(B, '#pane')));
  await click(B, '[data-a="sug-del"][data-id="ccc"]'); await wait(80); await click(B, '#dlg [data-k="1"]'); await wait(400);
  ok('Le compteur suit', /Suggestions \(2\)/.test(text(B, '#tabs')), text(B, '#tabs'));

  await click(B, '[data-a="tab"][data-v="dash"]');
  store.set('suggestions/ddd', { label: 'Libellé ddd', cat: '', n: 1, at: 2 }); APP.notify(); await wait(300);
  ok('Une proposition arrivée pendant que la page est ouverte est comptée', /Suggestions \(3\)/.test(text(B, '#tabs')) && /3 libellés proposés/.test(text(B, '#pane')), text(B, '#tabs'));
  await click(B, '[data-a="tab"][data-v="sug"]'); await wait(300);
  ok('… et elle est dans la liste', /Libellé ddd/.test(text(B, '#pane')));

  console.log('— 2. Liste de départ du catalogue');
  await click(B, '[data-a="tab"][data-v="abo"]'); await wait(200);
  await click(B, '[data-a="abo-seed"]'); await wait(100);
  const boxes = () => [...B.document.querySelectorAll('#dlg [data-seed]')];
  const n = boxes().length;
  ok('Une liste d’abonnements courants, tous cochés, sans celui déjà présent', n >= 15 && boxes().every(c => c.checked) && !boxes().some(c => c.dataset.seed === 'netflix'), n);
  const sp = boxes().find(c => c.dataset.seed === 'spotify'); sp.checked = false;
  await click(B, '#dlg [data-k="1"]'); await wait(600);
  const items = store.get('config/catalog').items;
  ok('Ajoutés : tous sauf le décoché', items.length === n && !items.some(i => i.w === 'spotify'), items.length + '/' + n);
  ok('Aucun prix inventé, et le mien est conservé', items.filter(i => i.id !== 'n1').every(i => i.price === 0) && items.find(i => i.id === 'n1').price === 13.49);
  await click(B, '[data-a="abo-seed"]'); await wait(100);
  ok('Rouvert : il ne reste que le décoché', boxes().length === 1 && boxes()[0].dataset.seed === 'spotify');
  await click(B, '#dlg [data-k="1"]'); await wait(600);
  ok('Tout ajouté : le bouton disparaît', !$q(B, '[data-a="abo-seed"]'));

  console.log('— 3. Reconnaissance des libellés de banque');
  const find = l => B.eval(`(catMatch(catBuild(CT.items), ${JSON.stringify(l)}) || {}).name || ''`);
  const yes = ['PRLV NETFLIX.COM', 'CB SPOTIFY P1A2B3', 'PRLV FREE MOBILE', 'DISNEY PLUS 12/12', 'PRLV SEPA BASIC FIT', 'AMAZON PRIME FR', 'APPLE.COM/BILL', 'PRLV CANAL+ FRANCE'];
  const no = ['TOTAL ACCESS STATION', 'BOULANGERIE FREDERIC', 'CARREFOUR CITY', 'ORANGERIE DU PARC', 'AMAZON MARKETPLACE', 'CANAL SAINT MARTIN CAFE', 'FREE SHOP AEROPORT', 'PHARMACIE DU CENTRE'];
  ok('Les libellés usuels sont reconnus', yes.every(find), yes.filter(l => !find(l)).join(' | '));
  ok('Les achats ordinaires ne sont pas pris pour des abonnements', no.every(l => !find(l)), no.filter(find).map(l => l + '→' + find(l)).join(' | '));
  end();
});
