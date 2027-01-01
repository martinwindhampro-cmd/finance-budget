/* ============================== ALERTES, CHARGES ET RECETTES FIXES (v68) ==============================
   Alertes : tout est dans l'écran de la cloche (vMessages, app5.js), réglages compris. Aucun autre onglet n'en affiche.
   Charges et recettes fixes : onglet « Fixes » (vFixes), juste avant Paramètres. Les champs (data-tpl, data-f) sont enregistrés par app4.js. */
function alertSetHTML() {
  return `<details class="alset" id="al-set" ${UI.alSet ? 'open' : ''}><summary>${svg('gear', 18)}<span>Régler mes alertes</span></summary><div>
    ${AL().custom.map(a => `<div class="row" style="padding:6px 4px"><button class="rowb" data-a="al-edit" data-id="${a.id}"><span class="ico" style="--c:${a.on === false ? '#94A3B8' : '#F97316'}">${svg(ALT[a.t]?.ic || 'bell')}</span><span class="rt"><span class="rn"${a.on === false ? ' style="color:var(--mute);text-decoration:line-through"' : ''}>${esc(altLabel(a))}</span><span class="rs">${esc(ALT[a.t]?.l || '')}</span></span></button><label class="chk" style="margin-left:8px" title="Activer / couper"><input type="checkbox" data-alon="${a.id}" ${a.on === false ? '' : 'checked'}></label></div>`).join('') || '<p class="note">Crée tes propres alertes : limite par catégorie, solde trop bas, grosse dépense, salaire pas arrivé, rappel à une date…</p>'}
    <p class="note" style="font-size:calc(12*var(--u))">Elles s'affichent ici et en notification (si activée). Elles valent pour ce compte${isShared() ? ' et ses autres membres' : ''}.</p>
    <label class="fl" style="flex-direction:row;align-items:center;gap:10px;font-size:calc(14*var(--u));color:var(--ink2)">M'alerter si la fin de mois estimée passe sous <input class="in" type="number" data-al="thr" value="${num(AL().thr)}" style="width:110px;text-align:right"> €</label>
    <label class="fl" style="flex-direction:row;align-items:center;gap:10px;font-size:calc(14*var(--u));color:var(--ink2)">M'alerter si une catégorie dépasse sa moyenne de <input class="in" type="number" data-al="pct" value="${num(AL().pct)}" style="width:90px;text-align:right"> %</label>
    <button class="btn sm" data-a="al-new" style="align-self:flex-start">${svg('plus', 16)} Nouvelle alerte</button></div></details>`;
}
document.addEventListener('toggle', e => { const t = e.target; if (t.id === 'al-set') UI.alSet = t.open; }, true);

/* ---------- Compte commun : ce que chaque membre doit virer par mois (v71) ----------
   Somme des parts acceptées des charges partagées (t.mb). Une charge non mensuelle est ramenée au mois. Lecture seule : rien n'est enregistré.
   Renvoie [{ u, e, tot, wait, L: [{ n, a, every, d }] }], moi d'abord ; wait = ce qui s'ajoute (ou se retire) si la part demandée est acceptée. */
