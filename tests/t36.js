// Sécurité de l'affichage : toutes les données de la base sont piégées, on ouvre tous les écrans et boutons,
// et aucun élément venu des données ne doit apparaître dans la page.
const {JSDOM}=require('jsdom');const fs=require('fs');const install=require('./fsmock.js');
const src=fs.readFileSync(process.argv[2],'utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link [^>]*>/g,'');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(n,c)=>console.log((c?'✅':'❌')+' '+n);
function world(){
  const shared={store:new Map(),listeners:new Set(),seq:0};
  shared.notify=()=>setTimeout(()=>shared.listeners.forEach(L=>{if(!L.win.document){shared.listeners.delete(L);return}try{L.fire()}catch(e){}}),3);
  shared.client=name=>{
    const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://x.test/'+name,pretendToBeVisual:true,beforeParse(w){
      install(w,shared);
      w.Chart=class{destroy(){}};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
      w.print=()=>{};w.scrollTo=()=>{};w.fetch=()=>Promise.resolve({ok:true,json:()=>Promise.resolve({rates:{USD:1.1},date:'2026-12-01'})});w.Element.prototype.scrollTo=()=>{};w.Element.prototype.scrollIntoView=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.confirm=()=>false;w.alert=()=>{};w.prompt=()=>null;
      w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};w.HTMLInputElement.prototype.click=function(){};
    }});
    dom.window.name_=name;return dom.window;
  };
  return shared;
}
const k=(()=>{const x=new Date();return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')})();
const today=k+'-'+String(new Date().getDate()).padStart(2,'0');

// ---------- Données réalistes, créées par les vraies fonctions de l'appli ----------
async function build(S){
  const A=S.client('robin'); await wait(20); A.__login({uid:'uA',email:'robin@test.fr',emailVerified:true}); await wait(400);
  const B=S.client('marion'); await wait(20); B.__login({uid:'uB',email:'marion@test.fr',emailVerified:true}); await wait(400);
  const perso=A.eval('active'), bperso=B.eval('active');
  await A.eval("linkRequest('marion@test.fr')"); await wait(200); await B.eval("linkAnswer(linkPending()[0].id,true)"); await wait(1500);
  const joint=await A.eval("createAccount({name:'Joint',bank:'Revolut'})"); await A.eval(`inviteMember('marion@test.fr','${joint}','Joint')`); await wait(300);
  await B.eval("acceptInvite(INV.in[0])"); await wait(600);
  const autre=await A.eval("createAccount({name:'Vacances',bank:'N26'})"); await A.eval(`inviteMember('marion@test.fr','${autre}','Vacances')`); await wait(300);
  B.eval(`openAccount('${joint}')`); await wait(500);
  B.eval(`mutate(()=>{
    const m=month('${k}');
    m.expenses.push({id:'e1',name:'Courses',amount:50,date:'3',status:'Payé',cat:'Alimentation',isFixed:false,isDivided:false,site:'leclerc.fr',by:'robin@test.fr'},
      {id:'e2',name:'Box',amount:30,date:'28',status:'Prévu',cat:'Abonnement',isFixed:true,tmplId:'t1',isDivided:false,fx:{cur:'USD',amt:33,rate:1.1,date:'2026-12-01'},share:15,newdebt:'dloc'});
    m.incomes.push({id:'i1',name:'Salaire',amount:2000,date:'1',status:'Reçu',isFixed:false});
    m.budgets.push({id:'b1',cat:'Alimentation',amount:200});
    S.templates.expenses.push({tmplId:'t1',name:'Box',amount:30,date:'28',cat:'Abonnement',isDivided:false,site:'free.fr'});
    S.templates.incomes.push({tmplId:'t2',name:'Loyer reçu',amount:100,date:'2',isDivided:false});
    S.debts=[{id:'dloc',name:'Prêt à Paul',amount:80,emo:'🧾',at:1,payments:[{id:'pl',amount:10,date:'${today}',label:'cash',by:'uB'}],lender:{kind:'acc',acc:'${joint}',accName:'Joint'},borrower:{kind:'text',who:'Paul'},remind:{type:'monthly',day:1},auto:{amount:5,day:3,by:'uA'}},
             {id:'darch',name:'Ancienne',amount:20,emo:'💸',at:1,payments:[],lender:{kind:'acc',acc:'${joint}',accName:'Joint'},borrower:{kind:'text',who:'Léa'},arch:{at:1,by:'uA',kind:'abandon',left:20}}];
    S.loans=[{id:'l1',name:'Auto',kind:'auto',bank:'CA',amount:5000,rate:3,months:24,start:'2026-01',day:5,ins:0,site:'credit-agricole.fr',fixed:true}];
    S.alerts={thr:100,pct:80,custom:[{id:'a1',t:'rem',day:1,text:'Rappel',on:true},{id:'a2',t:'inc',day:1,name:'Prime',on:true},{id:'a3',t:'cat',cat:'Alimentation',amt:1,on:true}]};
    S.cmDef={Alimentation:{mode:'new',who:'txt',name:'Paul'}};
    S.catStyle={Alimentation:{col:'#0F766E',ic:'heart'}};
    S.templates.expenses.push({tmplId:'tan',name:'Assurance an',amount:240,date:'2',cat:'Assurance',every:12,anchor:'${k}'});
    S.trips=[{id:'tr1x',name:'Roumanie',from:'${today}',to:'${today}',cur:'RON',budget:100,self:'p1',people:[{id:'p1',name:'Marion'},{id:'p2',name:'Ana'}],ext:[{id:'x1',date:'${today}',label:'Hôtel',amount:60,by:'p2',cat:'Loisirs',fx:{cur:'RON',amt:300,rate:0.2,date:'${today}'}}]}];
    month('${k}').expenses.push({id:'etrip',name:'Dîner voyage',amount:20,date:'1',status:'Payé',cat:'Loisirs',isFixed:false,isDivided:false,trip:'tr1x',tripFor:['p1']});
  },false)`); await wait(1800);
  await B.eval(`stmCol('${joint}').doc('${k}-01_${today}').set({from:'${k}-01',to:'${today}',n:2,bal:{date:'${today}',amt:12000},running:false,name:'releve.csv',src:'csv',at:Date.now(),by:'uA',byEmail:'robin@test.fr',lines:JSON.stringify([{d:'${k}-02',a:-5000,l:'CB LECLERC'},{d:'${k}-03',a:-1234,l:'PRLV INCONNU'}])})`);
  await A.eval(`accDoc('${joint}').collection('activity').add({by:'uA',byEmail:'robin@test.fr',text:'a ajouté une dépense',at:Date.now()+5,month:'${k}'})`);
  B.eval("U.goals=[{id:'g1',name:'Japon',target:2000,saved:100,date:'2027-05',emo:'✈️'}];U.savAcc=[{id:'s1',name:'PEA',type:'PEA',bank:'Boursorama',note:'n',access:'bloque',until:'2028-01',opened:'2022-01',tax:'pea',cap:150000,rate:2,hist:{[nowK()]:1000}}];saveUser()"); await wait(900);
  await A.eval(`createDebt({id:'dsh',name:'Week-end',amount:60,payments:[],emo:'🏖️',at:Date.now(),lender:{kind:'acc',acc:'${perso}',accName:'Compte principal'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'}})`); await wait(700);
  const raw=S.store.get('pdebts/dsh');
  S.store.set('pdebts/dsh',Object.assign({},raw,{payments:[{id:'pp',amount:5,date:today,label:'virement',by:'uA'},{id:'pc',comp:1,tot:20,part:10,half:true,side:'L',amount:10,label:'Resto',cat:'Loisirs',date:today,k,payer:'Robin',by:'uA',v:1,lines:{},ed:{by:'uA',at:1}},{id:'pw',amount:7,date:today,label:'remb',by:'uA',pend:1,at:1,toAcc:bperso}],reqs:[{id:'rq',by:'uA',at:1,status:'pending',done:{},type:'debt',mode:'all'}],remind:{type:'deadline',date:'2020-01-01',before:3}}));
  S.store.set('pdebts/dinv',{id:'dinv',name:'Part resto',amount:25,emo:'👥',at:1,payments:[],grp:{id:'g',name:'Resto',total:50,mine:25,me:true,by:'uA',acc:perso,parts:[{who:'Robin',amount:25,payer:true},{who:'Marion',amount:25}]},lender:{kind:'user',uid:'uA',email:'robin@test.fr',acc:perso,accName:'Perso'},borrower:{kind:'user',uid:'uB',email:'marion@test.fr'},invite:{status:'pending',at:1},members:['uA','uB'],emails:{uA:'robin@test.fr',uB:'marion@test.fr'},createdBy:'uA',updatedAt:1});
  S.store.set('shfix/sf1',{members:['uA','uB'],emails:{uA:'robin@test.fr',uB:'marion@test.fr'},from:'uA',fromEmail:'robin@test.fr',fromAcc:perso,tmplId:'tz',to:'uB',toEmail:'marion@test.fr',status:'pending',at:1,tpl:{name:'Netflix',amount:15,date:'5',cat:'Loisirs',site:'netflix.com',xfer:{acc:joint,accName:'Joint'}}});
  S.store.set('transfers/tr1',{from:'uA',fromEmail:'robin@test.fr',to:'marion@test.fr',amount:20,label:'Cadeau',date:today,k,site:'',img:'',status:'sent',at:Date.now()});
  S.store.set('transfers/tr2',{from:'uB',fromEmail:'marion@test.fr',to:'robin@test.fr',amount:8,label:'Café',date:today,k,site:'',img:'',status:'received',toAccName:'Perso',toAcc:perso,at:1,receivedAt:Date.now()+9});
  S.store.set('links/marion@test.fr__zoe@test.fr',{emails:['marion@test.fr','zoe@test.fr'],from:'uZ',fromEmail:'zoe@test.fr',to:'marion@test.fr',status:'pending',at:1,uids:{uZ:'zoe@test.fr'}});
  B.close(); A.close(); shared_clear(S);
  return {joint,bperso,autre};
}
function shared_clear(S){ S.listeners.clear(); }

// ---------- Empoisonnement ----------
const P=key=>`"'><img src=x data-pwn="${key}">`;
const FREE=new Set(['col','ic','anchor','name','label','text','accName','toAccName','bank','site','emo','who','note','cat','l','payer','running','src','fromEmail','byEmail','categories','type','month']);
const TECH=new Set(['self','for','trip','tripFor','every','from','to','id','color','date','day','tmplId','img','k','n','emo','rate','v','pid','cur','kind','at','toAcc','fromAcc','newdebt','from_','to_','status_','amt','target','saved','months','lastDay','gap','until','opened','access','tax']);
function poison(S,keys,{addIds=false,inviteStatus=false}={}){
  const walk=(v,key,path)=>{
    if(Array.isArray(v))return v.map(x=>walk(x,key,path));
    if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k2,x])=>[k2,walk(x,k2,path)]));
    if(typeof v==='string'){
      if(['meta','data','lines','budgetData'].includes(key)){try{return JSON.stringify(walk(JSON.parse(v),null,path))}catch(e){return v}}
      if(keys.has(key))return (key==='color'?'red':v)+P(path.split('/')[0]+'.'+key);
    }
    return v;
  };
  for(const [p,d] of [...S.store]){
    const out=walk(d,null,p);
    if(addIds&&/^(invites|transfers|shfix|links|pdebts|accounts\/[^/]+\/activity)\//.test(p))out.id=(out.id||p.split('/').pop())+P(p.split('/')[0]+'.id-doc');
    if(inviteStatus&&p.startsWith('invites/')&&out.from==='uB')out.status=P('invites.status');
    S.store.set(p,out);
  }
  S.store.set('invites/zz_marion@test.fr',{acc:'zz'+P('invites.acc'),accName:'Piège'+P('invites.accName'),from:'uZ',fromEmail:'zoe@test.fr'+P('invites.fromEmail'),to:'marion@test.fr',status:'pending',at:1});
  S.store.set('invites/q_x@test.fr',{acc:'q',accName:'q',from:'uB',fromEmail:'marion@test.fr',to:'x@test.fr'+P('invites.to'),status:inviteStatus?P('invites.status'):'pending',at:2});
}

