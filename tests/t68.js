// v56 : épargne façon application bancaire, PEA (espèces, ETF, cours automatiques), aucun placement perdu entre deux appareils
const { wait, ok, world, login, end, run, click, type, J, $q, text } = require('./lib.js');
const S = world(process.argv[2]);
const stamp = (d = new Date()) => 'm' + Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12, 30) - Date.UTC(1899, 11, 30)) / 60e3);
let sheet = () => `"code","cours","heure","nom","veille"\n"WPEA","7,3","${stamp()}","iShares MSCI World Swap PEA","7,27"\n"PE500","55,14","${stamp()}","Amundi, ""PEA"" <b>","54,85"\n"NEUF","10","${stamp()}","Fonds ajouté dans la feuille",""\n"bad<x>","5","${stamp()}","x","4"\n"ZERO","#N/A","","",""\n`;
const feed = w => { w.__urls = []; w.fetch = u => { w.__urls.push(u); return /docs\.google/.test(u) ? (w.__sheetDown ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true, text: () => Promise.resolve(sheet()) })) : Promise.resolve({ ok: true, json: () => Promise.resolve({ date: '2026-11-30', rates: { USD: 1.25 } }) }); }; };
const sp = s => s.replace(/\s/g, ' ');
run(async () => {
  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne')), D = () => S.store.get('users/uA'); feed(A);
  const form = async o => { for (const [k, v] of Object.entries(o)) $q(A, k).value = v; $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(60); };

  console.log('— 1. PEA avec des espèces seulement');
  ev("userMut(() => { accs().push({ id: 'p', name: 'PEA Bourso', type: 'PEA', bank: 'Boursorama', rate: 0, hist: { [nowK()]: 50 } }, { id: 'l', name: 'Livret A', type: 'Livret A', bank: 'Boursorama', rate: 1.7, hist: { [shiftK(nowK(), -1)]: 900, [nowK()]: 1000 } }); }, false); go('epargne')"); await wait(60);
  ok('Total 1 050 €, une carte par placement', /1 050,00 €/.test(sp(text(A, '.savhero .v'))) && A.document.querySelectorAll('.scar .scd:not(.add)').length === 2 && V().includes('Prêts à être investis'), V());
  ok('Livret : intérêts du jour et taux sur la carte', /\+0,0[45] € aujourd’hui · 1,7 %/.test(V()), V());
  ok('Hors de l’onglet Épargne et sans titre : la feuille des cours n’est pas appelée', (ev("go('accueil')"), A.__urls.length = 0, ev('PX = null; pxAuto()'), !A.__urls.some(u => /google/.test(u)))); ev("go('epargne')"); await wait(80);
  await click(A, '[data-a="pea-open"]');
  ok('Écran du PEA : 50 € en espèces, invitation', /50,00 €/.test(V()) && V().includes('Disponibles pour acheter') && V().includes('Pas encore de titre'));
  ok('Rien n’est écrit en regardant', !ev('accs()[0].pf'));

  console.log('— 2. Ajouter un ETF');
  await click(A, '.pempty [data-a="ti-list"]'); await wait(60);
  ok('titres.json indisponible : liste de secours, avec les cours', sp(text(A, '#ti-l')).includes('7,30 €') && ev('tiAll().length') === 23, ev('tiAll().length'));
  ok('Un code ajouté dans la feuille apparaît ; une ligne abîmée non', ev("tiOf('NEUF').name") === 'Fonds ajouté dans la feuille' && !ev("'ZERO' in PX.rows || Object.keys(PX.rows).some(c => c.includes('<'))"));
  await type(A, '#ti-q', 'IE0002XZSHO1'); ok('Recherche par ISIN', A.document.querySelectorAll('#ti-l [data-a="ti-open"]').length === 1);
  await type(A, '#ti-q', 'emergents'); ok('Recherche sans accent', text(A, '#ti-l').includes('PAEEM'));
  await type(A, '#ti-q', 'wpea'); await click(A, '#ti-l [data-a="ti-open"][data-c="WPEA"]'); await click(A, '[data-a="etf-buy"]');
  await form({ '#etf-qt': '60', '#etf-pr': '7,25' }); ok('Plus cher que les espèces : refusé', $q(A, '#dlg').open && !ev('accs()[0].pf'));
  await type(A, '#etf-qt', '6'); ok('Coût et reste annoncés', /43,50 €.*6,50 €/.test(sp(text(A, '#etf-s'))), text(A, '#etf-s'));
  await form({}); ok('Espèces 6,50 €, 6 parts à 7,25 €', J(A, 'accs()[0].pf').cash === 6.5 && J(A, 'accs()[0].pf').lines[0].qty === 6 && J(A, 'accs()[0].pf').lines[0].pru === 7.25);
  ok('Valeur 6 × 7,30 + 6,50 = 50,30 € ; gain 0,30 €', ev('pfVal(accs()[0])') === 50.3 && V().includes('50,30 €') && V().includes('+0,30 €'), V());
  ok('Variation du jour : 6 × 0,03 = 0,18 €', V().includes('+0,18 €') && V().includes('Aujourd’hui'));
  ok('Heure du cours affichée', V().includes('Cours relevé aujourd’hui à 12 h 30'), V().slice(0, 200));
  await wait(750); ok('Enregistré dans le profil, avec le dernier cours et la valeur du jour', D().savAcc[0].pf.lines[0].code === 'WPEA' && D().savAcc[0].px.WPEA.p === 7.3 && D().savAcc[0].days.length === 1 && D().savDays.length === 1 && D().savDays[0].v === 1050.3, JSON.stringify(D().savDays));

  console.log('— 3. Acheter, vendre, corriger, cours à la main');
  await click(A, '[data-a="sav-in"]'); await form({ '#f_v': '100' }); ok('Verser : les espèces montent', J(A, 'accs()[0].pf').cash === 106.5);
  await click(A, '#v-epargne [data-a="etf-open"]'); ok('Fiche de l’ETF', V().includes('Ce que j’ai') && V().includes('6 parts') && V().includes('43,80 €'));
  await click(A, '[data-a="etf-buy"]'); await form({ '#f_q': '4', '#f_p': '7,75' });
  ok('Achat : prix moyen (6×7,25 + 4×7,75) / 10 = 7,45', J(A, 'curEtf()').qty === 10 && J(A, 'curEtf()').pru === 7.45 && J(A, 'accs()[0].pf').cash === 75.5, ev('JSON.stringify(accs()[0].pf)'));
  await click(A, '[data-a="etf-sell"]'); await form({ '#f_q': '11', '#f_p': '8' }); ok('Vendre plus que possédé : refusé', J(A, 'curEtf()').qty === 10); $q(A, '#dlg').close();
  await click(A, '[data-a="etf-sell"]'); await form({ '#f_q': '5', '#f_p': '8' }); ok('Vente : + 40 € d’espèces, prix moyen inchangé', J(A, 'curEtf()').qty === 5 && J(A, 'curEtf()').pru === 7.45 && J(A, 'accs()[0].pf').cash === 115.5);
  await click(A, '[data-a="etf-px"]'); await form({ '#f_p': '9' }); const t = J(A, 'pxOf(curPea(), curEtf())');
  ok('Cours saisi à la main : le plus récent gagne', t.p === (t.man ? 9 : 7.3) && J(A, 'curEtf()').man.p === 9);
  ev("curEtf().man.t = '2020-01-01T10:00'; render()"); ok('… puis un cours automatique plus récent le remplace', ev('pxOf(curPea(), curEtf()).p') === 7.3);
  A.__sheetDown = true; await ev('pxLoad(true)'); ev('PX = null; render()'); ok('Feuille en panne : dernier cours gardé dans le profil, signalé', ev('pxOf(curPea(), curEtf()).p') === 7.3 && (ev("UI.etf = null; render()"), V().includes('dernier cours connu')));
  A.__sheetDown = false; await ev('pxLoad(true)');
  ok('Nom venu de la feuille : jamais de HTML', !ev('PX.rows.PE500.n').includes('<') && ev('PX.rows.PE500.n').startsWith('Amundi, '));

  console.log('— 4. Fiche du placement et soldes');
  ev("accountDialog('p')"); ok('La fiche montre les espèces, pas la valeur', $q(A, '#f_bal').value === '115,5' && text(A, '#dlg').includes('Espèces')); await form({});
  ok('Enregistrer la fiche ne touche pas aux ETF', J(A, 'accs()[0].pf').cash === 115.5 && J(A, 'accs()[0].pf').lines.length === 1 && ev('aBal(accs()[0])') === 152);
  ev('balancesDialog()'); await form({ '#f_l': '1200' }); ok('Mettre à jour les soldes : livret changé, PEA intact', ev('aBal(accs()[1])') === 1200 && ev('aBal(accs()[0])') === 152);
  ev("go('epargne')"); ok('Revenir dans l’onglet : accueil de l’épargne', !!$q(A, '.savhero') && V().includes('1 352,00 €')); 
  ok('Courbe du total : aucun montant dans le dessin', !!$q(A, '.savhero .crv svg') && !/€/.test($q(A, '.savhero .crv svg').textContent)); await click(A, '[data-a="sav-per"][data-v="1A"]'); ok('Période choisie', $q(A, '.cper:not(.kinds) .on').dataset.v === '1A');
  await wait(750);

  console.log('— 5. Deux appareils');
  const B = await login(S, 'robin', 'uA'); feed(B); B.eval('S'); await wait(200);
  ok('L’autre appareil a le même PEA', B.eval('aBal(accs()[0])') === 152, B.eval('JSON.stringify(accs()[0])'));
  A.eval("userMut(() => { const p = pfEdit(accs()[0]); p.cash = r2(p.cash - 55.14); p.lines.push({ id: 'n1', code: 'PE500', name: 'S&P', zone: 'États-Unis', qty: 1, pru: 55.14 }); }, false)");
  B.eval("userMut(() => { const p = pfEdit(accs()[0]); p.cash = r2(p.cash + 20); p.lines[0].qty += 1; accs()[1].hist[nowK()] = 1300; U.goals = [{ id: 'g', name: 'Japon', target: 100, saved: 1 }]; }, false)");
  await wait(1600); const P = D().savAcc[0].pf, L = D().savAcc[1];
  ok('Achat d’un côté, versement et part en plus de l’autre : tout est gardé', P.cash === 80.36 && P.lines.length === 2 && P.lines.find(x => x.code === 'WPEA').qty === 6 && L.hist[A.eval('nowK()')] === 1300 && D().goals.length === 1, JSON.stringify(P));
  ok('Les deux écrans sont d’accord', A.eval('canon(accs())') === B.eval('canon(accs())') && A.eval('U.goals.length') === 1);
  A.eval("userMut(() => { U.savAcc = accs().filter(a => a.id !== 'l'); }, false)"); await wait(900);
  ok('Suppression d’un placement : partout', D().savAcc.length === 1 && B.eval('accs().length') === 1);
  A.eval("userMut(() => { accs()[0].note = 'vite'; }, false); flushUser()"); await wait(60); ok('Page fermée juste après : envoyé quand même', D().savAcc[0].note === 'vite');
  ok('Le profil garde ses autres champs', Array.isArray(D().accounts) && !!D().email);
  end();
});
