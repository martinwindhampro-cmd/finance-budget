// Non-destruction : le filtre de sécurité et le nettoyage à la déconnexion ne doivent RIEN faire perdre.
const {JSDOM}=require('jsdom');const fs=require('fs');const install=require('./fsmock.js');
const src=fs.readFileSync(process.argv[2],'utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link [^>]*>/g,'');
const shared={store:new Map(),listeners:new Set(),seq:0};shared.notify=()=>{};
const ok=(n,c)=>console.log((c?'✅':'❌')+' '+n);
const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://x.test/a',pretendToBeVisual:true,beforeParse(w){install(w,shared);w.Chart=class{destroy(){}};w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});}});
const w=dom.window;
(async()=>{
  // Données légitimes, y compris dans des formats anciens ou inhabituels
  const legit={
    categories:['Alimentation','L\'été','Resto "chez Jo"','Moins de <10 €','constructor'],
    cmDef:{'Resto "chez Jo"':{mode:'half'},'Moins de <10 €':{mode:'new',who:'txt',name:'Zoé "Z"'},constructor:{mode:'half'}},
    months:{'2026-12':{expenses:[
      {id:'id_a1',name:'Pizza "4 fromages" <offerte> & co',amount:12.5,date:'3',status:'Payé',cat:'Resto "chez Jo"',site:'leclerc.fr',img:'data:image/png;base64,iVBORw0KGgo+/AAA='},
      {id:'id_a2',name:'Ancien logo par adresse',amount:5,date:'',img:'https://exemple.fr/logo.png?x=1&y=2',color:'red'},
      {id:'id_a3',name:'Logo vectoriel',amount:1,img:'data:image/svg+xml;base64,PHN2Zz4=',color:'rgb(10, 20, 30)'}],
      rec:{at:1,gap:0,todo:0,done:true,val:['2026-12-02|-5000|cbleclerc'],ign:[],bank:{k:'2026-12',amt:100}}}},
    debts:[{id:'id_d',name:'Prêt à l\'ami "Paul"',emo:'🧾',payments:[{id:'p',amount:5,date:'2026-12-01',label:'espèces <cash>',from:'acc1',to:{acc:'acc2',accName:'Compte "A"'}}],borrower:{kind:'text',who:'Paul "le grand"'}}],
    alerts:{thr:100,pct:80,custom:[{id:'x',t:'rem',day:1,text:'Payer <loyer> "vite"'}]},
    sav:{type:'Livret A',rate:1.7,calc:'q',pay:'year',tax:'net',cap:22950},
    lines:[{d:'2026-12-02',a:-5000,l:'CB "LECLERC" <12/01>'}],
    memberEmails:{uA:'prenom.nom+banque@exemple.fr'},colors:['#4338CA'],color:'#0F766E',vide:'',nul:null,zero:0,faux:false
  };
  const out=JSON.parse(w.eval(`JSON.stringify(safeData(${JSON.stringify(legit)}))`));
  const diff=[];
  const cmp=(a,b,p)=>{if(a&&typeof a==='object'){const keys=new Set([...Object.keys(a),...Object.keys(b||{})]);keys.forEach(k=>cmp(Object.prototype.hasOwnProperty.call(a,k)?a[k]:undefined,b&&Object.prototype.hasOwnProperty.call(b,k)?b[k]:undefined,p+'.'+k));}else if(a!==b)diff.push(p+' : '+JSON.stringify(a)+' → '+JSON.stringify(b));};
  cmp(legit,out,'données');
  ok('Le filtre ne modifie ni ne supprime aucune donnée légitime'+(diff.length?' — '+diff.length+' écart(s)':''),!diff.length);
  diff.slice(0,8).forEach(d=>console.log('     ⤷ '+d));
  // … tout en neutralisant les attaques
  const bad=JSON.parse(w.eval(`JSON.stringify(safeData({id:'a" onx="1',color:'red"><img src=x>',img:'x" onerror="alert(1)','<b>':{date:'<i>'}}))`));
  ok('Les valeurs piégées restent neutralisées',!/[<>"\`]/.test(Object.keys(bad).join('')+JSON.stringify(Object.values(bad).map(v=>typeof v==='string'?v:Object.values(v).join(''))).slice(1,-1).replace(/","/g,'').replace(/^"|"$/g,'')));
  // Déconnexion : on n'efface que des repères reconstruits automatiquement
  const keep={budget_app_state:'{"ancienne":"sauvegarde locale"}',theme:'dark',mode:'simple',bt:'1',fx:'{}'};
  Object.entries(keep).forEach(([k,v])=>w.localStorage.setItem(k,v));
  w.localStorage.setItem('acc_uA','compte');
  await w.eval('wipeDevice()');
  ok('Déconnexion : l\'ancien stockage local et les réglages sont conservés',Object.entries(keep).every(([k,v])=>w.localStorage.getItem(k)===v));
  ok('Déconnexion : le repère du compte affiché est bien retiré',w.localStorage.getItem('acc_uA')===null);
  process.exit(0);
})().catch(e=>{console.log('CRASH',e.stack||e);process.exit(1);});
