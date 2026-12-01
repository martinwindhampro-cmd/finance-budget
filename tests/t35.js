// Cycle de vie complet : suppression à deux, membres, connexions, virements, suppression de compte et de profil.
// Ses opérations sont aussi rejouées contre les vraies règles Firestore (rules/rejouer.js).
const {JSDOM}=require('jsdom');const fs=require('fs');const install=require('./fsmock.js');
const src=fs.readFileSync(process.argv[2],'utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link [^>]*>/g,'');
const shared={store:new Map(),listeners:new Set(),seq:0};
shared.notify=()=>setTimeout(()=>shared.listeners.forEach(L=>{if(!L.win.document){shared.listeners.delete(L);return}try{L.fire()}catch(e){console.error('listener',e)}}),3);
const errs=[];
function client(name){
  const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://x.test/'+name,pretendToBeVisual:true,beforeParse(w){
    install(w,shared);
    w.Chart=class{destroy(){}};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
    w.scrollTo=()=>{};w.fetch=()=>Promise.resolve({ok:true,json:()=>Promise.resolve({rates:{}})});w.Element.prototype.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.confirm=()=>true;w.alert=()=>{};w.prompt=()=>'SUPPRIMER';
  }});
  dom.window.addEventListener('error',e=>errs.push(name+': '+e.message));
  const w=dom.window;w.name_=name;return w;
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(n,c)=>console.log((c?'✅':'❌')+' '+n);
const click=(w,sel)=>{const el=w.document.querySelector(sel);if(!el)throw new Error(w.name_+' introuvable: '+sel);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));};
const close=w=>w.eval("$('dlg').open&&$('dlg').close()");
const ev=(w,js)=>w.eval(js);
const doc=p=>shared.store.get(p);
const keys=pre=>[...shared.store.keys()].filter(k=>k.startsWith(pre));
(async()=>{
  const A=client('robin'); await wait(20); A.__login({uid:'uA',email:'robin@test.fr',emailVerified:true}); await wait(400);
  const B=client('marion'); await wait(20); B.__login({uid:'uB',email:'marion@test.fr',emailVerified:true}); await wait(400);
  const perso=ev(A,'active'), bperso=ev(B,'active');
  await A.eval("linkRequest('marion@test.fr')"); await wait(200); await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(1500);

  // ---------- 1. Suppression à deux d'une avance partagée ----------
  console.log('— 1. Avance partagée : suppression demandée puis acceptée');
  const mk=async(id,name)=>{await A.eval(`createDebt({id:'${id}',name:'${name}',amount:30,payments:[],at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}})`);await wait(700);close(A);close(B);};
  const ask=async(id,mode)=>{ev(A,`removeDebt(findDebt('${id}'))`);await wait(80);if(A.document.querySelector(`#dlg [data-m=${mode}]`))click(A,`#dlg [data-m=${mode}]`);await wait(500);};
  const answer=async(id,yes)=>{await ev(B,`debtAnswer('${id}',(PDEBTS.find(d=>d.id==='${id}').reqs||[]).find(q=>q.status==='pending').id,${yes})`);await wait(1500);};
  await mk('dette1','Week-end'); ok('Avance partagée créée',!!doc('pdebts/dette1'));
  await ask('dette1','all');
  ok('La demande de suppression porte MON accord (delAsk)',doc('pdebts/dette1')?.delAsk?.uA===true);
  ok('Rien n\'est clôturé avant la réponse',!doc('pdebts/dette1')?.closed);
  await answer('dette1',true);
  ok('Après accord des deux, l\'avance est effacée',!doc('pdebts/dette1'));

  console.log('— 2. Demande refusée : mon accord est retiré');
  await mk('dette2','Cadeau'); await ask('dette2','all'); await answer('dette2',false); await wait(600);
  ok('Avance conservée',!!doc('pdebts/dette2')&&!doc('pdebts/dette2').closed);
  ok('Plus aucun accord de suppression en attente',!doc('pdebts/dette2')?.delAsk?.uA);

  console.log('— 3. « Clôturer et garder les mouvements » : archive sans autoriser de suppression');
  ev(A,"(()=>{const x=PDEBTS.find(d=>d.id==='dette2');return updateDebt({d:x,home:{shared:'dette2'}},d=>{d.payments=[{id:'p1',amount:5,date:'2026-12-01',inc:'zz',k:'2026-12',by:'uA',from:'x',to:'y'}]})})()"); await wait(500);
  await ask('dette2','keep');
  ok('Une demande « garder » ne donne pas le droit de clôturer',!doc('pdebts/dette2')?.delAsk?.uA);
  await answer('dette2',true);
  ok('Avance archivée, toujours présente',!!doc('pdebts/dette2')?.arch);

  console.log('— 4. Demande envoyée par l\'ancienne version (sans accord enregistré)');
  await mk('dette3','Courses');
  const old=JSON.parse(JSON.stringify(doc('pdebts/dette3'))); old.reqs=[{id:'vieux',by:'uA',at:1,status:'pending',done:{},type:'debt',mode:'all',purge:false}];
  shared.store.set('pdebts/dette3',old); shared.notify(); await wait(1200);
  ok('L\'appli à jour complète la demande',doc('pdebts/dette3')?.delAsk?.uA===true);
  await answer('dette3',true);
  ok('La suppression aboutit',!doc('pdebts/dette3'));

  // ---------- 5. Membres d'un compte partagé ----------
  console.log('— 5. Inviter, refuser, réinviter, retirer, quitter, annuler');
  const joint=await ev(A,"createAccount({name:'Joint',bank:'Revolut'})"); await wait(300);
  const inv=`invites/${joint}_marion@test.fr`;
  const invite=async()=>{await ev(A,`inviteMember('marion@test.fr','${joint}','Joint')`);await wait(300);};
  await invite(); await ev(B,`db.collection('invites').doc('${joint}_marion@test.fr').update({status:'declined',answeredAt:Date.now()})`); await wait(200);
  await invite(); ok('Réinvitation après refus',doc(inv)?.status==='pending');
  await ev(B,"acceptInvite(INV.in.find(i=>i.status==='pending'))"); await wait(500);
  ok('Marion a rejoint',doc('accounts/'+joint).members.join()==='uA,uB');
  ev(A,`openAccount('${joint}')`); await wait(400);
  await ev(A,`removeMember('${joint}','uB')`); await wait(400);
  ok('Membre retiré',doc('accounts/'+joint).members.join()==='uA');
  await invite(); await ev(B,"acceptInvite(INV.in.find(i=>i.status==='pending'))"); await wait(500);
  ev(B,`openAccount('${joint}')`); await wait(400); ev(B,`openAccount('${bperso}')`); await wait(300);
  await ev(B,`leaveAccount('${joint}')`); await wait(500);
  ok('Marion a quitté',doc('accounts/'+joint).members.join()==='uA');
  await invite(); await ev(A,`db.collection('invites').doc('${joint}_marion@test.fr').delete()`); await wait(200);
  ok('Invitation annulée',!doc(inv));

  // ---------- 6. Contenu puis suppression d'un compte ----------
  console.log('— 6. Supprimer un compte efface aussi ses relevés bancaires');
  await ev(A,`stmCol('${joint}').doc('2026-11-01_2026-11-30').set({from:'2026-11-01',to:'2026-11-30',n:1,lines:'[]',at:Date.now(),by:'uA',byEmail:'robin@test.fr'})`);
  await ev(A,`accDoc('${joint}').collection('backups').doc('2026-11-30').set({budgetData:'{}',kind:'quotidienne',by:'robin@test.fr',createdAt:Date.now()})`);
  await invite();
  ev(A,`openAccount('${perso}')`); await wait(400);
  await ev(A,`deleteAccountData('${joint}')`); await wait(600);
  ok('Compte supprimé',!doc('accounts/'+joint));
  ok('Aucun reste du compte (relevés, sauvegardes, mois)',keys('accounts/'+joint+'/').filter(k=>!k.includes('/activity/')).length===0&&keys('accounts/'+joint+'/activity').length===0);

  // ---------- 7. Virement à une personne : envoyer, modifier, supprimer ----------
  console.log('— 7. Virement à une personne');
  await ev(A,"db.collection('transfers').doc('vir1').set({from:'uA',fromEmail:currentUser.email,to:'paul@test.fr',amount:10,label:'a',date:'2026-12-01',k:'2026-12',site:'',img:'',status:'sent',at:Date.now()})"); await wait(300);
  await ev(A,"db.collection('transfers').doc('vir1').update({amount:11,date:'2026-12-02',label:'b'})"); await wait(200);
  await ev(A,"db.collection('transfers').doc('vir1').delete()"); await wait(200);
  ok('Virement envoyé, corrigé puis annulé',!doc('transfers/vir1'));

  // ---------- 8. Connexion retirée, redemandée, refusée, redemandée ----------
  console.log('— 8. Connexions');
  const lid='links/marion@test.fr__robin@test.fr';
  ev(A,"linkRemove('marion@test.fr__robin@test.fr')"); await wait(400); ok('Connexion retirée',!doc(lid));
  await A.eval("linkRequest('marion@test.fr')"); await wait(300); await B.eval("linkAnswer(linkPending()[0].id,false)"); await wait(400);
  await A.eval("linkRequest('marion@test.fr')"); await wait(400); ok('Nouvelle demande après un refus',doc(lid)?.status==='pending');
  await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(1500); ok('Connectés de nouveau',doc(lid)?.status==='accepted');

  // ---------- 9. Suppression du profil : plus de trace personnelle ----------
  console.log('— 9. Supprimer mon profil');
  ev(A,"currentUser.reauthenticateWithCredential=()=>Promise.resolve();currentUser.delete=()=>Promise.resolve()");
  ev(A,'deleteAccount()'); await wait(80); ev(A,"$('pwd-cur').value='x'"); ev(A,"$('pwd-ok').onclick()"); await wait(2500);
  ok('Comptes personnels supprimés',!doc('accounts/'+perso));
  ok('Connexions supprimées (plus mon email chez les autres)',!doc(lid));
  ok('Annuaire et profil supprimés',!doc('directory/robin@test.fr')&&!doc('users/uA'));

  ok('Aucune erreur dans la page'+(errs.length?' : '+errs.join(' | '):''),!errs.length);
  process.exit(0);
})().catch(e=>{console.log('CRASH',e.stack||e);process.exit(1);});
