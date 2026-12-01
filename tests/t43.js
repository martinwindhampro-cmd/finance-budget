// Comparaisons, bilan annuel, charges récurrentes et hausses, prévision, catégories, montants masqués.
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  const k0 = w.eval('nowK()'), K = i => w.eval(`shiftK(nowK(),${i})`);
  // 3 mois complets passés + le mois en cours
  w.eval(`mutate(()=>{
    S.templates.expenses=[{tmplId:'mu',name:'Musique',amount:11.99,date:'1',cat:'Abonnement'},{tmplId:'as',name:'Assurance',amount:240,date:'1',cat:'Assurance',every:12,anchor:shiftK(nowK(),2)}];
    S.templates.incomes=[{tmplId:'sa',name:'Salaire',amount:2000,date:'1'}];
    for(const i of [-3,-2,-1,0]){ const k=shiftK(nowK(),i); delete S.months[k]; const m=month(k); m.bankBalance=i===-3?500:null; m.savingGoal=null;
      m.expenses.forEach(e=>{e.status='Payé'; if(e.tmplId==='mu'&&i<-1)e.amount=10.99}); m.incomes.forEach(x=>x.status='Reçu');
      const v=(id,name,amount,cat)=>({id:id+i,name,amount,date:'1',status:'Payé',cat,isFixed:false,isDivided:false});
      m.expenses.push(v('a','Leclerc',i===0?150:100,'Alimentation'), v('b','Cinéma',i===0?10:60,'Loisirs'));
      if(i===-2) m.expenses.push(v('big','Ordinateur',900,'Autre'));
    } },false)`); await wait(300);

  console.log('— Comparaison au mois précédent');
  const c = J(w, 'compareMonth(nowK())');
  ok('Alimentation +50 €, Loisirs −50 € (à la même date)', c.some(x => x.cat === 'Alimentation' && x.diff === 50) && c.some(x => x.cat === 'Loisirs' && x.diff === -50), JSON.stringify(c));
  w.eval("go('historique')"); await wait(80);
  ok('Historique : phrases « ce qui a changé »', /Alimentation : \+50/.test(text(w, '#v-historique #changements')) && /Loisirs : −50/.test(text(w, '#v-historique #changements')), text(w, '#v-historique #changements'));

  console.log('— Bilan de l\'année');
  const y = +K(-1).slice(0, 4), r = J(w, `yearReview(${y})`);
  ok('Bilan : plus grosse dépense, commerçant le plus fréquent, catégories', r && r.biggest.name === 'Ordinateur' && ['Leclerc', 'Cinéma'].includes(r.top.name) && r.cats[0][0] === 'Autre', JSON.stringify(r && { b: r.biggest, t: r.top, c: r.cats }));
  ok('Bilan : dépensé = somme des catégories', Math.abs(r.out - r.cats.concat(r.rest).reduce((s, x) => s + x[1], 0)) < 0.005, r.out);

  console.log('— Charges récurrentes et hausses');
  const s = J(w, 'subscriptions()');
  const mu = s.find(x => x.name === 'Musique'), as = s.find(x => x.name === 'Assurance');
  ok('Coût annuel : 11,99 × 12 et 240 par an', mu.yearly === 143.88 && as.yearly === 240, JSON.stringify([mu.yearly, as.yearly]));
  ok('Hausse détectée : 10,99 → 11,99', mu.change && mu.change.from === 10.99 && mu.change.to === 11.99 && !as.change);
  w.eval("go('budgets')"); await wait(80);
  ok('Budgets : charges au mois, annuel seulement pour les non-mensuelles', /31,99/.test(text(w, '#v-budgets #recurrentes')) && /soit 20,00 €.mois/.test(text(w, '#v-budgets #recurrentes')) && !/383,88/.test(text(w, '#v-budgets #recurrentes')) && /10,99 € → 11,99 €/.test(text(w, '#v-budgets #recurrentes')), text(w, '#v-budgets #recurrentes').slice(0, 200));

  console.log('— Prévision sur 3 mois');
  const f = J(w, 'forecast(3)'), start = J(w, 'calc(month(nowK()),nowK()).est');
  const vr = f.avg;
  ok('Moyenne des dépenses courantes sur les 3 derniers mois complets', Math.abs(vr - Math.round((160 + 160 + 160 + 900) / 3 * 100) / 100) < 0.01, vr);
  const m1 = start + 2000 - 11.99 - vr, m2 = m1 + 2000 - 11.99 - 240 - vr;
  ok('Soldes prévus : recettes − charges (annuelle le bon mois) − dépenses courantes', f.rows.length === 3 && Math.abs(f.rows[0].bal - m1) < 0.02 && Math.abs(f.rows[1].bal - m2) < 0.02, JSON.stringify(f.rows.map(x => x.bal)) + ' attendu ' + m1.toFixed(2) + ' ' + m2.toFixed(2));
  w.eval("go('historique')"); await wait(80);
  ok('Affichée comme une estimation', /estimation/i.test(text(w, '#v-historique #prevision')));

  console.log('— Catégories : renommer et personnaliser');
  w.eval(`mutate(()=>{S.cmDef={Loisirs:{mode:'half'}};S.alerts={thr:0,pct:0,custom:[{id:'x',t:'cat',cat:'Loisirs',amt:10}]};S.templates.budgets=[{tmplId:'bl',cat:'Loisirs',amount:80}];month().budgets=[{id:'bb',tmplId:'bl',cat:'Loisirs',amount:80}]},false)`); await wait(200);
  const before = J(w, "Object.values(S.months).flatMap(m=>m.expenses).filter(e=>e.cat==='Loisirs').length");
  w.eval("renameCategory('Loisirs','Sorties')"); await wait(300);
  const after = J(w, "({n:Object.values(S.months).flatMap(m=>m.expenses).filter(e=>e.cat==='Sorties').length, old:JSON.stringify(S).includes('Loisirs'), cm:!!S.cmDef.Sorties, al:S.alerts.custom[0].cat, bud:S.templates.budgets[0].cat, mb:month().budgets[0].cat})");
  ok('Renommer garde tout l\'historique (mouvements, budgets, alerte, choix habituel)', after.n === before && before >= 4 && !after.old && after.cm && after.al === 'Sorties' && after.bud === 'Sorties' && after.mb === 'Sorties', JSON.stringify(after));
  ok('Refus d\'un nom vide ou déjà pris', w.eval("renameCategory('Sorties','Alimentation')===false&&renameCategory('Sorties','  ')===false"));
  w.eval("setCategoryStyle('Sorties','#0F766E','heart')"); await wait(200);
  ok('Couleur choisie appliquée', w.eval("catInfo('Sorties').col") === '#0F766E');
  w.eval(`S.catStyle.Sorties={col:'red" onload="x',ic:'__proto__'}`);
  ok('Couleur ou icône invalides ignorées', /^#[0-9A-F]{6}$/i.test(w.eval("catInfo('Sorties').col")) && w.eval("typeof catInfo('Sorties').ic") === 'string');
  ok('Réglage conservé en synchronisation', J(w, "mergeMeta({}, {catStyle:{a:{col:'#000000'}}}, {categories:[]}).catStyle").a.col === '#000000');
  w.eval("UI.pt='compte';go('parametres')"); await wait(80);
  await click(w, '#v-parametres [data-a=cat-edit]');
  ok('Toucher une catégorie ouvre sa fenêtre', !!$q(w, '#f_name') && !!$q(w, '#f_col'));
  w.eval("$('dlg').close()");

  console.log('— Masquer les montants');
  w.eval("go('accueil')"); await wait(80);
  const plain = text(w, '#v-accueil');
  await click(w, '[data-a=discret]'); await wait(120);
  ok('Les montants sont floutés, le texte et les données restent intacts', w.document.body.classList.contains('discret') && w.document.querySelectorAll('#v-accueil .masq').length > 3 && text(w, '#v-accueil') === plain);
  w.eval("go('mouvements')"); await wait(150);
  ok('Les nouveaux écrans sont masqués aussi', w.document.querySelectorAll('#v-mouvements .masq').length > 3);
  w.eval("openPanel('expenses','a0')"); await wait(200);
  ok('Les champs de saisie restent lisibles', !w.document.querySelector('input .masq') && w.document.getElementById('pn-a').value === '150');
  await click(w, '[data-a=discret]');
  ok('Un second toucher réaffiche, le choix est mémorisé', !w.document.body.classList.contains('discret') && w.localStorage.getItem('discret') === '0');
  end();
});
