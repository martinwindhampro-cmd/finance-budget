// v59 : une charge fixe partagée « moitié chacun » retire la moitié chez A ET chez B (création, acceptation, mois suivant, compte joint),
// et les charges acceptées avant la v59 ne sont corrigées que si la personne le choisit.
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), A = await login(W, 'robin', 'uA'), B = await login(W, 'marion', 'uB');
  const pa = A.eval('active'), pb = B.eval('active');
  await A.eval("linkRequest('marion@test.fr')"); await wait(200); await B.eval('linkAnswer(linkPending()[0].id,true)'); await wait(300);
  const joint = await A.eval("createAccount({name:'Joint'})"); await A.eval(`inviteMember('marion@test.fr','${joint}','Joint')`); await wait(200);
  await B.eval('acceptInvite(INV.in[0])'); await wait(400); A.eval(`openAccount('${pa}')`); B.eval(`openAccount('${pb}')`); await wait(500);
  const cost = (w, n, k = 'nowK()') => w.eval(`(()=>{const e=month(${k}).expenses.find(x=>x.name==='${n}');return e?cash(e)+'/'+eff(e):'absent'})()`);
  const inc = n => JSON.parse(W.store.get(`accounts/${joint}/months/${A.eval('nowK()')}`).data).incomes.filter(i => i.name === n).map(i => i.amount).join('+');
  const sub = w => $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  const pick = (w, id, re) => { const s = $q(w, '#' + id); s.value = [...s.options].find(o => re.test(o.text)).value; };
  const add = (w, n, amt, dest) => w.eval(`mutate(()=>{const t={tmplId:'t${n}',name:'${n}',amount:${amt},date:'5',cat:'Logement',isDivided:false};tplAdd('expenses',t,nowK())},false)`);

  console.log('— 1. Charge simple de 40 €');
  add(A, 'Box', 40); await wait(300); A.eval("shfixDialog('tBox')");
  ok('A voit les deux parts avant d’envoyer', /Moitié : 20,00\s€ chacun/.test(text(A, '#dlg')) && /Même montant : 40,00/.test(text(A, '#dlg')));
  sub(A); await wait(500);
  ok('A : 20 € (ce mois et le suivant)', cost(A, 'Box') === '20/20' && cost(A, 'Box', 'shiftK(nowK(),1)') === '20/20', cost(A, 'Box'));
  B.eval("go('messages')"); await click(B, '#v-messages [data-a=shfix-yes]');
  ok('B voit sa part avant d’accepter', /40,00\s€ au total, 20,00\s€ chacun/.test(text(B, '#dlg')), text(B, '#dlg')); sub(B); await wait(900);
  ok('B : 20 € ce mois', cost(B, 'Box') === '20/20', cost(B, 'Box')); ok('B : 20 € le mois suivant', cost(B, 'Box', 'shiftK(nowK(),1)') === '20/20');
  ok('Solde prévu de B : −20 €', B.eval('calc(month(nowK()),nowK()).outAll') === 20);

  console.log('— 2. Virement automatique de 41 € vers le compte joint');
  A.eval(`openPanel('expenses')`); await click(A, '#panel [data-p=type][data-v=xfer]'); A.eval(`P.d.amount='41';P.d.name='Gaz';P.d.cat='Logement';P.d.date='5';P.repeat=true;P.dest='${joint}'`); await click(A, '#panel [data-p=save]'); await wait(900);
  A.eval("S.months[nowK()].expenses.find(e=>e.name==='Gaz').status='Prévu';save()"); await wait(400);
  const tg = A.eval("S.templates.expenses.find(t=>t.name==='Gaz').tmplId"); A.eval(`shfixDialog('${tg}')`); sub(A); await wait(900);
  B.eval("go('messages')"); await click(B, '#v-messages [data-a=shfix-yes]'); sub(B); await wait(1200);
  ok('A et B : 20,50 € chacun', cost(A, 'Gaz') === '20.5/20.5' && cost(B, 'Gaz') === '20.5/20.5', cost(A, 'Gaz') + ' ' + cost(B, 'Gaz'));
  const ti = JSON.parse(W.store.get('accounts/' + joint).meta).templates.incomes.filter(i => i.name === 'Gaz').map(i => i.amount).join('+');
  ok('Le joint reçoit 20,50 + 20,50, pas 82 €', ti === '20.5+20.5' && inc('Gaz').split('+').includes('20.5'), ti + ' · mois : ' + inc('Gaz'));
  ok('Rien à vérifier après un partage en v59', !A.eval('shfixWrong().length') && !B.eval('shfixWrong().length'), B.eval('JSON.stringify(shfixWrong())'));
  await A.eval(`(()=>{const t=S.templates.expenses.find(t=>t.tmplId==='${tg}');mutate(()=>{t.amount=50;syncTpl('expenses',t,['amount'],nowK())},false);return xferTplSync('expenses',t,'upd',{name:'Gaz',amount:41,isDivided:true})})()`); await wait(500);
  ok('A passe à 50 € : le joint reçoit 25 € de A', JSON.parse(W.store.get('accounts/' + joint).meta).templates.incomes.filter(i => i.name === 'Gaz').map(i => i.amount).sort().join('+') === '20.5+25');

  console.log('— 3. « Même montant chacun » : comme avant');
  add(A, 'Sport', 12); await wait(200); A.eval("shfixDialog('tSport')"); pick(A, 'f_how', /Même montant/); sub(A); await wait(500);
  B.eval("go('messages')"); await click(B, '#v-messages [data-a=shfix-yes]'); sub(B); await wait(900);
  ok('12 € chacun', cost(A, 'Sport') === '12/12' && cost(B, 'Sport') === '12/12');

  console.log('— 4. « Partagée » dans la fiche : gardée les mois suivants');
  A.eval("openPanel('expenses');P.d.amount='30';P.d.name='Eau';P.d.cat='Logement';P.d.date='6';P.repeat=true;P.cm='half';P.cmT=true"); await click(A, '#panel [data-p=save]'); await wait(600);
  ok('Mois suivant : 30 € payés, 15 € pour moi', cost(A, 'Eau', 'shiftK(nowK(),1)') === '30/15', cost(A, 'Eau', 'shiftK(nowK(),1)'));
  A.eval("UI.pt='fixes';go('parametres')"); const te = A.eval("S.templates.expenses.find(t=>t.name==='Eau').tmplId");
  await click(A, `#v-fixes [data-tpl=expenses][data-id="${te}"] [data-a=thalf]`); ok('½ retiré : 30 € en entier', cost(A, 'Eau', 'shiftK(nowK(),1)') === '30/30');

  console.log('— 5. Charge acceptée avant la v59 (B paie le total)');
  const legacy = async n => { const prev = B.eval('shiftK(nowK(),-1)');
    await B.eval(`(async()=>{await fixCreate(active,{name:'${n}',amount:60,date:'3',cat:'Logement',xfer:{acc:'${joint}'}});})()`); await wait(700);
    W.store.set('shfix/' + n, { members: ['uA', 'uB'], emails: { uA: 'robin@test.fr', uB: 'marion@test.fr' }, from: 'uA', fromEmail: 'robin@test.fr', to: 'uB', toEmail: 'marion@test.fr', fromAcc: pa, tmplId: 'x', status: 'accepted', at: 1, answeredAt: Date.now() - 62 * 864e5, toAcc: pb, tpl: { name: n, amount: 60, date: '3', cat: 'Logement' } });
    B.eval(`mutate(()=>{const t=S.templates.expenses.find(t=>t.name==='${n}');const m=month('${prev}');if(!m.expenses.some(e=>e.name==='${n}'))m.expenses.push(instance('expenses',t));m.expenses.find(e=>e.name==='${n}').status='Payé'},false)`); W.notify(); await wait(600); return prev; };
  const prev = await legacy('Vieux');
  ok('Rien n’est corrigé tout seul', cost(B, 'Vieux') === '60/60' && cost(B, 'Vieux', `'${prev}'`) === '60/60');
  B.eval("go('accueil')"); ok('Pas sur l’accueil (v68)', !$q(B, '#v-accueil #shw')); B.eval("go('messages')"); ok('B est prévenu : 60 € au lieu de 30 €', /Vieux.*60,00\s€ est déduit chez toi, au lieu de 30,00/.test(text(B, '#shw')), text(B, '#shw'));
  await click(B, '#shw [data-a=shw]'); pick(B, 'f_c', /à partir de ce mois/); sub(B); await wait(1500);
  ok('À partir de ce mois : 30 €, mois passé intact', cost(B, 'Vieux') === '30/30' && cost(B, 'Vieux', `'${prev}'`) === '60/60', cost(B, 'Vieux') + ' ' + cost(B, 'Vieux', `'${prev}'`));
  ok('Le joint reçoit 30 €', inc('Vieux') === '30', inc('Vieux'));
  ok('Sauvegarde faite avant', [...W.store.keys()].some(k => k.startsWith(`accounts/${pb}/backups/`) && /avant correction/.test(JSON.stringify(W.store.get(k)))));
  ok('La carte disparaît', !$q(B, '#shw'));
  await legacy('Ancien'); B.eval(`openAccount('${joint}')`); await wait(500); B.eval("go('messages')"); await click(B, '#shw [data-a=shw]'); pick(B, 'f_c', /mois passés/); sub(B); await wait(2000);
  ok('Mois passés corrigés aussi, même depuis un autre compte', B.eval('active') === pb && cost(B, 'Ancien', `'${prev}'`) === '30/30' && cost(B, 'Ancien') === '30/30');
  await legacy('Normal'); B.eval("go('messages')"); await click(B, '#shw [data-a=shw]'); pick(B, 'f_c', /normal/); sub(B); await wait(500);
  ok('« C’est normal » : rien ne change et la question ne revient pas', cost(B, 'Normal') === '60/60' && !B.eval('shfixWrong().length'));
  end();
});
