// v68 : soldes de départ, « Compter dans l'épargne », échelle de la courbe, type d'épargne, alertes au même endroit, onglet « Fixes »
const { wait, ok, world, login, end, run, click, J, $q, text } = require('./lib.js');
const W = world(process.argv[2]), sp = s => s.replace(/\s/g, ' '), tri = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v), near = (a, b) => Math.abs(a - b) < .006;
run(async () => {
  const w = await login(W), ev = x => w.eval(x), V = () => sp(text(w, '#v-epargne')), main = ev('active');
  const sub = async v => { $q(w, '#f_v').value = v; $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(200); };
  const box = async on => { const b = $q(w, '#v-epargne [data-a=sav-on]'); if (b.checked !== on) await click(w, b); await wait(200); };
  const tot = () => J(w, 'totPts(savKeys())'), head = () => sp(text(w, '.savhero .hdelta'));

  console.log('— 1. Soldes de départ : 51 € (PEA) et 50 € (Revolut perso)');
  const rev = await ev("createAccount({name:'Revolut perso',bank:'Revolut',kind:'epargne'})"); ev(`openAccount('${rev}')`); await wait(500);
  ev("cur = keyDate(nowK()); mutate(()=>{const m=month(nowK());m.bankBalance=0;m.incomes.push({id:'dep',name:'Ouverture',amount:50,date:'1',status:'Reçu'},{id:'g',name:'Gain',amount:.05,date:String(today()),status:'Reçu'})},false)"); await wait(1700);
  ev(`openAccount('${main}')`); await wait(500);
  const jours = [[-40, 3], [-30, 51], [-10, 51.02]].map(([d, v]) => `{id:dayAdd(todayISO(),${d}),v:${v}}`).join(',');      // 3 € notés avant la fin du premier versement : c'est ce qui donnait +1 600 %
  ev(`userMut(() => { U.savAcc.push({id:'pea',name:'PEA',type:'PEA',bank:'Crédit Agricole',hist:{},pf:{cash:51.1,lines:[]},days:[${jours}]},{id:'liv',name:'Livret A',type:'Livret A',bank:'Crédit Agricole',hist:{[nowK()]:1000}}); }, false)`);
  const avant = ev('JSON.stringify([U.savAcc, S.months])'); ev("go('epargne')"); await wait(300);
  await click(w, '#v-epargne [data-a=liv-open][data-id="liv"]').catch(() => ev("UI.liv='liv';render()")); await box(false); ev("go('epargne')"); await wait(200);
  ok('Sans réglage, le calcul part des 3 € notés : le défaut signalé', J(w, "startBal('pea')") === 3 && /\+1\s?\d{3}/.test(head()) === false, head());
  ev("startDialog('pea')"); await sub('51'); ev(`startDialog('acc:${rev}')`); await sub('50'); ev("go('epargne')"); await wait(200);
  let P = tot(); ok('La courbe part de 101 € (51 + 50) et arrive à 101,15 €', near(P[0].v, 101) && near(P[P.length - 1].v, 101.15) && P.every(p => p.v >= 100.99), JSON.stringify(P));
  ok('Évolution : +0,15 € soit +0,15 %', /\+0,15 € \(\+0,15 %\)/.test(head()), head());
  const un = J(w, "['pea','acc:" + rev + "'].map(k => { const p = basePts(k), a = p[0].v, b = p[p.length-1].v; return [a, b, r2(b - a), r2((b / a - 1) * 100)]; })");
  ok('PEA : 51 → 51,10 €, +0,10 € (+0,20 %) ; Revolut : 50 → 50,05 €, +0,05 € (+0,10 %)', JSON.stringify(un) === '[[51,51.1,0.1,0.2],[50,50.05,0.05,0.1]]', JSON.stringify(un));
  ok('Soldes et historique enregistrés : inchangés', ev('JSON.stringify([U.savAcc, S.months])') === avant);

  console.log('— 2. « Compter dans l’épargne »');
  ev("UI.pea='pea';render()"); await wait(80); if (!$q(w, '#v-epargne [data-a=sav-on]')) throw new Error('fiche du PEA sans case'); await box(false); ev("go('epargne')"); await wait(200);
  P = tot(); ok('PEA décoché : retiré de tous les jours, aucune chute', P.every(p => p.v >= 49.99 && p.v <= 50.06) && near(P[0].v, 50) && near(P[P.length - 1].v, 50.05), JSON.stringify(P));
  ok('Total 50,05 € et +0,05 € (+0,10 %)', near(ev('savTotal()'), 50.05) && /\+0,05 € \(\+0,1(0)? %\)/.test(head()) && V().includes('50,05 €'), ev('savTotal()') + head());
  ok('Sa carte reste visible, marquée non comptée', /pas compté/i.test(V()) && !!$q(w, '#v-epargne .scd.off'));
  await wait(900); const autre = await login(W); autre.eval("go('epargne')"); await wait(600); ok('Retrouvé sur un autre appareil', !J(autre, "savOn('pea')") && J(autre, "savOpt('pea').s0") === 51);
  ev("UI.pea='pea';render()"); await box(true); ev("go('epargne')"); await wait(200); P = tot(); ok('Recoché : la même courbe qu’avant', near(P[0].v, 101) && near(P[P.length - 1].v, 101.15) && tri(J(w, 'U.savAcc')) === tri(JSON.parse(avant)[0]), JSON.stringify(P));

  console.log('— 3. Échelle');
  const haut = L => { const c = J(w, `(() => { const o = curveHTML(${L}, '1A', {id:'z',act:'x'}), c = CRV.z; return [c.y0, c.y1]; })()`); return c; }, pts = (a, b) => `[{id:dayAdd(todayISO(),-20),v:${a}},{id:todayISO(),v:${b}}]`;
  for (const [a, b, mx] of [[101, 101.1, .02], [10000, 10010, .02], [50, 50.05, .02]]) { const [y0, y1] = haut(pts(a, b)), part = (b - a) / (y1 - y0); ok(`${a} → ${b} € (+0,1 %) : ${(part * 100).toFixed(1)} % de la hauteur, axe de ${y0} à ${y1} €`, part <= mx && y1 - y0 >= a * .1 - 1e-9 && y0 <= a && y1 >= b, [y0, y1].join()); }
  const [g0, g1] = haut(pts(100, 150)); ok('Une vraie hausse (+50 %) remplit toujours la courbe', 50 / (g1 - g0) > .6, [g0, g1].join());

  console.log('— 6. Type d’épargne');
  ok('Par défaut : PEA long terme, Livret A et compte épargne disponibles', J(w, `['pea','liv','acc:${rev}'].map(savKind)`).join() === 'l,d,d');
  ok('Filtre et groupes sur l’accueil', !!$q(w, '.cper.kinds') && /Disponible/.test(V()) && /Long terme/.test(V()));
  await click(w, '[data-a=sav-kind][data-v=l]'); ok('Filtre « Long terme » : le PEA seul', sp(text(w, '.savhero')).includes('51,10 €'), text(w, '.savhero'));
  const tous = [...w.document.querySelectorAll('[data-a=sav-kind]')][0]; await click(w, tous);
  ev(`UI.liv='acc:${rev}';render()`); await wait(100); await click(w, '#v-epargne [data-a=sav-type][data-v=l]'); await wait(100); ok('Revolut passé en long terme depuis sa fiche', ev(`savKind('acc:${rev}')`) === 'l');

  console.log('— 4. Alertes');
  ev("mutate(()=>{month(nowK()).bankBalance=10;month(nowK()).expenses.push({id:'x',name:'Gros',amount:500,date:'28',status:'Prévu',cat:'Autre'})},false)"); await wait(200); const n = ev('alerts(nowK()).length');
  ok('Une alerte existe', n > 0); let vus = []; for (const v of ['accueil', 'mouvements', 'budgets', 'epargne', 'historique', 'fixes', 'parametres']) { ev(`go('${v}')`); await wait(40); if ($q(w, `#v-${v} .alert, #v-${v} [data-a=al-new], #v-${v} [data-a=alerts]`)) vus.push(v); }
  ok('Aucun autre onglet n’en affiche', !vus.length, vus.join()); ev("go('messages')"); await wait(60);
  ok('Toutes dans « Alertes », réglages compris, avec le nombre sur la cloche', text(w, '#title') === 'Alertes' && /500|estimée|recettes/.test(text(w, '#v-messages')) && !!$q(w, '#v-messages [data-a=al-new]') && +text(w, '#bell') >= 1, text(w, '#v-messages').slice(0, 200));

  console.log('— 5. Onglet « Fixes »');
  const nav = [...w.document.querySelectorAll('#navlist .nav')].map(b => b.dataset.view); ok('Juste avant Paramètres', nav.indexOf('fixes') === nav.indexOf('parametres') - 1 && nav.indexOf('fixes') > 0, nav.join());
  ev("mutate(()=>{tplAdd('incomes',{tmplId:'s',name:'Salaire',amount:1900,date:'28'},nowK());tplAdd('expenses',{tmplId:'a',name:'Loyer',amount:600,date:'4',cat:'Logement',isDivided:true},nowK());tplAdd('expenses',{tmplId:'b',name:'Assurance',amount:90,date:'10',cat:'Transport',every:3,anchor:nowK()},nowK())},false);go('fixes')"); await wait(150);
  const T = i => w.document.querySelectorAll('#v-fixes table')[i], cols = i => [...T(i).querySelectorAll('th')].map(t => t.textContent).filter(Boolean).join();
  ok('Mêmes colonnes, montant à côté du nom', cols(0) === 'Jour,Libellé,Montant,Catégorie' && cols(1) === 'Jour,Libellé,Montant,Catégorie,Fréquence,Partage,Site web (logo)', cols(0) + ' | ' + cols(1));
  const li = T(1).querySelector('[data-id=a]'); ok('Chaque valeur sous son titre', [...T(1).querySelectorAll('th')].every((h, i) => li.children[i].className === h.className) && li.children[2].querySelector('input').value === 'Loyer' && li.children[3].querySelector('input').value === '600');
  ok('Totaux par mois : 1 900 € et 330 € (600 ÷ 2 + 90 ÷ 3)', /1 900,00 €/.test(sp(text(w, '#v-fixes .fxs'))) && /330,00 €/.test(sp(w.document.querySelectorAll('#v-fixes .fxs')[1].textContent)));
  ok('Plus de budgets ici ni dans Paramètres', !/Budgets? mensuel/i.test(text(w, '#v-fixes')) && (ev("go('parametres')"), !$q(w, '#v-parametres [data-tpl]')));
  ok('L’ancien lien mène au bon endroit', (ev("UI.pt='fixes';go('parametres')"), ev('UI.view')) === 'fixes');
  end();
});
