// Espace Épargne : placements avec banque et conditions, regroupés par banque, bandeau disponible / bloqué / intérêts.
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const w = await login(world(process.argv[2]));
  const nk = w.eval('nowK()'), later = w.eval('shiftK(nowK(),14)'), D = () => w.document.getElementById('dlg');
  const submit = async () => { D().querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(250); };
  const add = async (type_, f) => {
    w.eval("go('epargne')"); await wait(80); await click(w, '#v-epargne [data-a=sav-new]'); await click(w, '#dlg [data-new=new]');
    await click(w, `#dlg [data-spt="${type_}"]`);
    for (const [id, v] of Object.entries(f)) { const el = $q(w, '#' + id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); }
    await submit();
  };

  console.log('— Ajouter un placement');
  w.eval("go('epargne')"); await wait(80);
  ok('Écran vide : invitation à ajouter son premier placement', /Ajouter mon premier placement/.test(text(w, '#v-epargne')));
  await click(w, '#v-epargne [data-a=sav-new]'); await click(w, '#dlg [data-new=new]');
  ok('Fenêtre : types, nom, banque, solde, taux et conditions', ['f_name', 'f_bank', 'f_bal', 'f_rate', 'f_access', 'f_tax', 'f_cap', 'f_until', 'f_opened', 'f_note'].every(i => $q(w, '#' + i)) && w.document.querySelectorAll('#dlg [data-spt]').length === 9);
  await click(w, '#dlg [data-spt="PEL"]');
  ok('Choisir PEL remplit les repères : bloqué, plafond 61 200, flat tax', $q(w, '#f_access').value === 'bloque' && /61\s?200/.test($q(w, '#f_cap').value) && $q(w, '#f_tax').value === 'pfu' && $q(w, '#f_name').value === 'PEL');
  D().close();

  await add('Livret A', { f_name: 'Livret A', f_bank: 'Boursorama', f_bal: '5000', f_rate: '1,7' });
  await add('PEL', { f_bank: 'Boursorama', f_bal: '12000', f_rate: '2,5', f_until: later, f_opened: '2022-03' });
  await add('LDDS', { f_bank: 'Crédit Agricole', f_bal: '3000', f_rate: '1,7' });
  await add('Assurance-vie', { f_name: 'AV Linxea <b>', f_bank: 'Linxea', f_bal: '8000', f_rate: '3', f_note: 'Versement le 5 <img src=x onerror=alert(1)>' });
  const L = J(w, 'U.savAcc.map(a=>({name:a.name,type:a.type,bank:a.bank,bal:aBal(a),rate:a.rate,access:a.access||null,until:a.until||null,cap:a.cap||0,tax:a.tax||null,opened:a.opened||null}))');
  ok('4 placements enregistrés avec banque, taux et solde', L.length === 4 && L[0].bank === 'Boursorama' && L[0].bal === 5000 && L[0].rate === 1.7 && L[2].bank === 'Crédit Agricole', JSON.stringify(L));
  ok('Conditions enregistrées : PEL bloqué jusqu’à la date, plafond, impôt, ouverture', L[1].access === 'bloque' && L[1].until === later && L[1].cap === 61200 && L[1].tax === 'pfu' && L[1].opened === '2022-03', JSON.stringify(L[1]));
  ok('Livret A : plafond 22 950 € et sans impôt (libre = rien de stocké)', L[0].cap === 22950 && L[0].tax === 'exo' && L[0].access === null);

  console.log('— Affichage par banque');
  w.eval("go('epargne')"); await wait(100);
  const V = text(w, '#v-epargne'), cards = [...w.document.querySelectorAll('#v-epargne .scar .scd:not(.add)')].map(g => g.textContent.replace(/\s+/g, ' ').trim());
  ok('Une carte par placement, disponible puis long terme, la plus grosse d’abord', cards.length === 4 && /^Livret A/.test(cards[0]) && /^LDDS/.test(cards[1]) && /^PEL.*12\s?000/.test(cards[2]) && /^AV Linxea.*8\s?000/.test(cards[3]), cards.join(' | '));
  ok('Sur la carte : seulement ce qui bloque ; le reste est dans « Disponible, bloqué, intérêts »', /Bloqué jusqu’en/.test(V) && !/Sans impôt/.test(V) && /Flat tax 30 %/.test(w.eval('savTags(U.savAcc[1])')) && /Ouvert en mars 2022/.test(w.eval('savTags(U.savAcc[1])')));
  ok('Plafond : affiché seulement quand on s’en approche (80 %)', !/avant le plafond/.test(V) && w.eval("savCard({ ...U.savAcc[0], hist: { [nowK()]: 20000 } })").replace(/\s/g, ' ').includes('Reste 2 950 € avant le plafond'));
  await click(w, '[data-a=sav-more]'); await click(w, '#dlg [data-m=sav-cond]');
  const C = text(w, '#dlg'), T = [...w.document.querySelectorAll('#dlg .savstrip .kp')].map(k => k.textContent.replace(/\s+/g, ' ').trim());
  ok('Détail regroupé par banque', w.document.querySelectorAll('#dlg .pgroup').length === 3 && /Boursorama.*17\s?000/.test(C));
  ok('Disponible = 5 000 + 3 000 + 8 000 = 16 000', /16\s?000/.test(T[0]), T[0]);
  ok('Bloqué = 12 000 (PEL)', /12\s?000/.test(T[1]) && /1 placement/.test(T[1]), T[1]);
  ok('Intérêts estimés = 85 + 300 + 51 + 240 = 676 €/an', /676/.test(T[2]), T[2]);
  ok('Prochaine échéance = PEL', /PEL/.test(T[3]), T[3]);
  ok('Total de l’épargne = 28 000', /28\s?000/.test(text(w, '#v-epargne .savhero')));
  ok('Aucun code injecté (nom, note)', !w.document.querySelector('#v-epargne b[data-x], #v-epargne img[src="x"]') && !w.document.querySelector('#dlg img[src="x"]') && /AV Linxea <b>/.test(V) && /Versement le 5 <img/.test(C)); D().close();

  console.log('— Modifier et supprimer');
  const idPel = J(w, "U.savAcc.find(a=>a.type==='PEL').id");
  w.eval("UI.liv = null; render()"); await click(w, `#v-epargne [data-a=liv-open][data-id="${idPel}"]`); await click(w, `#v-epargne .bkh [data-a=sav-acc]`);
  ok('La fiche s’ouvre avec les conditions déjà dépliées', $q(w, '#dlg .sp-cond').open && $q(w, '#f_bank').value === 'Boursorama' && $q(w, '#f_access').value === 'bloque');
  $q(w, '#f_access').value = 'libre'; $q(w, '#f_access').dispatchEvent(new w.Event('change', { bubbles: true })); $q(w, '#f_bal').value = '12500'; await submit();
  ok('Modification : disponible, solde 12 500, historique du mois conservé', J(w, `(()=>{const a=U.savAcc.find(x=>x.id==='${idPel}');return a.access===undefined&&aBal(a)===12500&&a.bank==='Boursorama'})()`));
  w.eval("go('epargne'); savCondDialog()"); await wait(80);
  ok('Le bandeau suit : disponible 16 000 + 12 500 = 28 500, rien de bloqué', /28\s?500/.test(text(w, '#dlg .savstrip .kp')) && /rien de bloqué/.test(text(w, '#dlg .savstrip'))); D().close();
  w.eval("UI.liv = null; render()"); await click(w, `#v-epargne [data-a=liv-open][data-id="${idPel}"]`); await click(w, `#v-epargne .bkh [data-a=sav-acc]`); await click(w, '#dlg [data-del]'); await wait(150);
  ok('Suppression d’un placement', J(w, 'U.savAcc.length') === 3);
  w.eval("U.savAcc.push({id:'old1',name:'Ancien',type:'Autre',rate:0,hist:{}}); render()"); await wait(80);
  ok('Un compte enregistré avant (sans banque ni conditions) s’affiche toujours', /AncienAutre/.test(text(w, '#v-epargne .scar')) && /Ancien/.test(text(w, '#v-epargne')));

  console.log('— Ce qui existait est conservé');
  await click(w, '[data-a=sav-more]');
  ok('Mise à jour des soldes, objectifs et simulateur toujours là (menu « Plus »)', ['sav-bal', 'sim-go', 'acc-new-sav', 'saving', 'sav-new'].every(a => $q(w, `#dlg [data-m=${a}]`)) && !!$q(w, '#v-epargne [data-a=goal-new]'));
  await click(w, '#dlg [data-m=sav-bal]'); ok('« Mettre à jour mes soldes » ouvre la bonne fenêtre', D().open && w.document.querySelectorAll('#dlg [id^=f_]').length === 4);
  end();
});