function mbDue(E, k) {
  const R = [];
  E.forEach(t => (t.mb && !(t.until && k > t.until) ? t.mb.parts : []).forEach(p => {
    const a = num(p.amt), q = num(p.ask), v = t.every > 1 ? t.every : 1; if (!(a > 0) && !(q > 0)) return;
    let r = R.find(x => x.u === p.u); if (!r) R.push(r = { u: p.u, e: p.e, tot: 0, wait: 0, L: [] });
    if (a > 0) { r.tot += a / v; r.L.push({ n: t.name, a, every: v, d: t.date }); } if (q > 0) r.wait += (q - a) / v;
  }));
  R.forEach(r => { r.tot = r2(r.tot); r.wait = r2(r.wait); r.L.sort((x, y) => (num(x.d) || 99) - (num(y.d) || 99)); });
  return R.sort((x, y) => mine(y.u) - mine(x.u));
}
function mbDueHTML() {
  const R = isShared() && !isSavAcc() ? mbDue(S.templates.expenses, ck()) : []; if (!R.length) return '';
  return `<section class="card" id="mbdue"><div class="ch"><h2>À virer chaque mois</h2></div>
    ${R.map(r => `<details class="mbd" data-u="${esc(r.u)}" ${UI.mbd?.[r.u] ? 'open' : ''}><summary><span class="mbn">${mine(r.u) ? 'Moi' : esc(shortName(r.e))}${r.wait ? `<small>⏳ ${r.wait > 0 ? '+ ' : '− '}${eur(Math.abs(r.wait))} à accepter</small>` : ''}</span><b class="num">${eur(r.tot)}</b>${svg('down', 16)}</summary>
      ${r.L.map(x => `<div class="mbl"><span>${esc(x.n)}${x.every > 1 ? `<small>${eur(x.a)} ${freqLabel(x.every).toLowerCase()}</small>` : ''}</span><span class="num">${eur(x.a / x.every)}</span></div>`).join('') || '<p class="note">Rien d’accepté pour l’instant.</p>'}</details>`).join('')}
    <p class="note">Le montant à programmer à ta banque vers « ${esc(ACC[active].name)} » pour les charges partagées.${R.some(r => r.L.some(x => x.every > 1)) ? ' Les charges non mensuelles sont étalées sur l’année.' : ''} Tes autres virements vers ce compte ne sont pas inclus.</p></section>`;
}
document.addEventListener('toggle', e => { const t = e.target; if (t.classList?.contains('mbd')) (UI.mbd = UI.mbd || {})[t.dataset.u] = t.open; }, true);

