// Devises : toutes les monnaies publiées par la BCE (dont le leu roumain), au taux du jour.
const {JSDOM}=require('jsdom');const fs=require('fs');const install=require('./fsmock.js');
const src=fs.readFileSync(process.argv[2],'utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link [^>]*>/g,'');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(n,c)=>console.log((c?'✅':'❌')+' '+n);
// réponse réelle du service (taux BCE), figée pour le test
const BCE={amount:1,base:'EUR',date:'2026-11-30',rates:{AUD:1.6479,BRL:6.0563,CAD:1.5554,CHF:0.9153,CNY:7.2472,CZK:24.409,DKK:7.4736,GBP:0.8349,HKD:8.5326,HUF:369.65,IDR:20038.75,ILS:3.6069,INR:100.5595,ISK:137.2,JPY:173.91,KRW:1449.87,MXN:21.4597,MYR:4.4938,NOK:10.7135,NZD:2.007,PHP:69.451,PLN:4.474,RON:5.3445,SEK:11.232,SGD:1.4071,THB:36.925,TRY:55.3554,USD:1.0894,ZAR:19.0111}};
const net={calls:0,offline:false,payload:BCE};
function client(){
  const shared={store:new Map(),listeners:new Set(),seq:0};shared.notify=()=>setTimeout(()=>shared.listeners.forEach(L=>{try{L.fire()}catch(e){}}),3);
  const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://x.test/'+Math.random(),pretendToBeVisual:true,beforeParse(w){
    install(w,shared);w.Chart=class{destroy(){}};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
    w.scrollTo=()=>{};w.Element.prototype.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.confirm=()=>true;
    w.fetch=()=>{net.calls++;return net.offline?Promise.reject(new Error('hors ligne')):Promise.resolve({ok:true,json:()=>Promise.resolve(JSON.parse(JSON.stringify(net.payload)))});};
  }});
  return dom.window;
}
(async()=>{
  const w=client(); await wait(20); w.__login({uid:'uA',email:'robin@test.fr',emailVerified:true}); await wait(500);
  const q=s=>w.document.querySelector(s);
  const opts=()=>[...w.document.querySelectorAll('#panel [data-pcur] option')];
  const pick=async c=>{const s=q('#panel [data-pcur]');s.value=c;s.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(150);};
  const line=()=>(q('#pn-fx')?.textContent||'').replace(/\s+/g,' ');
  w.eval("openPanel('expenses')"); await wait(80); await w.eval('fxLoad()'); w.eval('paintPanel()');
  const codes=opts().map(o=>o.value);
  ok('Les 29 monnaies de la BCE + l\'euro sont proposées ('+codes.length+')',codes.length===30&&['EUR',...Object.keys(BCE.rates)].every(c=>codes.includes(c)));
  ok('Chaque monnaie porte son nom en français',/leu roumain/i.test(opts().find(o=>o.value==='RON')?.textContent||'')&&/zloty/i.test(opts().find(o=>o.value==='PLN')?.textContent||''));
  await pick('RON'); w.eval("P.d.amount='100';P.d.name='Resto Bucarest'"); w.eval('fxPaint()');
  ok('100 lei ≈ 18,71 € avec la date du taux BCE — « '+line()+' »',/18,71\s?€/.test(line())&&/BCE, 30\/11/.test(line()));
  q('#panel [data-p=save]').dispatchEvent(new w.MouseEvent('click',{bubbles:true})); await wait(1200);
  const x=JSON.parse(w.eval("JSON.stringify(month().expenses.find(e=>e.name==='Resto Bucarest')||null)"));
  ok('La dépense est comptée en euros et garde le montant en lei + le taux',!!x&&x.amount===18.71&&x.fx.cur==='RON'&&x.fx.amt===100&&x.fx.rate===0.187108&&x.fx.date==='2026-11-30');
  w.eval("openPanel('expenses')"); await wait(80);
  const first=q('#panel [data-pcur] optgroup');
  ok('« Mes monnaies » en tête de liste : l\'euro et le leu déjà utilisé',!!first&&/Mes monnaies/.test(first.label)&&['EUR','RON'].every(c=>[...first.querySelectorAll('option')].some(o=>o.value===c)));
  ok('Aucune monnaie en double',new Set(opts().map(o=>o.value)).size===opts().length);
  await pick('HUF'); w.eval("P.d.amount='10000';fxPaint()");
  ok('Petite unité : taux lisible « 1 € = 369,65 HUF » — « '+line()+' »',/1 € = 369,65 HUF/.test(line())&&/27,05\s?€/.test(line()));
  await pick('IDR'); w.eval("P.d.amount='100000';fxPaint()");
  ok('Roupie indonésienne : jamais « 0 € » ni « 0,0000 » — « '+line()+' »',/4,99\s?€/.test(line())&&/1 € = 20\s?038,75 IDR/.test(line()));
  w.eval('closePanel()');

  // Fraîcheur du taux
  net.calls=0; w.eval('FX.at=Date.now()-30*60e3'); await w.eval('fxLoad()'); const recent=net.calls;
  w.eval('FX.at=Date.now()-2*3600e3'); await w.eval('fxLoad()');
  ok('Taux revérifié après 1 heure (pas avant)',recent===0&&net.calls===1);
  net.offline=true; w.eval('FX.at=0'); await w.eval('fxLoad()');
  ok('Sans réseau : le dernier taux connu reste utilisable',w.eval("fxRate('RON')")===5.3445);

  // Ancienne monnaie qui n'est plus publiée : la dépense existante reste modifiable
  w.eval("mutate(()=>{month().expenses.push({id:'vieux',name:'Ancien achat',amount:10,date:'1',status:'Payé',cat:'Autre',isFixed:false,isDivided:false,fx:{cur:'HRK',amt:75,rate:7.5,date:'2022-12-30'}})},false)"); await wait(200);
  w.eval("openPanel('expenses','vieux')"); await wait(100);
  ok('Monnaie disparue : toujours affichée sur son ancienne dépense',q('#panel [data-pcur]')?.value==='HRK');
  w.eval('closePanel()');

  // Hors ligne dès le départ : la liste complète reste proposée
  w.localStorage.clear(); w.eval('FX=null'); w.eval("openPanel('expenses')"); await wait(150);
  ok('Hors ligne sans taux : le leu roumain est quand même dans la liste',opts().some(o=>o.value==='RON')&&opts().length>=30);
  w.eval('closePanel()');

  // Réponse piégée du service de taux
  net.offline=false; net.payload={date:'2026-11-30',rates:{RON:5.3,'<img src=x data-pwn=1>':2,USD:1.08}};
  w.eval('FX=null'); w.eval("openPanel('expenses')"); await wait(80); await w.eval('fxLoad(true)'); w.eval('paintPanel()');
  ok('Un code de monnaie invalide venant du service est ignoré',!q('[data-pwn]')&&opts().every(o=>/^[A-Z]{3}$/.test(o.value)));
  process.exit(0);
})().catch(e=>{console.log('CRASH',e.stack||e);process.exit(1);});
