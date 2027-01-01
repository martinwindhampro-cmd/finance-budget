// v78 : textes, signes, contrastes, règle du mot de passe
const { wait, ok, world, $q, click, type, change, J, text, login, end, run } = require('./lib.js'); const fs = require('fs');
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
run(async () => {
  const S = world(process.argv[2]), w = await login(S); await wait(500); const E = s => w.eval(s), html = fs.readFileSync(process.argv[2], 'utf8');

  console.log('— 1. Mot de passe'); ok('Le champ annonce 8 caractères', /8 caractères min/.test($q(w, '#pwd-new').placeholder));

  console.log('— 2. Pointage : le signe du mouvement');
  const cards = J(w, `(()=>{const R={approx:[],near:[],bOnly:[],unpaid:[],half:[],start:[],pairs:[],net:[],prevm:[],prevc:[],k:nowK(),
    aOnly:[{t:'expenses',paid:1,label:'EDF',amt:-6490,x:{id:'a',amount:64.9}},{t:'incomes',paid:1,label:'Prime',amt:5000,x:{id:'b',amount:50}}],pend:[]};
    return bkItems(R,{after:[]},null).map(i=>[i.imp,i.op])})()`);
  ok('L’effet sur l’écart ne change pas', JSON.stringify(cards) === '[[6490,1],[-5000,1]]', JSON.stringify(cards));
  const d = new Date(), p2 = n => String(n).padStart(2, '0'), D = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-01`;
  E(`mutate(()=>{const m=month(nowK());m.bankBalance=1000;m.incomes=[];m.budgets=[];m.expenses=[{id:'e1',name:'Électricité',amount:64.9,date:'1',status:'Payé',cat:'Énergie',isFixed:false,isDivided:false}]},false)`);
  const csv = 'Date;Libellé;Montant\n' + `01/${p2(d.getMonth() + 1)}/${d.getFullYear()};CB BOULANGERIE;-3,20\n`;
  const r = E('bkParse')(csv, 'x.csv'); w.__L = r.lines; E(`BK={acc:active,k:nowK(),months:[nowK()],lines:__L,bal:null,name:'x.csv',n:1,ig:new Set()};`);
  let shown = ''; try { E('bkView()'); shown = text(w, '#dlg'); } catch (e) { shown = 'ERR ' + e.message; }
  const card = [...w.document.querySelectorAll('#dlg .bki')].find(x => /Électricité/.test(x.textContent));
  ok('Une dépense absente du relevé s’affiche en « − »', card && /^−64,90/.test(card.querySelector('.bkimp').textContent), card ? card.querySelector('.bkimp')?.textContent : shown.slice(0, 200)); E("$('dlg').close()");

  console.log('— 3. Textes');
  const ci = E("S.categories.indexOf('Loisirs')"); E(`categoryDialog(${ci})`); const O = [...$q(w, '#f_ic').options].map(o => o.textContent);
  ok('Icônes en français', O.includes('Maison') && O.includes('Éclair') && O.includes('Bouclier') && !O.some(x => /^[a-z]/.test(x)) && new Set(O).size === O.length, O.join());
  await change(w, '#f_ic', 'Cadeau'); $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(100);
  ok('Le choix garde le bon dessin', E("catInfo('Loisirs').ic") === 'gift');
  E("mutate(()=>{S.catStyle={Loisirs:{ic:'sprout'}}},false)"); E(`categoryDialog(${ci})`); ok('Icône hors liste : « Actuelle »', $q(w, '#f_ic').value === 'Actuelle');
  $q(w, '#dlg form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(100); ok('… et elle ne change pas', E("catInfo('Loisirs').ic") === 'sprout');
  ok('Durée au singulier', E("svUnit('years',1,' ans')") === ' an' && E("svUnit('years',2,' ans')") === ' ans' && E("svUnit('rate',1,' %')") === ' %');
  E("userMut(()=>{U.savAcc=[{id:'c1',name:'Bitcoin',type:'Crypto',hist:{[nowK()]:500}},{id:'l1',name:'Livret',type:'Autre',hist:{[nowK()]:500}}]})"); await wait(60);
  ok('Crypto : pas de taux demandé', /Valeur variable/.test(E('savCard(U.savAcc[0])')) && !/Taux/.test(E('savCard(U.savAcc[0])'))); ok('Livret sans taux : toujours demandé', /Taux à renseigner/.test(E('savCard(U.savAcc[1])')));
  E("setMode('simple')"); ok('Mode simple : « Paramètres » aussi', !/Réglages/.test(text(w, '#navlist')) && /Paramètres/.test(text(w, '#navlist'))); E("setMode('full')");

  console.log('— 4. Supprimer une charge fixe : elle est nommée');
  E("mutate(()=>{S.templates.expenses=[{tmplId:'t1',name:'Box internet',amount:29.99,date:'5',cat:'Abonnement'}];S.templates.incomes=[{tmplId:'i1',name:'Salaire',amount:2000,date:'1'}]},false);go('fixes')"); await wait(80);
  let q = ''; w.confirm = m => { q = m; return false; }; await click(w, '[data-id="t1"] [data-a=tdel]'); ok('Nom et montant dans la question', /la charge fixe « Box internet » \(29,99/.test(q), q);
  await click(w, '[data-id="i1"] [data-a=tdel]'); ok('Recette fixe aussi', /la recette fixe « Salaire »/.test(q), q); ok('Refuser ne supprime rien', E('S.templates.expenses.length+S.templates.incomes.length') === 2);

  console.log('— 5. Date des fichiers exportés');
  ok('Jour local, jamais celui de Londres', !/download\([^;]*toISOString/.test(html) && /budget_perso_' \+ todayISO\(\)/.test(html));

  console.log('— 6. Contrastes (4,5 au moins)');
  const V = s => Object.fromEntries([...s.matchAll(/--([a-z0-9-]+):(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]));
  const light = V(html.slice(html.indexOf(':root{'), html.indexOf('@media (prefers-color-scheme: dark)'))), i = html.indexOf(':root[data-theme="dark"]{'), dark = V(html.slice(i, html.indexOf('}', i)));
  const auto = V(html.slice(html.indexOf('@media (prefers-color-scheme: dark)'), i)); ok('Sombre automatique = sombre choisi', JSON.stringify(auto) === JSON.stringify(dark));
  for (const [n, t] of [['clair', light], ['sombre', dark]]) { for (const f of ['mute', 'acc-t']) for (const b of ['bg', 'card', 'soft']) ok(`${n} : ${f} sur ${b}`, ratio(t[f], t[b]) >= 4.5, ratio(t[f], t[b]).toFixed(2)); ok(n + ' : blanc sur bouton', ratio('#FFFFFF', t.acc) >= 4.5, ratio('#FFFFFF', t.acc).toFixed(2)); }
  ok('Rouge des boutons : lisible en clair et en sombre', ratio('#FFFFFF', light['bad-b']) >= 4.5 && !dark['bad-b'] && /\.btn\.p\.bad\{background:var\(--bad-b\)/.test(html));
  end();
});
