// v60 : rattacher un de mes comptes (ex. Revolut perso) à mon épargne : rangé avec une banque, solde suivi, jamais compté deux fois.
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), w = await login(W), main = w.eval('active');
  const sub = async () => { $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(300); };
  const mk = async (name, bank, kind, bal) => { const id = await w.eval(`createAccount({name:'${name}',bank:'${bank}',kind:'${kind}'})`); w.eval(`openAccount('${id}')`); await wait(400); w.eval(`mutate(()=>{month(nowK()).bankBalance=${bal}},false)`); await wait(700); return id; };
  const rev = await mk('Revolut perso', 'Revolut', 'epargne', 800), cur = await mk('Revolut courant', 'Revolut', 'courant', 150);
  w.eval(`openAccount('${main}')`); await wait(400);
  w.eval(`userMut(()=>{U.savAcc.push({id:'ca',name:'LDDS',type:'LDDS',bank:'Crédit Agricole',hist:{[nowK()]:1000}})})`);
  const tot = () => w.eval('savTotal()'), shown = () => text(w, '#v-epargne [data-cv]').replace(/\s/g, '');
  w.eval("go('epargne')"); await wait(100);
  ok('Avant : 1 000 + 800 = 1 800 €', tot() === 1800 && shown() === '1800,00€', tot() + ' ' + shown());

  console.log('— Rattacher');
  await click(w, '#v-epargne [data-a=sav-new]');
  ok('Deux choix : créer un livret ou rattacher un compte', /Créer un nouveau livret/.test(text(w, '#dlg')) && /Rattacher un de mes comptes/.test(text(w, '#dlg')));
  await click(w, '#dlg [data-new=link]');
  ok('Le compte épargne Revolut est proposé en premier, avec l’épargne du Crédit Agricole', /^Revolut perso/.test($q(w, '#f_a').value) && $q(w, '#f_b').value === 'Crédit Agricole', $q(w, '#f_a').value + ' / ' + $q(w, '#f_b').value);
  await sub();
  ok('Total inchangé : 1 800 €, pas 2 600 €', tot() === 1800 && shown() === '1800,00€', tot() + ' ' + shown());
  ok('Une seule carte, rangée au Crédit Agricole et marquée « Compte Revolut »', w.document.querySelectorAll(`#v-epargne [data-id="${rev}"]`).length === 1 && /Revolut perso ?Crédit Agricole.*800,00.*Compte Revolut/.test(text(w, '#v-epargne .scar')), text(w, '#v-epargne .scar'));
  w.eval('savCondDialog()'); ok('Regroupé avec le Crédit Agricole : 1 800 €', /Crédit Agricole ?1\s?800,00/.test(text(w, '#dlg')), text(w, '#dlg')); w.eval("$('dlg').close()");
  ok('Rien n’est recopié dans les placements', J(w, 'U.savAcc').length === 1);
  w.eval(`openAccount('${rev}')`); await wait(400); w.eval('mutate(()=>{month(nowK()).bankBalance=900},false)'); await wait(700); w.eval(`openAccount('${main}')`); await wait(400); w.eval("go('epargne')"); await wait(50);
  ok('Le solde suit le compte : 1 900 €', tot() === 1900, tot());

  console.log('— Compte courant rattaché, puis détaché');
  await click(w, '#v-epargne [data-a=sav-new]'); await click(w, '#dlg [data-new=link]'); { const s = $q(w, '#f_a'); s.value = [...s.options].find(o => /courant/.test(o.text)).value; } await sub();
  ok('Compte courant rattaché : + 150 €, une fois', tot() === 2050, tot());
  w.eval(`linkDialog('${cur}')`); await click(w, '#dlg [data-del]'); await wait(200); ok('Détaché : retour à 1 900 €', tot() === 1900, tot());
  w.eval(`linkDialog('${rev}')`); await click(w, '#dlg [data-del]'); await wait(200); ok('Revolut détaché : toujours compté une fois, dans « Comptes d’épargne »', tot() === 1900 && /Comptes d’épargne.*Revolut perso/.test(text(w, '#v-epargne')), tot());

  console.log('— Le même argent déjà saisi à la main');
  w.eval(`userMut(()=>{U.savAcc.push({id:'rv',name:'Livret Revolut',type:'Autre',bank:'Revolut',hist:{[nowK()]:900}})})`); ok('Saisi deux fois : 2 800 €', tot() === 2800);
  let q = ''; w.confirm = m => { q = m; return true; };
  w.eval(`linkSave('${rev}','Crédit Agricole')`); await wait(400);
  ok('L’appli demande, puis retire le doublon : 1 900 €', /Livret Revolut.*même argent/.test(q) && tot() === 1900, q + tot());
  await wait(1000); const u = W.store.get('users/uA'); ok('Enregistré dans le profil', u.savLink && u.savLink[rev] && u.savLink[rev].bank === 'Crédit Agricole', JSON.stringify(u.savLink));
  const w2 = W.client('autre'); await wait(20); w2.__login({ uid: 'uA', email: 'robin@test.fr', emailVerified: true }); await wait(700); ok('Même total sur un autre appareil', w2.eval('savTotal()') === 1900, w2.eval('savTotal()'));
  end();
});
