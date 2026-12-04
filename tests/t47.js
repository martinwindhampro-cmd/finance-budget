// Virement vers une personne « compté dans nos comptes » (façon Tricount)
const { wait, ok, world, $q, click, type, J, text, login, end, run } = require('./lib.js');
const S = world(process.argv[2]);
let A, B;
const P = w => text(w, '#panel');
const panel = (w, s) => click(w, '#panel ' + s);
const left = (w, id) => w.eval(`(findDebt('${id}') ? debtInfo(findDebt('${id}').d).left : -1)`);
const line = (w, n) => J(w, `month(nowK()).expenses.find(e => e.name === '${n}') || null`);
const advFrom = (w, uid, name) => J(w, `PDEBTS.filter(d => !d.closed && d.name === '${name}' && d.lender.uid === '${uid}')`);
const closeDlg = w => w.eval("$('dlg').open && $('dlg').close()");
async function openXfer(w, email, amount, name) {
  closeDlg(w); w.eval("openPanel('expenses', null, {})"); await wait(60);
  await panel(w, '[data-p=type][data-v=xfer]'); await panel(w, '[data-p=xk][data-v=person]');
  await type(w, '#pn-e', email); await wait(600);
  if (amount) await type(w, '#pn-a', amount);
  if (name) await type(w, '#pn-n', name);
}
const tick = async w => { await panel(w, '[data-p=tri]'); };
const save = async w => { await panel(w, '[data-p=save]'); await wait(1500); closeDlg(w); await wait(200); };
// « robin doit X à marion » : avance partagée créée par robin
const owes = async (who, id, name, amount, at) => {
  const [w, me, other, mail] = who === 'A' ? [A, 'uA', 'uB', 'marion@test.fr'] : [B, 'uB', 'uA', 'robin@test.fr'];
  await w.eval(`createDebt({id:'${id}',name:'${name}',amount:${amount},emo:'💸',at:${at},payments:[],lender:{kind:'user',uid:'${other}',email:'${mail}'},borrower:{kind:'acc',acc:active,accName:accName()}})`);
  await wait(900); closeDlg(w);
};

