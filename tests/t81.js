// v69 : versements séparés des vrais gains (PEA, livret, compte d'épargne, assurance-vie), vente, dividende, correction, total et courbe
const { wait, ok, world, login, end, run, click, J, $q, text } = require('./lib.js');
const W = world(process.argv[2]), sp = s => s.replace(/\s/g, ' ');
run(async () => {
  const w = await login(W), ev = x => w.eval(x), main = ev('active'), E = k => { const e = J(w, `gEnd('${k}')`); return e.put + '/' + e.gain; };
  const sub = async o => { for (const [k, v] of Object.entries(o)) $q(w, '#f_' + k).value = v; $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(150); };
  const keep = () => ev('userMut(() => { savRecord(); }, false)'), Y = +ev('todayISO()').slice(0, 4);

  console.log('— 1. PEA : 51 € au départ, 200 € versés, titres achetés 200 € qui en valent 210');
  ev(`userMut(() => { U.savAcc.push({id:'pea',name:'PEA',type:'PEA',bank:'Crédit Agricole',hist:{},pf:{cash:51,lines:[{id:'l',code:'',name:'Mon ETF',zone:'Monde',qty:20,pru:10,man:{p:10.5,t:todayISO()}}]},days:[[-40,51],[-20,251],[-10,255]].map(([d,v])=>({id:dayAdd(todayISO(),d),v}))}); savRecord(); }, false)`);
  ok('Versé 200 €, gagné 10 € (et non 210 €)', E('pea') === '200/10', E('pea'));
  const P = J(w, "gPts('pea')").map(p => [p.v, p.g]); ok('Jour par jour : le versement n’est pas un gain', JSON.stringify(P) === '[[51,0],[251,0],[255,4],[261,10]]', JSON.stringify(P));
  ok('Pourcentage sur l’argent placé : 10 ÷ (51 + 200 pendant la moitié du temps) = 6,62 %', Math.abs(J(w, "gEnd('pea')").pct - 10 / 151 * 100) < .2, J(w, "gEnd('pea')").pct);
  ev("go('epargne');UI.pea='pea';render()"); await wait(100); const V = () => sp(text(w, '#v-epargne'));
  ok('Fiche : gain puis « Versé : +200,00 € »', /▲ \+10,00 € \(\+6,\d+ %\) gagnés .*Versé : \+200,00 €/.test(sp(text(w, '.hdelta'))), text(w, '.hdelta'));
  ok('Courbe : ligne de l’argent versé, légende, aucun montant dans le dessin', /Argent versé/.test(text(w, '.cleg')) && !!$q(w, '.crv .ga') && !/€/.test($q(w, '.crv svg').textContent) && !text(w, '.crv-z').trim());
  ev("UI.etf='l';etfTrade(-1)"); await sub({ q: '10', p: '10,5' }); keep(); ok('Vente de 10 parts : versé et gagné ne changent pas', E('pea') === '200/10' && ev("accs()[0].pf.cash") === 156, E('pea'));
  ev("UI.etf='l';etfTrade(1)"); await sub({ q: '5', p: '10,5' }); keep(); ok('Achat avec les espèces : pareil', E('pea') === '200/10', E('pea')); ev('UI.etf=null');
  ev('peaCash()'); await sub({ v: '105,5', w: 'Un dividende ou des frais' }); keep(); ok('Dividende de 2 € : c’est un gain', E('pea') === '200/12', E('pea'));
  ev("savMoveDialog(1,'pea')"); await sub({ v: '100' }); keep(); ok('Verser 100 € : c’est un versement', E('pea') === '300/12', E('pea'));
  const M = J(w, "(() => { const b = {id:'x',hist:{},pf:{cash:10,lines:[]},rg:1}; return mergeAcc(b, {...b, rg:3, pf:{cash:12,lines:[]}}, {...b, rg:2, pf:{cash:11,lines:[]}}); })()"); ok('Deux appareils : les gains encaissés s’additionnent', M.rg === 4 && M.pf.cash === 13, JSON.stringify(M));

  console.log('— 2. Livret : intérêts versés le 31 décembre');
  ev(`userMut(() => { U.savAcc.push({id:'liv',name:'Livret',type:'Autre',bank:'X',rate:3,tax:'exo',hist:{[nowK()]:1000},auto:1000,st:[{id:'${Y - 2}-06-01',v:1000}]}); savRecord(); }, false)`); const it = J(w, "r2(aBal(accs()[1]) - 1000)");
  ok('Des intérêts ont été versés', it > 30, it); ev("savMoveDialog(1,'liv')"); await sub({ v: '200' }); keep(); ok('Versé 200 €, gagné = les intérêts', E('liv') === '200/' + it, E('liv') + ' ' + it);

  console.log('— 3. Assurance-vie : sa valeur varie');
  ev("userMut(() => { U.savAcc.push({id:'av',name:'AV',type:'Assurance-vie',bank:'Y',hist:{[shiftK(nowK(),-2)]:1000,[nowK()]:1000}}); savRecord(); }, false)");
  ev("savMoveDialog(1,'av')"); await sub({ v: '100' }); ev("userMut(() => setBal(accs()[2], 1130), false)"); keep(); ok('Versé 100 €, gagné 30 €', E('av') === '100/30', E('av'));

  console.log('— 4. Compte d’épargne suivi dans l’appli');
  const rev = await ev("createAccount({name:'Revolut perso',bank:'Revolut',kind:'epargne'})"); ev(`openAccount('${rev}')`); await wait(500);
  ev("cur = keyDate(nowK()); mutate(()=>{const k=shiftK(nowK(),-1);month(k).bankBalance=50;month(k).incomes.push({id:'a',name:'Virement',amount:200,date:'5',status:'Reçu'},{id:'b',name:'Intérêts',amount:.35,date:'20',status:'Reçu',int:k});month(nowK())},false)"); await wait(1700); ev(`openAccount('${main}')`); await wait(500); ev(`accState('${rev}')`); await wait(300);
  ok('50 € au départ, versé 200 €, gagné 0,35 €', E('acc:' + rev) === '200/0.35', E('acc:' + rev) + JSON.stringify(J(w, `gPts('acc:${rev}')`)));

  console.log('— 5. Total et correction');
  const T = J(w, 'totPts(savKeys())'), g = 12 + it + 30 + .35, z = T[T.length - 1]; ok('Gain total = somme des gains, versements = le reste', Math.abs(z.g - g) < .01 && Math.abs(z.v - T[0].v - z.g - 800 + 200 - 200) < .01, z.g + ' ' + g + ' ' + (z.v - T[0].v - z.g));
  ev("UI.pea=null;UI.savP='T';render()"); await wait(80); ok('Accueil de l’épargne : gains et versements séparés', /gagnés/.test(text(w, '.savhero .hdelta')) && /Versé : \+/.test(sp(text(w, '.savhero .hdelta'))), text(w, '.savhero .hdelta'));
  const av = ev('JSON.stringify(U.savAcc)'); ev("UI.pea='pea';render()"); await wait(60); await click(w, '[data-a=sav-put]'); await sub({ v: '290' }); ok('« Modifier » : versé 290 €, gagné 22 €, rien d’autre ne change', E('pea') === '290/22' && ev('JSON.stringify(U.savAcc)') === av, E('pea'));
  await click(w, '[data-a=sav-put]'); await sub({ v: '-10' }); ok('Plus de retraits que de versements : accepté', E('pea') === '-10/322', E('pea'));
  await wait(900); const b = await login(W); await wait(400); ok('Retrouvé sur un autre appareil', J(b, "gEnd('pea')").put === -10 && J(b, "gEnd('av')").put === 100 && V().includes('depuis le départ'));
  end();
});
