
/* ============================== COMPRENDRE : COMPARAISONS ET BILAN ============================== */
// Dépenses par catégorie, éventuellement limitées aux jours déjà passés (comparaison « à la même date »)
const catsUntil = (m, d) => catTotals(d ? Object.assign({}, m, { expenses: m.expenses.filter(e => !e.date || +e.date <= d) }) : m);
function compareMonth(k) {
  const p = shiftK(k, -1), A = S.months[k], B = S.months[p]; if (!A || !B || isDraft(B)) return [];
  const d = k === nowK() ? today() : 0, now = catsUntil(A, d), old = catsUntil(B, d);
  return [...new Set([...Object.keys(now), ...Object.keys(old)])].map(cat => ({ cat, now: now[cat] || 0, before: old[cat] || 0, diff: Math.round(((now[cat] || 0) - (old[cat] || 0)) * 100) / 100 }))
    .filter(x => Math.abs(x.diff) >= 10).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}
function compareHTML() {
  if (isSavAcc()) return '';
  const k = ck(), L = compareMonth(k).slice(0, 4); if (!L.length) return '';
  const vs = mlab(shiftK(k, -1)).split(' ')[0].toLowerCase();
  return `<section class="card" id="changements" style="display:flex;flex-direction:column;gap:6px"><h2>Ce qui a changé par rapport à ${vs}</h2>
    ${k === nowK() ? '<small class="note">À la même date du mois' + (today() < 7 ? ' : en tout début de mois, la comparaison est encore peu parlante.' : '.') + '</small>' : ''}
    ${L.map(x => `<div class="row" style="padding:4px"><span class="gemo" style="color:${x.diff > 0 ? 'var(--bad)' : 'var(--ok)'}">${x.diff > 0 ? '▲' : '▼'}</span><span class="rt"><span class="rn" style="white-space:normal">${esc(x.cat)} : <b class="num" style="color:${x.diff > 0 ? 'var(--bad)' : 'var(--ok)'}">${x.diff > 0 ? '+' : '−'}${eur(Math.abs(x.diff))}</b></span><span class="rs">${eur(x.now)} contre ${eur(x.before)}</span></span></div>`).join('')}</section>`;
}
function yearReview(y) {
  const keys = Object.keys(S.months).filter(k => k.startsWith(y + '-') && k <= nowK() && !isDraft(S.months[k])).sort(); if (!keys.length) return null;
  const cats = {}, names = new Map(); let out = 0, inc = 0, biggest = null, worst = null;
  keys.forEach(k => {
    const m = S.months[k], t = catTotals(m), mo = Object.values(t).reduce((a, b) => a + b, 0);
    Object.entries(t).forEach(([c, v]) => cats[c] = (cats[c] || 0) + v);
    out += mo; inc += sum(m.incomes.filter(i => i.status === 'Reçu' && !incPlain(i)));
    if (!worst || mo > worst.v) worst = { k, v: mo };
    m.expenses.filter(e => !e.isFixed && !xferPlain(e) && !e.nc && eff(e) > 0).forEach(e => {
      if (!biggest || eff(e) > biggest.amount) biggest = { name: e.name || e.cat, amount: eff(e), k };
      const key = norm(e.name || e.cat), x = names.get(key) || { name: e.name || e.cat, n: 0, v: 0 }; x.n++; x.v += eff(e); names.set(key, x);
    });
  });
  const all = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  return { y, months: keys.length, out, inc, saved: inc - out, cats: all.slice(0, 3), rest: all.slice(3), biggest, worst, top: [...names.values()].sort((a, b) => b.n - a.n || b.v - a.v)[0] || null };
}
function yearHTML() {
  if (isSavAcc()) return '';
  const r = yearReview(UI.hy); if (!r || !r.out) return '';
  return `<section class="card" id="bilan" style="display:flex;flex-direction:column;gap:6px"><h2>🗓️ Bilan ${r.y}${r.y === new Date().getFullYear() ? ' (jusqu\'ici)' : ''}</h2>
    <p style="margin:0"><b class="num">${eur0(r.out)}</b> dépensés sur ${r.months} mois, soit ${eur0(r.out / r.months)} par mois${r.inc ? ' · ' + (r.saved >= 0 ? eur0(r.saved) + ' non dépensés' : eur0(-r.saved) + ' de plus que les recettes') : ''}.</p>
    <p style="margin:0">Trois premiers postes : ${r.cats.map(([c, v]) => '<b>' + esc(c) + '</b> ' + eur0(v)).join(', ')}.</p>
    ${r.biggest ? `<p style="margin:0">Plus grosse dépense : <b>${esc(r.biggest.name)}</b>, ${eur(r.biggest.amount)} (${mlab(r.biggest.k).toLowerCase()}).</p>` : ''}
    ${r.top && r.top.n > 1 ? `<p style="margin:0">Le plus fréquent : <b>${esc(r.top.name)}</b>, ${r.top.n} fois pour ${eur0(r.top.v)}.</p>` : ''}
    <p style="margin:0">Mois le plus lourd : ${mlab(r.worst.k).toLowerCase()} (${eur0(r.worst.v)}).</p></section>`;
}

