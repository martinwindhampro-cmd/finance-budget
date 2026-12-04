// Plusieurs comptes, plusieurs sens : mes deux comptes, surplus puis annulation, personne hors du joint, virement depuis le joint
const { wait, ok, world, $q, click, type, J, text, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
let A, B, C, perso, mperso, c2, joint;
const close = w => w.eval("$('dlg').open && $('dlg').close()");
const open = async (w, acc) => { close(w); w.eval(`openAccount('${acc}')`); await wait(900); };
const left = (w, id) => w.eval(`(findDebt('${id}') ? debtInfo(findDebt('${id}').d).left : -1)`);
const mk = async (w, o) => { await w.eval(`createDebt(Object.assign({emo:'x',payments:[]}, ${o}))`); await wait(900); close(w); };
// toutes les avances encore dues : « prêteur>emprunteur reste »
const dues = w => J(w, "allDebts().filter(e => !e.d.arch && debtInfo(e.d).left > 0).map(e => sideLabel(lenderOf(e.d, e.home.acc), e.home.acc) + '>' + sideLabel(borrowerOf(e.d), e.home.acc) + ' ' + debtInfo(e.d).left)").sort().join(' | ');
async function xfer(w, { email, dest, toAcc, amount, name, tri = true }) {
  close(w); w.eval("openPanel('expenses', null, {})"); await wait(60);
  await click(w, '#panel [data-p=type][data-v=xfer]');
  if (email) { await click(w, '#panel [data-p=xk][data-v=person]'); await type(w, '#pn-e', email); await wait(700); if (toAcc) await click(w, `#panel [data-p=tacc][data-v="${toAcc}"]`); }
  else await click(w, `#panel [data-p=dest][data-v="${dest}"]`);
  await type(w, '#pn-a', amount); await type(w, '#pn-n', name);
  let t = '';
  if (tri) { await click(w, '#panel [data-p=tri]'); t = text(w, '#pn-tri'); }
  await click(w, '#panel [data-p=save]'); await wait(1900); close(w); await wait(200); return t;
}
const ligne = (w, type_, name) => J(w, `month(nowK()).${type_}.find(e => e.name === '${name}') || null`);
const demandes = w => J(w, "PDEBTS.flatMap(d => (d.reqs || []).filter(q => q.status === 'pending').map(q => ({ id: d.id, rid: q.id })))");
async function accepter(w) { for (let n = 0; n < 4; n++) { const R = demandes(w); if (!R.length) break; for (const r of R) { await w.eval(`debtAnswer('${r.id}', '${r.rid}', true)`); await wait(900); } } await wait(900); }

run(async () => {
  A = await login(S, 'robin', 'uA'); B = await login(S, 'marion', 'uB'); C = await login(S, 'paul', 'uC');
  await A.eval("linkRequest('marion@test.fr')"); await wait(200); await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(1200);
  await C.eval("linkRequest('marion@test.fr')"); await wait(300); await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(1500);
  perso = A.eval('active'); mperso = B.eval('active');
  c2 = await A.eval("createAccount({name:'Compte 2',bank:'BoursoBank',site:'boursobank.com'})"); await wait(500);
  joint = await A.eval("createAccount({name:'Compte joint',bank:'Revolut',site:'revolut.com'})"); await wait(300);
  await A.eval(`inviteMember('marion@test.fr','${joint}','Compte joint')`); await wait(300); await B.eval('acceptInvite(INV.in[0])'); await wait(1500);
  await open(A, perso); await open(B, mperso); await wait(1500);

  console.log('— 1. Entre mes deux comptes : le surplus change de sens, aller et retour');
  await mk(A, `{id:'m1',name:'Avance entre comptes',amount:20,at:1000,lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'acc',acc:'${c2}',accName:'Compte 2'}}`); await wait(900);
  await open(A, c2);
  await xfer(A, { dest: perso, amount: '300', name: 'Aller' });
  ok('300 de « Compte 2 » : 20 remboursés, « Compte principal » doit 280', left(A, 'm1') === 0 && /Compte 2[^|]*>Compte principal[^|]* 280$/.test(dues(A)), dues(A));
  await open(A, perso);
  await xfer(A, { dest: c2, amount: '100', name: 'Retour' });
  ok('100 dans l\'autre sens : il reste 180', / 180$/.test(dues(A)) && !dues(A).includes('|'), dues(A));
  await xfer(A, { dest: c2, amount: '500', name: 'Retour 2' });
  ok('500 : les 180 sont remboursés et « Compte 2 » doit 320', /Compte principal[^|]*>Compte 2[^|]* 320$/.test(dues(A)) && !dues(A).includes('|'), dues(A));
  const avant = dues(A);
  await xfer(A, { dest: c2, amount: '50', name: 'Simple', tri: false });
  ok('Sans cocher « Compter » : aucune avance ne bouge', dues(A) === avant, dues(A));

  console.log('— 2. Surplus par « Enregistrer un remboursement », puis suppression avec annulation');
  await open(A, perso);
  await mk(A, `{id:'h',name:'Hotel',amount:40,at:2000,lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}}`); await wait(1200);
  close(B); await B.eval("payDialog('h')"); await wait(300);
  await type(B, '#f_amt', '100'); await click(B, '#dlg form .btn.p'); await wait(2500); close(B);
  const adv = J(B, "PDEBTS.filter(d => d.name === 'Remboursement Hotel').map(d => [d.id, d.amount, debtInfo(d).left])");
  ok('100 sur 40 : « Hotel » soldé et Robin doit 60 à Marion', left(B, 'h') === 0 && adv.length === 1 && adv[0][2] === 60, JSON.stringify(adv) + ' ' + left(B, 'h'));
  const l = ligne(B, 'expenses', 'Remboursement Hotel');
  ok('Une seule sortie de 100 sur le compte de Marion', l && l.amount === 100 && J(B, "month(nowK()).expenses.filter(e => e.name === 'Remboursement Hotel').length") === 1, JSON.stringify(l));
  B.eval(`openPanel('expenses', '${l.id}')`); await wait(150); await click(B, '#panel [data-p=amt-none]').catch(() => {});
  await type(B, '#pn-a', '150'); await click(B, '#panel [data-p=save]'); await wait(2500); close(B);
  ok('La ligne passée à 150 : Robin doit 110', J(B, "sum(PDEBTS.filter(d => d.name === 'Remboursement Hotel' && !d.arch), d => debtInfo(d).left)") === 110, JSON.stringify(J(B, "PDEBTS.map(d => [d.name, d.amount, debtInfo(d).left])")));
  B.eval(`openPanel('expenses', '${l.id}')`); await wait(150); await click(B, '#panel [data-p=del]'); await wait(900);
  await click(B, '#dlg [data-m=undo]'); await wait(1800); close(B);
  ok('Avant l\'accord de Robin, rien n\'est retiré chez lui', demandes(A).length >= 1, JSON.stringify(demandes(A)));
  await accepter(A);
  ok('Après son accord : « Hotel » de nouveau dû (40) et plus d\'avance inverse', left(A, 'h') === 40 && !J(A, "PDEBTS.some(d => d.name === 'Remboursement Hotel' && !d.closed && debtInfo(d).left > 0)"), left(A, 'h') + ' ' + JSON.stringify(J(A, "PDEBTS.map(d => [d.name, d.amount, debtInfo(d).left, d.closed])")));

  console.log('— 3. Depuis le compte joint vers une personne : ce sont les avances du joint');
  await open(A, perso);
  await mk(A, `{id:'pj',name:'Robin avance au joint',amount:60,at:3000,lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'acc',acc:'${joint}',accName:'Compte joint'}}`); await wait(1200);
  await open(B, joint);
  const t = await xfer(B, { email: 'robin@test.fr', toAcc: perso, amount: '100', name: 'Joint vers Robin' }); await wait(900);
  ok('Aperçu : 60 remboursés au nom du joint, Robin devra 40 au compte joint', /60,00\s€ remboursent/.test(t) && /40,00\s€/.test(t) && /Compte joint/.test(t), t);
  ok('« Robin avance au joint » est soldée', left(B, 'pj') === 0, left(B, 'pj'));
  ok('« Hotel » (entre Marion et Robin) n\'a pas bougé', left(B, 'h') === 40, left(B, 'h'));
  await open(B, mperso);

  console.log('— 4. Une personne hors du compte joint');
  const avantJ = J(B, "allDebts().filter(e => e.d.name !== 'x').map(e => [e.d.id, debtInfo(e.d).left])").sort().join();
  await xfer(B, { email: 'paul@test.fr', amount: '25', name: 'Vers Paul' }); await wait(900);
  const apresJ = J(B, "allDebts().filter(e => e.d.name !== 'Vers Paul').map(e => [e.d.id, debtInfo(e.d).left])").sort().join();
  ok('Paul doit 25 à Marion, le reste ne bouge pas', avantJ === apresJ && J(C, "sum(PDEBTS.filter(d => d.name === 'Vers Paul'), d => debtInfo(d).left)") === 25, avantJ + ' → ' + apresJ);
  ok('Paul ne voit que son avance', J(C, 'PDEBTS.length') === 1, J(C, 'PDEBTS.map(d => d.name)').join());
  end();
});
