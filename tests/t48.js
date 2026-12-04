// Compte joint = une entité à part ; surplus d'un remboursement = dette dans l'autre sens
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
let A, B, perso, mperso, joint;
const close = w => w.eval("$('dlg').open && $('dlg').close()");
const open = async (w, acc) => { close(w); w.eval(`openAccount('${acc}')`); await wait(900); };
const rembs = w => { w.eval("go('budgets')"); return (w.document.querySelector('section[aria-label=Remboursements]')?.textContent || '').replace(/\s+/g, ' '); };
const left = (w, id) => w.eval(`(findDebt('${id}') ? debtInfo(findDebt('${id}').d).left : -1)`);
// toutes les avances encore dues, vues par cette personne : « prêteur>emprunteur reste »
const dues = w => J(w, "allDebts().filter(e => !e.d.arch && debtInfo(e.d).left > 0).map(e => e.d.name + ' ' + debtInfo(e.d).left)").sort();
const sides = (w, name) => J(w, `allDebts().filter(e => e.d.name === '${name}' && !e.d.arch).map(e => ({ id: e.d.id, a: e.d.amount, left: debtInfo(e.d).left, l: sideLabel(lenderOf(e.d, e.home.acc), e.home.acc), b: sideLabel(borrowerOf(e.d), e.home.acc), la: lenderAcc(e), ba: borrowerAcc(e) }))`)[0] || {};
const mk = async (w, o) => { await w.eval(`createDebt(Object.assign({emo:'x',payments:[]}, ${o}))`); await wait(900); close(w); };
async function xfer(w, { email, dest, toAcc, amount, name, tri = true, save = true }) {
  close(w); w.eval("openPanel('expenses', null, {})"); await wait(60);
  await click(w, '#panel [data-p=type][data-v=xfer]');
  if (email) { await click(w, '#panel [data-p=xk][data-v=person]'); await type(w, '#pn-e', email); await wait(700); if (toAcc) await click(w, `#panel [data-p=tacc][data-v="${toAcc}"]`); }
  else await click(w, `#panel [data-p=dest][data-v="${dest}"]`);
  await type(w, '#pn-a', amount); await type(w, '#pn-n', name);
  const info = () => text(w, '#pn-tri');
  if (tri) { if (!$q(w, '#panel [data-p=tri]')) return info(); await click(w, '#panel [data-p=tri]'); }
  const t = info(); if (save) { await click(w, '#panel [data-p=save]'); await wait(1800); close(w); await wait(200); } else w.eval('closePanel()');
  return t;
}
// « Budgets › Enregistrer un remboursement »
async function rembourse(w, id, amount, { from, to } = {}) {
  close(w); const asked = []; w.confirm = m => { asked.push(m); return true; };
  await w.eval(`payDialog('${id}')`); await wait(300);
  await type(w, '#f_amt', amount);
  const pick = (sel, re) => { const s = $q(w, sel), o = [...s.options].find(o => re.test(o.text)); if (!o) throw new Error('option ' + re + ' dans ' + [...s.options].map(o => o.text).join(' | ')); s.value = o.value; };
  if (from) pick('#f_from', from); if (to) pick('#f_to', to);
  await click(w, '#dlg form .btn.p'); await wait(1800); close(w); await wait(300);
  return asked.join(' ');
}