/* ============================== CHARGES RÉCURRENTES ET HAUSSES ============================== */
function subscriptions() {
  return S.templates.expenses.filter(t => !t.xfer && num(t.amount) > 0).map(t => {
    // montants successifs réellement passés dans les mois
    const hist = Object.keys(S.months).filter(k => k <= nowK() && !isDraft(S.months[k])).sort().map(k => { const e = S.months[k].expenses.find(x => x.tmplId === t.tmplId); return e && !e.fx ? { k, v: num(e.amount) } : null; }).filter(Boolean);
    let change = null;
    for (let i = hist.length - 1; i > 0; i--) if (hist[i].v !== hist[i - 1].v) { change = { from: hist[i - 1].v, to: hist[i].v, k: hist[i].k }; break; }
    return { id: t.tmplId, name: t.name, cat: t.cat, amount: num(t.amount), every: t.every || 1, yearly: Math.round(num(t.amount) * 12 / (t.every || 1) * 100) / 100, change, tpl: t };
  }).sort((a, b) => b.yearly - a.yearly);
}
function subsHTML() {
  if (isSavAcc()) return '';
  const L = subscriptions(); if (!L.length) return '';
  const month_ = x => Math.round(x.amount / x.every * 100) / 100, total = sum(L, month_), up = L.filter(x => x.change && x.change.to > x.change.from);
  const nm = nonMonthlyHTML(), aside = nm ? sum(nonMonthly(), provision) : 0, rows = nm ? L.filter(x => x.every === 1) : L;      // les non mensuelles ont leur partie à elles : pas de doublon
  const hausses = nm ? up.filter(x => x.every > 1) : [];
  return `<details class="card" id="recurrentes"${UI.subsOpen || up.length ? ' open' : ''}><summary class="sumrow"><span><b>Charges récurrentes</b>${up.length ? ' <span class="uptag">' + up.length + ' hausse' + (up.length > 1 ? 's' : '') + '</span>' : ''}</span><span style="display:flex;flex-direction:column;align-items:flex-end"><b class="num">≈ ${eur(total)}<small class="note">/mois</small></b>${aside ? `<small class="note">dont ${eur(aside)} à mettre de côté</small>` : ''}</span></summary>
    ${nm}${hausses.map(x => `<small class="note" style="color:var(--bad)">${esc(x.name)} : ${eur(x.change.from)} → ${eur(x.change.to)} depuis ${mlab(x.change.k).toLowerCase()}</small>`).join('')}${nm && rows.length ? '<span class="lbl">Chaque mois</span>' : ''}
    ${rows.map(x => `<div class="row" style="padding:6px 4px">${ico(x.tpl, 'expenses', 'sm')}<span class="rt"><span class="rn">${esc(x.name)}</span><span class="rs" style="white-space:normal">${x.every > 1 ? freqLabel(x.every).toLowerCase() + ' · soit ' + eur(month_(x)) + '/mois' : 'chaque mois'}${x.change ? ` · <b style="color:${x.change.to > x.change.from ? 'var(--bad)' : 'var(--ok)'}">${eur(x.change.from)} → ${eur(x.change.to)}</b> depuis ${mlab(x.change.k).toLowerCase()}` : ''}</span></span><b class="num">${eur(x.amount)}<small class="note">${x.every > 1 ? '/' + (x.every === 12 ? 'an' : x.every + ' mois') : '/mois'}</small></b></div>`).join('')}
    <small class="note">Le total ramène au mois les charges qui ne tombent pas chaque mois.</small></details>`;
}

