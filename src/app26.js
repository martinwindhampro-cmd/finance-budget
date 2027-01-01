/* ============================== CATÉGORIES DE RECETTES ==============================
   • Une recette porte `icat` (texte, absent = « À classer »). Champ à part de `cat` : `cat` reste réservé aux dépenses.
   • Liste du compte : S.incCats (absente tant qu'on n'y touche pas = DIC). Fusion entre appareils dans mergeMeta.
   • Un virement entre mes comptes sans catégorie est un simple transfert : ni recette, ni dépense. Avec une catégorie, il compte.
   • Remboursements d'avance et intérêts sont reconnus à l'affichage, sans réécrire les données.                 */
const DIC = ['Salaire', 'Prime', 'Allocations et aides', 'Cadeau', 'Intérêts et dividendes', 'Remboursement', 'Vente', 'Impôts remboursés', 'Loyer perçu', 'Autre'];
const INC_STYLE = { 'Salaire': ['#10B981', 'wallet'], 'Prime': ['#84CC16', 'up'], 'Allocations et aides': ['#0EA5E9', 'shield'], 'Cadeau': ['#EC4899', 'gift'], 'Intérêts et dividendes': ['#14B8A6', 'trend'],
  'Remboursement': ['#8B5CF6', 'swap'], 'Vente': ['#F97316', 'tag'], 'Impôts remboursés': ['#F59E0B', 'bank'], 'Loyer perçu': ['#6366F1', 'home'], 'Autre': ['#94A3B8', 'up'] };
const INC_TODO = 'À classer';
// Mots reconnus dans le libellé (sans accents ni majuscules), du plus précis au plus général
const INC_WORDS = [
  [/\b(prime d ?activite|caf|apl|allocations?|alloc|rsa|aah|pole emploi|france travail|chomage|bourse crous|crous)\b/, 'Allocations et aides'],
  [/\b(dgfip|impots?|tresor public|finances publiques)\b/, 'Impôts remboursés'],
  [/\b(primes?|bonus|13e mois|treizieme mois|interessement)\b/, 'Prime'],
  [/\b(salaires?|paie|paye|traitement|remuneration)\b/, 'Salaire'],
  [/\b(interets?|dividendes?|coupons?)\b/, 'Intérêts et dividendes'],
  [/\b(remboursements?|rembourse|remb|cpam|ameli|mutuelle)\b/, 'Remboursement'],
  [/\b(ventes?|vinted|leboncoin|ebay)\b/, 'Vente'],
  [/\b(loyers?|locataires?)\b/, 'Loyer perçu'],
  [/\b(cadeaux?|anniversaire|noel|etrennes)\b/, 'Cadeau']
];
const incCats = () => Array.isArray(S.incCats) && S.incCats.length ? S.incCats : DIC;
const incInfo = c => { const s = INC_STYLE[c]; return s ? { col: s[0], ic: s[1] } : c === INC_TODO ? { col: '#64748B', ic: 'info' } : { col: catBase(c).col, ic: 'up' }; };
const incXfer = x => x.xfer?.kind === 'acc';                       // virement entre mes comptes
const incPlain = x => incXfer(x) && !x.icat;                       // … sans catégorie : simple transfert, pas une recette
// Catégorie d'une recette : celle choisie, sinon celle que l'appli connaît d'office ; '' = à classer
function incOf(x) {
  if (x.icat) return String(x.icat);
  if (incXfer(x)) return '';
  const c = x.debt || x.triSrc ? 'Remboursement' : x.int ? 'Intérêts et dividendes' : '';
  return incCats().includes(c) ? c : '';
}
// Catégorie proposée d'après le libellé : ton dernier choix pour ce nom, puis les mots reconnus
function incAuto(name) {
  const q = norm(name).trim(); if (q.length < 2) return '';
  for (const k of Object.keys(S.months).sort().reverse()) { const x = S.months[k].incomes.find(i => i.icat && !incXfer(i) && norm(i.name).trim() === q); if (x) return String(x.icat); }
  const t = S.templates.incomes.find(i => i.icat && norm(i.name).trim() === q); if (t) return String(t.icat);
  const w = q.replace(/[^a-z0-9]+/g, ' '), hit = INC_WORDS.find(([re, c]) => re.test(w) && incCats().includes(c));
  return hit ? hit[1] : '';
}
// Total reçu par catégorie (hors virements entre mes comptes), du plus gros au plus petit
function incTotals(keys) {
  const o = {};
  keys.forEach(k => S.months[k]?.incomes.forEach(x => { if (x.status !== 'Reçu' || incPlain(x) || !(num(x.amount) > 0)) return; const c = incOf(x) || INC_TODO; o[c] = (o[c] || 0) + num(x.amount); }));
  return Object.entries(o).sort((a, b) => b[1] - a[1]);
}

