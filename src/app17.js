
/* ============================== SAISIE ÉCLAIR ==============================
   Calcul dans le montant, dépenses fréquentes, collage d'un paiement.                                   */
// Les libellés des achats répétés des 6 derniers mois, proposés en un toucher (le libellé seulement : ni montant, ni monnaie)
function frequents(max = 6) {
  const from = shiftK(nowK(), -5), seen = new Map();
  Object.keys(S.months).filter(k => k >= from && k <= nowK()).sort().forEach(k => S.months[k].expenses.forEach(e => {
    if (e.isFixed || e.xfer || e.nc || e.debt || e.split || !e.name) return;
    const key = norm(e.name), x = seen.get(key) || { n: 0 };
    seen.set(key, { n: x.n + 1, last: k + '-' + String(e.date || 0).padStart(2, '0'), name: e.name });
  }));
  return [...seen.values()].filter(x => x.n >= 2).sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)).slice(0, max);
}
function quickHTML(slim) {      // slim : sans titre, seulement tant que le libellé est vide
  if (!P || P.type === 'xfer' || P.d.xfer) return '';
  const F = P.isNew && P.type === 'expenses' && !isSavAcc() ? frequents() : [];
  if (slim) return F.length ? `<div class="chips freq" id="pn-freq" role="group" aria-label="Dépenses fréquentes"${P.d.name ? ' hidden' : ''}>${F.map((f, i) => `<button type="button" class="chip" data-p="freq" data-v="${i}">${esc(f.name)}</button>`).join('')}</div>` : '';
  return F.length ? `<div class="fl">Fréquentes<div class="chips freq">${F.map((f, i) => `<button type="button" class="chip" data-p="freq" data-v="${i}">${esc(f.name)}</button>`).join('')}</div></div>` : '';
}
// Actions de la fiche propres aux nouveautés ; renvoie true si l'action a été traitée
function quickAction(b) {
  if (b.dataset.p === 'freq') {
    const f = frequents()[+b.dataset.v];
    if (f) { P.d.name = f.name; catTyped(f.name); if (cmApplyDef() && P.cm !== 'none') P.more = true; paintPanel(); $('pn-a')?.focus(); }
    return true;
  }
  return false;
}

/* ============================== RECHERCHE SUR TOUS LES MOIS ============================== */
// minuscules sans accents : « cafe » trouve « Café »
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function matches(x, q) {
  const n = norm(q).trim(); if (!n) return true;
  if (norm((x.name || '') + ' ' + (x.cat || '') + ' ' + (x.icat || '')).includes(n)) return true;
  const a = n.replace('.', ',').replace(/\s?€$/, '');
  return /^\d+(,\d*)?$/.test(a) && [x.amount, x.fx?.amt].some(v => v != null && num(v).toFixed(2).replace('.', ',').startsWith(a));
}
function searchAll(q, flt) {
  const out = [];
  Object.keys(S.months).filter(k => !isDraft(S.months[k])).sort().reverse().forEach(k => {
    const items = groups(S.months[k], k, flt, q).flatMap(g => g.items);
    if (items.length) out.push({ k, items: items.slice().sort((a, b) => (+b[0].date || 0) - (+a[0].date || 0)) });
  });
  return out;
}
function searchScopeHTML() {
  if (!UI.q.trim()) return '';
  return `<div class="seg qscope" role="group" aria-label="Chercher dans"><button class="${UI.qAll ? '' : 'on'}" data-a="q-scope" data-v="month">${mlab(ck())}</button><button class="${UI.qAll ? 'on' : ''}" data-a="q-scope" data-v="all">Tous les mois</button></div>`;
}
function searchAllHTML(q) {
  const R = searchAll(q, UI.flt), all = R.flatMap(r => r.items), n = all.length;
  if (!n) return `<p class="empty">Aucun résultat pour « ${esc(UI.q)} », tous mois confondus.</p>`;
  const out = sum(all.filter(i => i[1] === 'expenses' && (isSavAcc() || !xferPlain(i[0]))).map(i => i[0]), e => e.mb ? shown(e) : eff(e)), inc = sum(all.filter(i => i[1] === 'incomes' && (isSavAcc() || !incPlain(i[0]))).map(i => i[0])), tr = isSavAcc() ? 0 : sum(all.filter(i => i[1] === 'expenses' ? xferPlain(i[0]) : incPlain(i[0])).map(i => i[0]));
  let nb = 0;
  return `<p class="qtotal"><b>${n} résultat${n > 1 ? 's' : ''}</b>${out ? ' · dépenses <b class="num">' + eur(out) + '</b>' : ''}${inc ? ' · recettes <b class="num">' + eur(inc) + '</b>' : ''}${tr ? ' · transferts <b class="num">' + eur(tr) + '</b>' : ''}</p>`
    + R.map(r => {
      if (nb >= 200) return '';
      const items = r.items.slice(0, 200 - nb); nb += items.length;
      return `<div class="lbl">${mlab(r.k)}</div>` + items.map(([x, t]) => `<button class="row rowb grow-row" data-a="g-open" data-k="${esc(r.k)}" data-t="${t}" data-id="${esc(x.id)}">${ico(x, t)}<span class="rt"><span class="rn">${esc(x.name || x.cat)}</span><span class="rs">${x.date ? 'le ' + esc(x.date) + ' · ' : ''}${esc(t === 'incomes' ? incOf(x) || 'Recette' : x.cat)}${x.fx ? ' · ' + esc(fxFmt(x.fx.amt, x.fx.cur)) : ''}</span></span><b class="num" style="${t === 'incomes' ? 'color:var(--ok)' : ''}">${t === 'incomes' ? '+' : '−'}${eur(t === 'incomes' ? eff(x) : shown(x))}</b></button>`).join('');
    }).join('') + (n > 200 ? '<p class="note">200 premiers résultats affichés : précise la recherche.</p>' : '');
}