/* ============================== PRÉVISION SUR 3 MOIS ============================== */
// Solde prévu = fin du mois en cours + recettes prévues − charges prévues − dépenses courantes habituelles
function forecast(n = 3) {
  const k0 = nowK(), past = Object.keys(S.months).filter(k => k < k0 && !isDraft(S.months[k])).sort().slice(-3);
  const usual = m => sum(m.expenses.filter(e => !e.isFixed && !xferPlain(e) && !e.trip), cash);   // les voyages ne sont pas des dépenses habituelles
  const avg = past.length ? Math.round(sum(past, k => usual(S.months[k])) / past.length * 100) / 100 : 0;
  let bal = calc(month(k0), k0).est; const rows = [];
  for (let i = 1; i <= n; i++) {
    const k = shiftK(k0, i), m = monthPreview(k), inc = sum(m.incomes), fix = sum(m.expenses.filter(e => e.isFixed), cash), vr = Math.max(avg, usual(m)), saving = num(m.savingGoal);
    bal = Math.round((bal + inc - fix - vr - saving) * 100) / 100; rows.push({ k, inc, fix, vr, saving, bal });
  }
  return { avg, n: past.length, rows };
}
function forecastHTML() {
  if (isSavAcc()) return '';
  const f = forecast(3); if (!f.n) return '';
  const min = Math.min(0, ...f.rows.map(r => r.bal)), max = Math.max(1, ...f.rows.map(r => r.bal));
  return `<section class="card" id="prevision" style="display:flex;flex-direction:column;gap:8px"><h2>Prévision sur 3 mois ${tip('prévision', 'Prévision sur 3 mois', 'Une estimation : solde de fin de ce mois, plus les recettes prévues, moins les charges prévues (annuelles comprises), moins tes dépenses courantes moyennes des ' + f.n + ' derniers mois (' + eur(f.avg) + '), hors voyages.')}</h2>
    ${f.rows.map(r => `<div class="fc"><span>${mshort(r.k)}</span><span class="bar"><i style="width:${Math.max(3, (r.bal - min) / (max - min) * 100)}%;--c:${r.bal < 0 ? 'var(--bad)' : 'var(--ok)'}"></i></span><b class="num${r.bal < 0 ? ' neg' : ''}">≈ ${eur0(r.bal)}</b></div>`).join('')}
    <small class="note">Estimation, pas une certitude : charges prévues + dépenses courantes habituelles (${eur0(f.avg)} par mois).</small></section>`;
}

