// v63 : niveau de risque officiel des ETF (1 à 7), avec source et date ; « Non disponible » sinon ; saisie dans l'administration
const { wait, ok, world, login, end, run, click, type, $q, text, J } = require('./lib.js'), fs = require('fs'), path = require('path');
const S = world(process.argv[2]), ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), S), FILE = JSON.parse(fs.readFileSync(path.join(path.dirname(process.argv[2]), 'titres.json'), 'utf8'));
const feed = w => { w.fetch = u => /titres\.json/.test(u) ? Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(FILE))) }) : Promise.reject(new Error('x')); }, sp = s => s.replace(/\s/g, ' ');
run(async () => {
  console.log('— Le fichier');
  const R = Object.entries(FILE.risk), by = new Map(FILE.items.filter(x => x[2] === 'e').map(x => [x[5], x]));
  ok('Chaque niveau : entier de 1 à 7, date et lien de l’émetteur', R.length >= 45 && R.every(([i, [n, d, s]]) => by.has(i) && Number.isInteger(n) && n > 0 && n < 8 && /^2026-\d\d-\d\d$/.test(d) && /^https:\/\/(www\.amundietf\.fr|www\.blackrock\.com|docfinder\.bnpparibas-am\.com)\//.test(s)), R.length);
  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne')), open = async c => { ev(`savAction('ti-open','',0,{dataset:{c:'${c}'}})`); await wait(150); };
  feed(A); ev('tiNo = 0; tiOk = false'); await ev('tiLoad()'); ev("go('epargne')");
  console.log('— La fiche');
  await open('PUST'); ok('PUST : 5 sur 7, source et date', V().includes('Niveau de risque5 sur 7') && V().includes('(12/06/2026)') && /amundietf/.test($q(A, '#v-epargne .kv ~ .note a').href) && text(A, '.risk .on') === '5', V());
  await open('ESE'); ok('Pas de document récent lu : « Non disponible », aucune échelle', V().includes('Niveau de risqueNon disponible') && !$q(A, '.risk'));
  await open('AI'); ok('Action : pas d’indicateur', !V().includes('Niveau de risque'));
  ok('Donnée abîmée : jamais affichée', J(A, "[tiRisk([8,'2026-01-01','']),tiRisk([4.5,'2026-01-01','']),tiRisk([4,'hier','']),tiRisk(null),tiRisk([4,'2026-01-01','javascript:x']).s]").join('|') === '||||');
  console.log('— Administration');
  S.store.set('admins/uR', { ok: true }); const B = await login(ADM, 'boss', 'uR'); feed(B); await click(B, '[data-a="tab"][data-v="tit"]'); await wait(400);
  await type(B, '#ttq', 'FR0011550185'); await click(B, '[data-a="tit-edit"]'); ok('ESE : rien de pré-rempli', $q(B, '#t_risk').value === '');
  $q(B, '#t_risk').value = '5'; await click(B, '#dlg [data-k="1"]'); ok('Sans date : refusé', !$q(B, '#t_err').hidden);
  $q(B, '#t_rd').value = '2026-12-01'; await click(B, '#dlg [data-k="1"]'); await wait(500); await open('ESE'); ok('Avec la date : visible dans l’appli', V().includes('5 sur 7') && V().includes('(01/12/2026)'), V());
  await type(B, '#ttq', 'FR0011871110'); await click(B, '[data-a="tit-edit"]'); ok('PUST : niveau officiel affiché', $q(B, '#t_risk').value === '5' && $q(B, '#t_rd').value === '2026-06-12'); await type(B, '#t_name', 'Nasdaq'); await click(B, '#dlg [data-k="1"]'); await wait(500);
  ok('Changer le nom ne recopie pas le risque', !S.store.get('config/titres').items.find(x => x.c === 'PUST').risk && ev("tiOf('PUST').name") === 'Nasdaq' && ev("riskOf(tiOf('PUST')).n") === 5);
  end();
});
