// v66 : loyer prélevé sur le compte commun, payé par les membres : il compte chez eux, jamais dans les statistiques du compte commun
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), A = await login(W, 'robin', 'uA'), B = await login(W, 'marion', 'uB'), pa = A.eval('active'), pb = B.eval('active');
  const C = await A.eval("createAccount({name:'Commun'})"); await A.eval(`inviteMember('marion@test.fr','${C}','Commun')`); await wait(200); await B.eval('acceptInvite(INV.in[0])'); await wait(500);
  const open = async (w, a) => { w.eval(`openAccount('${a}')`); await wait(600); }, sub = w => $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true })), pick = (w, id, re) => { const s = $q(w, '#' + id); s.value = [...s.options].find(o => re.test(o.text)).value; };
  const meta = a => JSON.parse(W.store.get('accounts/' + a).meta).templates, mon = (a, k = A.eval('nowK()')) => JSON.parse(W.store.get(`accounts/${a}/months/${k}`).data);
  const st = (w, k = 'nowK()') => J(w, `(()=>{const m=month(${k}),c=calc(m,${k});return {out:c.outMine,inc:c.incMine,cash:c.outAll,inAll:c.incAll,log:vspent(m,'Logement')}})()`);
  const cT = n => meta(C).expenses.find(t => t.name === n), inc = (n = 'Loyer') => meta(C).incomes.filter(i => i.name === n).map(i => i.amount).sort((x, y) => x - y).join('+');
  await open(A, C); await open(B, pb);
  A.eval("mutate(()=>{tplAdd('expenses',{tmplId:'loy',name:'Loyer',amount:750,date:'5',cat:'Logement',isDivided:false},nowK())},false)"); await wait(300);
  ok('Avant : 750 € dans les statistiques du commun', st(A).out === 750);

  console.log('— 1. Réglage depuis le compte commun');
  A.eval("UI.pt='fixes';go('parametres')"); await click(A, '#v-parametres [data-id=loy] [data-a=tshare]');
  ok('375 € chacun proposés', $q(A, '#f_p0').value === '375' && $q(A, '#f_p1').value === '375' && /Ma part vient de/.test(text(A, '#dlg')), text(A, '#dlg'));
  $q(A, '#f_p0').value = '500'; sub(A); ok('Parts trop grandes : refusé', $q(A, '#dlg').open); $q(A, '#f_p0').value = '375'; sub(A); await wait(1200);
  let s = st(A); ok('En attendant B : 375 € restent comptés sur le commun', s.out === 375 && s.cash === 750 && s.inc === 0 && s.inAll === 375, JSON.stringify(s));
  ok('Mon virement est créé, classé Logement', meta(pa).expenses.some(t => t.name === 'Loyer' && t.amount === 375 && t.cat === 'Logement' && t.xfer.acc === C));

  console.log('— 2. B accepte');
  B.eval("go('accueil')"); ok('Demande sur l’accueil de B', /Loyer.*Commun.*Ta part : 375,00\s€ sur 750,00/.test(text(B, '#v-accueil .mbask')), text(B, '#v-accueil .mbask')); ok('Comptée dans la pastille', B.eval('validCount()') === 1);
  await click(B, '#v-accueil [data-a=mb-yes]'); sub(B); await wait(1500); await wait(300);
  s = st(A); ok('Commun : solde −750 +750, aucune statistique', s.out === 0 && s.inc === 0 && s.cash === 750 && s.inAll === 750 && s.log === 0, JSON.stringify(s));
  ok('Commun : mois suivant pareil', st(A, 'shiftK(nowK(),1)').out === 0 && st(A, 'shiftK(nowK(),1)').cash === 750);
  s = st(B); ok('B : 375 € de Logement', s.out === 375 && s.log === 375 && s.cash === 375, JSON.stringify(s)); ok('Plus de demande', !B.eval('mbCount()') && !A.eval('mbCount()'));
  A.eval("go('mouvements')"); ok('Ligne du commun : « payé par toi et marion »', /payé par toi et marion/i.test(text(A, '#v-mouvements')), text(A, '#v-mouvements').slice(0, 300));
  ok('Tuile « Dépenses du mois » à 0, le loyer à part', /Dépenses du mois[^]*0,00\s€dont 0,00\s€ déjà payées · payé par les membres, à part : 750,00/.test(text(A, '#v-mouvements .mvside')), text(A, '#v-mouvements .mvside'));
  A.eval("mutate(()=>{month(nowK()).expenses.find(e=>e.name==='Loyer').status='Payé'},false);openPanel('expenses',month(nowK()).expenses.find(e=>e.name==='Loyer').id)"); ok('Fiche : expliqué, pas de choix « Dépense commune »', /pas dans les statistiques de ce compte/.test(text(A, '#cmbox'))); await click(A, '#panel [data-p=save]'); await wait(300);
  ok('Payé et enregistré : toujours aucune statistique', st(A).out === 0 && !Object.keys(J(A, 'catTotals(month(nowK()))')).length && J(A, 'month(nowK()).expenses[0].share') === 0);

  console.log('— 3. Le loyer passe à 760 €');
  A.eval("go('parametres')"); const el = $q(A, '#v-parametres [data-id=loy] [data-f=amount]'); el.value = '760'; el.dispatchEvent(new A.Event('change', { bubbles: true })); await wait(1800);
  ok('Ma part : 380 € tout de suite ; celle de B inchangée', cT('Loyer').mb.parts.map(p => p.amt).join() === '380,375' && inc() === '375+380' && cT('Loyer').share === 5, JSON.stringify(cT('Loyer').mb) + inc());
  B.eval("go('accueil')"); ok('B : « passerait de 375 à 380 »', /passerait de 375,00\s€ à 380,00/.test(text(B, '#v-accueil .mbask')), text(B, '#v-accueil .mbask'));
  await click(B, '#v-accueil [data-a=mb-yes]'); ok('B n’a pas de compte à choisir', !$q(B, '#f_src')); sub(B); await wait(1500);
  ok('B accepte : tout est couvert', inc() === '380+380' && cT('Loyer').share === 0 && B.eval("S.templates.expenses.find(t=>t.name==='Loyer').amount") === 380, inc());
  ok('Un seul virement chacun', meta(pb).expenses.filter(t => t.name === 'Loyer').length === 1 && meta(C).incomes.length === 2);

  console.log('— 4. B change, puis arrête son virement');
  B.eval("UI.pt='fixes';go('parametres')"); const tb = B.eval("S.templates.expenses.find(t=>t.name==='Loyer').tmplId"), eb = $q(B, `#v-parametres [data-id="${tb}"] [data-f=amount]`); eb.value = '300'; eb.dispatchEvent(new B.Event('change', { bubbles: true })); await wait(1800);
  ok('Virement baissé à 300 € : 80 € reviennent au commun', cT('Loyer').share === 80 && inc() === '300+380', cT('Loyer').share + ' ' + inc());
  await click(B, `#v-parametres [data-id="${tb}"] [data-a=tdel]`); await wait(1500); ok('Supprimé : sa part revient au commun', cT('Loyer').share === 380 && inc() === '380', cT('Loyer').share + ' ' + inc());

  console.log('— 5. Virement et recette déjà notés : reliés, pas doublés');
  await open(A, C); A.eval("mutate(()=>{tplAdd('expenses',{tmplId:'box',name:'Box',amount:40,date:'8',cat:'Logement',isDivided:false},nowK());tplAdd('incomes',{tmplId:'imb',name:'Marion box',amount:20,date:'8'},nowK());month(nowK()).incomes.find(i=>i.name==='Marion box').status='Reçu'},false)"); await wait(300);
  await open(A, pa); await A.eval(`fixCreate(active,{name:'Ma box',amount:20,date:'8',cat:'Virement',xfer:{acc:'${C}'}})`); await wait(800); A.eval("mutate(()=>{month(nowK()).expenses.find(e=>e.name==='Ma box').status='Payé'},false)"); await wait(300); await open(A, C);
  A.eval("mbDialog('box')"); ok('Mon virement déjà noté est proposé d’abord', /^Déjà noté : Ma box/.test($q(A, '#f_src').value), $q(A, '#f_src').value); sub(A); await wait(1500);
  ok('Relié : toujours un seul virement, classé Logement ce mois-ci', meta(pa).expenses.filter(t => /box/i.test(t.name)).length === 1 && mon(pa).expenses.find(e => e.name === 'Ma box').cat === 'Logement', JSON.stringify(mon(pa).expenses));
  await open(B, pb); B.eval(`mbAskDialog('${C}','box')`); pick(B, 'f_dup', /Marion box/); sub(B); await wait(2000);
  ok('Recette notée à la main remplacée, et déjà reçue', meta(C).incomes.filter(i => i.amount === 20).length === 2 && !meta(C).incomes.some(i => i.name === 'Marion box') && mon(C).incomes.filter(i => i.amount === 20 && i.name === 'Box').map(i => i.status).join() === 'Reçu' && mon(pb).expenses.find(e => e.name === 'Box').status === 'Payé', JSON.stringify(mon(C).incomes));
  ok('Box : rien dans les statistiques du commun', cT('Box').share === 0);

  console.log('— 6. Refuser, puis arrêter');
  A.eval("mutate(()=>{tplAdd('expenses',{tmplId:'eau',name:'Eau',amount:30.01,date:'9',cat:'Logement',isDivided:false},nowK())},false)"); A.eval("mbDialog('eau')"); ok('Montant impair : 15,01 et 15', $q(A, '#f_p0').value === '15,01' && $q(A, '#f_p1').value === '15'); sub(A); await wait(1200);
  await B.eval(`mbNo('${C}','eau')`); await wait(500); ok('Refusé : sa part reste au commun, rien chez B', cT('Eau').share === 15 && !meta(pb).expenses.some(t => t.name === 'Eau') && !B.eval('mbAsks().length'));
  await A.eval("mbEdit(active,'box',x=>{delete x.mb;delete x.share})"); await wait(1500); ok('Arrêté : le commun compte de nouveau la charge', cT('Box').share === undefined && mon(C).expenses.find(e => e.name === 'Box').share === undefined);
  B.eval("go('accueil')"); ok('B choisit quoi faire de son virement', /n’est plus partagée/.test(text(B, '#v-accueil .mborph'))); await click(B, '#v-accueil [data-a=mb-stop]'); await wait(1000);
  ok('Arrêté des deux côtés ; le virement déjà payé reste', !meta(pb).expenses.some(t => t.name === 'Box') && mon(pb).expenses.some(e => e.name === 'Box' && e.status === 'Payé') && mon(C).incomes.some(i => i.name === 'Box' && i.status === 'Reçu'));
  ok('A aussi est prévenu', A.eval('mbOrphans().length') === 1); ok('Budgets d’un compte simple : bouton habituel', (await open(A, pa), !A.eval("mbCan({tmplId:'x'})")));
  end();
});