/* ============================== CATÉGORIES : RENOMMER, COULEUR, ICÔNE ============================== */
const CAT_COLORS = [['Indigo', '#6366F1'], ['Bleu', '#0EA5E9'], ['Vert', '#10B981'], ['Sapin', '#0F766E'], ['Jaune', '#F59E0B'], ['Orange', '#F97316'], ['Rouge', '#EF4444'], ['Rose', '#EC4899'], ['Violet', '#8B5CF6'], ['Gris', '#64748B']];
function renameCategory(from, to) {
  to = String(to || '').trim().slice(0, 40);
  if (!to || to.includes('<') || to.includes('"') || to === 'Virement' || from === 'Virement' || (to !== from && S.categories.some(c => norm(c) === norm(to) && c !== from))) return bad('name', 'Nom vide ou déjà utilisé');
  if (to === from) return true;
  mutate(() => {
    const swap = x => { if (x && x.cat === from) x.cat = to; };
    S.categories = S.categories.map(c => c === from ? to : c);
    Object.keys(S.months).forEach(k => { const m = S.months[k]; if (isDraft(m)) { delete S.months[k]; return; } m.expenses.forEach(e => { swap(e); if (e.name === from && !e.fx) e.name = to; }); m.budgets.forEach(swap); });
    S.templates.expenses.forEach(swap); S.templates.budgets.forEach(swap);
    (S.catRules || []).forEach(swap); (S.alerts?.custom || []).forEach(swap); (S.trips || []).forEach(t => (t.ext || []).forEach(swap));
    ['cmDef', 'catStyle'].forEach(f => { if (S[f] && S[f][from]) { S[f][to] = S[f][from]; delete S[f][from]; } });
    month();
  }, 'Catégorie renommée : ' + to);
  return true;
}
function setCategoryStyle(name, col, ic) {
  mutate(() => { S.catStyle = Object.assign({}, S.catStyle, { [name]: Object.assign({}, col ? { col } : {}, ic ? { ic } : {}) }); }, 'Catégorie personnalisée');
}
// Style choisi (vérifié : ces valeurs viennent de la base et finissent dans la page)
function catCustom(c, base) {
  const s = S && S.catStyle && Object.prototype.hasOwnProperty.call(S.catStyle, c) ? S.catStyle[c] : null; if (!s) return base;
  return { col: /^#[0-9a-f]{6}$/i.test(s.col || '') ? s.col : base.col, ic: s.ic && Object.prototype.hasOwnProperty.call(IP, s.ic) ? s.ic : base.ic };
}
// Noms français des icônes (une icône sans nom ici n'est pas proposée)
const ICO_FR = { home: 'Maison', bolt: 'Éclair', shield: 'Bouclier', phone: 'Téléphone', card: 'Carte bancaire', cart: 'Chariot', bus: 'Bus', health: 'Croix santé', ticket: 'Billet', tag: 'Étiquette', swap: 'Flèches',
  gift: 'Cadeau', users: 'Personnes', wallet: 'Portefeuille', leaf: 'Feuille' };
function categoryDialog(i) {
  const c = S.categories[i]; if (c === undefined) return;
  const cur = catInfo(c), icons = [...new Set(DC.map(d => catInfo(d).ic).concat(['tag', 'gift', 'users', 'wallet', 'leaf']))].filter(n => IP[n] && ICO_FR[n]);
  const colName = (CAT_COLORS.find(x => x[1].toLowerCase() === cur.col.toLowerCase()) || ['Actuelle'])[0];
  formDialog({ title: 'Catégorie · ' + c, fields: [{ id: 'name', label: 'Nom', value: c, hint: 'Tout l\'historique suit le nouveau nom.' },
    { id: 'col', label: 'Couleur', type: 'select', options: (colName === 'Actuelle' ? ['Actuelle'] : []).concat(CAT_COLORS.map(x => x[0])), value: colName },
    { id: 'ic', label: 'Icône', type: 'select', options: (ICO_FR[cur.ic] ? [] : ['Actuelle']).concat(icons.map(n => ICO_FR[n])), value: ICO_FR[cur.ic] || 'Actuelle' }],
    onSave: r => {
      const name = String(r.name).trim(); if (!renameCategory(c, name)) return false;
      const col = (CAT_COLORS.find(x => x[0] === r.col) || [])[1] || cur.col, ic = icons.find(n => ICO_FR[n] === r.ic) || cur.ic;
      if (col !== cur.col || ic !== cur.ic) setCategoryStyle(name, col, ic);
    } });
}

/* ============================== MONTANTS MASQUÉS ==============================
   Pour ouvrir l'appli devant quelqu'un : les montants affichés sont floutés. Le texte et les données ne changent pas. */
const MONEY = /[+\u2212-]?\d[\d\s.,]*\s?(?:€|(?:RON|USD|GBP|CHF|CAD|JPY|PLN|HUF|CZK|SEK|NOK|DKK|TRY)(?![A-Z])|\$US|£)/g;
function maskAmounts(root) {
  if (!root || root.nodeType !== 1 && root.nodeType !== 3) return;
  if (root.nodeType === 1) maskSelects(root);
  const list = [], skip = n => { const p = n.parentElement; return !p || p.closest('.masq,script,style,textarea,option,svg'); };
  if (root.nodeType === 3) list.push(root);
  else { const tw = document.createTreeWalker(root, 4); let n; while ((n = tw.nextNode())) list.push(n); }
  list.forEach(n => {
    if (skip(n)) return; const s = n.nodeValue; MONEY.lastIndex = 0; if (!MONEY.test(s)) return;
    const frag = document.createDocumentFragment(); let last = 0; MONEY.lastIndex = 0; let m;
    while ((m = MONEY.exec(s))) { frag.append(s.slice(last, m.index)); const sp = document.createElement('span'); sp.className = 'masq'; sp.textContent = m[0]; frag.append(sp); last = m.index + m[0].length; }
    frag.append(s.slice(last)); n.parentNode.replaceChild(frag, n);
  });
}
let masker = null;
function setDiscreet(on, remember = true) {
  document.body.classList.toggle('discret', on);
  if (remember) try { localStorage.setItem('discret', on ? '1' : '0'); } catch (e) {}
  const b = document.querySelector('[data-a=discret]'); if (b) { b.setAttribute('aria-pressed', on); b.textContent = on ? '🙈' : '👁️'; }
  if (on && !masker) {
    masker = new MutationObserver(L => L.forEach(m => { if (m.type === 'characterData') maskAmounts(m.target); else m.addedNodes.forEach(maskAmounts); }));
    masker.observe(document.body, { childList: true, subtree: true, characterData: true }); maskAmounts(document.body);
  }
  if (!on && masker) { masker.disconnect(); masker = null; }
}
addEventListener('DOMContentLoaded', () => { let on = false; try { on = localStorage.getItem('discret') === '1'; } catch (e) {} setDiscreet(on, false); });
