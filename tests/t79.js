// v67 : intérêts d'un compte versés chaque jour ouvré, fiche épargne sans changer de compte, projets à part du long terme
const { wait, ok, world, login, end, run, click, type, change, J, $q, text } = require('./lib.js'), fs = require('fs'), path = require('path');
const W = world(process.argv[2]), FILE = fs.readFileSync(path.join(path.dirname(process.argv[2]), 'taux.json'), 'utf8');
const feed = w => { w.fetch = u => /taux\.json/.test(String(u)) ? Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(FILE)) }) : Promise.reject(new Error('x')); };
const clock = (w, iso) => w.eval(`(() => { window.__D = window.__D || Date; const R = window.__D, off = new R(${JSON.stringify(iso)} + 'T12:00:00').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; })()`);
const near = (a, b, e = .006) => Math.abs(a - b) < e, sp = s => s.replace(/\s/g, ' ');
run(async () => {
  const w = await login(W), ev = x => w.eval(x), V = () => sp(text(w, '#v-epargne')), main = ev('active'); feed(w); ev('taNo = 0'); await ev('taLoad()');
  const sub = async () => { $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(300); };
  const at = async (iso, x = w) => { clock(x, iso); x.eval('cur = keyDate(nowK()); tickBusy = false; savRecord()'); await x.eval('savTick(1)'); await wait(250); await x.eval('savTick(1)'); await wait(250); x.eval('render()'); };
  const mon = (acc, k) => JSON.parse(W.store.get(`accounts/${acc}/months/${k}`)?.data || '{"incomes":[],"expenses":[]}');
  clock(w, '2026-12-01');

  console.log('— 1. Jours ouvrés');
  ok('Week-end, 1er janvier, lundi de Pâques, Ascension, 14 juillet : fermés', ['2026-12-05', '2026-12-06', '2027-01-01', '2026-04-06', '2026-05-14', '2026-05-25', '2026-07-14', '2026-12-25'].every(d => !ev(`bizDay('${d}')`)));
  ok('Un mardi ordinaire : ouvert ; après Noël 2026 : lundi 28', ev("bizDay('2026-12-01')") && ev("bizNext('2026-12-25')") === '2026-12-28');

  console.log('— 2. Revolut perso : taux choisi depuis l’onglet Épargne, sans ouvrir le compte');
  const rev = await ev("createAccount({name:'Revolut perso',bank:'Revolut',kind:'epargne'})"); ev(`openAccount('${rev}')`); await wait(400); ev('cur = keyDate(nowK()); mutate(()=>{month(nowK()).bankBalance=1000},false)'); await wait(1700);
  ev(`openAccount('${main}')`); await wait(400); ev("go('epargne')"); await wait(200);
  ok('Sa carte est à côté des placements', $q(w, `.scar [data-id="acc:${rev}"]`) && /Revolut perso/.test(text(w, '.scar')) && /Taux à renseigner/.test(text(w, '.scar')), text(w, '.scar'));
  await click(w, `.scar [data-id="acc:${rev}"]`); await wait(150);
  ok('La fiche s’ouvre, le compte de base reste affiché', ev('active') === main && ev('UI.view') === 'epargne' && /Revolut perso/.test(V()) && V().includes('1 000,00 €'), V());
  await click(w, '#v-epargne .pempty [data-a=acc-rate]'); await wait(50);
  ok('Les formules de Revolut sont proposées, le reste est rempli', /Standard/.test($q(w, '#f_tx').value) && $q(w, '#f_rate').closest('label').hidden, $q(w, '#f_tx')?.value);
  await change(w, '#f_tx', 'Je saisis mon taux'); ok('« Je saisis mon taux » : tous les réglages, dont « Chaque jour ouvré »', !$q(w, '#f_rate').closest('label').hidden && [...$q(w, '#f_pay').options].some(o => /^Chaque jour ouvré/.test(o.text)));
  await change(w, '#f_tx', [...$q(w, '#f_tx').options][0].value); await sub(); await wait(200);
  const sav = JSON.parse(W.store.get('accounts/' + rev).meta).sav; ok('Réglage enregistré dans le compte Revolut, à partir d’aujourd’hui', sav.pay === 'day' && sav.calc === 'd' && sav.from === '2026-12-01' && sav.tx.id === 'revolut' && ev('active') === main, JSON.stringify(sav));
  const g1 = 17.5 / 365 * .686;      // depuis le 18 décembre, 1 000 € : 500 × 2,75 % + 500 × 0,75 %, moins 31,4 %
  ok('Gain du jour, après impôt, et taux moyen', V().includes('+0,03 € aujourd’hui, après impôt') && V().includes('1,63 % en moyenne') && V().includes('Chaque jour ouvré'), V());

  console.log('— 3. Versement chaque jour ouvré');
  await at('2026-12-05'); let L = mon(rev, '2026-12').incomes.filter(i => i.int);
  ok('Samedi 5 : quatre versements (mardi à vendredi), une seule ligne', L.length === 1 && L[0].id === 'int-2026-12' && near(L[0].amount, 4 * 16.25 / 365 * .686, .011) && L[0].date === '4' && L[0].name === 'Intérêts décembre 2026', JSON.stringify(L));
  const a5 = L[0].amount; await at('2026-12-07'); ok('Lundi 7 : rien de versé pendant le week-end', mon(rev, '2026-12').incomes.find(i => i.int).amount === a5);
  const R7 = J(w, `inAcc('${rev}', savDayRun)`); ok('… mais les intérêts du week-end arrivent lundi soir', near(R7.next.v, 3 * 16.25 / 365 * .686, .011) && R7.next.id === '2026-12-07', JSON.stringify(R7.next));
  await at('2027-01-02'); const D = mon(rev, '2026-12').incomes.find(i => i.int), nJ = mon(rev, '2027-01').incomes.filter(i => i.int);
  ok('Fin décembre : le mois est complet (17 jours à 2,5 %, 14 à 2,75 %)', near(D.amount, (17 * (12.5 + 3.75) + 14 * 17.5) / 365 * .686, .011) && D.date === '31', JSON.stringify(D)); ok('1er janvier férié : rien en janvier', !nJ.length);
  ok('Le solde suit : 1 000 € + intérêts', near(ev(`accBal('${rev}')`), 1000 + D.amount), ev(`accBal('${rev}')`));
  const wr = JSON.stringify([...W.store]); await at('2027-01-02'); await at('2027-01-02'); ok('Rejouer n’écrit plus rien', JSON.stringify([...W.store]) === wr);
  await at('2027-01-06'); ok('Le 6 janvier : nouvelle ligne pour janvier', mon(rev, '2027-01').incomes.filter(i => i.int).length === 1 && near(mon(rev, '2027-01').incomes.find(i => i.int).amount, 5 * g1, .011));
  ok('Fiche : derniers versements jour par jour, courbe', /Derniers intérêts versés/.test(V()) && /5 janv\./.test(V()) && !!$q(w, '#v-epargne .crv'), V());
  await wait(900); const w2 = W.client('b'); await wait(20); feed(w2); clock(w2, '2027-01-06'); w2.__login({ uid: 'uA', email: 'robin@test.fr', emailVerified: true }); await wait(700); w2.eval('taNo=0'); await w2.eval('taLoad()'); await at('2027-01-07', w2); await at('2027-01-07');
  ok('Deux appareils : toujours une seule ligne', mon(rev, '2027-01').incomes.filter(i => i.int).length === 1, JSON.stringify(mon(rev, '2027-01').incomes));

  console.log('— 4. Corrigé à la main, et depuis le compte lui-même');
  ev(`openAccount('${rev}')`); await wait(500); const c0 = ev("month(nowK()).incomes.find(i=>i.int).amount"); ev("mutate(()=>{month(nowK()).incomes.find(i=>i.int).amount = r2(month(nowK()).incomes.find(i=>i.int).amount + 1)},false)"); await wait(1000);
  await at('2027-01-09'); ok('Ma correction de 1 € est gardée, les jours suivants s’ajoutent', near(ev("month(nowK()).incomes.find(i=>i.int).amount"), c0 + 1 + 2 * g1, .012), ev("month(nowK()).incomes.find(i=>i.int).amount") + ' / ' + c0);
  ev("go('accueil')"); ok('Accueil du compte : versés chaque jour ouvré, rien à ajouter à la main', /versés chaque jour ouvré/.test(text(w, '#v-accueil')) && !/Ajouter au compte/.test(text(w, '#v-accueil'))); await wait(900);
  ev(`openAccount('${main}')`); await wait(400);

  console.log('— 5. Verser et retirer depuis la fiche');
  ev(`go('epargne'); savAction('liv-open','acc:${rev}')`); const b0 = ev(`accBal('${rev}')`); await click(w, '#v-epargne [data-a=sav-in]'); $q(w, '#f_v').value = '50'; await sub();
  ok('Virement noté des deux côtés, relié', near(ev(`accBal('${rev}')`), b0 + 50) && ev("month(nowK()).expenses[0].amount") === 50 && ev("month(nowK()).expenses[0].xfer.acc") === rev && mon(rev, '2027-01').incomes[0].xfer.id === ev("month(nowK()).expenses[0].xfer.id"));
  await click(w, '#v-epargne [data-a=sav-out]'); $q(w, '#f_v').value = '50'; $q(w, '#f_o').value = 'Hors de l’appli'; await sub(); ok('Retrait vers l’extérieur : une seule ligne', near(ev(`accBal('${rev}')`), b0) && ev('active') === main, ev(`accBal('${rev}')`));

  console.log('— 6. Projet gardé sur un placement : pas de double compte');
  ev("userMut(()=>{U.savAcc=[{id:'ld',name:'LDDS',type:'LDDS',bank:'Crédit Agricole',tax:'exo',hist:{[nowK()]:3000}}];U.savDays=[]},false); go('epargne')"); const hero = () => sp(text(w, '.savhero [data-cv]')), t0 = ev('savTotal()');
  const val = s => +s.replace(/[^\d,]/g, '').replace(',', '.'); ok('Sans projet : long terme = tout', near(val(hero()), t0), hero() + ' ' + t0);
  await click(w, '#v-epargne [data-a=goal-new]'); $q(w, '#f_name').value = 'Voiture'; $q(w, '#f_target').value = '4800'; $q(w, '#f_saved').value = '400'; await change(w, '#f_src', 'LDDS · Crédit Agricole'); await type(w, '#f_mon', '200');
  ok('Le jour apparaît avec le montant ; pas de virement automatique pour un placement saisi', !$q(w, '#f_day').closest('label').hidden && $q(w, '#f_from').closest('label').hidden); $q(w, '#f_day').value = '12'; await sub();
  ok('400 € quittent le long terme, le total ne change pas', near(val(hero()), t0 - 400) && ev('savTotal()') === t0 && near(val(sp(text(w, '.prj [data-cv]'))), 400), hero());
  ok('La courbe du long terme ne fait pas de faux saut', J(w, 'totPts(savKeys())').every(p => p.v <= t0 - 399)); ok('Carte : 200 € par mois, 0 versement sur 22, date', V().includes('200 € par mois · 0 versement sur 22') && V().includes('Prêt en octobre 2028'), V());
  await at('2027-01-12'); const g = () => J(w, "U.goals[0]"); ok('Le 12 : versement ajouté tout seul, au projet et au LDDS', g().saved === 600 && near(ev("aBal(accs()[0])"), 3200, .5) && near(val(hero()), ev('savTotal()') - 600), JSON.stringify(g()));
  await at('2027-01-20'); await at('2027-01-25'); ok('Une seule fois par mois', g().saved === 600 && g().h.length === 2); await at('2027-04-15'); ok('Trois mois plus tard : trois versements de plus', g().saved === 1200 && near(ev("aBal(accs()[0])"), 3800, 5), g().saved);
  await click(w, '#v-epargne [data-a=prj-open]'); ok('Fiche du projet : rythme, versements, où est l’argent', /Versements4 sur 22/.test(V()) && /Prêt enoctobre 2028/.test(V()) && /LDDS · Crédit Agricole/.test(V()) && /Projets, pas dans le reste de l’épargne/.test(V()), V());
  await click(w, '#v-epargne [data-a=goal-del1][data-v="m2027-04"]'); await wait(80); await at('2027-04-20'); ok('Versement retiré : il ne revient pas', g().saved === 1000 && g().skip.join() === 'm2027-04');
  ev(`goalDialog(U.goals[0].id)`); $q(w, '#f_date').value = '2027-10'; await sub(); ok('Rythme trop lent pour la date : le bon montant est indiqué', /il faudrait 6\d\d € par mois/.test(V()), V());
  ev('prjUse(U.goals[0].id)'); $q(w, '#f_amt').value = '300'; await sub(); ok('Utiliser 300 € : sortis du projet et du LDDS', g().saved === 700 && near(ev("aBal(accs()[0])"), 3500, 6), g().saved + ' ' + ev('aBal(accs()[0])'));

  console.log('— 7. Projet avec virement automatique vers Revolut');
  clock(w, '2027-04-20'); ev("go('epargne'); goalDialog(null)"); $q(w, '#f_name').value = 'Vacances'; $q(w, '#f_target').value = '900'; await change(w, '#f_src', 'Revolut perso · Revolut'); await type(w, '#f_mon', '100'); ok('Virement automatique proposé depuis le compte affiché', /^Virement automatique depuis /.test($q(w, '#f_from').value) && !$q(w, '#f_from').closest('label').hidden, $q(w, '#f_from').value); $q(w, '#f_day').value = '25'; await sub(); await wait(500);
  const v = () => J(w, "U.goals.find(g=>g.name==='Vacances')"), T = ev("JSON.stringify(S.templates.expenses.filter(t=>t.xfer&&t.xfer.rid))"); ok('Même virement dans les deux comptes', v().mon.rid && JSON.parse(T)[0].amount === 100 && JSON.parse(W.store.get('accounts/' + rev).meta).templates.incomes[0].xfer.rid === v().mon.rid && ev("month(nowK()).expenses.filter(e=>e.xfer&&e.xfer.rid).length") === 1, T);
  await at('2027-04-26'); ok('Pas encore coché : pas compté', v().saved === 0); const lt0 = val(hero());
  const row = ev("month(nowK()).expenses.find(e=>e.xfer&&e.xfer.rid).id"); ev("go('mouvements')"); await click(w, `#v-mouvements [data-a=tst][data-id="${row}"]`); await wait(900); ev("go('epargne')"); await at('2027-04-26'); await at('2027-04-26');
  ok('Coché payé : 100 € dans le projet, long terme inchangé', v().saved === 100 && near(val(hero()), lt0, .5), JSON.stringify(v()) + hero() + lt0);
  ev(`goalDialog(${JSON.stringify(v().id)})`); $q(w, '#f_mon').value = '150'; await sub(); await wait(500); ok('Montant modifié : les deux comptes suivent, le passé reste', ev("S.templates.expenses.find(t=>t.xfer&&t.xfer.rid).amount") === 150 && JSON.parse(W.store.get('accounts/' + rev).meta).templates.incomes[0].amount === 150 && v().saved === 100);
  ev(`goalDialog(${JSON.stringify(v().id)})`); await click(w, '#dlg [data-del]'); await wait(700); ok('Projet supprimé : virement automatique arrêté des deux côtés, l’argent reste', !v_() && !ev("S.templates.expenses.some(t=>t.xfer&&t.xfer.rid)") && !JSON.parse(W.store.get('accounts/' + rev).meta).templates.incomes.length && ev("month(nowK()).expenses.some(e=>e.id==='" + row + "')"));
  function v_() { return ev("U.goals.some(g=>g.name==='Vacances')"); }

  console.log('— 8. Anciens appareils et fusion');
  ok('Ancien objectif (v66) : repris tel quel', J(w, "gH({id:'x',saved:250,at:Date.parse('2026-06-10T12:00')})").map(x => x.d + x.v).join() === '2026-06-10250');
  ok('Un appareil en v66 change le montant : l’écart est une correction', J(w, "gH({id:'x',saved:300,h:[{id:'i',d:'2026-06-10',v:250,i:1}]})").map(x => x.v).join() === '250,50');
  const mg = J(w, "mergeGoal({id:'x',saved:100,h:[{id:'i',d:'2027-01-01',v:100}]},{id:'x',saved:150,h:[{id:'i',d:'2027-01-01',v:100},{id:'a',d:'2027-01-02',v:50}]},{id:'x',saved:130,h:[{id:'i',d:'2027-01-01',v:100},{id:'b',d:'2027-01-02',v:30}]})"); ok('Deux appareils versent en même temps : les deux comptent', mg.saved === 180 && mg.h.length === 3, JSON.stringify(mg));
  end();
});
