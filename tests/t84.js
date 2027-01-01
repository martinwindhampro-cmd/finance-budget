// v73 : erreurs sous le champ, contrôle des saisies, montants masqués, retour, statut selon la date, échéance d'un crédit
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), w = await login(W); const E = s => w.eval(s);
  const sub = async () => { $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await wait(60); }, set = (id, v) => { $q(w, '#f_' + id).value = v; }, err = () => text(w, '.ferr'), shut = () => $q(w, '#dlg').close();
  const back = async () => { w.history.back(); await wait(120); };

  console.log('— 1. Lecture des montants');
  const P = { '1.234,56': 1234.56, '1 234,56': 1234.56, '1,234.56': 1234.56, '1.234.567': 1234567, '12,5': 12.5, '12.5': 12.5, '12,': 12, ',5': .5, '−3,2': -3.2, '20 €': 20, '12+5': 0, '12abc': 0, '1e5': 0, '1.23,4': 0, '': 0 };
  Object.entries(P).forEach(([t, v]) => ok(`« ${t} » = ${v}`, E(`parseAmt(${JSON.stringify(t)})`) === v, E(`parseAmt(${JSON.stringify(t)})`)));
  ok('Refusés avec une raison', ['12+5', '12abc', '0,001', '1.234', '999999999999999', '-5'].every(t => E(`amtErr('${t}')`))); ok('Acceptés', ['', '1.234,56', '1 234', '0,5', '12.50', '1.234.567'].every(t => !E(`amtErr('${t}')`)));
  ok('Taux et nombre de parts : toutes les décimales', !E("amtErr('0,12345',{lax:1})") && E("parseAmt('0,12345')") === .12345);

  console.log('— 2. Fiche d’un mouvement');
  E("openPanel('expenses')"); await click(w, '#panel [data-p=save]'); ok('Montant vide : erreur sous le champ', /Saisis un montant/.test(err()) && $q(w, '#pn-a').classList.contains('ko'));
  await type(w, '#pn-a', '12+5'); ok('L’erreur part dès qu’on corrige', !$q(w, '.ferr')); await click(w, '#panel [data-p=save]'); ok('« 12+5 » refusé', /seulement un nombre/.test(err()));
  await type(w, '#pn-a', '1.234,56'); await type(w, '#pn-n', 'Canapé'); await type(w, '#pn-d', '45'); await click(w, '#panel [data-p=save]'); ok('Jour 45 refusé', /Jour entre 1 et 31/.test(err()) && !J(w, 'month().expenses.length'));
  await type(w, '#pn-d', '1'); await click(w, '#panel [data-p=save]'); ok('1 234,56 € enregistré', E("month().expenses.find(e=>e.name==='Canapé').amount") === 1234.56);

  console.log('— 3. Statut selon la date');
  const last = E('dim(nowK())'), fut = last > E('today()');
  E("openPanel('expenses')"); ok('Aujourd’hui : payé', E('P.d.status') === 'Payé');
  if (fut) { await type(w, '#pn-d', String(last)); ok('Date à venir : à payer', E('P.d.status') === 'Prévu' && /À payer/.test(text(w, '#panel [data-p=status]'))); await type(w, '#pn-d', String(E('today()'))); ok('Date du jour : de nouveau payé', E('P.d.status') === 'Payé');
    await click(w, '#panel [data-p=status]'); await click(w, '#panel [data-p=status]'); await type(w, '#pn-d', String(last)); ok('Statut choisi à la main : gardé', E('P.d.status') === 'Payé'); }
  E('closePanel()'); E("cur=keyDate(shiftK(nowK(),1));render();openPanel('incomes')"); ok('Mois prochain : en attente', E('P.d.status') === 'En attente'); E("closePanel();cur=keyDate(shiftK(nowK(),-1));render();openPanel('expenses')"); ok('Mois passé : payé', E('P.d.status') === 'Payé'); E('closePanel();cur=keyDate(nowK());render()');

  if (fut) { const b2 = await w.eval("createAccount({name:'Joint'})"); await wait(300); E(`openPanel('expenses');P.type='xfer';P.xk='acc';P.dest='${b2}';P.d.amount='50';P.d.date=String(dim(nowK()));P.d.name='Plus tard';paintPanel()`); await click(w, '#panel [data-p=save]'); await wait(900);
    const o = JSON.parse(W.store.get(`accounts/${b2}/months/${E('nowK()')}`).data).incomes.find(i => i.name === 'Plus tard'); ok('Virement à venir : en attente des deux côtés', E("month().expenses.find(e=>e.name==='Plus tard').status") === 'Prévu' && o?.status === 'En attente', o?.status); }

  console.log('— 4. Budgets et catégories');
  E("budgetDialog()"); await sub(); ok('Sans montant : erreur sous le champ', /Saisis un montant/.test(err()) && $q(w, '#dlg').open); set('amount', '300'); set('cat', 'Alimentation'); await sub(); const n = J(w, 'month().budgets.length');
  E("budgetDialog()"); set('amount', '100'); set('cat', 'Alimentation'); await sub(); ok('Deuxième budget Alimentation refusé', J(w, 'month().budgets.length') === n && /déjà un budget de 300/.test(err())); shut();
  const bid = E("month().budgets.find(b=>b.cat==='Alimentation').id"); E(`budgetDialog('${bid}')`); set('amount', '350'); await sub(); ok('Modifier le premier : possible', E(`month().budgets.find(b=>b.id==='${bid}').amount`) === 350);
  E("mutate(()=>{S.categories=S.categories.filter(c=>c!=='Alimentation')},false)"); E(`budgetDialog('${bid}')`); ok('Catégorie supprimée : le budget la garde', $q(w, '#f_cat').value === 'Alimentation'); shut(); E("mutate(()=>{S.categories.push('Alimentation')},false)");
  E("UI.pt='compte';go('parametres')"); const nc = J(w, 'S.categories.length'); $q(w, '#newcat').value = ' alimentation '; await click(w, '[data-a=addcat]'); ok('« alimentation » en double refusée', J(w, 'S.categories.length') === nc);

  console.log('— 5. Fixes, avance, crédit');
  E("go('fixes')"); await click(w, '[data-a=tadd][data-t=incomes]'); ok('Rien de créé avant l’enregistrement', J(w, 'S.templates.incomes.length') === 0 && $q(w, '#dlg').open); await sub(); ok('Nom demandé', /Donne un nom/.test(err())); set('name', 'Salaire'); set('amount', '2000'); set('day', '32'); await sub(); ok('Jour refusé', /1 et 31/.test(err())); set('day', '1'); await sub();
  ok('Recette fixe créée', J(w, 'S.templates.incomes').some(t => t.name === 'Salaire' && t.amount === 2000 && t.date === '1') && J(w, 'month().incomes').some(i => i.name === 'Salaire'));
  const row = '#v-fixes [data-tpl=incomes]'; await change(w, row + ' [data-f=amount]', '-5'); ok('Montant négatif : ancien gardé', E('S.templates.incomes[0].amount') === 2000 && $q(w, row + ' [data-f=amount]').value === '2000'); await change(w, row + ' [data-f=name]', ' '); ok('Nom vide : ancien gardé', E('S.templates.incomes[0].name') === 'Salaire'); await change(w, row + ' [data-f=date]', '40'); ok('Jour 40 : ancien gardé', E('S.templates.incomes[0].date') === '1');
  E("mutate(()=>tplAdd('expenses',{tmplId:'loy',name:'Loyer',amount:800,date:'1',cat:'Logement',isDivided:false},nowK()),false);go('fixes')"); await click(w, '#v-fixes [data-id=loy] [data-a=thalf]'); ok('½ : le changement est annoncé', /moitié seulement, 400/.test(text(w, '#toast')) && E("S.templates.expenses.find(t=>t.tmplId==='loy').isDivided") === true);
  E("debtDialog(null,{})"); set('name', 'Resto'); set('amount', '80'); await sub(); ok('Avance sans nom de personne refusée', /nom de la personne/.test(err()) && !J(w, 'S.debts.length')); set('who', 'Julie'); await sub(); await wait(900); ok('Avec un nom : créée', J(w, 'S.debts.length') === 1); shut();
  E('loanDialog()'); set('name', 'Auto'); set('capital', '12000'); set('rate', '5'); set('months', '12'); set('pay', '10'); await sub(); ok('Mensualité de 10 € refusée', /ne rembourse pas le crédit.*1 ?027/.test(err().replace(/\s/g, ' ')), err()); shut();
  const L = "{capital:12000,rate:4.5,months:48,start:nowK(),day:DD}"; const td = E('today()'); if (fut) ok('La veille du jour : rien de remboursé', E('loanCalc(' + L.replace('DD', td + 1) + ').left') === 12000); ok('Le jour même : 11 771,36 €', Math.abs(E('loanCalc(' + L.replace('DD', td) + ').left') - 11771.36) < .01); ok('Sans jour : comme avant', E('loanCalc(' + L.replace('DD', "''") + ').paid') === 1);

  console.log('— 6. Saisie en cours');
  let asked = 0; w.confirm = () => (asked++, false); E("openPanel('expenses')"); await click(w, '#scrim'); ok('Fiche vide : se ferme sans question', !asked && !E('!!P'));
  E("openPanel('expenses')"); await type(w, '#pn-a', '20'); await click(w, '#scrim'); await click(w, '#panel [data-p=close]'); ok('Saisie commencée : question, et rien de perdu', asked === 2 && $q(w, '#pn-a').value === '20'); w.confirm = () => (asked++, true); await click(w, '#scrim'); await wait(20); ok('« Abandonner » ferme', !E('!!P'));
  w.confirm = () => (asked++, false); asked = 0; E('budgetDialog()'); await click(w, '#dlg [data-x]'); ok('Fenêtre non modifiée : pas de question', !asked && !$q(w, '#dlg').open); E('budgetDialog()'); await type(w, '#f_amount', '5'); await click(w, '#dlg [data-x]'); ok('Fenêtre modifiée : question', asked === 1 && $q(w, '#dlg').open); w.confirm = () => true; await click(w, '#dlg [data-x]'); await wait(20); ok('Puis fermée', !$q(w, '#dlg').open);

  console.log('— 7. Retour');
  E("go('accueil')"); await wait(900); E("go('mouvements')"); await wait(60); E("go('budgets')"); await wait(60); E("openPanel('expenses')"); await wait(60);
  await back(); ok('1er retour : ferme la fiche', !E('!!P') && E('UI.view') === 'budgets'); await back(); ok('2e : Mouvements', E('UI.view') === 'mouvements', E('UI.view')); await back(); ok('3e : Accueil', E('UI.view') === 'accueil', E('UI.view'));
  E("go('budgets')"); await wait(60); E('budgetDialog()'); await wait(60); await type(w, '#f_amount', '5'); w.confirm = () => false; await back(); ok('Retour avec une saisie : question, fenêtre gardée', $q(w, '#dlg').open && $q(w, '#f_amount').value === '5'); w.confirm = () => true; await back(); await wait(60); ok('Abandonner : fenêtre fermée, même écran', !$q(w, '#dlg').open && E('UI.view') === 'budgets');
  await wait(700); E("openPanel('expenses')"); await wait(60); E('closePanel()'); await wait(300); ok('Fermer à la main ne laisse pas de pas en trop', E('navState()===navDepth()'), E("navState()+'/'+navDepth()"));
  end();
});