/* ---------- Onglet « Fixes » : les mêmes tableaux qu'avant la v68 dans Paramètres, sans les budgets (ils se règlent dans Budgets) ---------- */
function vFixes() {
  const T = S.templates, k = ck(), catSel = sel => (S.categories.includes(sel) || !sel ? S.categories : [sel, ...S.categories]).map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const del = '<button class="x" data-a="tdel" title="Supprimer" aria-label="Supprimer">' + svg('trash', 17) + '</button>';
  const inMb = new Map(mbPairs(active).filter(g => g.i).map(g => [g.i.tmplId, g]));
  const sav = isSavAcc(), amt = t => `<input type="number" step="0.01" min="0" data-f="amount" value="${num(t.amount)}" aria-label="Montant"${inMb.has(t.tmplId) ? ' disabled title="Montant fixé par les parts de la charge"' : ''}>`;
  const xtag = (t, ty) => t.xfer?.kind === 'acc' ? `<span class="xtag">${svg('swap', 12)} Virement auto ${(ACC[t.xfer.acc]?.name || t.xfer.accName) ? (ty === 'incomes' ? 'depuis' : 'vers') + ' « ' + esc(ACC[t.xfer.acc]?.name || t.xfer.accName) + ' »' : ''}</span>` : '';
  const tot = { incomes: r2(sum(T.incomes, t => num(t.amount) / (t.every > 1 ? t.every : 1))), expenses: r2(sum(T.expenses, t => mbAmt(t) / (t.every > 1 ? t.every : 1))) };
  const tbl = (ty, h2, add, more, H, cells, none) => `<section class="card fxc"><div class="ch"><h2>${h2}</h2><span class="fxa">${more}<button class="btn sm" data-a="tadd" data-t="${ty}">${svg('plus', 16)} ${add}</button></span></div>
    <div class="tw"><table class="tpl fxt ${ty === 'incomes' ? 'fxi' : 'fxe'}"><thead><tr>${H.map(h => `<th class="${h[1]}">${h[0]}</th>`).join('')}</tr></thead><tbody>${T[ty].map(t => { const C = cells(t); return `<tr data-tpl="${ty}" data-id="${esc(t.tmplId)}">${C.map((c, i) => `<td class="${H[i][1]}">${c}</td>`).join('')}</tr>`; }).join('') || `<tr><td colspan="${H.length}" class="empty">${none}</td></tr>`}</tbody></table></div>${!T[ty].length ? '' : `<div class="fxs"><span>Total par mois</span><b class="num">${eur(tot[ty])}</b></div>`}</section>`;
  $('v-fixes').innerHTML = `<p class="note">Les éléments récurrents ci-dessous sont recopiés chaque mois. Une modification s'applique à ${mlab(k)} et aux mois suivants déjà ouverts ; ce qui est déjà payé ou reçu ne change pas.</p>
  ${mbDueHTML()}
  ${tbl('incomes', 'Recettes fixes', 'Recette fixe', '', [['Jour', 'cj'], ['Libellé', 'cl'], ['Montant', 'cm'], ...(sav ? [] : [['Catégorie', 'cc']]), ['', 'cx']],
    t => [`<input class="d" data-f="date" inputmode="numeric" placeholder="JJ" value="${esc(t.date)}" aria-label="Jour">`, `<input data-f="name" value="${esc(t.name)}" aria-label="Libellé"${inMb.has(t.tmplId) ? ' disabled' : ''}>${inMb.has(t.tmplId) ? `<span class="xtag">👥 ${mine(inMb.get(t.tmplId).p.u) ? 'Ma part' : 'Part de ' + esc(mbWho(inMb.get(t.tmplId).p))}</span>` : ''}${xtag(t, 'incomes')}`, amt(t),
      ...(sav ? [] : [`<select data-f="icat" aria-label="Catégorie"><option value="">${incXfer(t) ? 'Simple transfert' : INC_TODO}</option>${(t.icat && !incCats().includes(t.icat) ? [t.icat, ...incCats()] : incCats()).map(c => `<option${c === t.icat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>`]), del], 'Aucune recette fixe (salaire, aides…).')}
  ${tbl('expenses', 'Charges fixes', 'Charge fixe', subsBtnHTML(), [['Jour', 'cj'], ['', 'ci'], ['Libellé', 'cl'], ['Montant', 'cm'], ['Catégorie', 'cc'], ['Fréquence', 'cf'], ['Partage', 'cp'], ['Site web (logo)', 'cs'], ['', 'cx']],
    t => [`<input class="d" data-f="date" inputmode="numeric" placeholder="JJ" value="${esc(t.date)}" aria-label="Jour">`, ico(t, 'expenses', 'sm'), `<input data-f="name" value="${esc(t.name)}" aria-label="Libellé">${xtag(t, 'expenses')}${shfixTag(t.tmplId)}${t.nc ? '<span class="xtag">👥 Ma part, sans virement auto</span>' : ''}${mbHalf(t) ? '<span class="xtag" style="color:var(--warn)">⚠ ½ ici, rien chez les membres</span>' : ''}${mbCan(t) && (featOn('partage') || t.mb) ? `<button class="half fxsh${t.mb ? ' on' : ''}" data-a="tshare" aria-label="${t.mb ? 'Parts des membres' : 'Partager'} : ${esc(t.name)}">👥 ${t.mb ? 'Parts' : 'Partager'}</button>` : ''}`, amt(t), `<select data-f="cat" aria-label="Catégorie">${catSel(t.cat)}</select>`, freqHTML(t),
      mbCan(t) && (featOn('partage') || t.mb) ? '' : `<button class="half ${t.isDivided || t.share != null ? 'on' : ''}" data-a="thalf" title="Ne compter que ma ${t.share != null ? 'part' : 'moitié'}" aria-pressed="${!!t.isDivided || t.share != null}">½</button>${sav ? '' : `<button class="half" data-a="tshare" title="Partager avec une personne connectée" aria-label="Partager ${esc(t.name)} avec une personne">👥</button>`}`,
      `<input data-f="site" value="${esc(t.site || '')}" placeholder="ex. monfournisseur.fr" aria-label="Site web pour le logo">`, del], 'Aucune charge fixe.')}`;
}