// ---------- Visite de tous les écrans et boutons ----------
const SKIP=/^(logout|acc-del|acc-leave|account-del|del-account|reset|wipe|push-on|push-test|theme|mode|verify-send|verify-check|import|export|csv|stm-dl|install|update|reload)/;
async function visit(S,ids){
  const w=S.client('victime'); await wait(20); w.__login({uid:'uB',email:'marion@test.fr',emailVerified:true}); await wait(900);
  const found=new Map();
  const scan=where=>{ w.document.querySelectorAll('[data-pwn]').forEach(el=>{const key=el.getAttribute('data-pwn'); if(!found.has(key))found.set(key,where+' · …'+(el.parentElement?.outerHTML||'').slice(0,170).replace(/\s+/g,' '));}); };
  const closeAll=()=>{try{w.eval("$('dlg').open&&$('dlg').close();closePanel(true)")}catch(e){} const d=w.document.getElementById('dlg'); if(d)d.innerHTML='';};
  const safe=(js,where)=>{try{w.eval(js)}catch(e){} scan(where);};
  const clickAll=async(root,where,depth)=>{
    const sel=[...w.document.querySelectorAll(root+' [data-a]')], seen=new Set(), list=[];
    sel.forEach(el=>{const sig=el.getAttribute('data-a')+'|'+(el.dataset.v||'');const a=el.getAttribute('data-a');if(!seen.has(sig)&&!SKIP.test(a)){seen.add(sig);list.push([a,el.dataset.v||'']);}});
    for(const [a,v] of list){
      const el=[...w.document.querySelectorAll(root+' [data-a]')].find(e=>e.getAttribute('data-a')===a&&(e.dataset.v||'')===v); if(!el)continue;
      try{el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}))}catch(e){}
      await wait(8); scan(where+' > '+a);
      if(depth>0){ if(w.document.getElementById('dlg')?.open) await clickAll('#dlg',where+' > '+a,0); if(w.document.querySelector('#panel [data-a],#panel [data-p]')) scan(where+' > '+a+' (fiche)'); }
      closeAll();
    }
  };
  const accounts=w.eval('accIds.slice()');
  for(const acc of accounts){
    safe(`openAccount(${JSON.stringify(acc)})`,'ouverture'); await wait(500);
    for(const view of ['accueil','mouvements','budgets','epargne','historique','parametres','messages','releves','comptes','tous','voyages']){
      safe(`go('${view}')`,view); await wait(60); scan(view);
      await clickAll('body',view,1); safe(`go('${view}')`,view);
    }
    for(const pt of ['compte','fixes','alertes','profil','app','donnees','connexions']){ safe(`UI.pt='${pt}';go('parametres')`,'parametres/'+pt); await wait(40); scan('parametres/'+pt); }
    for(const x of w.eval("[...month().expenses.map(e=>['expenses',e.id]),...month().incomes.map(e=>['incomes',e.id])]")){ safe(`openPanel(${JSON.stringify(x[0])},${JSON.stringify(x[1])})`,'fiche '+x[0]); await wait(10); closeAll(); }
    for(const id of w.eval('allDebts().map(e=>e.d.id)')){ safe(`debtView(${JSON.stringify(id)})`,'fiche avance'); await wait(15); await clickAll('#dlg','fiche avance',1); closeAll();
      safe(`(()=>{const e=findDebt(${JSON.stringify(id)});if(!e)return;if(e.home.shared)sharedEditDialog(e)})()`,'modifier avance partagée'); closeAll();
      for(const f of ['remindDialog','payDialog','autoDialog','debtEditDialog','debtDialog']){ safe(`typeof ${f}==='function'&&${f}(findDebt(${JSON.stringify(id)}))`,f); closeAll(); } }
    for(const [list,fn] of [['PDEBTS.filter(invPending)','inviteDialog'],['SHFIX','shfixAnswerDialog']]) for(const id of w.eval(list+'.map(x=>x.id)')){ safe(`${fn}(${JSON.stringify(id)})`,fn); await wait(15); closeAll(); }
    for(const [d,p] of w.eval("PDEBTS.flatMap(d=>(d.payments||[]).map(p=>[d.id,p.id]))")){ safe(`payConfirmDialog(${JSON.stringify(d)},${JSON.stringify(p)})`,'confirmation paiement'); closeAll(); }
    safe("(()=>{const t=S.templates.expenses[0];t&&shfixDialog(t.tmplId)})()",'partage charge fixe'); closeAll();
    for(const f of ['loanDialog','goalDialog','sharedExpenseDialog','splitDialog']) { safe(`typeof ${f}==='function'&&${f}()`,f); closeAll(); safe(`typeof ${f}==='function'&&${f}((S.loans||[])[0]||(U.goals||[])[0])`,f); closeAll(); }
    safe("(()=>{const g=(U.goals||[])[0];g&&typeof goalAdd==='function'&&goalAdd(g.id)})()",'ajout objectif'); closeAll();
    safe("UI.trip=null;go('voyages')",'liste voyages'); await wait(40); scan('liste voyages');
    for(const id of w.eval('(S.trips||[]).map(t=>t.id)')){ safe(`UI.trip=${JSON.stringify(id)};go('voyages')`,'voyage'); await wait(60); await clickAll('#v-voyages','voyage',1);
      for(const f2 of ['tripDialog','tripExtDialog','tripLinkDialog']){ safe(`${f2}(${JSON.stringify(id)})`,f2); await wait(15); closeAll(); } }
    for(let i=0;i<w.eval('S.categories.length');i+=3){ safe(`categoryDialog(${i})`,'catégorie'); closeAll(); }
    safe("UI.q='o';UI.qAll=true;go('mouvements')",'recherche globale'); await wait(40); scan('recherche globale'); safe("UI.q='';UI.qAll=false",'recherche');
    safe("go('releves')",'releves'); await wait(300); scan('releves');
  }
  w.close(); S.listeners.clear();
  return found;
}

