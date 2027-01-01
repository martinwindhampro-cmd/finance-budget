// v58 : intérêts du jour, taux par banque (taux.json), formules, promo, versements, onglet « Taux » de l'administration
const { wait, ok, world, login, end, run, click, type, change, J, $q, text } = require('./lib.js'), fs = require('fs'), path = require('path');
const S = world(process.argv[2]), ADM = world(process.argv[2].replace(/index\.html$/, 'admin.html'), S);
const FILE = fs.readFileSync(path.join(path.dirname(process.argv[2]), 'taux.json'), 'utf8'), LIST = JSON.parse(FILE).items;
const feed = w => { w.fetch = u => /taux\.json/.test(String(u)) ? Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(FILE)) }) : Promise.reject(new Error('x')); };
// Horloge : la page croit être au jour demandé (à midi)
const clock = (w, iso) => w.eval(`(() => { window.__D = window.__D || Date; const R = window.__D, off = new R(${JSON.stringify(iso)} + 'T12:00:00').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; })()`);
const near = (a, b, e = .006) => Math.abs(a - b) < e, sp = s => s.replace(/\s/g, ' ');
run(async () => {
  console.log('— 1. La liste des taux');
  const by = Object.fromEntries(LIST.map(t => [t.id, t]));
  ok('Plus de 70 livrets, identifiants uniques, source pour chacun', LIST.length > 70 && Object.keys(by).length === LIST.length && LIST.every(t => /^https:/.test(t.src)), LIST.length);
  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne')); feed(A); ev('taNo = 0');
  ok('Toutes les fiches passent le contrôle', ev(`${JSON.stringify(LIST)}.map(taClean).filter(Boolean).length`) === LIST.length);
  ok('Avant le chargement : Livret A, LDDS et LEP déjà connus', ev("['livret-a','ldds','lep'].every(i => TA.has(i))"));
  await ev('taLoad()'); ok('Liste chargée', ev('TA.size') === LIST.length, ev('TA.size'));
  const T = (id, plan, b, d = '2026-12-30') => ev(`taGross(taAt(TA.get('${id}'), '${plan}', '${d}').t, ${b})`);
  ok('Revolut Standard, 1 000 € : 500 × 2,75 % + 500 × 0,75 % = 17,50 €', near(T('revolut', 'Standard', 1000), 17.5));
  ok('Revolut Ultra, 150 000 € : deux tranches = 4 375 €', near(T('revolut', 'Ultra', 150000), 4375)); ok('Avant le 18 décembre : ancien taux', near(T('revolut', 'Metal', 1000, '2026-12-17'), 25));
  ok('Livret A : 1,5 % en mars, 1,7 % en août', near(T('livret-a', '', 100, '2026-03-01'), 1.5) && near(T('livret-a', '', 100, '2026-08-01'), 1.7));

  console.log('— 2. Livret A : par quinzaine, versé le 31 décembre');
  clock(A, '2026-12-30');
  ev(`userMut(() => { U.savAcc = [{ id: 'la', name: 'Livret A', type: 'Livret A', bank: 'B', rate: 1.7, hist: {}, st: [{ id: '2025-12-31', v: 2400 }], auto: 2400 }]; U.savAcc[0].hist['2025-12'] = 2400; }, false)`);
  let R = J(A, 'taRun(accs()[0])'); const Q = (b, r) => b * r / 2400, y0 = Q(2400, 1.7) * 2 + Q(2400, 1.5) * 12 + Q(2400, 1.7) * 9 + Q(2400, 1.7) * 15 / 16;
  ok('Acquis au 30 décembre, avec les trois taux de l’année', near(R.acc, y0) && near(R.ytd, y0), R.acc + ' / ' + y0); ok('Aujourd’hui : 1,70 ÷ 16 jours', near(R.day, 1.7 / 16, .001), R.day);
  ok('Le solde n’a pas bougé', R.bal === 2400 && ev('aBal(accs()[0])') === 2400); ok('Prochain versement : 31 décembre', R.next.id === '2026-12-31' && near(R.next.v, 38.4), JSON.stringify(R.next));
  clock(A, '2027-01-02'); ev('savRecord(); render()'); ok('Le 2 janvier : intérêts ajoutés au solde', near(ev('aBal(accs()[0])'), 2438.4), ev('aBal(accs()[0])')); ok('… et l’acquis repart de zéro', J(A, 'taRun(accs()[0])').acc < .3);

  console.log('— 3. Versement et retrait');
  const st = (L, extra = '') => ev(`(() => { const a = { id: 'z', name: 'z', type: 'Livret A', hist: {}, st: ${JSON.stringify(L.map(([id, v]) => ({ id, v })))} ${extra} }; return JSON.stringify(taRun(a)); })()`);
  clock(A, '2026-12-14'); R = JSON.parse(st([['2026-11-30', 1000], ['2026-12-10', 3000]])); ok('Versé le 10 : ne compte pas avant le 16', near(R.day, 1000 * .017 / 24 / 15, .0005) && R.wait === 2000, JSON.stringify(R));
  clock(A, '2026-12-16'); R = JSON.parse(st([['2026-11-30', 1000], ['2026-12-10', 3000]])); ok('Le 16 : il compte', near(R.day, 3000 * .017 / 24 / 16, .0005) && !R.wait);
  clock(A, '2026-12-14'); R = JSON.parse(st([['2026-11-30', 3000], ['2026-12-10', 1000]])); ok('Retiré le 10 : déduit dès le 1er', near(R.acc, 1000 * .017 / 24 * 14 / 15 + 3000 * .017 / 24 / 15, .01), R.acc);

  console.log('— 4. Revolut : versé chaque jour, après impôt');
  clock(A, '2026-12-20'); ev("U.savAcc = []; U.savDays = []; go('epargne'); accountDialog(null)"); await wait(80);
  await type(A, '#f_bank', 'Revolut'); await click(A, '#dlg [data-tx="revolut"]');
  ok('Type et nom remplis, taux à la main caché', $q(A, '#f_name').value === 'Compte épargne' && $q(A, '#sp-rate').hidden && /Rempli automatiquement/.test(text(A, '#dlg')));
  ok('Taux par tranche écrit en clair', sp(text(A, '#sp-ta')).includes('2,75 % jusqu’à 500 €, puis 0,75 % au-delà'), text(A, '#sp-ta'));
  $q(A, '#f_bal').value = '1000'; $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(100);
  let a = J(A, 'accs()[0]'); ok('Enregistré : livret, formule, plafond', a.tx.id === 'revolut' && a.tx.pl[0].p === 'Standard' && a.cap === 5000000 && a.tax === 'pfu', JSON.stringify(a));
  ok('Carte : gain du jour', V().includes('+0,03 € aujourd’hui') && V().includes('1,75 %'), V().slice(0, 400)); ev('savCondDialog()'); ok('v67 : intérêts à venir dans « Disponible, bloqué, intérêts »', /Intérêts à venir/.test(text(A, '#dlg')) && /Versés chaque jour ouvré/.test(text(A, '#dlg'))); ev("$('dlg').close()");
  clock(A, '2026-12-30'); const b10 = ev('taRun(accs()[0]).bal'); ok('Dix jours plus tard : dix versements (≈ 0,33 €)', near(b10, 1000.33, .012), b10);
  ev('savRecord()'); ok('Solde du mois tenu à jour', ev('accs()[0].hist[nowK()]') === b10 && ev('accs()[0].st.length') === 1); ok('Rejouer ne change rien', ev('savRecord()') === false && ev('aBal(accs()[0])') === b10);
  ev('render()'); await click(A, '#v-epargne [data-a="liv-open"]'); ok('Fiche : tranches, versement, impôt', /Mon taux/.test(V()) && V().includes('31,4 %') && /500,3[23] € à ce taux/.test(V()), V());
  await click(A, '[data-a="liv-plan"][data-v="Metal"]'); a = J(A, 'accs()[0]'); ok('Changer de formule : à partir d’aujourd’hui', a.tx.pl.length === 2 && ev('taTiersOf(accs()[0])[0].p') === 2.75 && ev("taTiersOf(accs()[0], '2026-12-25').length") === 2); ok('… le passé ne change pas', ev('aBal(accs()[0])') === b10);
  ev("savMoveDialog(1, accs()[0].id)"); await wait(40); $q(A, '#f_v').value = '100'; $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(80);
  ok('Verser 100 € part du solde du jour', near(ev('aBal(accs()[0])'), b10 + 100, .001) && ev('accs()[0].st.length') === 2);
  ev('delete accs()[0].x; accs()[0].hist[nowK()] = 900'); ok('Solde changé par un appareil resté en v57 : il fait foi', ev('aBal(accs()[0])') === 900 && ev('savRecord()') && ev('taRun(accs()[0]).bal') === 900);

  console.log('— 5. Taux à la main, promo, livret disparu');
  clock(A, '2026-12-20'); R = JSON.parse(st([['2026-12-01', 10000]], ", type: 'Autre', rate: 2, prm: { r: 5, u: '2026-12-31', m: 4000, d: '2026-12-01' }")); ok('Promo limitée à 4 000 €, le reste au taux normal, après impôt', near(R.day, (4000 * .05 + 6000 * .02) / 24 / 16 * .686, .001), R.day);
  R = JSON.parse(st([['2026-12-01', 1000]], ", type: 'Autre', rate: 2, tx: { id: 'disparu', pl: [{ id: '2000-01-01', p: '' }] }")); ok('Livret retiré de la liste : le dernier taux connu continue', R.on && R.day > 0);
  ok('Crypto, assurance-vie, PEA : aucun intérêt inventé', ['Crypto', 'Assurance-vie', 'PEA'].every(t => !ev(`taOn({ type: '${t}', rate: 3, hist: {} })`)));
  R = JSON.parse(st([['2026-12-01', 0]])); ok('Solde à zéro : pas d’erreur', R.day === 0 && R.bal === 0);
  ok('Fusion de deux appareils : les soldes saisis des deux restent', J(A, "mergeAcc({ id: 'a', hist: {}, st: [{ id: '2026-12-01', v: 1 }] }, { id: 'a', hist: {}, st: [{ id: '2026-12-01', v: 1 }, { id: '2026-12-05', v: 2 }] }, { id: 'a', hist: {}, st: [{ id: '2026-12-01', v: 1 }, { id: '2026-12-03', v: 3 }] }).st.map(x => x.v)").join() === '1,3,2');
  await wait(900); ok('Enregistré sur le serveur', JSON.stringify(S.store.get('users/uA')).includes('"st"'));

  console.log('— 6. Onglet « Taux » de l’administration');
  S.store.set('admins/uADM', { ok: true }); const D = await login(ADM, 'chef', 'uADM'); feed(D); await wait(200);
  await click(D, '[data-a="tab"][data-v="tau"]'); await wait(150); const P = () => sp(text(D, '#pane')); ok('La liste s’affiche, avec ce qui reste à vérifier', P().includes('Revolut') && P().includes('À vérifier') && D.document.querySelectorAll('#ta_b tr').length === LIST.length + 1, P().slice(0, 300));
  await type(D, '#taq', 'fortuneo'); ok('Recherche', D.document.querySelectorAll('#ta_b tr').length === 2);
  await click(D, '[data-a="tau-edit"][data-id="fortuneo"]'); const r0 = $q(D, '#a_r').value; $q(D, '#a_r').value = r0 + '\n | 2027-02-01 | n’importe quoi'; await click(D, '#dlg [data-k="1"]'); ok('Taux illisible : refusé avec un message', !$q(D, '#a_err').hidden);
  $q(D, '#a_r').value = r0 + '\n | 2026-12-30 | 3 jusqu’à 10 000 ; 1'; await click(D, '#dlg [data-k="1"]'); await wait(250);
  const saved = S.store.get('config/taux'); ok('Enregistré, ancien taux conservé, aucun tableau dans un tableau (Firestore)', saved?.items[0].plans[0].r.length === 2 && !/\[\[/.test(JSON.stringify(saved)), JSON.stringify(saved));
  await wait(100); ok('L’appli reçoit le nouveau taux aussitôt', near(T('fortuneo', '', 20000), 400) && near(T('fortuneo', '', 20000, '2026-12-29'), 360));
  ok('Un relevé du site plus récent complète la correction', near(ev(`(() => { const b = JSON.parse(${JSON.stringify(JSON.stringify([by.fortuneo]))}); b[0].chk = '2030-01-01'; b[0].plans[0].r.push(['2027-06-01', [[0, 4]]]); return taGross(taAt(taMerge(b, TAADM.items).get('fortuneo'), '', '2027-06-02').t, 100); })()`), 4));
  await type(D, '#taq', ''); await click(D, '[data-a="tau-off"][data-id="milleis"]'); await wait(250); ok('Masqué : plus proposé dans l’appli', !ev("TA.has('milleis')"));
  end();
});
