// v76 : fiche de saisie simplifiée (l'essentiel d'abord, « Plus d'options », catégorie inconnue, touche Entrée)
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const S = world(process.argv[2]), w = await login(S); await wait(600); const E = s => w.eval(s), T = E('today()');
  const open = async (a = "'expenses'") => { E('if (P) closePanel(true)'); E(`openPanel(${a})`); await wait(40); };
  const shown = () => [...w.document.querySelectorAll('#pn-cats [data-p]')].filter(b => !b.hidden).map(b => b.textContent), on = s => $q(w, s)?.classList.contains('on');
  const enter = async s => { $q(w, s).dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(60); };
  const last = () => J(w, 'month().expenses[0]');

  console.log('— 1. Ordre et « Plus d’options »');
  await open(); const html = $q(w, '#panel .pbody').innerHTML, pos = s => html.indexOf(s);
  ok('Montant, libellé, catégorie, quand, statut, puis le reste', [pos('id="pn-a"'), pos('id="pn-n"'), pos('id="pn-cats"'), pos('Quand ?'), pos('>Statut<'), pos('id="pn-more"')].every((x, i, L) => x > 0 && (!i || x > L[i - 1])));
  ok('Devise, partage, icône et répétition repliés', !$q(w, '#pn-more').open && ['[data-pcur]', '#cmbox', '[data-p=icon]', '[data-p=repeat]'].every(s => $q(w, '#pn-more ' + s)));
  await click(w, '#panel [data-p=icon][data-v=site]'); ok('Option réglée : la partie est ouverte', $q(w, '#pn-more').open);
  await open(); await change(w, '#panel [data-pcur]', 'USD'); await type(w, '#pn-a', '10'); await wait(80);
  ok('Devise : conversion sous le montant', $q(w, '#pn-more').open && /8,00/.test(text(w, '#pn-fx')) && !$q(w, '#pn-more #pn-fx'), text(w, '#pn-fx')); await change(w, '#panel [data-pcur]', 'EUR');

  console.log('— 2. Catégorie');
  await open(); ok('« Autre » par défaut, plus « Logement »', E('P.d.cat') === 'Autre' && on('#pn-cats [data-v=Autre]'));
  ok('Trois catégories puis « Toutes… »', JSON.stringify(shown()) === JSON.stringify(['Alimentation', 'Transport', 'Autre', 'Toutes…']), shown());
  await type(w, '#pn-n', 'Zorglub'); ok('Libellé inconnu : « Autre »', E('P.d.cat') === 'Autre' && text(w, '#pn-cath') === '');
  E("mutate(()=>month().expenses.push({id:'k1',name:'Médecin',amount:25,date:'1',status:'Payé',cat:'Santé'}),false)"); await open();
  await type(w, '#pn-n', 'Médecin'); ok('Libellé connu : proposée, visible et dite', on('#pn-cats [data-v=Santé]') && shown().includes('Santé') && /proposée/.test(text(w, '#pn-cath')), shown());
  await type(w, '#pn-n', 'Médecin x'); ok('Le libellé ne correspond plus : retour à « Autre »', E('P.d.cat') === 'Autre' && text(w, '#pn-cath') === '');
  await click(w, '#panel [data-p=allcat]'); ok('« Toutes… » montre tout', shown().length === E('S.categories.length') + 1 && shown().includes('+ Nouvelle'), shown());
  await click(w, '#pn-cats [data-v=Banque]'); await type(w, '#pn-n', 'Médecin'); ok('Choix à la main gardé, liste courte à nouveau', E('P.d.cat') === 'Banque' && shown().includes('Banque') && shown().length === 4, shown());
  await open("'incomes'"); ok('Recette : même liste courte', shown().length === 4 && shown()[3] === 'Toutes…', shown());
  await open(); await click(w, '#panel [data-p=type][data-v=xfer]'); await click(w, '#panel [data-p=type][data-v=expenses]'); ok('Aller-retour par Virement : « Autre »', E('P.d.cat') === 'Autre');

  console.log('— 3. Quand et statut');
  await open(); ok('Aujourd’hui et Payé par défaut, champ du jour caché', on(`#panel [data-p=day][data-v="${T}"]`) && on('#panel [data-p=spaid][data-v="1"]') && $q(w, '#pn-d').hidden);
  ok('« Hier » sauf le 1er du mois', T > 1 === /Hier/.test(text(w, '#panel')));
  if (T > 1) { await click(w, `#panel [data-p=day][data-v="${T - 1}"]`); ok('Hier', E('P.d.date') === String(T - 1)); }
  await click(w, '#panel [data-p=day][data-v=other]'); ok('Autre jour : le champ apparaît', !$q(w, '#pn-d').hidden);
  await click(w, '#panel [data-p=spaid][data-v="0"]'); ok('À payer', E('P.d.status') === 'Prévu' && on('#panel [data-p=spaid][data-v="0"]'));
  await type(w, '#pn-d', '45'); await click(w, '#panel [data-p=save]'); ok('Jour refusé : message visible', !!$q(w, '#panel .ferr') && !$q(w, '#pn-d').hidden);
  E('closePanel(true)'); E('cur.setMonth(cur.getMonth()+1);render()'); await open(); ok('Autre mois : seulement le jour', !$q(w, '#panel [data-p=day]') && !$q(w, '#pn-d').hidden); E('closePanel(true);cur.setMonth(cur.getMonth()-1);render()');

  console.log('— 4. Entrée');
  const n0 = E('month().expenses.length'); await open(); await wait(250); await enter('#pn-a'); ok('Montant vide : refusé', E('month().expenses.length') === n0 && !!$q(w, '#panel .ferr'));
  await type(w, '#pn-a', '12,50'); await enter('#pn-a'); ok('Depuis le montant : va au libellé', w.document.activeElement.id === 'pn-n' && E('!!P'));
  await type(w, '#pn-n', 'Pain'); await enter('#pn-n'); ok('Depuis le libellé : enregistré, une seule fois', E('month().expenses.length') === n0 + 1 && !E('P') && last().name === 'Pain' && last().amount === 12.5 && last().cat === 'Autre', JSON.stringify(last()));
  await open(); await type(w, '#pn-a', '3'); await click(w, '#panel [data-p=save]'); ok('Sans libellé : « Dépense »', last().name === 'Dépense');
  await open(); await click(w, '#panel [data-p=allcat]'); await click(w, '#panel [data-p=addcat]'); $q(w, '#pn-nc').value = 'Jardin'; await enter('#pn-nc'); ok('Nouvelle catégorie : ajoutée, fiche toujours ouverte', E('!!P') && E('P.d.cat') === 'Jardin' && on('#pn-cats [data-v=Jardin]'));
  await open(); await click(w, '#panel [data-p=type][data-v=xfer]'); await click(w, '#panel [data-p=xk][data-v=person]'); await type(w, '#pn-a', '5'); await type(w, '#pn-e', 'x@test.fr'); await enter('#pn-e'); ok('Virement : Entrée dans l’email n’envoie rien', E('!!P'));
  end();
});
