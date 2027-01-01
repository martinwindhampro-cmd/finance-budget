// v70 : un seul formulaire pour les charges fixes ; parts, compte, virement auto ou non, charges non mensuelles, mois déjà ouverts
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), A = await login(W, 'robin', 'uA'), B = await login(W, 'marion', 'uB'), pa = A.eval('active'), pb = B.eval('active');
  const C = await A.eval("createAccount({name:'Commun'})"); await A.eval(`inviteMember('marion@test.fr','${C}','Commun')`); await wait(200); await B.eval('acceptInvite(INV.in[0])'); await wait(500);
  const open = async (w, a) => { w.eval(`cur=keyDate(nowK());openAccount('${a}')`); await wait(600); }, sub = w => $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })), pick = (w, id, re) => { const s = $q(w, '#' + id); s.value = [...s.options].find(o => re.test(o.text)).value; s.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const meta = a => JSON.parse(W.store.get('accounts/' + a).meta).templates, K = n => A.eval(`shiftK(nowK(),${n})`), mon = (a, k) => { const d = W.store.get(`accounts/${a}/months/${k}`); return d ? JSON.parse(d.data) : null; };
  const n = (a, k, t, name) => (mon(a, k)?.[t] || []).filter(e => e.name === name).length, st = w => J(w, '(()=>{const c=calc(month(nowK()),nowK());return {out:c.outMine,cash:c.outAll,inAll:c.incAll,inc:c.incMine}})()');
  const tpl = (a, name) => meta(a).expenses.filter(t => t.name === name), accept = async (w, re) => { w.eval("go('messages')"); await click(w, [...w.document.querySelectorAll('#v-messages .mbask')].find(r => re.test(r.textContent)).querySelector('[data-a=mb-yes]')); };
  // le mois prochain est déjà ouvert et modifié sur les trois comptes
  for (const [w, a] of [[A, pa], [B, pb], [A, C]]) { await open(w, a); w.eval(`mutate(()=>{month('${K(1)}').expenses.push({id:uid(),name:'x',amount:1,date:'1',status:'Prévu',cat:'Autre'})},false)`); await wait(1700); }
  await open(B, pb); await open(A, C);

  console.log('— 1. « + Charge fixe » : tout dans une fenêtre');
  A.eval("go('fixes')"); await click(A, '#v-fixes [data-a=tadd][data-t=expenses]');
  ok('Compte commun proposé, comptes au choix', $q(A, '#f_acc').value === C && $q(A, '#f_acc').options.length === 2);
  await type(A, '#f_nom', 'MAIF'); await type(A, '#f_tot', '40'); await type(A, '#f_jour', '5'); await click(A, '#dlg [data-s="1"]');
  ok('Moitié-moitié', $q(A, '#f_p0').value === '20' && $q(A, '#f_p1').value === '20'); await type(A, '#f_p0', '25'); ok('Ma part changée : l’autre suit', $q(A, '#f_p1').value === '15'); await type(A, '#f_p0', '20');
  ok('Résumé clair avant d’enregistrer', /40,00\s€ reçus, 40,00\s€ prélevés\. Rien dans ses statistiques/.test(text(A, '#fxrec')) && /Virement de 20,00/.test(text(A, '#fxrec')), text(A, '#fxrec'));
  sub(A); await wait(1800); ok('Une seule charge sur le commun', tpl(C, 'MAIF').length === 1 && !$q(A, '#dlg').open);
  ok('Chez A : ce mois et le mois prochain déjà ouvert', n(pa, K(0), 'expenses', 'MAIF') === 1 && n(pa, K(1), 'expenses', 'MAIF') === 1, [n(pa, K(0), 'expenses', 'MAIF'), n(pa, K(1), 'expenses', 'MAIF')].join());
  await accept(B, /MAIF/); ok('B choisit son compte et le virement', !!$q(B, '#f_src') && $q(B, '#f_how').value === 'Automatique'); sub(B); await wait(2200);
  ok('Chez B : les deux mois', n(pb, K(0), 'expenses', 'MAIF') === 1 && n(pb, K(1), 'expenses', 'MAIF') === 1);
  ok('Sur C : 2 virements reçus chaque mois', n(C, K(0), 'incomes', 'MAIF') === 2 && n(C, K(1), 'incomes', 'MAIF') === 2, n(C, K(0), 'incomes', 'MAIF') + ',' + n(C, K(1), 'incomes', 'MAIF'));
  let s = st(A); ok('C : 40 reçus, 40 prélevés, rien en statistiques', s.out === 0 && s.inc === 0 && s.cash === 40 && s.inAll === 40, JSON.stringify(s)); ok('B : 20 € en statistiques', st(B).out === 20);

  console.log('— 2. « Ajouter » puis « Répéter » : le même formulaire, sans virement automatique');
  A.eval("openPanel('expenses')"); await type(A, '#pn-a', '60'); await type(A, '#pn-n', 'Internet'); await click(A, '#panel [data-p=repeat]');
  ok('Formulaire ouvert, déjà rempli, « Partagée » proposé', $q(A, '#f_nom').value === 'Internet' && $q(A, '#f_tot').value === '60' && !!$q(A, '#f_p0') && $q(A, '#f_paid').checked && !A.eval('P'));
  $q(A, '#f_auto').checked = false; $q(A, '#f_auto').dispatchEvent(new A.Event('change', { bubbles: true })); await wait(50); ok('Expliqué', /Note le virement toi-même, sans catégorie/.test(text(A, '#dlg'))); sub(A); await wait(1800);
  ok('Payée ce mois-ci sur C', mon(C, K(0)).expenses.find(e => e.name === 'Internet').status === 'Payé'); ok('Pas de recette créée', n(C, K(0), 'incomes', 'Internet') === 0);
  await accept(B, /Internet/); ok('B : « Je le note moi-même » proposé', $q(B, '#f_how').value === 'Je le note moi-même'); sub(B); await wait(1800);
  s = st(B); ok('B : 30 € de plus en statistiques, rien ne sort du compte', s.out === 50 && s.cash === 20, JSON.stringify(s)); ok('C : toujours aucune statistique', st(A).out === 0, st(A).out);
  const ti = tpl(C, 'Internet')[0].tmplId; A.eval("go('fixes')"); const el = $q(A, `#v-fixes [data-id="${ti}"] [data-f=amount]`); el.value = '70'; el.dispatchEvent(new A.Event('change', { bubbles: true })); await wait(1500);
  ok('Montant changé : ma part sans virement suit', tpl(pa, 'Internet')[0].amount === 35 && mon(pa, K(0)).expenses.find(e => e.name === 'Internet').amount === 35);
  await click(A, `#v-fixes [data-id="${ti}"] [data-a=tshare]`); ok('Réglage retrouvé', !$q(A, '#f_auto').checked && $q(A, '#f_p0').value === '35' && !$q(A, '#f_nom'));
  $q(A, '#f_auto').checked = true; $q(A, '#f_auto').dispatchEvent(new A.Event('change', { bubbles: true })); await wait(50); sub(A); await wait(1800);
  ok('Passé en virement automatique : une seule fois chez A', tpl(pa, 'Internet').length === 1 && !tpl(pa, 'Internet')[0].nc && n(pa, K(0), 'expenses', 'Internet') === 1 && n(C, K(0), 'incomes', 'Internet') === 1, JSON.stringify(tpl(pa, 'Internet')));

  console.log('— 3. « ½ » ou « Partagée » d’avant : signalé, complété, sans doublon');
  A.eval("mutate(()=>{tplAdd('expenses',{tmplId:'gaz',name:'Gaz',amount:50,date:'5',cat:'Énergie',isDivided:true},nowK());tplAdd('expenses',{tmplId:'eau',name:'Eau',amount:30,date:'5',cat:'Énergie',isDivided:false,share:15},nowK())},false);go('fixes')"); await wait(200);
  ok('Signalé dans Fixes', /½ ici, rien chez les membres/.test(text(A, '#v-fixes [data-id=gaz]')) && /½ ici/.test(text(A, '#v-fixes [data-id=eau]')) && !/½ ici/.test(text(A, `#v-fixes [data-id="${ti}"]`)));
  ok('Plus de bouton ½ sur un compte commun', !$q(A, '#v-fixes [data-id=gaz] [data-a=thalf]'));
  await open(A, pa); A.eval("mutate(()=>{tplAdd('expenses',{tmplId:'gazA',name:'gaz',amount:25,date:'5',cat:'Énergie',isDivided:false},nowK());month(nowK()).expenses.find(e=>e.name==='gaz').status='Payé'},false)"); await wait(1500); await open(A, C);
  A.eval("go('fixes')"); await click(A, '#v-fixes [data-id=gaz] [data-a=tshare]'); ok('Déjà noté sur mon compte : proposé de remplacer', /déjà noté sur/.test(text(A, '#dlg')) && $q(A, '#f_rep').value === 'Oui, la remplacer'); sub(A); await wait(1800);
  ok('Remplacée, et pas comptée deux fois ce mois-ci', meta(pa).expenses.filter(t => /gaz/i.test(t.name)).length === 1 && mon(pa, K(0)).expenses.filter(e => /gaz/i.test(e.name)).length === 1 && mon(pa, K(1)).expenses.filter(e => /gaz/i.test(e.name)).length === 1, JSON.stringify(mon(pa, K(0)).expenses.map(e => e.name)));
  const gz = tpl(C, 'Gaz')[0]; ok('C : le montant entier sort du solde', gz.isDivided === false && gz.share === 25 && mon(C, K(0)).expenses.find(e => e.name === 'Gaz').isDivided === false);
  const eau = A.eval("month(nowK()).expenses.find(e=>e.name==='Eau').id"); A.eval(`openPanel('expenses','${eau}')`); ok('Fiche : « Partager entre les membres »', /Partager entre les membres/.test(text(A, '#cmbox')) && /rien n’est noté/.test(text(A, '#cmbox'))); A.eval('closePanel()');

  console.log('— 4. Une fois par an');
  A.eval("go('fixes')"); await click(A, '#v-fixes [data-a=tadd][data-t=expenses]'); await type(A, '#f_nom', 'Taxe'); await type(A, '#f_tot', '120'); pick(A, 'f_every', /Chaque année/); await wait(60); ok('Prochaine échéance demandée', $q(A, '#f_anchor').value === K(0)); $q(A, '#f_anchor').value = K(1); $q(A, '#f_anchor').dispatchEvent(new A.Event('input', { bubbles: true })); sub(A); await wait(2000);
  ok('Virement seulement le mois de l’échéance', n(pa, K(0), 'expenses', 'Taxe') === 0 && n(pa, K(1), 'expenses', 'Taxe') === 1 && tpl(pa, 'Taxe')[0].every === 12 && n(C, K(0), 'incomes', 'Taxe') === 0 && n(C, K(1), 'incomes', 'Taxe') === 1);
  await accept(B, /Taxe/); ok('B : « chaque année »', /chaque année/.test(text(B, '#dlg'))); sub(B); await wait(2000); ok('C couvert par les deux', tpl(C, 'Taxe')[0].share === 0 && n(C, K(1), 'incomes', 'Taxe') === 2);
  A.eval(`cur=keyDate('${K(2)}');render()`); ok('Pas deux mois après', !J(A, 'month().expenses.some(e=>e.name==="Taxe")') && !J(A, 'month().incomes.some(e=>e.name==="Taxe")'));

  console.log('— 4 bis. À virer chaque mois');
  A.eval(`cur=keyDate(nowK());go('fixes')`); const E = tpl => tpl.filter(t => t.mb), due = (w, u) => w.eval(`mbDue(S.templates.expenses,nowK())`).find(r => r.u === u);
  const want = u => Math.round(E(meta(C).expenses).reduce((s, t) => s + (t.mb.parts.find(p => p.u === u)?.amt || 0) / (t.every || 1), 0) * 100) / 100;
  ok('Mon total : MAIF 20 + Internet 35 + Gaz 25 + Taxe 60 par an', due(A, 'uA').tot === 85 && want("uA") === 85, due(A, 'uA').tot + ' / ' + want('uA'));
  ok('Affiché en tête de Fixes, moi d’abord', /^Moi/.test(text(A, '#mbdue .mbd')) && /85,00/.test(text(A, '#mbdue .mbd summary')) && /60,00\s€ chaque année/.test(text(A, '#mbdue .mbd')) && /étalées/.test(text(A, '#mbdue')));
  ok('B : Gaz (25) et hausse d’Internet (5) pas encore acceptés, montrés à part', due(A, 'uB').tot === 55 && due(A, 'uB').wait === 30 && /\+ 30,00\s€ à accepter/.test(text(A, '#mbdue')), JSON.stringify(due(A, 'uB')));
  await open(B, C); B.eval("go('fixes')"); ok('B voit les mêmes chiffres, lui d’abord', /^Moi/.test(text(B, '#mbdue .mbd')) && due(B, "uA").tot === 85 && due(B, 'uB').tot === 55); await open(B, pb); B.eval("go('fixes')"); ok('Rien sur un compte simple', !$q(B, '#mbdue'));

  console.log('— 5. Depuis un autre compte, et refus');
  await open(A, pa); A.eval("go('fixes')"); await click(A, '#v-fixes [data-a=tadd][data-t=expenses]'); ok('Compte simple : pas de parts, une aide', !$q(A, '#f_p0') && /Invite d’abord/.test(text(A, '#dlg'))); pick(A, 'f_acc', /Commun/); await wait(60);
  ok('Compte commun choisi : les parts arrivent', !!$q(A, '#f_p0')); sub(A); ok('Sans nom : refusé', $q(A, '#dlg').open); await type(A, '#f_nom', 'Loyer'); await type(A, '#f_tot', '750'); $q(A, '#f_p0').value = '800'; sub(A); ok('Parts trop grandes : refusé', $q(A, '#dlg').open); $q(A, '#f_p0').value = '375'; sub(A); await wait(2000);
  ok('Créée sur C et chez A', tpl(C, 'Loyer').length === 1 && tpl(pa, 'Loyer')[0].amount === 375 && n(C, K(0), 'expenses', 'Loyer') === 1 && n(C, K(1), 'expenses', 'Loyer') === 1 && n(pa, K(0), 'expenses', 'Loyer') === 1 && n(C, K(0), 'incomes', 'Loyer') === 1);
  await B.eval(`mbNo('${C}','${tpl(C, 'Loyer')[0].tmplId}')`); await wait(600); ok('Refusé par B : 375 € restent comptés sur C', tpl(C, 'Loyer')[0].share === 375 && !tpl(pb, 'Loyer').length);

  console.log('— 6. Virement récurrent noté à la main : mois suivants compris');
  A.eval("openPanel('expenses')"); await click(A, '#panel [data-p=type][data-v=xfer]'); A.eval(`P.d.amount='10';P.d.name='Courses';P.repeat=true;P.dest='${C}'`); await click(A, '#panel [data-p=save]'); await wait(1500);
  ok('Reçu sur C ce mois et le suivant', n(C, K(0), 'incomes', 'Courses') === 1 && n(C, K(1), 'incomes', 'Courses') === 1);
  end();
});