/* ============================== CHARGES TOUS LES 3, 6 OU 12 MOIS ==============================
   Un modèle peut porter « every » (3, 6, 12) et « anchor » (un mois où il tombe). Sans eux : chaque mois,
   comme avant. La ligne créée dans le mois a exactement le même format qu'une charge mensuelle.           */
const FREQS = [[1, 'Chaque mois'], [3, 'Tous les 3 mois'], [6, 'Tous les 6 mois'], [12, 'Chaque année']];
const kIndex = k => +k.slice(0, 4) * 12 + +k.slice(5);
const dueIn = (t, k) => !(t.every > 1) || !t.anchor || (kIndex(k) - kIndex(t.anchor)) % t.every === 0;
function nextDue(t, fromK = nowK()) { let k = t.from && t.from > fromK ? t.from : fromK; for (let i = 0; i < 25; i++, k = shiftK(k, 1)) if (inRange(t, k)) return k; return null; }
const provision = t => Math.round(num(t.amount) / (t.every > 1 ? t.every : 1) * 100) / 100;
const freqLabel = e => (FREQS.find(f => f[0] === (e || 1)) || [0, 'Tous les ' + e + ' mois'])[1];
const freqOptions = v => FREQS.map(([n, l]) => `<option value="${n}" ${(v || 1) === n ? 'selected' : ''}>${l}</option>`).join('');
function freqHTML(t) {
  if (t.xfer || t.mb || String(t.shf).startsWith('mb|')) return `<span class="note"${t.mb ? ' title="Arrête le partage pour changer la fréquence"' : ''}>${freqLabel(t.every)}</span>`;
  return `<select data-f="every" aria-label="Fréquence">${freqOptions(t.every)}</select>${t.every > 1 ? `<input type="month" data-f="anchor" value="${esc(nextDue(t) || t.anchor)}" aria-label="Prochaine échéance" style="margin-top:4px">` : ''}`;
}
// Change la fréquence : à partir du mois en cours ; ce qui est déjà payé n'est jamais retiré
function setFrequency(tmplId, every, anchor) {
  const tp = S.templates.expenses.find(t => t.tmplId === tmplId); if (!tp) return;
  mutate(() => {
    if (every > 1) { tp.every = every; tp.anchor = /^\d{4}-\d{2}$/.test(anchor || '') ? anchor : tp.anchor || nowK(); } else { delete tp.every; delete tp.anchor; }
    Object.keys(S.months).filter(k => k >= nowK()).forEach(k => {
      const m = S.months[k]; if (isDraft(m)) { delete S.months[k]; return; }
      const mine_ = m.expenses.filter(e => e.tmplId === tmplId);
      if (!inRange(tp, k)) m.expenses = m.expenses.filter(e => e.tmplId !== tmplId || e.status === 'Payé');
      else if (!mine_.length) m.expenses.push(instance('expenses', tp));
    });
    month();
  }, every > 1 ? tp.name + ' : ' + freqLabel(every).toLowerCase() : tp.name + ' : chaque mois');
}
const nonMonthly = () => S.templates.expenses.filter(t => t.every > 1 && nextDue(t)).sort((a, b) => nextDue(a) < nextDue(b) ? -1 : 1);
// Partie « non mensuelles » de la carte « Charges récurrentes » : prochaine échéance et somme à mettre de côté
function nonMonthlyHTML() {
  const L = nonMonthly(); if (!L.length || isSavAcc()) return '';
  return `<div id="nonmensuel" style="display:flex;flex-direction:column;gap:6px"><span class="lbl">Pas tous les mois ${tip('non mensuel', 'Charges non mensuelles', 'Les charges qui tombent tous les 3, 6 ou 12 mois. La somme « à mettre de côté » étale leur coût sur chaque mois pour éviter les mauvaises surprises. Elle n\'est pas retirée de ton solde.')}</span>
    ${L.map(t => `<div class="row" style="padding:6px 4px">${ico(t, 'expenses', 'sm')}<span class="rt"><span class="rn">${esc(t.name)}</span><span class="rs" style="white-space:normal">${freqLabel(t.every)} · prochaine : ${mlab(nextDue(t)).toLowerCase()} · soit ${eur(provision(t))}/mois</span></span><b class="num">${eur(num(t.amount))}</b></div>`).join('')}
    <p class="qtotal">À mettre de côté chaque mois : <b class="num">${eur(sum(L, provision))}</b></p></div>`;
}

// Un mois tel qu'il sera, sans le créer (sert à la prévision)
const monthPreview = k => S.months[k] || { expenses: S.templates.expenses.filter(t => inRange(t, k)).map(t => instance('expenses', t)), incomes: S.templates.incomes.filter(t => inRange(t, k)).map(t => instance('incomes', t)), budgets: [], savingGoal: null };
