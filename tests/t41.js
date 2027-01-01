// Charges tous les 3, 6 ou 12 mois, somme à mettre de côté, et « il me reste jusqu'à la paie ».
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  const K = i => w.eval(`shiftK(nowK(),${i})`);
  const has = (i, tid) => J(w, `month('${K(i)}').expenses.some(e=>e.tmplId==='${tid}')`);
  console.log('— Charge trimestrielle');
  w.eval(`mutate(()=>{S.templates.expenses.push({tmplId:'q1',name:'Eau',amount:90,date:'15',cat:'Énergie',every:3,anchor:nowK()})},false)`);
  ok('Mois 1 et 2 : absente ; mois 3 et 6 : présente', !has(1, 'q1') && !has(2, 'q1') && has(3, 'q1') && has(6, 'q1'));
  ok('La ligne du mois ne recopie pas la fréquence (format inchangé)', J(w, `Object.keys(month('${K(3)}').expenses.find(e=>e.tmplId==='q1'))`).every(k => k !== 'every' && k !== 'anchor'));
  ok('Une charge sans fréquence reste mensuelle', w.eval(`dueIn({},nowK())&&dueIn({every:1},shiftK(nowK(),5))`));
  ok('Prochaine échéance et somme à mettre de côté', w.eval(`nextDue(S.templates.expenses.find(t=>t.tmplId==='q1'),shiftK(nowK(),1))`) === K(3) && w.eval(`provision({amount:90,every:3})`) === 30 && w.eval(`provision({amount:1200,every:12})`) === 100);

  console.log('— Passer une charge mensuelle en annuelle');
  w.eval(`mutate(()=>{ tplAdd('expenses',{tmplId:'m1',name:'Assurance',amount:240,date:'10',cat:'Assurance'},nowK()); for(const i of [0,1,2,3]) month(shiftK(nowK(),i)).savingGoal=0; month(shiftK(nowK(),-1)).savingGoal=0;
    if(!month(shiftK(nowK(),-1)).expenses.some(e=>e.tmplId==='m1')) month(shiftK(nowK(),-1)).expenses.push({id:'old',tmplId:'m1',name:'Assurance',amount:20,date:'10',status:'Payé',cat:'Assurance',isFixed:true});
    month(shiftK(nowK(),1)).expenses.find(e=>e.tmplId==='m1').status='Payé'; },false)`); await wait(300);
  w.eval(`setFrequency('m1',12,shiftK(nowK(),2))`); await wait(300);
  ok('Mois prévus non concernés : la ligne à payer est retirée', !has(0, 'm1') && !has(3, 'm1'));
  ok('Le mois d\'échéance l\'a', has(2, 'm1'));
  ok('Ce qui est déjà payé n\'est jamais retiré (passé et futur)', has(-1, 'm1') && has(1, 'm1'));
  ok('Dans un an : présente ; dans 13 mois : absente', has(14, 'm1') && !has(15, 'm1'));
  w.eval(`setFrequency('m1',1)`); await wait(200);
  ok('Retour en mensuel : les mois ouverts la retrouvent', has(0, 'm1') && has(3, 'm1'));

  console.log('— Réglages et fiche');
  w.eval("UI.pt='fixes';go('parametres')"); await wait(60);
  await change(w, '#v-fixes tr[data-id=q1] select[data-f=every]', '6');
  ok('Choisir « tous les 6 mois » dans la liste', J(w, "S.templates.expenses.find(t=>t.tmplId==='q1').every") === 6 && !!$q(w, '#v-fixes tr[data-id=q1] input[data-f=anchor]'));
  await change(w, '#v-fixes tr[data-id=q1] input[data-f=anchor]', K(1));
  ok('Choisir le mois de la prochaine échéance', has(1, 'q1') && has(7, 'q1') && !has(3, 'q1'));
  w.eval("go('accueil');cur=keyDate(nowK());openPanel('expenses')"); await wait(80);
  await type(w, '#pn-a', '600'); await type(w, '#pn-n', 'Taxe foncière');
  await click(w, '#panel [data-p=repeat]');
  await change(w, '#f_every', '12'); w.document.querySelector('#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(500);
  const tf = J(w, "S.templates.expenses.find(t=>t.name==='Taxe foncière')||null");
  ok('Nouvelle dépense répétée « chaque année »', !!tf && tf.every === 12 && tf.anchor === K(0), JSON.stringify(tf));
  ok('Elle ne revient pas le mois prochain', !has(1, tf && tf.tmplId));
  w.eval("go('budgets')"); await wait(80);
  ok('Budgets : charges non mensuelles, prochaine date et mise de côté (600 €/an → 50 €/mois)', /Taxe foncière/.test(text(w, '#v-budgets #nonmensuel')) && /50,00/.test(text(w, '#v-budgets #nonmensuel')), text(w, '#v-budgets #nonmensuel').slice(0, 200));
  await w.eval(`fixCreate(active,{name:'Impôt partagé',amount:300,date:'5',cat:'Autre',every:12,anchor:shiftK(nowK(),2)})`); await wait(300);
  ok('Une charge fixe partagée garde sa fréquence chez l\'autre', J(w, "S.templates.expenses.find(t=>t.name==='Impôt partagé').every") === 12 && !has(0, J(w, "S.templates.expenses.find(t=>t.name==='Impôt partagé').tmplId")));

  console.log('— « Jusqu’à ta paie » retiré');
  const v = await login(world(process.argv[2]), 'paie', 'uP');
  v.eval("go('accueil')"); await wait(80);
  ok('Accueil : plus de carte « Jusqu’à ta paie »', !v.document.querySelector('#v-accueil #paie') && !/Jusqu.à ta paie/.test(text(v, '#v-accueil')));
  ok('Plus de fonctions de calcul de paie', J(v, "typeof untilPay === 'undefined' && typeof paydayDialog === 'undefined'"));
  end();
});