(async()=>{
  let total=0;
  for(const [title,keys,opt] of [['textes (noms, libellés, banques…)',FREE,{}],['champs techniques (identifiants, couleurs, dates…)',TECH,{addIds:true,inviteStatus:true}]]){
    const S=world(); const ids=await build(S); poison(S,keys,opt);
    const found=await visit(S,ids); total+=found.size;
    ok('Aucun code injecté par les '+title+(found.size?' — '+found.size+' faille(s)':''),!found.size);
    [...found].forEach(([key,where])=>console.log('     ⤷ '+key+' @ '+where));
  }
  const html=fs.readFileSync(process.argv[2],'utf8');
  ok('La page déclare une politique de sécurité du contenu (CSP)',/http-equiv="Content-Security-Policy"/.test(html));
  const csp=(html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)||[])[1]||'';
  const scriptSrc=(csp.match(/script-src ([^;]+)/)||[])[1]||'';
  ok('La CSP interdit le code injecté (ni unsafe-inline ni unsafe-eval pour les scripts)',scriptSrc&&!/unsafe-(inline|eval)/.test(scriptSrc));
  const crypto=require('crypto');
  const inline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+crypto.createHash('sha256').update(m[1].replace(/\r\n/g,'\n'),'utf8').digest('base64')+"'");
  ok('Les empreintes de nos scripts correspondent à la CSP',inline.length>0&&inline.every(h=>scriptSrc.includes(h)));
  ok('Aucun gestionnaire écrit dans le HTML (onclick=, onerror=…)',!/<[a-z][^<>]*\son(click|load|error|input|change|submit)=/i.test(html));
  const ext=[...html.matchAll(/<script src="(https:[^"]+)"([^>]*)>/g)];
  ok('Chaque bibliothèque externe est verrouillée par son empreinte',ext.length>=4&&ext.every(m=>/integrity="sha384-[^"]+"/.test(m[2])&&/crossorigin="anonymous"/.test(m[2])));
  process.exit(0);
})().catch(e=>{console.log('CRASH',e.stack||e);process.exit(1);});
