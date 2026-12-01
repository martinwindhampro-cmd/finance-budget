// Fin de mois dans l'historique : un mois passé finit sur le solde réel saisi au 1er du mois suivant ; sinon sur le calcul ; mois manquants signalés.
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  const K = i => w.eval(`shiftK(nowK(),${i})`);
  const mk = (i, bal, inc, out, save) => `{ const k=shiftK(nowK(),${i}); delete S.months[k]; const m=month(k); m.bankBalance=${bal}; m.savingGoal=${save || null}; m.expenses=[]; m.incomes=[];
    m.incomes.push({id:'i${i}',name:'Salaire',amount:${inc},date:'1',status:'Reçu'}); m.expenses.push({id:'e${i}',name:'Courses',amount:${out},date:'5',status:'Payé',cat:'Alimentation',isFixed:false,isDivided:false}); }`;
  // M-4 : départ 1000, +2000 −500 → calculé 2500. M-3 : rien de saisi au 1er → 2500 +2000 −400 = 4100, MAIS M-2 est démarré à 4000 (solde réel)
  // M-2 : 4000 +2000 −300 = 5700 ; M-1 : absent du tout (trou) ; mois en cours : départ 6000 saisi
  w.eval(`mutate(()=>{ ${mk(-4, 1000, 2000, 500)} ${mk(-3, null, 2000, 400)} ${mk(-2, 4000, 2000, 300)} ${mk(0, 6000, 2000, 100)} delete S.months['${K(-1)}']; },false)`); await wait(300);
  const R = J(w, 'hRows().map(r=>({k:r.k,start:r.start,end:r.end,src:r.src,gap:r.gap,calc:r.calc}))'), by = k => R.find(r => r.k === k);
  console.log('— Fin de mois des mois passés');
  ok('M-4 : aucun solde saisi après → fin calculée 2 500 € (≈)', by(K(-4)) && by(K(-4)).end === 2500 && by(K(-4)).src === 'calc', JSON.stringify(by(K(-4))));
  ok('M-3 : fin = solde réel du 1er du mois suivant (4 000), pas le calcul (4 100)', by(K(-3)).end === 4000 && by(K(-3)).src === 'real', JSON.stringify(by(K(-3))));
  ok('M-3 : écart de −100 € signalé (argent que les opérations n’expliquent pas)', by(K(-3)).gap === -100 && by(K(-3)).calc === 4100, JSON.stringify(by(K(-3))));
  ok('Une fin de mois égale toujours le départ du mois suivant', by(K(-3)).end === by(K(-2)).start && by(K(-4)).end === by(K(-3)).start, JSON.stringify(R.map(r => [r.k, r.start, r.end])));
  ok('M-2 : mois suivant (M-1) absent → fin calculée 5 700 €', by(K(-2)).end === 5700 && by(K(-2)).src === 'calc', JSON.stringify(by(K(-2))));
  ok('Mois en cours : estimation (≈ estimé), sans écart', by(K(0)).src === 'est' && by(K(0)).gap === 0);

  console.log('— Affichage');
  w.eval("UI.hp=0; go('historique')"); await wait(100);
  const rows = [...w.document.querySelectorAll('#v-historique tbody tr')].map(t => t.textContent.replace(/\s+/g, ' '));
  const r3 = rows.find(t => new RegExp(w.eval(`mlab('${K(-3)}')`)).test(t)) || '';
  ok('Le tableau montre 4 000 € avec ✓ et « écart − 100 »', /4\s?000/.test(r3) && /✓/.test(r3) && /écart\s*−\s?100/.test(r3), r3);
  const hist = text(w, '#v-historique');
  ok('Le mois sauté (M-1) est signalé', new RegExp('Aucun mois saisi pour ' + w.eval(`mlab('${K(-1)}')`).toLowerCase()).test(hist), hist.match(/Aucun mois[^.]*/)?.[0]);
  ok('Légende ✓ / ≈ présente', /✓ = solde réel/.test(hist) && /≈ = calculé/.test(hist));
  const csv = []; w.eval('download = (n, c) => { window.__csv = c; }'); w.eval('exportCSV()');
  ok('Export CSV : origine du solde et écart', /Solde fin : origine/.test(w.__csv) && /réel/.test(w.__csv) && /calculé/.test(w.__csv) && /estimé/.test(w.__csv));
  end();
});
