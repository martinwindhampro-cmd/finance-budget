// Saisie éclair (dépenses fréquentes, coller un paiement) et recherche sur tous les mois.
const { wait, ok, world, $q, click, type, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  console.log('— Montant simple (plus de calculatrice)');
  const cas = { '12,50': 12.5, '1 234,56': 1234.56, '12.5': 12.5, 'abc': 0, '': 0 };
  const faux = Object.entries(cas).filter(([s, v]) => w.eval(`parseAmt(${JSON.stringify(s)})`) !== v).map(([s]) => s + '=' + w.eval(`parseAmt(${JSON.stringify(s)})`));
  ok('Les saisies habituelles sont lues comme avant', !faux.length, faux.join(' '));
  w.eval("openPanel('expenses')"); await wait(80);
  ok('Plus de boutons + − × ni de « = résultat »', !w.document.querySelector('#panel [data-p=op]') && !w.document.querySelector('#pn-calc'));
  await type(w, '#pn-a', '15,50'); await type(w, '#pn-n', 'Marché'); await click(w, '#panel [data-p=save]'); await wait(300);
  ok('La dépense enregistrée vaut 15,50 €', J(w, "month().expenses.find(e=>e.name==='Marché')?.amount") === 15.5);
  w.eval("openPanel('expenses')"); await wait(80); await type(w, '#pn-a', '12+3'); await type(w, '#pn-n', 'Test plus'); await click(w, '#panel [data-p=save]'); await wait(300);
  ok('Un « + » dans le montant est refusé, avec la raison sous le champ', J(w, "month().expenses.filter(e=>e.name==='Test plus').length") === 0 && /Écris seulement un nombre/.test(text(w, '#panel .ferr')));
  w.eval('closePanel()');

  console.log('— Dépenses fréquentes');
  w.eval(`mutate(()=>{ for(const i of [0,1,2]){ const k=shiftK(nowK(),-i); const m=month(k); m.expenses.push({id:'c'+i,name:'Café',amount:2.4,date:'2',status:'Payé',cat:'Loisirs',isFixed:false,isDivided:false,site:'cafe.fr'});
    m.expenses.push({id:'u'+i,name:'Unique '+i,amount:9,date:'3',status:'Payé',cat:'Autre',isFixed:false,isDivided:false}); } },false)`); await wait(200);
  w.eval("openPanel('expenses')"); await wait(80);
  const chips = [...w.document.querySelectorAll('#panel [data-p=freq]')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
  ok('« Café » proposé (libellé seul, sans montant), pas les achats uniques', chips.includes('Café') && !chips.some(t => /Unique|€|\d/.test(t)), chips.join(' / '));
  await click(w, '#panel [data-p=freq]');
  ok('Un toucher remplit seulement le libellé : montant et monnaie inchangés', $q(w, '#pn-n').value === 'Café' && $q(w, '#pn-a').value === '' && w.eval('P.cur') === 'EUR');
  w.eval('closePanel()');

  console.log('— Plus de « Coller un paiement »');
  w.navigator.__defineGetter__('clipboard', () => ({ readText: () => Promise.resolve('18,90 € Pharmacie') }));
  w.eval("openPanel('expenses')"); await wait(80);
  ok('Ni bouton « Coller » ni fonction de lecture du presse-papiers', !$q(w, '#panel [data-p=paste]') && w.eval("typeof parsePayment") === 'undefined');
  w.eval('closePanel()');
  console.log('— Recherche sur tous les mois');
  w.eval("UI.q='';UI.qAll=false;go('mouvements')"); await wait(60);
  await type(w, '#q', 'café');
  ok('Par défaut : le mois affiché (1 café)', w.document.querySelectorAll('#v-mouvements .mvgrid [data-a=open]').length === 1);
  await click(w, '#v-mouvements [data-a=q-scope][data-v=all]');
  const res = () => w.document.querySelectorAll('#v-mouvements [data-a=g-open]').length;
  ok('« Tous les mois » : les 3 cafés, avec le total', res() === 3 && /3 résultats/.test(text(w, '#v-mouvements')) && /7,20/.test(text(w, '#v-mouvements')), res());
  await type(w, '#q', 'cafe');
  ok('Sans accent aussi', res() === 3, res());
  await type(w, '#q', '15,50');
  ok('Recherche par montant', res() === 1 && /Marché/.test(text(w, '#v-mouvements')), res());
  await type(w, '#q', 'café');
  const cible = [...w.document.querySelectorAll('#v-mouvements [data-a=g-open]')].find(b => b.dataset.id === 'c2');
  await click(w, cible); await wait(80);
  ok('Toucher un résultat ouvre le bon mois et la bonne fiche', w.eval('ck()') === w.eval('shiftK(nowK(),-2)') && w.eval('P&&P.id') === 'c2');
  end();
});
