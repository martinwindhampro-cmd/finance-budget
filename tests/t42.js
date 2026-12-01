// Voyages à plusieurs : totaux en euros et en monnaie locale, qui doit quoi, au centime près.
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  const submit = async () => { w.document.querySelector('#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(300); };
  const today = w.eval('todayISO()'), plus = n => w.eval(`isoShift(todayISO(),${n})`);
  console.log('— Créer le voyage');
  w.eval("go('voyages')"); await wait(60);
  await click(w, '#v-voyages [data-a=trip-new]');
  for (const [id, v] of [['name', 'Roumanie'], ['from', plus(-1)], ['to', plus(5)], ['budget', '300'], ['people', 'Moi, Ana, Ion, Ana']]) await change(w, '#f_' + id, v);
  await change(w, '#f_cur', 'RON'); await submit();
  const t = () => J(w, 'S.trips[0]');
  ok('Voyage créé avec 3 personnes (sans doublon) en leu', t().name === 'Roumanie' && t().cur === 'RON' && t().people.map(p => p.name).join() === 'Moi,Ana,Ion' && t().budget === 300, JSON.stringify(t()));
  const [moi, ana, ion] = t().people.map(p => p.id);

  console.log('— Ajouter un mouvement : plus de voyage, monnaie choisie et retenue');
  w.eval("go('accueil');openPanel('expenses')"); await wait(150);
  ok('Voyage en cours, mais rien sur le voyage dans la fiche et monnaie = euro', !w.document.querySelector('#panel [data-p=trip],#panel [data-p=tripfor]') && !/✈️|Voyage/.test(text(w, '#panel')) && w.eval('P.trip') === null && w.eval('P.cur') === 'EUR', w.eval('P.cur'));
  await change(w, '#panel [data-pcur]', 'RON'); await wait(500); await type(w, '#pn-a', '50'); await type(w, '#pn-n', 'Café Brasov'); await click(w, '#panel [data-p=save]'); await wait(400);
  ok('Dépense en lei choisie à la main, non rattachée au voyage', J(w, "month().expenses.find(e=>e.name==='Café Brasov').fx.cur") === 'RON' && !w.eval("month().expenses.find(e=>e.name==='Café Brasov').trip"));
  w.eval("openPanel('expenses')"); await wait(120);
  ok('Prochaine opération : la dernière monnaie choisie (lei) est reprise', w.eval('P.cur') === 'RON');
  await change(w, '#panel [data-pcur]', 'EUR'); await type(w, '#pn-a', '8'); await type(w, '#pn-n', 'Pain'); await click(w, '#panel [data-p=save]'); await wait(400);
  w.eval("openPanel('expenses')"); await wait(120);
  ok('Si on repasse en euro, c’est l’euro qui est repris ensuite', w.eval('P.cur') === 'EUR'); w.eval('closePanel()');
  w.eval("mutate(()=>{ for (const k of Object.keys(S.months)) S.months[k].expenses = S.months[k].expenses.filter(e => !['Café Brasov','Pain'].includes(e.name)); }, false)"); await wait(150);

  console.log('— Ma dépense pendant le voyage (depuis l’écran du voyage)');
  w.eval(`go('voyages');UI.trip='${t().id}';render()`); await wait(80);
  await click(w, '#v-voyages [data-a=trip-mine]'); await wait(150);
  ok('Rattachée d’office au voyage, en lei, sans champ « voyage » à choisir', w.eval('P.trip') === t().id && w.eval('P.cur') === 'RON' && !$q(w, '#panel [data-p=trip]'));
  await type(w, '#pn-a', '100'); await type(w, '#pn-n', 'Dîner Brasov'); await click(w, '#panel [data-p=save]'); await wait(500);
  const mine_ = J(w, "month().expenses.find(e=>e.name==='Dîner Brasov')");
  ok('100 lei = 20 € rattachés au voyage', mine_.amount === 20 && mine_.trip === t().id && mine_.fx.cur === 'RON' && !mine_.tripFor);

  console.log('— Dépense payée par un ami');
  w.eval(`go('voyages');UI.trip='${t().id}';render()`); await wait(80);
  await click(w, '#v-voyages [data-a=trip-ext]'); await change(w, '#f_label', 'Hôtel'); await change(w, '#f_amt', '60'); await change(w, '#f_cur', 'EUR'); await change(w, '#f_by', 'Ana'); await submit();
  ok('Dépense d\'Ana ajoutée sans toucher à mon compte', t().ext.length === 1 && t().ext[0].amount === 60 && t().ext[0].by === ana && !J(w, "month().expenses.some(e=>e.name==='Hôtel')"));
  const bal = () => J(w, 'tripBalances(S.trips[0])');
  let r = bal();
  ok('Total 80 € · ma part 26,67 €', r.spent === 80 && r.share[moi] === 26.67, JSON.stringify(r.share));
  ok('Les parts font exactement le total', Math.round(Object.values(r.share).reduce((a, b) => a + b, 0) * 100) === 8000);
  const lines = () => J(w, 'tripSettle(S.trips[0])').map(s => s.from + '>' + s.to + ':' + s.amount).sort().join(' ');
  ok('Ion doit 26,66 € et moi 6,67 € à Ana (2 virements au minimum)', lines() === [ion + '>' + ana + ':26.66', moi + '>' + ana + ':6.67'].sort().join(' '), lines());
  ok('Total aussi en lei (400 lei)', r.local === 400, r.local);
  ok('L\'écran affiche qui doit quoi', /Ion doit 26,66 € à Ana/.test(text(w, '#v-voyages')) && /Moi doit 6,67 € à Ana/.test(text(w, '#v-voyages')), text(w, '#v-voyages').slice(0, 300));

  console.log('— Dépense pour une partie du groupe, puis règlements');
  w.eval(`tripAddExt('${t().id}',{label:'Taxi',amount:30,by:'${moi}',for:['${moi}','${ion}']})`); await wait(200);
  r = bal(); ok('Taxi partagé entre 2 : Ana n\'en paie rien', r.share[ana] === 26.67 || r.share[ana] === 26.66, r.share[ana]);
  let n = 0; while ($q(w, '#v-voyages [data-a=trip-paid]') && n++ < 5) await click(w, '#v-voyages [data-a=trip-paid]'), await wait(150);
  ok('« Réglé » ramène tout le monde à zéro', !J(w, 'tripSettle(S.trips[0])').length && /quitte/i.test(text(w, '#v-voyages')));
  ok('Un remboursement entre amis ne compte pas comme une dépense', bal().spent === 110, bal().spent);

  console.log('— Rattacher et retirer des dépenses existantes');
  w.eval(`mutate(()=>{month().expenses.push({id:'old1',name:'Billet avion',amount:90,date:String(today()),status:'Payé',cat:'Transport',isFixed:false,isDivided:false})},false)`); await wait(200);
  await click(w, '#v-voyages [data-a=trip-link]'); const box = $q(w, '#dlg input[data-tl="old1"]'); box.checked = true; await click(w, '#dlg [data-tl-ok]'); await wait(300);
  ok('La dépense existante est rattachée', J(w, "month().expenses.find(e=>e.id==='old1').trip") === t().id && bal().spent === 200);
  await click(w, '#v-voyages [data-a=trip-unlink][data-id=old1]'); await wait(300);
  ok('La retirer du voyage ne la supprime pas de mon compte', J(w, "month().expenses.find(e=>e.id==='old1')&&!month().expenses.find(e=>e.id==='old1').trip") === true);

  console.log('— Rattacher en groupe, chercher, choisir « pour qui »');
  w.eval(`mutate(()=>{ const m=month(); for (const [id,name,a] of [['g1','Essence A1',50],['g2','Essence A2',30],['g3','Courses maison',70]]) m.expenses.push({id,name,amount:a,date:String(today()),status:'Payé',cat:'Transport',isFixed:false,isDivided:false}); },false)`); await wait(200);
  await click(w, '#v-voyages [data-a=trip-link]');
  await type(w, '#tl-q', 'essence');
  const vus = [...w.document.querySelectorAll('#dlg input[data-tl]')].map(i => i.dataset.tl).sort().join();
  ok('La recherche ne garde que les 2 essences', vus === 'g1,g2', vus);
  await click(w, '#dlg [data-tl-all]');
  ok('« Tout cocher » coche le groupe', [...w.document.querySelectorAll('#dlg input[data-tl]')].every(i => i.checked));
  await click(w, `#dlg [data-tl-p="${ana}"]`);                       // décocher Ana : pour Moi et Ion
  await click(w, '#dlg [data-tl-ok]'); await wait(300);
  const g = J(w, "month().expenses.filter(e=>['g1','g2'].includes(e.id)).map(e=>[e.id,e.trip,e.tripFor])");
  ok('Les 2 dépenses sont rattachées en une fois, pour Moi et Ion seulement', g.length === 2 && g.every(x => x[1] === t().id && x[2].join() === [moi, ion].join()), JSON.stringify(g));
  ok('« Courses maison » (non cochée) reste hors voyage', !w.eval("month().expenses.find(e=>e.id==='g3').trip"));
  ok('Le total du voyage passe de 110 à 190 €', bal().spent === 190, bal().spent);
  await click(w, '#v-voyages [data-a=trip-for][data-id=g1]');
  await click(w, `#dlg [data-tl-p="${ana}"]`); await click(w, '#dlg [data-tl-ok]'); await wait(300);
  ok('« Pour qui » modifiable : Ana ajoutée → tout le monde (plus de restriction)', J(w, "(month().expenses.find(e=>e.id==='g1').tripFor||[]).length") === 0);
  await click(w, '#v-voyages [data-a=trip-unlink][data-id=g1]'); await click(w, '#v-voyages [data-a=trip-unlink][data-id=g2]'); await wait(300);
  ok('Retirées du voyage : le total revient à 110 €', bal().spent === 110, bal().spent);

  console.log('— Budgets : la branche Voyages');
  w.eval("go('budgets')"); await wait(100);
  const br = text(w, '#v-budgets #voyages-branche');
  ok('Budgets : « Voyages » liste Roumanie avec ses dates, son nombre d’opérations et son total', /Voyages/.test(br) && /Roumanie/.test(br) && /\d+ opération/.test(br) && /110,00/.test(br), br);
  await click(w, '#v-budgets #voyages-branche [data-a=trip-open]'); await wait(100);
  ok('Un clic sur Roumanie ouvre le suivi du voyage', w.eval('UI.view') === 'voyages' && /Roumanie/.test(text(w, '#v-voyages')) && !!$q(w, '#v-voyages [data-a=trip-link]'));

  console.log('— Récapitulatif, synchronisation, sécurité, suppression');
  const recap = w.eval('tripRecap(S.trips[0])');
  ok('Récap à envoyer aux amis (total, parts, qui doit quoi)', /Roumanie/.test(recap) && /110,00 €/.test(recap) && /Ana/.test(recap) && !/[  ]/.test(recap), recap.slice(0, 200));
  const m = J(w, `mergeMeta({trips:[{id:'a',name:'x',ext:[]}]},{categories:[],trips:[{id:'a',name:'x',ext:[{id:'1',amount:1}]}]},{categories:[],trips:[{id:'a',name:'x',ext:[{id:'2',amount:2}]}]}).trips[0].ext.map(e=>e.id).sort()`);
  ok('Deux ajouts en même temps sont conservés tous les deux', m.join() === '1,2', m.join());
  w.eval(`mutate(()=>{S.trips[0].name='<img src=x data-pwn=1>';S.trips[0].people[1].name='<b data-pwn=2>';S.trips[0].ext[0].label='<i data-pwn=3>'},false)`); await wait(200);
  w.eval('render()'); await wait(80); await click(w, '#v-voyages [data-a=trip-ext]');
  ok('Un nom piégé ne crée aucun élément dans la page', !w.document.querySelector('[data-pwn]'));
  w.eval("$('dlg').close()");
  w.eval(`tripDelete(S.trips[0].id)`); await wait(400);
  ok('Supprimer le voyage garde mes dépenses', J(w, 'S.trips.length') === 0 && J(w, "!!month().expenses.find(e=>e.name==='Dîner Brasov') && !month().expenses.find(e=>e.name==='Dîner Brasov').trip"));
  end();
});
