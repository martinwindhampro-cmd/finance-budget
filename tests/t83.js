// v72 : vrai montant des prélèvements d'un compte commun ; une part acceptée garde toujours sa recette
const { wait, ok, world, $q, click, type, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), A = await login(W, 'robin', 'uA'), B = await login(W, 'marion', 'uB'), pa = A.eval('active'), pb = B.eval('active');
  const C = await A.eval("createAccount({name:'Commun'})"); await A.eval(`inviteMember('marion@test.fr','${C}','Commun')`); await wait(200); await B.eval('acceptInvite(INV.in[0])'); await wait(500);
  const open = async (w, a) => { w.eval(`cur=keyDate(nowK());openAccount('${a}')`); await wait(600); }, sub = w => $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
  const meta = a => JSON.parse(W.store.get('accounts/' + a).meta).templates, K = n => A.eval(`shiftK(nowK(),${n})`), mon = (a, k) => JSON.parse(W.store.get(`accounts/${a}/months/${k}`)?.data || 'null');
  const inc = name => meta(C).incomes.filter(i => i.name === name), rows = (k, name) => mon(C, k).incomes.filter(i => i.name === name), part = (name, u) => meta(C).expenses.find(t => t.name === name).mb.parts.find(p => p.u === u);
  const gaps = w => w.eval('mbGaps()').map(g => g.t.name + ':' + g.p.u + ':' + g.k).join(), accept = async (w, re, how) => { w.eval("go('messages')"); await click(w, [...w.document.querySelectorAll('#v-messages .mbask')].find(r => re.test(r.textContent)).querySelector('[data-a=mb-yes]')); if (how) $q(w, '#f_how').value = how; sub(w); await wait(1800); };
  const add = async (n, v) => { A.eval("go('fixes')"); await click(A, '#v-fixes [data-a=tadd][data-t=expenses]'); await type(A, '#f_nom', n); await type(A, '#f_tot', v); await type(A, '#f_jour', A.eval('dim(nowK())')); if (!$q(A, '#f_p0')) await click(A, '#dlg [data-s="1"]'); sub(A); await wait(1500); };
  const drop = name => A.eval(`mutate(()=>{const i=S.templates.incomes.find(x=>x.name==='${name}'&&x.xfer.acc!=='${pa}');tplDel('incomes',i.tmplId,nowK())},false)`);      // suppression d'avant la v72
  await open(A, C); await add('MAIF', '14,57'); await accept(B, /MAIF/); await add('Loyer', '750'); await accept(B, /Loyer/);
  A.eval(`month('${K(1)}');mutate(()=>{month('${K(1)}').expenses.push({id:uid(),name:'x',amount:1,date:'1',status:'Prévu',cat:'Autre'})},false)`); await wait(1700);

  console.log('— 1. Montants affichés');
  A.eval("go('accueil')"); const next = text(A, '[aria-label="Prochains prélèvements"]'); ok('Prochains prélèvements : 750 € et 14,57 €, jamais 0 €', /750,00/.test(next) && /14,57/.test(next) && !/−0,00/.test(next), next);
  A.eval("go('budgets')"); ok('Échéancier : total 764,57 €', /764,57/.test(text(A, '[aria-label="Échéancier des charges fixes"]'))); ok('Statistiques du commun : toujours rien', A.eval('calc(month(),ck()).outMine') === 0);
  ok('Recherche sur tous les mois', /750,00/.test(A.eval("UI.q='Loyer';UI.flt='all';searchAllHTML('loyer')")) ); A.eval("UI.q=''");

  console.log('— 2. Tout est en ordre, suppression bloquée');
  ok('Aucun écart signalé', !gaps(A) && !gaps(B), gaps(A) + '|' + gaps(B)); A.eval("go('fixes')"); const mi = inc('MAIF').find(i => i.xfer.acc !== pa), sel = `#v-fixes [data-id="${mi.tmplId}"]`;
  ok('Recette reconnue, montant verrouillé', /Part de marion/i.test(text(A, sel)) && $q(A, sel + ' [data-f=amount]').disabled);
  A.confirm = () => false; await click(A, sel + ' [data-a=tdel]'); await wait(1200); ok('Pas supprimée', inc('MAIF').length === 2); A.confirm = () => true;
  await click(A, sel + ' [data-a=tdel]'); await wait(1200); ok('Propose les parts à la place', inc('MAIF').length === 2 && $q(A, '#dlg').open && !!$q(A, '#f_p0')); $q(A, '#dlg').close();
  A.eval(`openPanel('incomes',month().incomes.find(i=>i.tmplId==='${mi.tmplId}').id)`); await click(A, '#panel [data-p=del]'); await wait(1000); ok('Fiche du mois : pareil', rows(K(0), 'MAIF').length === 2); $q(A, '#dlg').close();
  A.eval("mutate(()=>tplAdd('incomes',{tmplId:'aide',name:'Aide',amount:5,date:'1'},nowK()),false);go('fixes')"); await click(A, '#v-fixes [data-id=aide] [data-a=tdel]'); await wait(1200); ok('Une autre recette se supprime comme avant', !inc('Aide').length);

  console.log('— 3. Recette de l’autre membre disparue (cas réel)');
  drop('MAIF'); await wait(1500); ok('Signalée chez A et chez B', gaps(A) === 'MAIF:uB:inc' && gaps(B) === 'MAIF:uB:inc', gaps(A) + '|' + gaps(B));
  A.eval("go('fixes')"); ok('Visible sur la charge', /Recette manquante \(marion\)/i.test(text(A, '#v-fixes'))); A.eval("go('messages')"); ok('Dans les alertes', /7,28/.test(text(A, '#v-messages .mbgap')));
  await click(A, '#v-messages .mbgap [data-a=mb-fix]'); await wait(1600); ok('Recréée, ce mois et le suivant', inc('MAIF').length === 2 && rows(K(0), 'MAIF').length === 2 && rows(K(1), 'MAIF').length === 2 && !gaps(A), gaps(A));
  const S0 = meta(C), tot = L => Math.round(L.reduce((s, x) => s + x.amount, 0) * 100); ok('Recettes = charges, au centime', tot(S0.incomes) === tot(S0.expenses), tot(S0.incomes) + '/' + tot(S0.expenses));
  await B.eval('mbTidy()'); await wait(800); const rid = meta(pb).expenses.find(t => t.name === 'MAIF').xfer.rid; ok('Chez B : reliée à son vrai virement', inc('MAIF').some(i => i.xfer.rid === rid && i.xfer.acc === pb && !i.mbp) && rows(K(0), 'MAIF').some(i => i.xfer.rid === rid), JSON.stringify(inc('MAIF')));
  await open(B, pb); B.eval("go('mouvements')"); await click(B, `#v-mouvements [data-a=tst][data-id="${B.eval("month().expenses.find(e=>e.name==='MAIF').id")}"]`); await wait(1500); ok('B la coche payée : reçue sur le commun', rows(K(0), 'MAIF').find(i => i.xfer.rid === rid).status === 'Reçu');

  console.log('— 4. Déjà payée, puis recette supprimée : pas de doublon');
  drop('MAIF'); await wait(1500); await B.eval(`mbFix('${C}','${meta(C).expenses.find(t => t.name === 'MAIF').tmplId}','uB')`); await wait(1200); ok('La ligne reçue est reprise', rows(K(0), 'MAIF').length === 2 && rows(K(0), 'MAIF').filter(i => i.status === 'Reçu').length === 1 && !gaps(A) && !gaps(B), JSON.stringify(rows(K(0), 'MAIF')));

  console.log('— 5. Montant faux, virement disparu, virement noté à la main');
  A.eval(`mutate(()=>{const i=S.templates.incomes.find(x=>x.name==='Loyer'&&x.xfer.acc!=='${pa}');i.amount=300;syncTpl('incomes',i,['amount'],nowK())},false)`); await wait(1500); ok('Montant différent : signalé', gaps(A) === 'Loyer:uB:amt', gaps(A));
  await A.eval(`mbFix('${C}','${meta(C).expenses.find(t => t.name === 'Loyer').tmplId}','uB')`); await wait(1200); ok('Corrigé partout', inc('Loyer').every(i => i.amount === 375) && rows(K(1), 'Loyer').every(i => i.amount === 375) && !gaps(A));
  drop('Loyer'); B.eval("mutate(()=>tplDel('expenses',S.templates.expenses.find(t=>t.name==='Loyer').tmplId,nowK()),false)"); await wait(1600); ok('Virement de B disparu aussi', gaps(B) === 'Loyer:uB:lost', gaps(B));
  B.eval("go('messages')"); await click(B, '#v-messages .mbgap [data-a=mb-fix]'); ok('Formulaire d’acceptation', /375,00/.test(text(B, '#dlg'))); sub(B); await wait(2200); ok('Virement et recette recréés', meta(pb).expenses.filter(t => t.name === 'Loyer').length === 1 && inc('Loyer').length === 2 && part('Loyer', 'uB').amt === 375 && !gaps(A) && !gaps(B), gaps(A) + '|' + gaps(B));
  await open(A, C); await add('Gaz', '60'); await accept(B, /Gaz/, 'Je le note moi-même'); ok('« Je le note moi-même » : pas d’alerte', part('Gaz', 'uB').nx === 1 && !gaps(A) && !gaps(B), gaps(A));
  end();
});
