// Plusieurs comptes bancaires sur le même profil : courant, joint, livret d'épargne + placements. Isolation, totaux, épargne, fin de mois.
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  const k0 = w.eval('nowK()'), K = i => w.eval(`shiftK(nowK(),${i})`);
  const open = async id => { w.eval(`openAccount('${id}')`); for (let i = 0; i < 30 && !(w.eval('loaded') && w.eval('active') === id); i++) await wait(100); await wait(150); };
  const seed = js => { w.eval(`mutate(()=>{ ${js} },false)`); };
  const mois = (i, bal, inc, out) => `{ const m=month(shiftK(nowK(),${i})); m.bankBalance=${bal}; m.incomes=[{id:'i${i}',name:'Entrée',amount:${inc},date:'2',status:'Reçu',isFixed:false,isDivided:false}]; m.expenses=[{id:'e${i}',name:'Sortie',amount:${out},date:'9',status:'Payé',cat:'Autre',isFixed:false,isDivided:false}]; }`;

  console.log('— Trois comptes sur le même profil');
  const main = w.eval('active');
  seed(mois(-1, 1000, 2000, 500) + mois(0, null, 2000, 300));              // courant : 1000 + 1500 = 2500 au 1er ; +1700 ce mois
  await wait(300);
  const joint = await w.eval("createAccount({name:'Compte joint',bank:'Crédit Agricole',kind:'courant'})"), liv = await w.eval("createAccount({name:'Livret A',bank:'Crédit Agricole',kind:'epargne'})");
  await wait(300);
  await open(joint); seed(mois(-1, 200, 900, 400) + mois(0, null, 900, 100)); await wait(300);   // joint : 200 + 500 = 700 ; +800 → 1500
  await open(liv); seed(mois(-1, 3000, 150, 0) + mois(0, null, 150, 0)); await wait(300);        // livret : 3000 + 150 = 3150 ; +150 → 3300
  await open(main); await wait(300);
  ok('3 comptes dans le sélecteur', w.eval('accIds.length') === 3 && /Compte joint/.test(text(w, '.accsw-slot, #navlist') + w.eval("accIds.map(i=>ACC[i].name).join()")));

  console.log('— Les données restent séparées');
  const cur = id => J(w, `(()=>{const k=nowK();const c=calc(month(k),k);return {init:c.init,cur:c.current,n:month(k).expenses.length}})()`);
  ok('Courant : solde au 1er 2 500, actuel 4 200', J(w, 'active') === main && cur().init === 2500 && cur().cur === 4200, JSON.stringify(cur()));
  await open(joint); ok('Joint : solde au 1er 700, actuel 1 500 (rien du courant)', cur().init === 700 && cur().cur === 1500 && J(w, "month().expenses[0].name") === 'Sortie' && !J(w, "month().expenses.some(e=>e.amount===300)"), JSON.stringify(cur()));
  await open(liv); ok('Livret : solde au 1er 3 150, actuel 3 300', cur().init === 3150 && cur().cur === 3300, JSON.stringify(cur()));
  await open(main); ok('Retour au courant : rien n’a bougé', cur().cur === 4200);
  await wait(1800);

  console.log('— Tous mes comptes');
  w.eval("go('comptes')"); await wait(150);
  const V = text(w, '#v-comptes');
  ok('Total des 3 comptes : 4 200 + 1 500 + 3 300 = 9 000', /9\s?000,00/.test(text(w, '#v-comptes .hero')), text(w, '#v-comptes .hero').slice(0, 220));
  ok('Détail : comptes courants 5 700, comptes d’épargne 3 300', /courants\s*5\s?700/.test(V) && /épargne\s*3\s?300/.test(V), V.slice(0, 300));
  ok('Une carte par compte avec sa banque', w.document.querySelectorAll('#v-comptes [data-a=acc-open]').length === 3 && /Crédit Agricole/.test(V));

  console.log('— Épargne : comptes bancaires + placements');
  w.eval("U.savAcc=[{id:'p1',name:'PEL',type:'PEL',bank:'Crédit Agricole',rate:2.5,access:'bloque',until:shiftK(nowK(),20),hist:{[nowK()]:10000}},{id:'p2',name:'LDDS',type:'LDDS',bank:'Boursorama',rate:1.7,hist:{[nowK()]:4000}}]; go('epargne')"); await wait(150);
  const E = text(w, '#v-epargne');
  ok('Épargne totale = livret 3 300 + placements 14 000 = 17 300', /17\s?300,00/.test(text(w, '#v-epargne .savhero')), text(w, '#v-epargne .savhero').slice(0, 160));
  ok('Le livret apparaît avec sa banque ; les placements par banque', /Livret A/.test(E) && /Crédit Agricole/.test(E) && /Boursorama/.test(E) && w.document.querySelectorAll('#v-epargne .scar .scd:not(.add)').length === 3);      // v67 : le livret (compte de l'appli) a sa carte à côté des placements
  w.eval('savCondDialog()');
  ok('Bandeau : bloqué 10 000 (PEL), disponible 4 000 + 3 300', /10\s?000/.test(text(w, '#dlg .savstrip .kp:nth-child(2)')) && /7\s?300/.test(text(w, '#dlg .savstrip .kp:nth-child(1)'))); w.document.getElementById('dlg').close();
  await click(w, `#v-epargne [data-a=liv-open][data-id="acc:${liv}"]`); await click(w, `#v-epargne [data-a=sav-on][data-id="acc:${liv}"]`); await click(w, '#v-epargne [data-a=sav-back]'); await wait(100);
  ok('« Pas compté » sort le livret du total : 14 000', /14\s?000,00/.test(text(w, '#v-epargne .savhero')) && /Pas compté/.test(text(w, '#v-epargne')));
  await click(w, `#v-epargne [data-a=liv-open][data-id="acc:${liv}"]`); await click(w, `#v-epargne [data-a=sav-on][data-id="acc:${liv}"]`); await wait(100);

  console.log('— Fin de mois par compte');
  const hist = async id => { await open(id); return J(w, 'hRows().map(r=>({k:r.k,start:r.start,end:r.end,src:r.src}))'); };
  const hM = await hist(main), hJ = await hist(joint);
  const lastM = hM.find(r => r.k === K(-1)), lastJ = hJ.find(r => r.k === K(-1));
  ok('Courant : fin du mois dernier = 2 500 (= départ de ce mois)', lastM && lastM.end === 2500 && hM.find(r => r.k === k0).start === 2500, JSON.stringify(hM));
  ok('Joint : fin du mois dernier = 700, indépendante du courant', lastJ && lastJ.end === 700 && hJ.find(r => r.k === k0).start === 700, JSON.stringify(hJ));
  ok('Chaque fin de mois = solde réel saisi au 1er du mois suivant quand il existe', (() => { w.eval(`mutate(()=>{month('${k0}').bankBalance=650},false)`); return true; })() && J(w, `hRows().find(r=>r.k==='${K(-1)}').end`) === 650 && J(w, `hRows().find(r=>r.k==='${K(-1)}').src`) === 'real');
  await open(main); await wait(300);
  ok('Le courant garde sa propre fin de mois après avoir changé le joint', J(w, `hRows().find(r=>r.k==='${K(-1)}').end`) === 2500);
  end();
});
