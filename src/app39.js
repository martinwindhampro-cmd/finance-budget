/* ---------- Une part acceptée a toujours sa recette sur le compte commun (v72) ----------
   Chaque part de t.mb (app33) payée par virement automatique a une recette fixe sur C. Si elle disparaît, recettes et charges de C ne s'équilibrent plus.
   mbPairs(C) relie chaque part acceptée à sa recette : { C, t, p, i, L, k } ; k = '' (en ordre), 'inc' (recette absente), 'amt' (autre montant), 'lost' (mon virement a disparu aussi).
   Ma part : lien exact (rid). Part d'un autre : son compte est privé, donc même nom, puis même montant. nx = il note son virement lui-même.
   Recette recréée pour un autre : i.mbp = 'charge|personne' ; son appli la relie ensuite à son virement (mbTidy). */
const mbpKey = (tid, u) => tid + '|' + u, mbWho = p => mine(p.u) ? 'moi' : shortName(p.e), mbRead = () => allAccs().every(a => a === active || ACC[a].meta);
function mbPairs(C) {
  if (!myAcc(C) || !isShared(C) || (C !== active && !ACC[C].meta)) return [];
  const T = shfTpl(C), k = nowK(), E = (T.expenses || []).filter(t => t.mb && !(t.until && k > t.until)), used = new Set(), R = [], all = mbRead(); if (!E.length) return R;
  const inc = (T.incomes || []).filter(i => i.xfer?.kind === 'acc'), take = f => { const i = inc.find(x => !used.has(x) && f(x)); if (i) used.add(i); return i; };
  const near = (i, p) => Math.abs(num(i.amount) - num(p.amt)) < .005, parts = E.flatMap(t => t.mb.parts.filter(p => num(p.amt) > 0).map(p => ({ C, t, p })));
  // mes parts d'abord : le lien est certain, et leurs recettes ne peuvent plus être prises pour celles d'un autre
  parts.filter(g => mine(g.p.u)).forEach(g => {
    const L = g.L = mbLinked(C, g.t.tmplId), rid = L?.t.xfer?.rid, key = mbpKey(g.t.tmplId, g.p.u); g.i = (rid && take(i => i.xfer.rid === rid)) || take(i => i.mbp === key) || null;
    g.k = !all || (L && (L.t.nc || !rid)) ? '' : !L ? 'lost' : !g.i ? 'inc' : near(g.i, g.p) ? '' : 'amt'; R.push(g);
  });
  const O = parts.filter(g => !mine(g.p.u)), name = (i, g) => norm(i.name) === norm(g.t.name), free = i => !i.mbp && !E.some(t => name(i, { t }));
  [(i, g) => i.mbp === mbpKey(g.t.tmplId, g.p.u), (i, g) => !i.mbp && name(i, g) && near(i, g.p), (i, g) => !i.mbp && name(i, g), (i, g) => free(i) && near(i, g.p)].forEach((f, n) => O.forEach(g => { if (!g.i && (g.i = take(i => f(i, g)) || null)) g.sure = n < 3; }));
  O.forEach(g => { g.k = g.p.nx ? '' : !g.i ? 'inc' : near(g.i, g.p) ? '' : 'amt'; R.push(g); });
  return R;
}
const mbGaps = () => mbBusy ? [] : allAccs().filter(a => isShared(a)).flatMap(a => mbPairs(a).filter(g => g.k));
// Recette de C qui paie une part : on ne la supprime pas seule. Un simple rapprochement par montant ne bloque rien.
const mbPairOf = tmplId => tmplId && mbPairs(active).find(g => g.i?.tmplId === tmplId && (mine(g.p.u) || g.sure));
function mbKeep(g) {
  return ask(`Cette recette paie ${mine(g.p.u) ? 'ta part' : 'la part de ' + mbWho(g.p)} de « ${g.t.name} ». La supprimer seule créerait un écart : change plutôt les parts de la charge.`, { ok: 'Voir les parts', title: 'Recette liée à une charge partagée' }).then(y => y && mbDialog(g.t.tmplId));
}
const mbGapBtn = g => `data-a="mb-fix" data-id="${esc(g.C)}" data-v="${esc(g.t.tmplId)}" data-u="${esc(g.p.u)}"`;
const mbGapTag = t => mbBusy ? '' : mbPairs(active).filter(g => g.k && g.t.tmplId === t.tmplId).map(g => `<span class="xtag" style="color:var(--warn)">⚠ ${g.k === 'amt' ? 'Recette à corriger' : 'Recette manquante'} (${esc(mbWho(g.p))})</span>`).join('');
function mbGapHTML() {
  return mbGaps().map(g => { const me = mine(g.p.u), who = me ? 'Ta part' : 'La part de ' + esc(mbWho(g.p)), c = esc(ACC[g.C].name);
    const say = g.k === 'lost' ? `${who} (${eur(g.p.amt)}) est acceptée, mais ton virement n’existe plus` : g.k === 'amt' ? `${who} est de ${eur(g.p.amt)}, mais la recette est de ${eur(num(g.i.amount))}` : `${who} (${eur(g.p.amt)}) est acceptée, mais sa recette manque`;
    return `<div class="row mbgap" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">⚠️</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(g.t.name)}</b> · ${c}</span><span class="rs" style="white-space:normal">${say}</span></span>
      <span class="chips"><button class="btn sm p" ${mbGapBtn(g)}>${g.k === 'amt' ? 'Corriger la recette' : g.k === 'lost' ? 'Recréer le virement' : 'Recréer la recette'}</button></span></div>`; }).join('');
}
async function mbFix(C, tid, u) {
  const g = mbPairs(C).find(x => x.t.tmplId === tid && x.p.u === u); if (!g?.k) return toast('Déjà réglé ✓'); if (g.k === 'lost') return mbAskDialog(C, tid, 1); if (mbBusy) return; mbBusy = true;
  const amt = num(g.p.amt), t = g.t, L = g.L;
  try {
    if (g.k === 'amt') await accTx(C, (o, M) => { const i = o.templates.incomes.find(x => x.tmplId === g.i.tmplId); if (!i) return; i.amount = amt; M.forEach(m => m.incomes.forEach(e => { if (e.tmplId === i.tmplId && e.status !== 'Reçu') e.amount = amt; })); });
    else {
      const paid = L ? await mbPaid(L) : [], x = L ? { kind: 'acc', acc: L.acc, accName: ACC[L.acc].name, auto: true, rid: L.t.xfer.rid } : { kind: 'acc', acc: '', accName: mbWho(g.p), auto: true, rid: uid() };
      const i = { tmplId: uid(), name: t.name, amount: amt, date: t.date || '', isDivided: false, xfer: x, ...(L ? {} : { mbp: mbpKey(tid, u) }), ...(t.every > 1 ? { every: t.every, anchor: t.anchor } : {}), ...(t.site ? { site: t.site } : {}), ...(t.img ? { img: t.img } : {}) };
      await accTx(C, (o, M, K) => { o.templates.incomes.push(i); M.forEach((m, n) => { if (!inRange(i, K[n])) return;
        // la ligne déjà reçue, restée sans récurrence, est reprise au lieu d'être doublée
        const e = m.incomes.find(z => !z.tmplId && z.xfer?.kind === 'acc' && (L ? z.xfer.rid === x.rid : norm(z.name) === norm(t.name) && Math.abs(num(z.amount) - amt) < .005 && !allAccs().includes(z.xfer.acc)));
        if (e) { e.tmplId = i.tmplId; e.isFixed = true; } else m.incomes.unshift({ ...instance('incomes', i), ...(paid.includes(K[n]) ? { status: 'Reçu' } : {}) }); }); });
    }
    toast(`✓ ${t.name} : ${g.k === 'amt' ? 'recette corrigée' : 'recette recréée'}`);
  } finally { mbBusy = false; render(); }
}
// Mois (≥ ce mois-ci) où mon virement est déjà payé
async function mbPaid(L) {
  const M = L.acc === active ? monthsFrom(nowK()).map(k => [k, S.months[k]]) : (await monthCol(L.acc).get()).docs.filter(d => d.id >= nowK()).map(d => [d.id, parseSafe(d.data().data)]);
  return M.filter(([, m]) => m.expenses.some(e => e.tmplId === L.t.tmplId && e.status === 'Payé')).map(([k]) => k);
}
// Retire une recette recréée par un autre membre (ce qui est reçu reste)
async function mbDrop(C, key) {
  const hit = i => i.mbp && (i.mbp === key || (key.endsWith('|') && i.mbp.startsWith(key))); if (!(shfTpl(C).incomes || []).some(hit)) return;
  return accTx(C, (o, M) => { const D = o.templates.incomes.filter(hit).map(i => i.tmplId); o.templates.incomes = o.templates.incomes.filter(i => !hit(i)); M.forEach(m => m.incomes = m.incomes.filter(e => !D.includes(e.tmplId) || e.status === 'Reçu')); });
}
// En tâche de fond, pour mes parts seulement : relie la recette recréée à mon virement, et note que je vire moi-même (nx)
async function mbTidy() {
  if (mbBusy || !mbRead()) return;
  for (const C of allAccs().filter(a => isShared(a))) for (const { t, p, L } of mbPairs(C).filter(g => mine(g.p.u) && g.L)) {
    const key = mbpKey(t.tmplId, p.u), N = shfTpl(C).incomes || [], i = N.find(x => x.mbp === key), rid = L.t.xfer?.rid;
    if (L.t.nc && !p.nx) await mbEdit(C, t.tmplId, x => { const q = mbMe(x); if (q) q.nx = 1; });
    if (!i) continue; if (!rid || N.some(x => x.xfer?.rid === rid)) { await mbDrop(C, key); continue; }
    const paid = await mbPaid(L);
    await accTx(C, (o, M, K) => { const x = o.templates.incomes.find(z => z.mbp === key); if (!x) return; const X = { acc: L.acc, accName: ACC[L.acc].name, rid }; Object.assign(x.xfer, X); delete x.mbp;
      M.forEach((m, n) => m.incomes.forEach(e => { if (e.tmplId !== x.tmplId) return; if (e.xfer) Object.assign(e.xfer, X); delete e.mbp; if (paid.includes(K[n])) e.status = 'Reçu'; })); });
  }
}
