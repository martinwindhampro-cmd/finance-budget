// v61 : un virement avec une catégorie compte comme les autres opérations ; un simple transfert entre mes comptes ne compte ni en dépense ni en recette.
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), w = await login(W), a = w.eval('active'), b = await w.eval("createAccount({name:'Joint'})"); w.eval(`openAccount('${a}')`); await wait(500);
  const open = async id => { w.eval(`openAccount('${id}')`); await wait(500); };
  const hist = () => w.eval("(()=>{const r=hRows().pop();return r.inc+'/'+r.out})()"), cur = () => w.eval('calc(month(nowK()),nowK()).current');
  const xf = async (amt, name, cat) => { w.eval("openPanel('expenses')"); await click(w, '#panel [data-p=type][data-v=xfer]'); w.eval(`P.d.amount='${amt}';P.d.name='${name}';P.d.cat='${cat}';P.d.date=String(today());P.dest='${b}'`); await click(w, '#panel [data-p=save]'); await wait(900); };
  w.eval("mutate(()=>{const m=month(nowK());m.bankBalance=1000;m.incomes.push({id:'s',name:'Salaire',amount:2000,date:'1',status:'Reçu',icat:'Salaire',isFixed:false});m.expenses.push({id:'c',name:'Courses',amount:50,date:'1',status:'Payé',cat:'Alimentation',isFixed:false})},false)"); await wait(300);
  ok('Départ : 2 000 € reçus, 50 € dépensés', hist() === '2000/50', hist());

  console.log('— Simple transfert');
  await xf(500, 'Vers joint', 'Virement');
  ok('Historique inchangé', hist() === '2000/50', hist()); ok('Le solde bouge bien : 2 450 €', cur() === 2450, cur());
  w.eval("go('mouvements')"); ok('Mouvements : 50 € de dépenses, transferts à part', /−50,00\s€ ?dont 50,00\s€ déjà payées · transferts à part : 500,00/.test(text(w, '.mvside')), text(w, '.mvside'));
  ok('Absent des catégories', !('Virement' in J(w, 'catTotals(month(nowK()))')));
  w.eval("UI.q='vers joint';UI.qAll=true;render()"); ok('Recherche : montré comme transfert', /1 résultat · transferts 500,00/.test(text(w, '.qtotal')), text(w, '.qtotal')); w.eval("UI.q='';UI.qAll=false");
  await open(b); ok('Compte d’arrivée : solde 500 €, aucune recette', cur() === 500 && hist() === '0/0', cur() + ' ' + hist());

  console.log('— Recette reçue par virement, avec une catégorie');
  const id = w.eval("month(nowK()).incomes.find(i=>i.name==='Vers joint').id");
  w.eval(`openPanel('incomes','${id}')`); await wait(30);
  ok('La fiche propose « Aucune (simple transfert) » et les catégories', $q(w, '#panel [data-p=icat].on').textContent === 'Aucune (simple transfert)' && !!$q(w, '#panel [data-p=icat][data-v="Loyer perçu"]'));
  await click(w, '#panel [data-p=icat][data-v="Loyer perçu"]'); await click(w, '#panel [data-p=save]'); await wait(900);
  ok('Comptée dans l’Historique et les catégories', hist() === '500/0' && JSON.stringify(J(w, 'incTotals([nowK()])')) === '[["Loyer perçu",500]]', hist() + JSON.stringify(J(w, 'incTotals([nowK()])')));
  w.eval("go('historique')"); ok('« D’où vient l’argent » la montre', /Loyer perçu/.test(text(w, '#recettes-cat')));
  w.eval("go('mouvements')"); ok('Visible sur la ligne', /Loyer perçu · /.test(text(w, '#v-mouvements')));
  w.eval("catSheet('incomes','Loyer perçu',[nowK()])"); ok('Détail de la catégorie', /500,00/.test(text(w, '#cat-dlg'))); w.eval("$('cat-dlg').close()");
  w.eval(`openPanel('incomes','${id}')`); await wait(30); await click(w, '#panel [data-p=icat][data-v=""]'); await click(w, '#panel [data-p=save]'); await wait(900);
  ok('Catégorie retirée : de nouveau un simple transfert', hist() === '0/0', hist());

  console.log('— Dépense payée par virement, avec une catégorie');
  await open(a); await xf(150, 'Courses du mois', 'Alimentation');
  ok('Comptée une fois : 200 € dépensés', hist() === '2000/200' && J(w, 'catTotals(month(nowK()))').Alimentation === 200, hist());
  await open(b); ok('De l’autre côté : pas une recette tant qu’elle n’a pas de catégorie', hist() === '0/0' && cur() === 650, hist() + ' ' + cur());
  w.eval("mutate(()=>{month(nowK()).incomes.push({id:'p',name:'Papa',amount:80,date:'2',status:'Reçu',isFixed:false,xfer:{id:'z',kind:'person',from:'papa@test.fr'}})},false)"); await wait(200);
  ok('Virement reçu d’une personne : une vraie recette', hist() === '80/0', hist());

  console.log('— Virement automatique et compte épargne');
  w.eval("mutate(()=>{tplAdd('incomes',{tmplId:'ra',name:'Auto',amount:30,date:'3',xfer:{kind:'acc',acc:'x',auto:true,rid:'r'}},nowK())},false)"); w.eval("UI.pt='fixes';go('parametres')");
  const s = $q(w, '#v-parametres [data-id=ra] [data-f=icat]'); s.value = 'Cadeau'; s.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(200);
  ok('Recette fixe par virement : catégorie gardée le mois suivant', w.eval("month(shiftK(nowK(),1)).incomes.find(i=>i.tmplId==='ra').icat") === 'Cadeau');
  const e = await w.eval("createAccount({name:'Livret',kind:'epargne'})"); await open(e); w.eval("mutate(()=>{month(nowK()).incomes.push({id:'v',name:'Versement',amount:40,date:'1',status:'Reçu',xfer:{id:'q',kind:'acc',acc:'x'}})},false)");
  ok('Compte épargne : les versements restent comptés', hist() === '40/0', hist());
  end();
});
