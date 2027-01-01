// v62 : aucun cours ni nombre de parts arrondi (lecture, stockage, calcul, affichage)
const { wait, ok, world, login, end, run, click, type, J, $q, text } = require('./lib.js');
const sp = s => s.replace(/\s/g, ' '), D0 = Date.UTC(1899, 11, 30), n = new Date(), day = k => Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - D0) / 864e5) - k, stamp = 'm' + (day(0) * 1440 + 750);
const ROWS = { 'CURRENCY:USDEUR': ['0,94832', '', 'EUR', ''], 'EPA:WPEA': ['7,23456', '7,21', 'EUR', [60, 40, 20, 5].map((d, i) => day(d) + ':7,0000' + (i + 1)).join('|')], 'AAPL': ['337,33', '339,98', 'USD', ''] };
run(async () => {
  const A = await login(world(process.argv[2]), 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne'));
  A.fetch = u => /docs\.google/.test(u) ? Promise.resolve({ ok: true, text: () => Promise.resolve((q => [q.map(c => '"' + { A: 'code', B: 'cours', C: 'heure', D: 'veille', E: 'devise', F: 'an', G: 'mois', H: 'cinq ans' }[c] + '"').join(','), ...Object.entries(ROWS).map(([c, r]) => q.map(k => '"' + ({ A: c, B: r[0], C: stamp, D: r[1], E: r[2], F: r[3] }[k] || '') + '"').join(','))].join('\n'))(/select ([A-H,]+)/.exec(decodeURIComponent(u) + 'select A,B,C,D,E')[1].split(','))) }) : Promise.reject(new Error('x'));
  ev('PX = null'); await ev('pxLoad(true)');
  console.log('— Lecture');
  ok('Cours gardé avec toutes ses décimales', ev("pxLive('WPEA').p") === 7.23456, ev("pxLive('WPEA').p"));
  ok('Dollars convertis sans arrondi', Math.abs(ev("pxLive('AAPL.US').p") - 337.33 * 0.94832) < 1e-9 && ev("pxLive('AAPL.US').u") === 337.33, ev("pxLive('AAPL.US').p"));
  ok('Historique : décimales gardées', ev("hiParse('46024:606,75123')[0][1]") === 606.75123);
  console.log('— Affichage');
  ok('5 décimales données, 5 affichées ; 2 au moins', sp(ev('pxTxt(7.23456)')) === '7,23456 €' && sp(ev('pxTxt(6)')) === '6,00 €' && sp(ev('pxTxt(719.32)')) === '719,32 €' && sp(ev('pxTxt(0.5115)')) === '0,5115 €');
  ok('Résultat d’un calcul : 4 décimales à l’écran', sp(ev('pxTxt(319.8967856)')) === '319,8968 €', ev('pxTxt(319.8967856)'));
  ev("userMut(() => { accs().push({ id: 'p', name: 'PEA', type: 'PEA', bank: 'B', rate: 0, hist: { [nowK()]: 1000 } }); }, false); go('epargne')"); await wait(200);
  ev("savAction('ti-open','',0,{dataset:{c:'WPEA'}})"); await wait(300); ok('Fiche : cours exact et évolution à 2 décimales', V().includes('7,23456 €') && V().includes('+0,34 %'), V());
  console.log('— Achat, prix moyen, vente');
  const form = async o => { for (const [k, v] of Object.entries(o)) $q(A, k).value = v; $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(80); }, L = () => J(A, 'accs()[0].pf').lines[0];
  await click(A, '[data-a="etf-buy"]'); ok('Prix proposé : non arrondi', $q(A, '#etf-pr').value === '7,23456', $q(A, '#etf-pr').value);
  await form({ '#etf-qt': '1,234567', '#etf-pr': '7,123456' }); ok('Parts et prix enregistrés tels que saisis', L().qty === 1.234567 && L().pru === 7.123456, JSON.stringify(L()));
  ok('Espèces au centime', J(A, 'accs()[0].pf').cash === 991.21, J(A, 'accs()[0].pf').cash);
  ev("UI.pea='p'; UI.etf=accs()[0].pf.lines[0].id; etfTrade(1)"); await form({ '#f_q': '0,765433', '#f_p': '7,3' });
  ok('Prix moyen calculé sans arrondi', L().qty === 2 && Math.abs(L().pru - (1.234567 * 7.123456 + 0.765433 * 7.3) / 2) < 1e-10, JSON.stringify(L()));
  ok('Performance calculée sur les valeurs exactes', Math.abs(ev('linePct(accs()[0], accs()[0].pf.lines[0])') - (7.23456 / L().pru - 1) * 100) < 1e-9);
  ev('etfTrade(-1)'); await form({ '#f_q': '0,000001', '#f_p': '7,3' }); ok('Vente d’une fraction minuscule : gardée', L().qty === 1.999999, L().qty);
  await wait(900); ok('Enregistré tel quel en ligne', JSON.stringify(J(A, 'Ubase.savAcc')).includes('1.999999'));
  end();
});
