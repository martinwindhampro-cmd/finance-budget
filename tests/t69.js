// v57 : liste de titres (ETF, actions), courbes graduées, titres suivis, règle du PEA, actions en dollars, onglet « Titres » de l'administration
const { wait, ok, world, login, end, run, click, type, change, J, $q, text } = require('./lib.js'), fs = require('fs'), path = require('path');
const S = world(process.argv[2]), ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), S);
const FILE = fs.readFileSync(path.join(path.dirname(process.argv[2]), 'titres.json'), 'utf8'), LIST = JSON.parse(FILE);
const D0 = Date.UTC(1899, 11, 30), now = new Date(), day = n => Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - D0) / 864e5) - n, stamp = 'm' + (day(0) * 1440 + 750);
const an = (a, b) => Array.from({ length: 52 }, (_, i) => day((51 - i) * 7 + 3) + ':' + String(Math.round((a + (b - a) * i / 51) * 100) / 100).replace('.', ',')).join('|');
const ROWS = { 'CURRENCY:USDEUR': ['0,8', '', 'EUR', '', ''], 'EPA:WPEA': ['7,3', '7,27', 'EUR', an(6, 7.2), day(20) + ':7|' + day(10) + ':7,1|' + day(1) + ':7,27'], 'EPA:AI': ['180', '182', 'EUR', an(200, 181), ''], 'AAPL': ['250', '240', 'USD', an(200, 245), ''], 'EPA:PE500': ['55', '54', 'EUR', '', ''], 'EPA:NEUFX': ['10', '10', 'EUR', '', ''] };
const answer = u => { const q = decodeURIComponent(/[?&]tq=([^&]*)/.exec(u)[1]), cols = /select ([A-H,]+)/.exec(q)[1].split(','), cs = [...q.matchAll(/A='([^']+)'/g)].map(m => m[1]), H = { A: 'code', B: 'cours', C: 'heure', D: 'veille', E: 'devise', F: 'an', G: 'mois' };
  const cell = (c, r) => ({ A: c, B: r[0], C: stamp, D: r[1], E: r[2], F: r[3], G: r[4] });
  return [cols.map(c => `"${H[c]}"`).join(','), ...Object.entries(ROWS).filter(([c]) => !cs.length || cs.includes(c)).map(([c, r]) => cols.map(k => `"${cell(c, r)[k]}"`).join(','))].join('\n'); };
const feed = w => { w.__urls = []; w.fetch = u => { u = String(u); w.__urls.push(u); if (/titres\.json/.test(u)) return w.__noList ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(FILE)) });
  if (/docs\.google/.test(u)) return w.__sheetDown ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true, text: () => Promise.resolve(answer(u)) }); return Promise.resolve({ ok: true, json: () => Promise.resolve({ date: '2026-11-30', rates: { USD: 1.25 } }) }); }; };