run(async () => {
  A = await login(S, 'robin', 'uA'); B = await login(S, 'marion', 'uB');
  await A.eval("linkRequest('marion@test.fr')"); await wait(200); await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(1500);
  perso = A.eval('active'); mperso = B.eval('active');
  joint = await A.eval("createAccount({name:'Compte joint',bank:'Revolut',site:'revolut.com'})"); await wait(300);
  await A.eval(`inviteMember('marion@test.fr','${joint}','Compte joint')`); await wait(300); await B.eval('acceptInvite(INV.in[0])'); await wait(1500);
  await open(A, perso); await open(B, mperso); await wait(1500);
  await mk(A, `{id:'d20',name:'Pizza',amount:20,at:1000,lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`);
  await mk(A, `{id:'dj',name:'Caution',amount:500,at:2000,lender:{kind:'acc',acc:'${joint}',accName:'Compte joint'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`);
  await mk(A, `{id:'dw',name:'Canape',amount:500,at:3000,lender:{kind:'acc',acc:'${joint}',accName:'Compte joint'},borrower:{kind:'acc',acc:'${perso}',accName:'Compte principal'}}`);
  await wait(1500);

  console.log('— 1. Le compte joint et la personne sont distincts');
  let r = rembs(B);
  ok('Marion (perso) : « Pizza » à Robin, « Caution » au compte joint', /Pizza · à Robin/.test(r) && /Caution · à Compte joint/.test(r), r);
  ok('Marion (perso) : bilan à deux lignes distinctes', J(B, 'balPeople().map(g => g.who + " " + g.net)').sort().join('|') === 'Compte joint -500|Robin -20', J(B, 'balPeople().map(g => g.who + " " + g.net)').join('|'));
  await open(B, joint); r = rembs(B);
  ok('Marion (joint) : la dette de Robin porte son nom, pas un « Compte principal » ambigu', /Canape · par Robin \(Compte principal\)/.test(r), r);
  ok('Marion (joint) : bilan Marion / Robin séparés, chacun 500 €', J(B, 'balPeople().length') === 2 && J(B, 'balPeople().map(g => g.net)').join() === '500,500', JSON.stringify(J(B, 'balPeople().map(g => [g.who, g.net])')));
  ok('Marion (joint) : sa propre ligne porte son prénom et « (toi) », pas « Moi »', J(B, 'balPeople().map(g => g.who)').sort().join('|') === 'Marion (toi)|Robin' && /Marion \(toi\) · tu dois au compte 500,00\s€/.test(rembs(B)), rembs(B));
  A.eval("debtView('dj')"); await wait(100);
  ok('Robin : la fiche dit « Compte joint » (pas « Moi »)', /A avancé\s*Compte joint/.test(text(A, '#dlg')) && !/Moi \(Compte joint\)/.test(text(A, '#dlg')), text(A, '#dlg').slice(0, 200));
  close(A);
  try { await B.eval("payDialog('dw')"); await wait(300); ok('Marion peut ouvrir le remboursement de la dette de Robin (plus de plantage)', !!$q(B, '#f_amt')); }
  catch (e) { ok('Marion peut ouvrir le remboursement de la dette de Robin (plus de plantage)', false, e.message); }
  await open(B, mperso);

  console.log('— 2. Marion envoie 300 € à Robin : seul ce qu\'elle doit à ROBIN est remboursé');
  let t = await xfer(B, { email: 'robin@test.fr', toAcc: perso, amount: '300', name: 'Vers Robin' });
  ok('Aperçu : 20 € (pas 520), Robin devra 280 €', /20,00\s€ remboursent ce que tu dois à Robin/.test(t) && /Robin te devra 280,00\s€/.test(t), t);
  await wait(1200);
  ok('Pizza soldée, la caution du joint intacte', left(B, 'd20') === 0 && left(B, 'dj') === 500, left(B, 'd20') + ' / ' + left(B, 'dj'));
  let n = sides(B, 'Vers Robin');
  ok('Nouvelle dette : Robin doit 280 € à Marion', n && n.left === 280 && /Moi/.test(n.l) && n.b === 'Robin', JSON.stringify(n));
  ok('Robin la voit « à rembourser » sur son compte perso', sides(A, 'Vers Robin').ba === perso, JSON.stringify(sides(A, 'Vers Robin')));

  console.log('— 3. Marion choisit le compte joint comme destinataire : c\'est la dette du joint qui baisse');
  t = await xfer(B, { email: 'robin@test.fr', toAcc: joint, amount: '100', name: 'Vers le joint par email' });
  ok('Aperçu : 100 € remboursent le compte joint', /100,00\s€ remboursent ce que tu dois à Compte joint/.test(t), t);
  await wait(800);
  ok('Caution : 400 € restants, rien d\'autre ne bouge', left(B, 'dj') === 400 && left(B, sides(B, 'Vers Robin').id) === 280, left(B, 'dj'));

  console.log('— 4. « Vers un de mes comptes » → compte joint, 600 € pour 400 dus');
  t = await xfer(B, { dest: joint, amount: '600', name: 'Marion au joint' });
  ok('La case apparaît ; aperçu : 400 remboursés, le joint devra 200', /400,00\s€ remboursent ce que tu dois à Compte joint/.test(t) && /Compte joint te devra 200,00\s€/.test(t), t);
  await wait(1200);
  n = sides(B, 'Marion au joint');
  ok('Caution soldée ; le compte joint doit 200 € à Marion', left(B, 'dj') === 0 && n && n.left === 200 && n.b === 'Compte joint', left(B, 'dj') + ' ' + JSON.stringify(n));
  ok('Marion la voit « à recevoir » sur son perso', n.la === mperso && /Marion au joint · par Compte joint/.test(rembs(B)), rembs(B));
  await open(A, joint);
  ok('Robin la voit « à rembourser » sur le compte joint', /Marion au joint · à Marion/.test(rembs(A)) && sides(A, 'Marion au joint').ba === joint, rembs(A));
  ok('Une seule ligne de 600 sur le joint', J(A, "month(nowK()).incomes.filter(e => e.name === 'Marion au joint').map(e => e.amount)").join() === '600');
  ok('La dette de Robin envers le joint n\'a pas bougé', left(A, 'dw') === 500);

  console.log('— 5. Robin → compte joint, 650 € pour 500 dus');
  await open(A, perso);
  t = await xfer(A, { dest: joint, amount: '650', name: 'Robin au joint' });
  ok('Aperçu', /500,00\s€ remboursent ce que tu dois à Compte joint/.test(t) && /Compte joint te devra 150,00\s€/.test(t), t);
  await wait(1200);
  n = sides(A, 'Robin au joint');
  ok('Canapé soldé ; le joint doit 150 € à Robin', left(A, 'dw') === 0 && n && n.left === 150 && n.b === 'Compte joint', left(A, 'dw') + ' ' + JSON.stringify(n));
  await open(B, joint);
  ok('Marion voit sur le joint : à rembourser à Robin', /Robin au joint · à Robin/.test(rembs(B)), rembs(B));
  ok('La dette du joint envers Marion est intacte', left(B, sides(B, 'Marion au joint').id) === 200);

  console.log('— 6. Compte joint → perso de Robin, 180 € : rembourse puis inverse');
  await open(A, joint);
  t = await xfer(A, { dest: perso, amount: '180', name: 'Retour joint' });
  ok('Aperçu côté joint', /150,00\s€ remboursent ce que Compte joint doit à toi/.test(t) && /tu devras 30,00\s€ à Compte joint/.test(t), t);
  await wait(1200);
  n = sides(A, 'Retour joint');
  ok('Dette du joint soldée ; Robin doit 30 € au joint', left(A, sides(A, 'Robin au joint').id) === 0 && n && n.left === 30 && n.l === 'Compte joint', JSON.stringify(n));

  console.log('— 7. Budgets › Enregistrer un remboursement : Marion paie 300 sur 20');
  await open(A, perso); await open(B, mperso);
  await B.eval("allDebts().filter(e => !e.d.arch && debtInfo(e.d).left > 0).length");
  await mk(A, `{id:'r20',name:'Resto',amount:20,at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`); await wait(800);
  let asked = await rembourse(B, 'r20', '300', { to: /Compte principal/ });
  await wait(1500);
  ok('On m\'annonce le surplus avant d\'enregistrer', /280,00\s€/.test(asked), asked);
  const rv = J(B, "allDebts().filter(e => !e.d.arch && e.d.amount === 280 && debtInfo(e.d).left === 280 && /Remboursement Resto/.test(e.d.name)).map(e => ({ l: sideLabel(lenderOf(e.d)), b: sideLabel(borrowerOf(e.d)) }))");
  ok('Resto soldé et Robin doit 280 € à Marion', left(B, 'r20') === 0 && rv.length === 1 && rv[0].b === 'Robin', left(B, 'r20') + ' ' + JSON.stringify(rv));
  ok('Un seul mouvement de 300 de chaque côté', J(B, "month(nowK()).expenses.filter(e => e.amount === 300 && e.name === 'Remboursement Resto').length") === 1 && J(A, "month(nowK()).incomes.filter(e => e.amount === 300 && e.name === 'Remboursement Resto').length") === 1);
  ok('La dette soldée affiche 20 sur 20 (pas 300)', B.eval("debtInfo(findDebt('r20').d).r") === 20);

  console.log('— 8. C\'est Robin qui enregistre avoir reçu (hors appli) 100 sur 30');
  await mk(A, `{id:'c30',name:'Cine',amount:30,at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`); await wait(800);
  await rembourse(A, 'c30', '100', { from: /Autre/ }); await wait(1500);
  const rc = J(A, "allDebts().filter(e => !e.d.arch && e.d.amount === 70).map(e => ({ l: sideLabel(lenderOf(e.d)), b: sideLabel(borrowerOf(e.d)) }))");
  ok('Ciné soldé, Robin doit 70 € à Marion', left(A, 'c30') === 0 && rc.length === 1 && rc[0].l === 'Marion', left(A, 'c30') + ' ' + JSON.stringify(rc));
  ok('Une recette de 100 chez Robin', J(A, "month(nowK()).incomes.filter(e => e.amount === 100).length") === 1);

  console.log('— 9. Robin rembourse trop le compte joint depuis Budgets');
  await mk(A, `{id:'k40',name:'Courses joint',amount:40,at:Date.now(),lender:{kind:'acc',acc:'${joint}',accName:'Compte joint'},borrower:{kind:'acc',acc:'${perso}',accName:'Compte principal'}}`); await wait(800);
  const avant = left(A, 'k40') + left(A, sides(A, 'Retour joint').id);
  await rembourse(A, 'k40', '100', { from: /Compte principal/, to: /Compte joint/ }); await wait(1500);
  ok('Les deux dettes de Robin au joint soldées (40 + 30), le joint lui doit 30', avant === 70 && left(A, 'k40') === 0 && left(A, sides(A, 'Retour joint').id) === 0 && dues(A).includes('Remboursement Courses joint 30'), avant + ' ' + dues(A).join(' | '));

  console.log('— 10. Un compte joint prête : la fiche créée par Marion « joint doit à Robin » se voit des deux côtés');
  await open(B, joint);
  await mk(B, `{id:'jr',name:'Avance frigo',amount:80,at:Date.now(),lender:{kind:'user',uid:'uA',email:'robin@test.fr'},borrower:{kind:'acc',acc:'${joint}',accName:'Compte joint'}}`); await wait(900);
  await open(A, joint);
  ok('Robin, sur le joint, voit « à rembourser »', sides(A, 'Avance frigo')?.ba === joint, JSON.stringify(sides(A, 'Avance frigo')));
  await mk(A, `{id:'pj',name:'Robin prete au joint',amount:60,at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'acc',acc:'${joint}',accName:'Compte joint'}}`); await wait(1200);
  ok('Marion voit aussi « Robin prête au joint »', /Robin prete au joint · à Robin/.test(rembs(B)), rembs(B));
  try { await B.eval("payDialog('pj')"); await wait(300); ok('…et peut ouvrir son remboursement', !!$q(B, '#f_amt')); } catch (e) { ok('…et peut ouvrir son remboursement', false, e.message); }
  close(B);

  console.log('— 11. Ancienne avance déjà « trop remboursée » : bouton pour créer la dette inverse');
  await open(A, perso);
  await mk(A, `{id:'old',name:'Ancien',amount:20,at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`); await wait(800);
  await A.eval(`updateDebt(findDebt('old'), d => { d.payments.push({ id: 'p300', amount: 300, date: todayISO(), label: 'Virement', k: nowK(), from: '', fromName: 'Autre', to: '${perso}', toName: 'Compte principal', by: 'uA' }); })`); await wait(800);
  A.eval("debtView('old')"); await wait(150);
  ok('La fiche propose de créer la dette de 280 €', /280,00\s€/.test(text(A, '#dlg [data-over]')), text(A, '#dlg'));
  await click(A, '#dlg [data-over]'); await wait(1500);
  const ro = J(A, "allDebts().filter(e => e.d.name === 'Surplus · Ancien').map(e => [e.d.amount, sideLabel(lenderOf(e.d)), e.d.members.length])");
  ok('Dette inverse créée une seule fois, ancienne affichée 20 sur 20', ro.length === 1 && ro[0][0] === 280 && ro[0][1] === 'Marion' && A.eval("debtInfo(findDebt('old').d).r") === 20, JSON.stringify(ro));
  A.eval("debtView('old')"); await wait(150);
  ok('Le bouton disparaît ensuite', !$q(A, '#dlg [data-over]'));
  close(A);

  console.log('— 12. Modifier / supprimer depuis la ligne reçue sur le joint');
  await mk(B, `{id:'z',name:'Z',amount:50,at:Date.now(),lender:{kind:'acc',acc:'${joint}',accName:'Compte joint'},borrower:{kind:'acc',acc:'${mperso}',accName:'Compte principal'}}`); await wait(900);
  await open(B, mperso); const dus = left(B, 'z');
  await xfer(B, { dest: joint, amount: '90', name: 'Z paye' }); await wait(900);
  const reste = () => J(B, "allDebts().filter(e => e.d.name === 'Z paye' && !e.d.arch).map(e => debtInfo(e.d).left)")[0] || 0;
  const m1 = reste();
  await open(B, joint);
  B.eval("openPanel('incomes', month(nowK()).incomes.find(e => e.name === 'Z paye').id)"); await wait(200);
  await type(B, '#pn-a', '120'); await click(B, '#panel [data-p=save]'); await wait(2000);
  await open(B, mperso);
  ok('Modifier la recette côté joint met aussi les avances à jour', dus === 50 && reste() === m1 + 30, m1 + ' → ' + reste());
  await open(B, joint);
  B.eval("openPanel('incomes', month(nowK()).incomes.find(e => e.name === 'Z paye').id)"); await wait(200);
  await click(B, '#panel [data-p=del]'); await wait(900);
  ok('Supprimer côté joint pose la même question', /compté dans vos comptes/.test(text(B, '#dlg')), text(B, '#dlg'));
  await click(B, '#dlg [data-m=undo]'); await wait(1800);
  await open(B, mperso);
  ok('La dépense d\'origine est retirée aussi', !J(B, "month(nowK()).expenses.some(e => e.name === 'Z paye')"));

  console.log('— 13. Le texte sous « Vers quel compte ? » dit la vérité');
  await open(A, perso);
  await mk(A, `{id:'h',name:'Hint',amount:40,at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`); await wait(900);
  close(B); await B.eval("payDialog('h')"); await wait(300);
  const aide = () => $q(B, '#f_to').closest('label').querySelector('small').textContent;
  ok('Montant normal : « confirmera l\'avoir reçu »', /confirmera/.test(aide()), aide());
  await type(B, '#f_amt', '100');
  ok('Montant plus grand que le reste : arrive directement, pas de confirmation annoncée', !/confirmera/.test(aide()) && /directement/.test(aide()), aide());
  await type(B, '#f_amt', '10');
  ok('On revient à « confirmera » si le montant redescend', /confirmera/.test(aide()), aide());
  close(B);

  console.log('— 14. « Tout solder » sur MA ligne, depuis le compte joint : l’argent quitte bien mon compte');
  await mk(A, `{id:'me1',name:'Courses joint',amount:1000,at:Date.now(),lender:{kind:'acc',acc:'${joint}',accName:'Compte joint'},borrower:{kind:'acc',acc:'${perso}',accName:'Compte principal'}}`); await wait(900);
  const lignes = (t, autre) => J(A, `month(nowK()).${t}.filter(e => e.xfer && e.xfer.acc === '${autre}').map(e => [e.id, e.amount])`);
  await open(A, perso); const s0 = lignes('expenses', joint).map(x => x[0]);
  await open(A, joint); const e0 = lignes('incomes', perso).map(x => x[0]); rembs(A);
  const moi = J(A, 'balPeople().find(g => g.me) || null');
  A.eval(`balDialog('${moi.key}')`); await wait(150);
  const dt = text(A, '#dlg');
  ok('La fenêtre parle de moi qui paie le compte', moi.net > 0 && /tu dois au compte/.test(dt) && /Depuis quel compte tu paies/.test(dt) && !/te doit/.test(dt.replace(/le compte te doit/g, '')), dt);
  ok('Le compte joint n’est pas proposé comme compte payeur', ![...$q(A, '#f_acc').options].some(o => /ce compte/.test(o.text)), [...$q(A, '#f_acc').options].map(o => o.text).join(' | '));
  await click(A, '#dlg form .btn.p'); await wait(3500); close(A);
  const total = L => Math.round(L.reduce((n, x) => n + x[1], 0) * 100) / 100;
  const entree = lignes('incomes', perso).filter(x => !e0.includes(x[0])), solde = left(A, 'me1'), lignesMoi = J(A, 'balPeople().filter(g => g.me).length');
  await open(A, perso);
  const sortie = lignes('expenses', joint).filter(x => !s0.includes(x[0]));
  ok('Recette sur le joint ET dépense sur mon compte, du même total', total(entree) === moi.net && total(sortie) === moi.net, JSON.stringify([moi.net, entree, sortie]));
  ok('Ma ligne est soldée', solde === 0 && lignesMoi === 0, solde + ' / ' + lignesMoi);
  const libelles = J(A, 'allDebts().flatMap(e => (e.d.payments || []).map(p => p.label))');
  ok('Titre clair, et « (toi) » n’est enregistré nulle part', /Tout solder avec le compte/.test(dt) && !libelles.some(l => /\(toi\)/.test(l)) && libelles.some(l => /Compensation \(bilan avec Robin\)/.test(l)), dt.slice(0, 80) + ' ' + libelles.filter(l => /Compens/.test(l)).join(' | '));
  end();
});
