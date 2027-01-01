// v64 : cinq ans de cours (colonne H de la feuille), signalé quand il y en a moins ; secours sur la colonne d'un an
const { wait, ok, world, login, end, run, click, text, J } = require('./lib.js');
const sp = s => s.replace(/\s/g, ' '), D0 = Date.UTC(1899, 11, 30), n = new Date(), day = k => Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - D0) / 864e5) - k, stamp = 'm' + (day(0) * 1440 + 750);
const wk = (N, a) => Array.from({ length: N }, (_, i) => day((N - 1 - i) * 7 + 3) + ':' + (a + i / 100).toFixed(2).replace('.', ',')).join('|');
const ROWS = { 'EPA:CW8': { B: '700', F: wk(52, 600), H: wk(266, 400) }, 'EPA:WPEA': { B: '7,3', F: wk(52, 6), H: wk(143, 5) }, 'EPA:PE500': { B: '54', F: wk(52, 50), H: '' }, 'EPA:GPEA': { B: '5', F: wk(20, 4), H: wk(20, 4) } };
run(async () => {
  const A = await login(world(process.argv[2]), 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne')), T = { A: 'code', B: 'cours', C: 'heure', D: 'veille', E: 'devise', F: 'an', G: 'mois', H: 'cinq ans' };
  A.fetch = u => { if (!/docs\.google/.test(u)) return Promise.reject(new Error('x')); const q = decodeURIComponent(u), m = /select ([A-H,]+)/.exec(q), c = (m ? m[1] : 'A,B,C,D,E').split(','); return Promise.resolve({ ok: true, text: () => Promise.resolve([c.map(k => '"' + T[k] + '"').join(','), ...Object.entries(ROWS).map(([a, r]) => c.map(k => '"' + ({ A: a, C: stamp, E: 'EUR', ...r }[k] || '') + '"').join(','))].join('\n')) }); };
  ev('PX = null; HI = {}'); await ev('pxLoad(true)'); ev("go('epargne')");
  const open = async c => { ev(`savAction('ti-open','',0,{dataset:{c:'${c}'}})`); await wait(350); }, per = () => [...A.document.querySelectorAll('#v-epargne .cper button')].map(b => b.textContent).join();
  await open('CW8'); ok('Périodes : 1 mois à 5 ans', per() === '1 M,6 M,1 an,5 ans', per()); ok('266 semaines lues', ev("HI.CW8.w.length") === 266);
  await click(A, '[data-a="ti-per"][data-v="5A"]'); ok('5 ans : courbe entière, aucun avertissement', /en cinq ans/.test(text(A, '#v-epargne .hdelta')) && !V().includes('Moins de 5 ans') && ev('CRV.ti.L.length') > 255, text(A, '#v-epargne .hdelta'));
  await open('WPEA'); ok('Titre plus récent : tout est affiché et c’est écrit', V().includes('Moins de 5 ans de cours disponibles') && /depuis le /.test(text(A, '#v-epargne .hdelta')) && ev('CRV.ti.L[0].v') === 5, text(A, '#v-epargne .hdelta'));
  await open('GPEA'); ok('Moins d’un an : signalé aussi', V().includes('Moins de 5 ans') && per() === '1 M,6 M,1 an', per());
  await open('PE500'); ok('Colonne de 5 ans vide : secours sur un an', ev('HI.PE500.w.length') === 52);
  ev('UI.ti=null;UI.tiP=null'); ok('La courbe de l’épargne garde « Tout »', /data-v="T"/.test(ev("curveHTML([{id:'2024-01-01',v:1},{id:'2026-06-01',v:2},{id:todayISO(),v:3}],'T',{id:'x',act:'a'}).html")));
  end();
});
