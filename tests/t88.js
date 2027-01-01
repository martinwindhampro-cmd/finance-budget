// v77 : mêmes totaux partout dans Historique, budget trop élevé signalé
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const S = world(process.argv[2]), w = await login(S); await wait(600); const E = s => w.eval(s), n = s => s.replace(/[\s\u202f\u00a0]/g, '');
  E(`mutate(()=>{ const p=month(shiftK(nowK(),-1)), m=month(nowK()), x=(name,amount,o)=>({id:uid(),name,amount,date:'1',status:'Payé',cat:'Loisirs',isDivided:false,...o});
    p.expenses=[x('Cinéma',100),x('Loyer',700,{cat:'Logement',isFixed:true})]; p.incomes=[x('Salaire',2000,{status:'Reçu'})]; p.budgets=[];
    m.expenses=[x('Concert',60,{share:30}),x('Loyer',700,{cat:'Logement',isFixed:true,status:'Prévu'}),x('Internet',30,{cat:'Abonnement',isFixed:true}),x('Vers livret',500,{cat:'Virement',xfer:{kind:'acc',acc:'zz'}})];
    m.incomes=[x('Prime',200,{status:'Reçu'}),x('Salaire',2000,{status:'En attente'})]; m.budgets=[]; m.savingGoal=0; },false)`);

  console.log('— 1. Historique');
  E("UI.hp=0;go('historique')"); await wait(120); const R = J(w, 'hRows().map(r=>[r.inc,r.out,r.wInc,r.wOut])'), H = text(w, '#v-historique');
  ok('Mois en cours : payé et reçu seulement, le reste à part', JSON.stringify(R[R.length - 1]) === '[200,60,2000,700]', JSON.stringify(R));
  ok('Mois passé inchangé', JSON.stringify(R[R.length - 2]) === '[2000,800,0,0]', JSON.stringify(R));
  ok('Tuile = camembert = 860 €', n(text(w, '.htiles')).includes('860€autotal') && n(text(w, '#pie-hist .piec')).startsWith('860€'), text(w, '.htiles'));
  ok('Tuile = « D’où vient l’argent » = 2 200 €', n(text(w, '.htiles')).includes('2200€autotal') && n(text(w, '#recettes-cat .ch')).includes('+2200€'));
  ok('L’attente est expliquée', /700 € de charges fixes à payer et 2 000 € de recettes à recevoir/.test(text(w, '#h-wait').replace(/[\u202f\u00a0]/g, ' ')), text(w, '#h-wait'));
  ok('Et dite dans le tableau', /\+ 700 €/.test(text(w, '#v-historique tbody tr').replace(/[\u202f\u00a0]/g, ' ')));
  ok('Le solde estimé compte toujours tout', E('hRows().slice(-1)[0].end===calc(month(nowK()),nowK()).est'));
  E("mutate(()=>{month(nowK()).expenses.find(e=>e.name==='Loyer').status='Payé';month(nowK()).incomes.forEach(i=>i.status='Reçu')},false);go('historique')"); await wait(80);
  ok('Tout payé et reçu : plus de note', !$q(w, '#h-wait') && E('hRows().slice(-1)[0].out') === 760);

  console.log('— 2. Budget trop élevé');
  E("go('budgets')"); await wait(60); ok('Tout est couvert : rien', !$q(w, '#bud-short'));
  E('budgetDialog()'); await change(w, '#f_cat', 'Alimentation'); await type(w, '#f_amount', '900'); ok('Pendant la saisie : ce qui restera', /restera/.test(text(w, '#bud-free')), text(w, '#bud-free'));
  await type(w, '#f_amount', '1500'); const live = n(text(w, '#bud-free')); ok('Pendant la saisie : trop élevé', /Tropélevé:ilmanquera\d+,00€/.test(live), live);
  $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(120);
  const miss = E('-calc(month(nowK()),nowK()).free'); ok('Enregistré quand même, la carte dit ce qui manque', miss > 0 && n(text(w, '#bud-short')).includes('Ilmanque' + n(E(`eur(${miss})`))) && live.includes(n(E(`eur(${miss})`))), text(w, '#bud-short') + live);
  E("mutate(()=>{month(nowK()).incomes=[]},false);go('budgets')"); await wait(60); ok('Aucune recette : dit autrement', /Aucune recette notée/.test(text(w, '#bud-short')));
  E("cur=keyDate(shiftK(nowK(),-1));mutate(()=>{month().budgets=[{id:'b',cat:'Loisirs',amount:9000}]},false);go('budgets')"); await wait(60); ok('Mois terminé : pas d’alerte', !$q(w, '#bud-short'));
  end();
});