/* ---------- Dans la fiche d'une recette ---------- */
function incChipsHTML(d) {
  const L = d.icat && !incCats().includes(d.icat) ? [d.icat, ...incCats()] : incCats();
  return `<div class="fl">Catégorie${incXfer(d) ? ' <small style="font-weight:500;color:var(--mute)">avec une catégorie, ce virement compte comme une recette</small>' : ''}<div class="chips" id="pn-cats">${incXfer(d) ? `<button class="chip cat${d.icat ? '' : ' on'}" style="--c:#0EA5E9" data-p="icat" data-v="" aria-pressed="${!d.icat}"><i></i>Aucune (simple transfert)</button>` : ''}${L.map(c => `<button class="chip cat${c === d.icat ? ' on' : ''}" style="--c:${incInfo(c).col}" data-p="icat" data-v="${esc(c)}" aria-pressed="${c === d.icat}"><i></i>${esc(c)}</button>`).join('')}<button class="chip" data-p="allcat">Toutes…</button><button class="chip" data-p="addcat">+ Nouvelle</button></div>
    ${P.addCat ? '<span style="display:flex;gap:8px"><input class="in" id="pn-nc" maxlength="40" placeholder="Nom de la catégorie"><button class="btn" data-p="addcat-ok">Ajouter</button></span>' : ''}</div>`;
}
function incNameTyped(v) {
  if (P.icT || isSavAcc() || incXfer(P.d)) return;                   // choisie à la main : on n'y touche plus
  const c = incAuto(v); if (!c || c === P.d.icat) return;
  P.d.icat = c; $$('#panel [data-p=icat]').forEach(b => { const on = b.dataset.v === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); catShort();
}

/* ---------- La liste (Paramètres › Ce compte) ---------- */
const incNameOk = (v, from) => !!v && !/[<>"]/.test(v) && norm(v) !== norm(INC_TODO) && !incCats().some(c => c !== from && norm(c) === norm(v));
function incCatAdd(v) {
  v = String(v || '').trim().slice(0, 40); if (!incNameOk(v)) { toast('Nom vide ou déjà utilisé'); return false; }
  mutate(() => { S.incCats = [...incCats(), v]; }, 'Catégorie ajoutée'); return true;
}
function incCatRename(from, to) {
  to = String(to || '').trim().slice(0, 40); if (to === from) return true;
  if (!incNameOk(to, from)) return bad('name', 'Nom vide ou déjà utilisé');
  mutate(() => {
    Object.keys(S.months).forEach(k => { const m = S.months[k]; if (isDraft(m)) { delete S.months[k]; return; } m.incomes.forEach(x => { if (incOf(x) === from) x.icat = to; }); });
    S.templates.incomes.forEach(x => { if (x.icat === from) x.icat = to; });
    S.incCats = incCats().map(c => c === from ? to : c); month();
  }, 'Catégorie renommée : ' + to);
  return true;
}
function incCatDialog(i) {
  const c = incCats()[i]; if (c === undefined) return;
  formDialog({ title: 'Catégorie de recette · ' + c, fields: [{ id: 'name', label: 'Nom', value: c, hint: 'Tout l\'historique suit le nouveau nom.' }], onSave: r => incCatRename(c, r.name),
    onDelete: incCats().length > 1 ? () => { mutate(() => { S.incCats = incCats().filter(x => x !== c); }, 'Catégorie supprimée'); } : undefined });
}
function incCatsCardHTML() {
  if (isSavAcc()) return '';
  return `<section class="card" id="inccats" style="flex:1 1 300px;align-self:flex-start;display:flex;flex-direction:column;gap:12px"><h2>Catégories de recettes</h2>
    <div class="chips">${incCats().map((c, i) => `<button class="chip cat on" style="--c:${incInfo(c).col}" data-a="ic-edit" data-i="${i}" aria-label="Modifier ${esc(c)}"><i></i>${esc(c)}</button>`).join('')}</div>
    <p class="note">Touche une catégorie pour la renommer ou la supprimer. Les recettes déjà classées la gardent.</p>
    <div style="display:flex;gap:8px;max-width:420px"><input class="in" id="newinc" maxlength="40" placeholder="Nouvelle catégorie…" aria-label="Nouvelle catégorie de recette"><button class="btn p" data-a="ic-add">Ajouter</button></div></section>`;
}

/* ---------- Classer les anciennes recettes d'après leur nom (jamais tout seul) ---------- */
function incTargets() {
  const out = [];
  Object.keys(S.months).forEach(k => { const m = S.months[k]; if (isDraft(m)) return; m.incomes.forEach(x => { if (incXfer(x) || incOf(x)) return; const c = incAuto(x.name); if (c) out.push({ k, id: x.id, c }); }); });
  return out;
}
async function incSort() {
  const L = incTargets(), n = L.length; if (!n) return toast('Rien à classer');
  const by = {}; L.forEach(t => by[t.c] = (by[t.c] || 0) + 1);
  if (!await ask(`${n} recette${n > 1 ? 's' : ''} à classer d’après ${n > 1 ? 'leur' : 'son'} nom :\n${Object.entries(by).map(([c, v]) => c + ' : ' + v).join('\n')}\nTu pourras annuler juste après.`, { ok: 'Classer', title: 'Classer les recettes' })) return;
  mutate(() => {
    L.forEach(t => { const x = S.months[t.k]?.incomes.find(y => y.id === t.id); if (x) x.icat = t.c; });
    S.templates.incomes.forEach(t => { if (!t.icat && !incXfer(t)) { const c = incAuto(t.name); if (c) t.icat = c; } });
  }, n + ' recette' + (n > 1 ? 's classées' : ' classée'));
}

/* ---------- D'où vient l'argent ---------- */
function incomeCardHTML(keys) {
  if (isSavAcc()) return '';
  const L = incTotals(keys), T = L.reduce((s, x) => s + x[1], 0); if (!T) return '';
  const n = incTargets().length;
  return `<section class="card" id="recettes-cat" style="display:flex;flex-direction:column;gap:10px"><div class="ch" style="margin:0"><h2>D'où vient l'argent</h2><b class="num" style="color:var(--ok)">+${eur0(T)}</b></div>
    <div>${L.map(([c, v]) => catLineHTML('incomes', c, v, v / T * 100, incInfo(c).col, keys)).join('')}</div>
    <small class="note">Recettes reçues, sans les simples transferts entre tes comptes.</small>
    ${n ? `<button class="btn sm" data-a="ic-sort" style="align-self:flex-start">Classer ${n} recette${n > 1 ? 's' : ''} d'après leur nom</button>` : ''}</section>`;
}

/* ============================== DÉTAIL D'UNE CATÉGORIE (dépenses ou recettes, sur un ou plusieurs mois) ============================== */
const pctTxt = p => p > 0 && p < 1 ? '< 1 %' : Math.round(p) + ' %';
const catLineHTML = (t, c, v, p, col, keys) => `<button class="catline" data-a="cat-sheet" data-t="${t}" data-v="${esc(c)}" data-ks="${esc(keys.join(' '))}" aria-label="${esc(c)} : voir le détail"><i style="--c:${col}"></i><span>${esc(c)}</span><b class="num">${eur0(v)}</b><small class="num">${pctTxt(p)}</small>${svg('right', 16)}</button>`;
function catItems(t, c, keys) {
  return keys.filter(k => S.months[k]).sort().reverse().map(k => ({ k, L: S.months[k][t].filter(x => t === 'incomes' ? x.status === 'Reçu' && !incPlain(x) && num(x.amount) > 0 && (incOf(x) || INC_TODO) === c
    : x.cat === c && eff(x) > 0 && !(x.isFixed && x.status !== 'Payé') && !xferPlain(x)).sort((a, b) => (+b.date || 0) - (+a.date || 0)) })).filter(g => g.L.length);
}
function catSheet(t, c, keys) {
  let d = $('cat-dlg'); if (!d) { d = document.createElement('dialog'); d.id = 'cat-dlg'; d.setAttribute('aria-labelledby', 'cat-title'); document.body.append(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); }); }
  const G = catItems(t, c, keys), all = G.flatMap(g => g.L), tot = sum(all, t === 'incomes' ? undefined : eff); let left = 150;
  d.innerHTML = `<div class="dw"><div class="dh"><h2 id="cat-title">${esc(c)}</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    <p style="margin:0"><b class="num">${eur(tot)}</b> · ${all.length} mouvement${all.length > 1 ? 's' : ''}${keys.length > 1 ? ' sur ' + keys.length + ' mois' : ' en ' + mlab(keys[0]).toLowerCase()}</p>
    <div class="catlist">${G.map(g => { const L = g.L.slice(0, Math.max(0, left)); left -= L.length; return L.length ? (keys.length > 1 ? `<div class="lbl">${mlab(g.k)}</div>` : '') + L.map(x => `<button class="row rowb grow-row" data-a="g-open" data-k="${esc(g.k)}" data-t="${t}" data-id="${esc(x.id)}">${ico(x, t)}<span class="rt"><span class="rn">${esc(x.name || c)}</span><span class="rs">${x.date ? 'le ' + esc(x.date) : 'sans date'}</span></span><b class="num"${t === 'incomes' ? ' style="color:var(--ok)"' : ''}>${t === 'incomes' ? '+' + eur(num(x.amount)) : minus(eff(x))}</b></button>`).join('') : ''; }).join('') || '<p class="empty">Aucun mouvement.</p>'}</div>
    ${all.length > 150 ? '<p class="note">150 premiers mouvements affichés.</p>' : ''}</div>`;
  if (!d.open) d.showModal();
}
