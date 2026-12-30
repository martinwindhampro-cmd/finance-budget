/* ============================== CAMEMBERT DES DÉPENSES ==============================
   Dessiné en SVG (pas de bibliothèque : marche hors ligne, suit le thème). Mêmes montants que partout (catTotals : ta part, charges fixes payées).
   Six catégories au plus, puis « Le reste » ; toucher une part ou sa ligne ouvre le détail (catSheet).            */
const PIE_MAX = 6, PIE_REST = 'color-mix(in srgb,var(--mute) 40%,var(--soft))';
function outTotals(keys) {
  const o = {}; keys.forEach(k => S.months[k] && Object.entries(catTotals(S.months[k])).forEach(([c, v]) => o[c] = (o[c] || 0) + v));
  return Object.entries(o).sort((a, b) => b[1] - a[1]);
}
// Parts du cercle : [catégorie ou null pour « Le reste », montant, couleur]
function pieParts(L) {
  const top = L.length > PIE_MAX + 1 ? L.slice(0, PIE_MAX) : L, rest = L.slice(top.length);
  return top.map(([c, v]) => [c, v, catInfo(c).col]).concat(rest.length ? [[null, rest.reduce((s, x) => s + x[1], 0), PIE_REST]] : []);
}
function pieSVG(parts, tot, keys) {
  const R = 42, C = 2 * Math.PI * R, gap = parts.length > 1 ? 1.6 : 0; let at = 0;
  return `<svg class="pie" viewBox="0 0 120 120" aria-hidden="true">${parts.map(([c, v, col]) => {
    const len = v / tot * C, off = at; at += len;
    return `<circle cx="60" cy="60" r="${R}" style="stroke:${col}" stroke-dasharray="${Math.max(0.6, len - gap).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" data-a="${c == null ? 'pie-all' : 'cat-sheet'}" data-t="expenses" data-v="${esc(c ?? '')}" data-ks="${esc(keys.join(' '))}"><title>${esc(c ?? 'Le reste')} : ${pctTxt(v / tot * 100)}</title></circle>`; }).join('')}</svg>`;
}
function pieHTML(keys, cap) {
  const L = outTotals(keys), tot = L.reduce((s, x) => s + x[1], 0);
  if (!(tot > 0)) return '<p class="empty">Rien de dépensé pour l\'instant.</p>';
  const parts = pieParts(L), rest = parts[parts.length - 1][0] == null ? L.slice(PIE_MAX) : [], line = ([c, v], col) => catLineHTML('expenses', c, v, v / tot * 100, col, keys);
  return `<div class="piebox"><div class="piew">${pieSVG(parts, tot, keys)}<div class="piec"><b class="num">${eur0(tot)}</b><small>${esc(cap)}</small></div></div>
    <div class="piel">${parts.filter(p => p[0] != null).map(p => line(p, p[2])).join('')}${rest.length ? `<button class="catline" data-a="pie-all" aria-expanded="${!!UI.pieAll}"><i style="--c:${PIE_REST}"></i><span>Le reste · ${rest.length} catégories</span><b class="num">${eur0(rest.reduce((s, x) => s + x[1], 0))}</b><small class="num">${pctTxt(rest.reduce((s, x) => s + x[1], 0) / tot * 100)}</small><em class="${UI.pieAll ? 'up' : ''}">${svg('down', 16)}</em></button>${UI.pieAll ? `<div class="piemore">${rest.map(x => line(x, catInfo(x[0]).col)).join('')}</div>` : ''}` : ''}</div></div>`;
}
// Accueil : le mois affiché
const pieHomeHTML = k => `<section class="card small" id="pie-home" aria-label="Répartition des dépenses" style="display:flex;flex-direction:column;gap:12px"><div class="ch" style="margin:0"><h2>Où part l'argent</h2><button class="lnk" data-view="historique">Historique</button></div>${pieHTML([k], k === nowK() ? 'ce mois-ci' : mshort(k))}</section>`;
// Historique : toute la période, ou un seul mois
function pieHistHTML(R) {
  const all = R.map(r => r.k), one = all.includes(UI.pieM) ? UI.pieM : '', keys = one ? [one] : all, n = all.length;
  return `<section class="card" id="pie-hist" aria-label="Répartition des dépenses" style="display:flex;flex-direction:column;gap:12px"><div class="ch" style="margin:0"><h2>Où part l'argent</h2>
    ${n > 1 ? `<select class="in" id="pie-m" aria-label="Mois affiché dans le camembert" style="width:auto;max-width:60%"><option value="">Les ${n} mois</option>${all.slice().reverse().map(k => `<option value="${k}"${k === one ? ' selected' : ''}>${mlab(k)}</option>`).join('')}</select>` : ''}</div>
    ${pieHTML(keys, one ? mshort(one) : n > 1 ? 'sur ' + n + ' mois' : mshort(all[0]))}</section>`;
}