const sp = s => s.replace(/\s/g, ' ');
run(async () => {
  console.log('— 1. La liste du site');
  const I = LIST.items, codes = I.map(x => x[0]);
  ok('Plus de 1 200 titres, codes uniques et propres', I.length > 1200 && new Set(codes).size === I.length && codes.every(c => /^[A-Z0-9][A-Z0-9.]{0,13}$/.test(c)), I.length);
  ok('Aucune action américaine annoncée éligible au PEA', I.filter(x => /\.US$/.test(x[0])).every(x => x[4] === 0));
  ok('Noms sans HTML', !I.some(x => /[<>"]/.test(x[1])));

  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne')); feed(A); ev('tiNo = 0; PX = null');
  const form = async o => { for (const [k, v] of Object.entries(o)) $q(A, k).value = v; $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(60); };
  ev("userMut(() => { accs().push({ id: 'p', name: 'PEA', type: 'PEA', bank: 'B', rate: 0, hist: { [nowK()]: 500 } }); }, false); go('epargne')"); await wait(400);

  console.log('— 2. Accueil et recherche');
  await click(A, '#v-epargne [data-a="pea-open"]'); ok('v67 : les titres suivis et la recherche sont dans la fiche du PEA', V().includes('Titres suivis') && ev('tiAll().length') >= I.length, ev('tiAll().length'));
  ok('Courbe présente même avec un seul solde', !!$q(A, '.hero .crv.flat') && V().includes('Ta courbe démarre aujourd’hui'));
  await click(A, '[aria-label="Titres suivis"] [data-a="ti-list"]'); ok('30 titres affichés, puis « Afficher plus »', A.document.querySelectorAll('#ti-l .trow').length === 30); await click(A, '[data-a="ti-morel"]'); ok('… 60', A.document.querySelectorAll('#ti-l .trow').length === 60);
  await type(A, '#ti-q', 'air liquide'); ok('Recherche par nom', /^AI/.test(text(A, '#ti-l .trow')));
  await type(A, '#ti-q', 'aapl'); ok('Action américaine : cours converti en euros (250 $ × 0,8)', sp(text(A, '#ti-l .trow')).includes('200,00 €'), text(A, '#ti-l .trow'));
  await click(A, '[data-a="ti-flt"][data-v="pea"]'); ok('Filtre PEA : jamais une action américaine', !$q(A, '#ti-l .trow'));
  await type(A, '#ti-q', ''); ok('… seulement les titres dont l’éligibilité est connue', [...A.document.querySelectorAll('#ti-l [data-a="ti-open"]')].every(b => ev(`tiOf('${b.dataset.c}').pea`) === 1));
  await click(A, '[data-a="ti-flt"][data-v=""]');

  console.log('— 3. Fiche et courbe');
  await type(A, '#ti-q', 'wpea'); await click(A, '[data-a="ti-open"][data-c="WPEA"]'); await wait(500);
  ok('Montants à gauche, pourcentages à droite, dates en bas', A.document.querySelectorAll('.crv-y span').length >= 3 && [...A.document.querySelectorAll('.crv-y span')].every(x => /€$/.test(x.textContent)) && /0 %/.test(text(A, '.crv-z')) && A.document.querySelectorAll('.crv-x span').length >= 4, text(A, '.crv'));
  ok('Évolution en euros et en %', /▲ \+[\d,]+ € \(\+[\d,]+ %\) en six mois/.test(sp(text(A, '#v-epargne .hdelta'))), text(A, '#v-epargne .hdelta'));
  await click(A, '[data-a="ti-per"][data-v="1M"]'); ok('Période d’un mois : dates au jour', /\d+(er)? \S+/.test(text(A, '.crv-x span')) && /en un mois/.test(text(A, '#v-epargne .hdelta')));
  { const p = $q(A, '.crv-p'); p.getBoundingClientRect = () => ({ left: 0, width: 100, right: 100, top: 0, height: 100 }); p.dispatchEvent(Object.assign(new A.MouseEvent('pointermove', { bubbles: true, clientX: 0 }), {})); await wait(20);
    ok('Toucher la courbe : valeur et date du point', / au \d/.test(text(A, '#v-epargne .hdelta')) && sp(text(A, '#v-epargne .hero .v')) !== '7,30 €', text(A, '#v-epargne .hdelta')); A.document.body.dispatchEvent(new A.MouseEvent('pointermove', { bubbles: true })); ok('… puis retour au cours du moment', sp(text(A, '#v-epargne .hero .v')) === '7,30 €'); }
  ok('Éligible au PEA : écrit parce que connu', V().includes('Éligible'));
  await click(A, '[data-a="ti-fav"]'); ok('Titre suivi', J(A, 'U.fav').join() === 'WPEA');
  await click(A, '[data-a="etf-buy"]'); await form({ '#etf-qt': '10', '#etf-pr': '7' }); ok('Achat depuis la fiche', J(A, 'accs()[0].pf').cash === 430 && J(A, 'accs()[0].pf').lines[0].code === 'WPEA' && ev('UI.pea') === 'p');

  console.log('— 4. Action américaine et PEA');
  ev("savAction('ti-open','',0,{dataset:{c:'AAPL.US'}})"); await wait(500); ok('Fiche : compte-titres seulement, cours en dollars rappelé', V().includes('Non, compte-titres seulement') && V().includes('250 $') && V().includes('200,00 €'), V());
  ok('Courbe convertie en euros', ev("hiPts('AAPL.US')[0].v") === 160, ev("hiPts('AAPL.US')[0].v"));
  const c0 = A.confirm; let asked = ''; A.confirm = m => { asked = m; return false; }; await click(A, '[data-a="etf-buy"]'); await wait(50); ok('Achat dans un PEA : refusé et expliqué', /pas éligible au PEA/.test(asked) && J(A, 'accs()[0].pf').lines.length === 1, asked); A.confirm = c0;
  ev("userMut(() => { accs().push({ id: 'c', name: 'CTO', type: 'CTO', bank: 'B', rate: 0, hist: { [nowK()]: 1000 } }); }, false)"); await click(A, '[data-a="etf-buy"]'); await form({ '#etf-qt': '2', '#etf-pr': '190' });
  ok('Avec un compte-titres : rangé dedans', J(A, 'accs()[1].pf').cash === 620 && ev('pfVal(accs()[1])') === 1020 && J(A, 'accs()[0].pf').lines.length === 1);
  await wait(900);

  console.log('— 5. Titres suivis sur deux appareils');
  const B = await login(S, 'robin', 'uA'); feed(B); await wait(500); ok('Le 2e appareil a le même suivi', J(B, 'U.fav').join() === 'WPEA');
  ev("userMut(() => { U.fav = ['WPEA', 'AI']; }, false)"); B.eval("userMut(() => { U.fav = ['PE500']; }, false)"); await wait(1600);
  ok('Ajouts gardés, retrait respecté', J(A, 'U.fav').sort().join() === 'AI,PE500' && J(B, 'U.fav').sort().join() === 'AI,PE500', ev('U.fav.join()') + ' / ' + B.eval('U.fav.join()'));
  ok('L’appli garde ses propres relevés des titres détenus', J(A, 'U.pxw').some(z => z.id === 'WPEA' && Object.values(z.h)[0] === 7.3), ev('JSON.stringify(U.pxw)'));
  ev("HI = {}; U.pxw.find(z => z.id === 'WPEA').h = { '2026-01-05': 6, '2026-01-12': 6.2 }"); ok('… utilisés si l’historique de la feuille s’arrête', ev("hiPts('WPEA')[0].v") === 6);

  console.log('— 6. Administration');
  S.store.set('admins/uR', { ok: true }); const R = await login(ADM, 'boss', 'uR'); feed(R); await wait(400); const tit = () => S.store.get('config/titres');
  await click(R, '[data-a="tab"][data-v="tit"]'); await wait(500); ok('Compteurs : titres proposés, sans cours', sp(text(R, '#tt')).includes(I.length.toLocaleString('fr-FR').replace(/\s/g, ' ') + 'titres proposés') && /sans cours/.test(text(R, '#tt')), text(R, '#tt'));
  await type(R, '#ttq', 'wpea'); ok('Recherche et cours', sp(text(R, '#tb')).includes('7,30 €'));
  await click(R, '[data-a="tit-edit"]'); await type(R, '#t_name', 'MSCI World <b>PEA'); await click(R, '#dlg [data-k="1"]'); await wait(500);
  ok('Nom corrigé : enregistré, sans HTML', tit().v === 1 && tit().items[0].c === 'WPEA' && tit().items[0].name === 'MSCI World bPEA' && tit().items[0].top === true, JSON.stringify(tit()));
  ok('… visible tout de suite dans l’appli', (await wait(100), ev("tiOf('WPEA').name") === 'MSCI World bPEA'));
  await type(R, '#ttq', 'pe500'); await click(R, '[data-a="tit-off"][data-id="PE500"]'); await wait(500); ok('Masqué : retiré de la recherche de l’appli', !ev("tiAll().some(t => t.c === 'PE500')") && tit().v === 2);
  await click(R, '[data-a="tit-add"]'); await type(R, '#t_c', 'epa:neufx'); await type(R, '#t_name', 'Fonds neuf'); await click(R, '#dlg [data-k="1"]'); await wait(500); ok('Titre ajouté : dans l’appli avec son cours', ev("tiOf('NEUFX').name") === 'Fonds neuf' && ev("pxLive('NEUFX').p") === 10 && ev("tiAll().filter(t => t.c === 'NEUFX').length") === 1);
  await click(R, '[data-a="tit-add"]'); await type(R, '#t_c', 'MSFTX'); await type(R, '#t_name', 'X'); $q(R, '#t_pea').value = '1'; await click(R, '#dlg [data-k="1"]'); ok('Action américaine « éligible au PEA » : refusé', !$q(R, '#t_err').hidden && tit().v === 3); $q(R, '#dlg').close();
  S.store.set('config/titres', { ...tit(), v: 9 }); await click(R, '[data-a="tit-off"][data-id="PE500"]'); await wait(500); ok('Modifié ailleurs entre-temps : rien n’est écrasé', tit().v === 9);
  await change(R, '#ttf', 'nopx'); await type(R, '#ttq', ''); ok('Filtre « Sans cours »', R.document.querySelectorAll('#tb .pill.off').length > 10);

  console.log('— 7. Pannes');
  const C = S.client('robin2'); C.localStorage.clear(); feed(C); C.__noList = C.__sheetDown = true; await wait(20); C.__login({ uid: 'uA', email: 'robin@test.fr', emailVerified: true }); await wait(700); C.eval("go('epargne')"); await wait(500);
  ok('Sans liste ni feuille : l’épargne s’affiche avec le dernier cours connu', C.eval('pxOf(accs()[0], accs()[0].pf.lines[0]).p') === 7.3 && !!$q(C, '.savhero') && C.eval('tiAll().length') >= 20);
  end();
});