run(async () => {
  A = await login(S, 'robin', 'uA'); B = await login(S, 'marion', 'uB');
  await A.eval("linkRequest('marion@test.fr')"); await wait(200); await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(900);
  await owes('A', 'resto', 'Restaurant', 20, 1000);

  console.log('— 1. La case n\'apparaît que pour une personne connectée, décochée par défaut');
  await openXfer(A, 'inconnu@test.fr', '300');
  ok('Inconnu : pas de case à cocher, une explication', !$q(A, '#panel [data-p=tri]') && /Compter dans nos comptes/.test(P(A)) && /connect/i.test(text(A, '#pn-tri')), P(A));
  await openXfer(A, 'marion@test.fr', '300', 'Cadeau commun');
  ok('Connectée : case « Compter dans nos comptes », décochée', !!$q(A, '#panel [data-p=tri]') && !$q(A, '#panel [data-p=tri]').checked);
  await tick(A);
  ok('Aperçu : 20 € remboursés, Marion te devra 280 €', /20,00\s€ remboursent ce que tu dois à Marion/.test(P(A)) && /Marion te devra 280,00\s€/.test(P(A)), text(A, '#pn-tri'));
  await type(A, '#pn-a', '15');
  ok('Aperçu suit le montant tapé (15 € : il restera 5 €)', /15,00\s€ remboursent/.test(P(A)) && /il restera 5,00\s€/.test(P(A)) && !/te devra/.test(text(A, '#pn-tri')), text(A, '#pn-tri'));
  await type(A, '#pn-a', '300'); await save(A); await wait(1200);

  console.log('— 2. 20 € dus, virement de 300 €');
  const x = line(A, 'Cadeau commun');
  ok('Une seule ligne de 300 € chez moi', x && x.amount === 300 && J(A, "month(nowK()).expenses.filter(e => e.name === 'Cadeau commun').length") === 1, JSON.stringify(x));
  ok('Les 20 € sont remboursés', left(A, 'resto') === 0, left(A, 'resto'));
  let adv = advFrom(A, 'uA', 'Cadeau commun');
  ok('Une avance de 280 € : Marion me la doit', adv.length === 1 && adv[0].amount === 280 && adv[0].borrower.uid === 'uB' && !adv[0].invite, JSON.stringify(adv));
  ok('La ligne garde le lien avec l\'avance et le remboursement', x.tri && x.tri.adv === adv[0].id && x.tri.pays.length === 1 && x.tri.pays[0].d === 'resto', JSON.stringify(x.tri));
  ok('Marion reçoit 300 € une seule fois', J(B, "month(nowK()).incomes.filter(e => e.name === 'Cadeau commun').map(e => e.amount)").join() === '300', J(B, 'month(nowK()).incomes'));
  ok('Marion voit : 20 € rendus, 280 € à rembourser, rien à confirmer', left(B, 'resto') === 0 && left(B, adv[0].id) === 280 && B.eval(`borrowerAcc(findDebt('${adv[0].id}')) === active`) && B.eval('payConfirmsForMe().length') === 0);
  A.eval(`openPanel('expenses', '${x.id}')`); await wait(80);
  ok('Fiche du virement : « compté dans vos comptes » avec le détail', /Compté dans vos comptes/.test(P(A)) && /20,00\s€ remboursés/.test(P(A)) && /280,00\s€/.test(P(A)), P(A).slice(0, 300));

  console.log('— 3. Modifier le montant : les comptes suivent');
  await type(A, '#pn-a', '250'); await save(A); await wait(800);
  ok('250 € : 20 € remboursés, avance de 230 €', left(A, 'resto') === 0 && left(A, adv[0].id) === 230, left(A, adv[0].id));
  A.eval(`openPanel('expenses', '${x.id}')`); await wait(80); await type(A, '#pn-a', '8'); await save(A); await wait(800);
  ok('8 € : 8 € remboursés (reste 12), plus rien à me devoir', left(A, 'resto') === 12 && left(A, adv[0].id) === 0, left(A, 'resto') + ' / ' + left(A, adv[0].id));
  ok('L\'avance vidée n\'est plus « en cours »', A.eval(`!!findDebt('${adv[0].id}').d.arch`));
  A.eval(`openPanel('expenses', '${x.id}')`); await wait(80); await type(A, '#pn-a', '300'); await save(A); await wait(800);
  ok('Retour à 300 € : 0 dû, avance de 280 € rouverte (la même)', left(A, 'resto') === 0 && left(A, adv[0].id) === 280 && A.eval(`!findDebt('${adv[0].id}').d.arch`) && advFrom(A, 'uA', 'Cadeau commun').length === 1);

  console.log('— 4. Dans l\'autre sens : Marion (doit 280) envoie 300');
  await openXfer(B, 'robin@test.fr', '300', 'Retour'); await tick(B);
  ok('Aperçu côté Marion', /280,00\s€ remboursent/.test(P(B)) && /Robin te devra 20,00\s€/.test(P(B)), text(B, '#pn-tri'));
  await save(B); await wait(1200);
  ok('Les 280 € sont remboursés', left(B, adv[0].id) === 0 && left(A, adv[0].id) === 0);
  const back = advFrom(B, 'uB', 'Retour');
  ok('Robin doit 20 € à Marion', back.length === 1 && back[0].amount === 20 && back[0].borrower.uid === 'uA', JSON.stringify(back));

  console.log('— 5. Case décochée : un virement normal, rien d\'autre ne bouge');
  const n0 = J(A, 'PDEBTS.length');
  await openXfer(A, 'marion@test.fr', '50', 'Simple'); await save(A); await wait(800);
  ok('Aucune avance créée, la dette de 20 € intacte', J(A, 'PDEBTS.length') === n0 && left(A, back[0].id) === 20 && !line(A, 'Simple').tri);

  console.log('— 6. Plusieurs dettes : la plus ancienne d\'abord');
  await owes('A', 'essence', 'Essence', 30, Date.now());
  await openXfer(A, 'marion@test.fr', '35', 'Partiel'); await tick(A); await save(A); await wait(800);
  ok('« Retour » (20) soldée puis « Essence » 15 € sur 30', left(A, back[0].id) === 0 && left(A, 'essence') === 15, left(A, back[0].id) + ' / ' + left(A, 'essence'));
  ok('Aucune nouvelle avance (tout a servi à rembourser)', advFrom(A, 'uA', 'Partiel').length === 0 && line(A, 'Partiel').tri.adv === '');

  console.log('— 6b. Après une coupure, relancer ne compte jamais deux fois');
  await openXfer(A, 'marion@test.fr', '100', 'Coupure'); await tick(A); await save(A); await wait(800);
  const c = line(A, 'Coupure'), snap = () => J(A, `PDEBTS.filter(d => !d.closed).map(d => [d.id, d.amount, (d.payments || []).length]).sort()`);
  const s0 = JSON.stringify(snap());
  A.eval(`mutate(() => { const y = month(nowK()).expenses.find(e => e.id === '${c.id}'); Object.assign(y.tri, { pays: [], adv: '', back: 0, more: 0 }); }, false)`);   // comme si rien n'avait été noté sur la ligne
  A.eval(`openPanel('expenses', '${c.id}')`); await wait(80); await save(A); await wait(900);
  ok('Mêmes avances, mêmes remboursements, et la ligne est renseignée', JSON.stringify(snap()) === s0 && line(A, 'Coupure').tri.more === c.tri.more && line(A, 'Coupure').tri.pays.length === c.tri.pays.length, s0 + ' → ' + JSON.stringify(snap()) + ' ' + JSON.stringify(line(A, 'Coupure').tri));
  A.eval(`openPanel('expenses', '${c.id}')`); await wait(80); await panel(A, '[data-p=del]'); await wait(200); await click(A, '#dlg [data-m=undo]'); await wait(1200);
  for (const r of J(B, `PDEBTS.flatMap(d => (d.reqs || []).filter(q => q.status === 'pending').map(q => ({ id: d.id, rid: q.id })))`)) { await B.eval(`debtAnswer('${r.id}', '${r.rid}', true)`); await wait(900); }
  await wait(900);
  ok('Annulé des deux côtés : « Essence » revient à 15 €', left(A, 'essence') === 15 && !A.eval(`findDebt('${c.tri.adv}')`), left(A, 'essence'));
  console.log('— 7. Dupliquer ne recopie pas le lien');
  A.eval(`openPanel('expenses', '${line(A, 'Partiel').id}')`); await wait(80); await panel(A, '[data-p=dup]'); await wait(300);
  ok('La copie n\'est pas « comptée »', J(A, "month(nowK()).expenses.filter(e => e.name === 'Partiel').map(e => !!e.tri)").sort().join() === 'false,true');

  console.log('— 8. Supprimer le virement');
  const dlg = () => text(A, '#dlg');
  const p1 = J(A, "month(nowK()).expenses.find(e => e.name === 'Partiel' && e.tri)");
  A.eval(`openPanel('expenses', '${p1.id}')`); await wait(80); await panel(A, '[data-p=del]'); await wait(200);
  ok('On me demande quoi faire des comptes', /compté dans vos comptes/.test(dlg()), dlg());
  await click(A, '#dlg [data-x]'); await wait(200);
  ok('« Annuler » : rien n’est supprimé', J(A, `month(nowK()).expenses.some(e => e.id === '${p1.id}')`) === true);
  A.eval(`openPanel('expenses', '${p1.id}')`); await wait(80); await panel(A, '[data-p=del]'); await wait(200); await click(A, '#dlg [data-m=keep]'); await wait(900);
  ok('« Seulement la ligne » : elle part, le remboursement reste', !J(A, `month(nowK()).expenses.some(e => e.id === '${p1.id}')`) && left(A, 'essence') === 15);
  const x1 = line(A, 'Cadeau commun');
  A.eval(`openPanel('expenses', '${x1.id}')`); await wait(80); await panel(A, '[data-p=del]'); await wait(200); await click(A, '#dlg [data-m=undo]'); await wait(1500);
  const reqs = () => J(B, `PDEBTS.flatMap(d => (d.reqs || []).filter(q => q.status === 'pending').map(q => ({ id: d.id, rid: q.id, k: d.id + ':' + q.type })))`);
  ok('« Annuler aussi » : Marion reçoit une demande pour les 20 €', reqs().some(r => r.k === 'resto:pay'), JSON.stringify(reqs()));
  ok('L\'avance déjà remboursée entre-temps n\'est pas touchée', !reqs().some(r => r.id === adv[0].id) && !!A.eval(`findDebt('${adv[0].id}')`));
  for (const r of reqs()) { await B.eval(`debtAnswer('${r.id}', '${r.rid}', true)`); await wait(900); }
  await openXfer(A, 'marion@test.fr', '500', 'Erreur'); await tick(A); await save(A); await wait(900);
  const e1 = line(A, 'Erreur'), before = left(A, 'essence');
  A.eval(`openPanel('expenses', '${e1.id}')`); await wait(80); await panel(A, '[data-p=del]'); await wait(200); await click(A, '#dlg [data-m=undo]'); await wait(1500);
  ok('Avance intacte tant que Marion n\'a pas accepté', !!A.eval(`findDebt('${e1.tri.adv}')`) && reqs().some(r => r.k === e1.tri.adv + ':debt'), JSON.stringify(reqs()));
  for (const r of reqs()) { await B.eval(`debtAnswer('${r.id}', '${r.rid}', true)`); await wait(900); }
  await wait(1200);
  ok('Après son accord : avance retirée et « Essence » de nouveau à 15 €', before === 0 && left(A, 'essence') === 15 && !A.eval(`findDebt('${e1.tri.adv}')`), before + ' → ' + left(A, 'essence') + ' / ' + left(A, e1.tri.adv));

  console.log('— 8b. Supprimer tout de suite après avoir enregistré');
  await openXfer(A, 'marion@test.fr', '60', 'Vite'); await tick(A);
  A.eval(`document.querySelector('#panel [data-p=save]').click(); openPanel('expenses', month(nowK()).expenses.find(e => e.name === 'Vite').id); document.querySelector('#panel [data-p=del]').click();`);
  await wait(1800);
  ok('La question montre ce qui vient d’être compté', /remboursés|avance de/.test(text(A, '#dlg')), text(A, '#dlg'));
  await click(A, '#dlg [data-m=undo]'); await wait(1500);
  ok('« Annuler aussi » : Marion reçoit bien les demandes', reqs().length >= 1, JSON.stringify(reqs()));
  for (const r of reqs()) { await B.eval(`debtAnswer('${r.id}', '${r.rid}', true)`); await wait(900); }

  console.log('— 9. Ce qui existait marche toujours');
  await openXfer(A, 'inconnu@test.fr', '12', 'Inconnu'); await save(A); await wait(500);
  ok('Virement à un inconnu : comme avant', line(A, 'Inconnu').amount === 12 && !line(A, 'Inconnu').tri);
  end();
});
