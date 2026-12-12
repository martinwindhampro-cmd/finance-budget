/* ============================== SANTÉ DES DONNÉES · ABONNEMENTS DÉTECTÉS · RÈGLES DE CATÉGORIES ==============================
   • Règles : « le libellé contient X → catégorie Y » (S.catRules = [{id, w, cat}]) ; autoCat() les consulte en premier.
   • Abonnements détectés : achats qui reviennent à l'identique (≥ 3 mois, ou 2 fois à un an d'écart), pas encore en charge fixe.
   • Santé : une liste de vérifications (healthChecks) avec, pour chacune, le bouton qui règle le point.                         */

/* ---------- Règles de catégories ---------- */
const catRules = () => (Array.isArray(S.catRules) ? S.catRules : []).filter(r => r && r.w && S.categories.includes(r.cat));
function ruleCat(name) {                       // la règle au mot le plus long gagne (« carrefour city » avant « carrefour »)
  const q = norm(name); if (q.length < 2) return null;
  let best = null;
  catRules().forEach(r => { const w = norm(r.w).trim(); if (w && q.includes(w) && (!best || w.length > best.w.length)) best = { w, cat: r.cat }; });
  return best ? best.cat : null;
}
// Anciens mouvements rangés dans « Autre » (ou sans catégorie) que les règles classeraient
function ruleTargets() {
  const out = [];
  Object.keys(S.months).forEach(k => {
    const m = S.months[k]; if (isDraft(m)) return;
    m.expenses.forEach(e => {
      if (e.xfer || e.nc || e.debt || e.isFixed || (e.cat && e.cat !== 'Autre')) return;
      const c = ruleCat(e.name); if (c && c !== e.cat) out.push({ k, id: e.id, cat: c });
    });
  });
  return out;
}
function ruleAdd() {
  const w = ($('rule-w')?.value || '').trim().slice(0, 40), cat = $('rule-c')?.value;
  if (norm(w).trim().length < 2) return toast('Écris un mot d’au moins 2 lettres');
  if (/[<>"]/.test(w)) return toast('Caractères non permis');
  if (!S.categories.includes(cat)) return toast('Choisis une catégorie');
  mutate(() => { S.catRules = (S.catRules || []).filter(r => norm(r.w).trim() !== norm(w).trim()).concat([{ id: uid(), w, cat }]); }, 'Règle ajoutée : « ' + w + ' » → ' + cat);
}
function ruleDel(id) { mutate(() => { S.catRules = (S.catRules || []).filter(r => r.id !== id); if (!S.catRules.length) delete S.catRules; }, 'Règle retirée'); }
async function ruleApply() {
  const L = ruleTargets(); if (!L.length) return toast('Rien à classer');
  if (!await ask(L.length + ' mouvement' + (L.length > 1 ? 's' : '') + ' rangé' + (L.length > 1 ? 's' : '') + ' dans « Autre » vont changer de catégorie, d’après tes règles. Tu pourras annuler juste après.', { ok: 'Classer', title: 'Classer d’après tes règles' })) return;
  mutate(() => { L.forEach(t => { const x = S.months[t.k]?.expenses.find(y => y.id === t.id); if (x) x.cat = t.cat; }); }, L.length + ' mouvement' + (L.length > 1 ? 's' : '') + ' classé' + (L.length > 1 ? 's' : ''));
}
function rulesCardHTML() {
  const R = catRules(), n = ruleTargets().length;
  return `<section class="card" id="catrules" style="flex:1 1 300px;align-self:flex-start;display:flex;flex-direction:column;gap:10px"><h2>Règles de catégories</h2>
    <p class="note">Quand le libellé d’un achat contient ce mot, la catégorie est choisie toute seule : à la saisie et dans le relevé bancaire.</p>
    ${R.length ? R.map(r => `<div class="row" style="padding:4px 0"><span class="rt"><span class="rn">« ${esc(r.w)} »</span><span class="rs">→ ${esc(r.cat)}</span></span><button class="x" data-a="rule-del" data-id="${esc(r.id)}" title="Retirer la règle" aria-label="Retirer la règle ${esc(r.w)}">${svg('trash', 17)}</button></div>`).join('') : '<p class="note">Aucune règle pour l’instant. Exemple : « carrefour » → Alimentation.</p>'}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="in" id="rule-w" maxlength="40" placeholder="Mot du libellé, ex. carrefour" aria-label="Mot du libellé" style="flex:1 1 160px"><select class="in" id="rule-c" aria-label="Catégorie" style="flex:1 1 130px">${S.categories.map(c => `<option>${esc(c)}</option>`).join('')}</select><button class="btn p" data-a="rule-add">Ajouter</button></div>
    ${n ? `<button class="btn sm" data-a="rule-apply" style="align-self:flex-start">Classer ${n} ancien${n > 1 ? 's' : ''} mouvement${n > 1 ? 's' : ''} « Autre »</button>` : ''}
  </section>`;
}

/* ---------- Abonnements détectés ---------- */
// Commerces où l'on revient souvent pour le même prix sans être abonné. Ne s'applique pas si l'achat est rangé dans une catégorie « de prélèvement » ou connu du catalogue.
const SHOP_RE = /\b(boulangerie|patisserie|boucherie|poissonnerie|primeur|epicerie|marche|courses|supermarche|hypermarche|carrefour|leclerc|lidl|aldi|auchan|intermarche|monoprix|franprix|pharmacie|cinema|cine|restaurant|resto|cafe|bar|brasserie|pizza|pizzeria|kebab|sandwich|mcdo|mcdonald|burger|essence|carburant|gazole|diesel|peage|parking|tabac|presse|coiffeur|retrait)\b/;
const BILL_CATS = ['Abonnement', 'Assurance', 'Banque', 'Logement', 'Énergie'];
function everydayBuy(e) {
  if (BILL_CATS.includes(e.cat) || (typeof catFind === 'function' && catFind(e.name))) return false;
  return e.cat === 'Alimentation' || SHOP_RE.test(subKey(e.name));
}
const subKey = s => norm(s).replace(/[0-9]+/g, ' ').replace(/[^a-z ]+/g, ' ').replace(/\b(cb|carte|prlv|prelevement|vir|paiement|achat|sepa|facture|fact|ref)\b/g, ' ').replace(/\s+/g, ' ').trim();
function detectSubs() {
  if (isSavAcc()) return [];
  const nk = nowK(), from = shiftK(nk, -13), hist = new Map();
  Object.keys(S.months).sort().forEach(k => {
    if (k < from || k > nk) return; const m = S.months[k]; if (isDraft(m)) return;
    m.expenses.forEach(e => {
      if (e.isFixed || e.tmplId || e.xfer || e.nc || e.debt || e.split || e.fx || !e.name || !(num(e.amount) > 0)) return;
      const key = subKey(e.name); if (key.length < 3 || everydayBuy(e)) return;
      const h = hist.get(key) || { key, ev: [] }; h.ev.push({ k, a: num(e.amount), d: parseInt(e.date) || 0, name: e.name, cat: e.cat }); hist.set(key, h);
    });
  });
  const known = S.templates.expenses.map(t => subKey(t.name)).filter(Boolean), ign = new Set(S.subIgn || []), out = [];
  hist.forEach(h => {
    if (ign.has(h.key) || known.some(x => x === h.key || (x.length >= 4 && h.key.includes(x)) || (h.key.length >= 4 && x.includes(h.key)))) return;
    const ks = [...new Set(h.ev.map(x => x.k))].sort(); if (ks.length < 2) return;
    if (ks.some(k => h.ev.filter(x => x.k === k).length > 2)) return;                  // plusieurs achats par mois : pas un abonnement
    const amts = h.ev.map(x => x.a).sort((a, b) => a - b), med = amts[Math.floor(amts.length / 2)];
    if (amts.filter(a => Math.abs(a - med) <= Math.max(0.2, med * 0.02)).length < Math.ceil(amts.length * 0.75)) return;   // un abonnement coûte le même prix à chaque fois
    const dd = h.ev.map(x => x.d).filter(Boolean).sort((a, b) => a - b);
    if (dd.length >= 3 && Math.min(dd[dd.length - 1] - dd[0], dd[0] + 31 - dd[dd.length - 1]) > 4) return;      // prélevé à peu près le même jour du mois
    const gaps = ks.slice(1).map((k, i) => kIndex(k) - kIndex(ks[i]));
    const every = [1, 2, 3, 6, 12].find(d => gaps.filter(g => g === d || (d === 1 && g === 2)).length >= Math.ceil(gaps.length * 0.75)); if (!every) return;
    if (ks.length < (every >= 12 ? 2 : 3)) return;
    const lastK = ks[ks.length - 1]; if (kIndex(nk) - kIndex(lastK) > every + 1) return;   // plus rien depuis longtemps : résilié
    const evs = h.ev.slice().sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.d - b.d), last = evs[evs.length - 1];
    const days = evs.map(x => x.d).filter(Boolean).sort((a, b) => a - b), day = days.length ? String(days[Math.floor(days.length / 2)]) : '';
    const cat = S.categories.includes(last.cat) && last.cat !== 'Autre' ? last.cat : (S.categories.includes('Abonnement') ? 'Abonnement' : last.cat || 'Autre');
    out.push({ key: h.key, name: last.name, cat, amount: last.a, every, day, n: ks.length, last: lastK, yearly: Math.round(last.a * 12 / every * 100) / 100 });
  });
  out.forEach(x => { x.known = typeof catFind === 'function' ? catFind(x.name) : null; });
  return out.sort((a, b) => b.yearly - a.yearly).slice(0, 8);
}
// Abonnements du catalogue de l'administrateur : proposés dès UN achat reconnu (et un montant plausible), sans attendre trois mois d'historique
function detectKnown() {
  if (isSavAcc() || typeof catFind !== 'function' || !CATIDX.length) return [];
  const nk = nowK(), from = shiftK(nk, -13), ign = new Set(S.subIgn || []), by = new Map();
  const have = new Set(S.templates.expenses.map(t => { const m = catFind(t.name); return m ? m.id : ''; }).filter(Boolean));
  Object.keys(S.months).sort().forEach(k => {
    if (k < from || k > nk) return; const m = S.months[k]; if (isDraft(m)) return;
    m.expenses.forEach(e => {
      if (e.isFixed || e.tmplId || e.xfer || e.nc || e.debt || e.split || e.fx || !e.name || !(num(e.amount) > 0)) return;
      const ent = catFind(e.name); if (!ent || have.has(ent.id)) return;
      if (ent.price > 0 && Math.abs(num(e.amount) - ent.price) > ent.price * 0.25) return;       // montant très différent du prix habituel : sûrement autre chose (un achat Amazon, un cadeau…)
      const g = by.get(ent.id) || { ent, ev: [] }; g.ev.push({ k, a: num(e.amount), d: parseInt(e.date) || 0, name: e.name, cat: e.cat }); by.set(ent.id, g);
    });
  });
  const out = [];
  by.forEach(g => {
    const evs = g.ev.slice().sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.d - b.d), last = evs[evs.length - 1], key = subKey(last.name) || 'cat:' + g.ent.id;
    if (evs.some(x => ign.has(subKey(x.name))) || ign.has('cat:' + g.ent.id)) return;
    if (kIndex(nk) - kIndex(last.k) > g.ent.every + 1) return;                                     // plus rien depuis longtemps : résilié
    const ks = [...new Set(evs.map(x => x.k))];
    out.push({ key, name: g.ent.name, cat: catCatOk(g.ent.cat), amount: last.a, every: g.ent.every, day: last.d ? String(last.d) : '', n: ks.length, last: last.k, yearly: Math.round(last.a * 12 / g.ent.every * 100) / 100, known: g.ent, site: g.ent.site });
  });
  return out;
}
function subList() {
  const D = detectSubs(), K = detectKnown().filter(x => !D.some(d => d.known && d.known.id === x.known.id));
  return D.concat(K).sort((a, b) => b.yearly - a.yearly).slice(0, 10);
}
function subAdd(key) {
  const d = subList().find(x => x.key === key); if (!d) return;
  const t = { tmplId: uid(), date: d.day, cat: d.cat, name: d.known ? d.known.name : d.name, amount: d.amount, isDivided: false };
  if (d.known && d.known.site) t.site = d.known.site;                   // abonnement connu : nom propre et logo du catalogue
  if (d.every > 1) { t.every = d.every; t.anchor = d.last; }
  const from = d.last >= nowK() ? shiftK(nowK(), 1) : nowK();           // déjà noté ce mois-ci : la charge fixe commence le mois suivant (pas de doublon)
  $('subs-dlg')?.close();
  mutate(() => tplAdd('expenses', t, from), '« ' + d.name + ' » ajouté aux charges fixes');
}
function subIgnore(key) { mutate(() => { S.subIgn = (S.subIgn || []).concat([key]); }, 'Ignoré : cet achat ne sera plus proposé'); }
function detSubsHTML() {
  const L = subList(); if (!L.length) return '';
  const tot = sum(L, x => x.yearly);
  return `<section class="card" id="detsubs" style="display:flex;flex-direction:column;gap:6px"><div class="ch"><h2>Abonnements détectés <span class="uptag">${L.length}</span></h2><b class="num">≈ ${eur0(tot)} / an</b></div>
    <p class="note">Des achats qui reviennent à l’identique mais ne sont pas dans tes charges fixes. Les ajouter les compte à l’avance dans ton « reste à vivre ».</p>
    ${L.map(x => `<div style="display:flex;flex-direction:column;gap:6px;padding:10px 0;border-top:1px solid var(--line)"><span class="rt"><span class="rn">${esc(x.known ? x.known.name : x.name)}${x.known ? ' <span class="uptag">connu</span>' : ''}</span><span class="rs" style="white-space:normal">${eur(x.amount)} · ${x.every > 1 ? esc(freqLabel(x.every).toLowerCase()) : 'chaque mois'}${x.day ? ' vers le ' + esc(x.day) : ''} · vu ${x.n} fois · ≈ ${eur(x.yearly)} / an${x.known && x.known.price && Math.abs(x.amount - x.known.price) > 0.5 ? ' · prix habituel ' + eur(x.known.price) : ''}</span></span>
      <span style="display:flex;gap:8px"><button class="btn sm p" data-a="sub-add" data-id="${esc(x.key)}">Ajouter aux charges fixes</button><button class="btn sm" data-a="sub-ign" data-id="${esc(x.key)}">Ignorer</button></span></div>`).join('')}
  </section>`;
}

/* ---------- Santé des données ---------- */
function healthChecks() {
  const L = [], nk = nowK(), C = (id, st, t, d, act) => L.push({ id, st, t, d, act });
  const hm = t => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const real = Object.keys(S.months).filter(k => !isDraft(S.months[k])).sort();
  // 1. Synchronisation
  const st = syncState();
  if (st === 'ok') C('sync', 'ok', 'Synchronisation', 'Tout est envoyé : tes appareils voient les mêmes données.');
  else if (st === 'wait') C('sync', 'info', 'Synchronisation', navigator.onLine === false ? 'Hors ligne : tes modifications partiront au retour du réseau.' : 'Envoi en cours…');
  else C('sync', 'warn', 'Synchronisation en échec', 'Tes dernières modifications ne sont pas encore en ligne (' + sy.err + ').', { label: 'Réessayer', attrs: 'data-a="sync"' });
  // 2. Sauvegarde
  if (bkState.ok === false) C('bk', 'warn', 'Sauvegarde impossible', 'La dernière copie de secours a échoué (' + bkState.err + ').', { label: 'Réessayer', attrs: 'data-a="bk-now"' });
  else if (bkState.ok) C('bk', 'ok', 'Sauvegarde', 'Dernière copie : ' + hm(bkState.at) + '.');
  else C('bk', 'info', 'Sauvegarde', 'Pas encore de copie faite depuis l’ouverture de l’application.', { label: 'Sauvegarder', attrs: 'data-a="bk-now"' });
  // 3. Version
  if (remoteNum > APP_NUM || (S.minV || 0) > APP_NUM) C('ver', 'warn', 'Application pas à jour', 'Une version plus récente est en ligne : recharge pour en profiter (et éviter les écarts entre appareils).', { label: 'Recharger', attrs: 'data-a="reload"' });
  else C('ver', 'ok', 'Application à jour', APP_VERSION + '.');
  // 4. Taille
  let big = 0, bigName = '';
  try { big = metaOf(S).length; bigName = 'les réglages'; real.forEach(k => { const n = JSON.stringify(S.months[k]).length; if (n > big) { big = n; bigName = mlab(k); } }); } catch (e) {}
  const kb = Math.round(big / 1024);
  if (big > 700000) C('size', 'warn', 'Un document devient très gros', bigName + ' pèse ' + kb + ' Ko sur 1 024 Ko permis. Au-delà, l’enregistrement serait refusé : exporte tes données et nettoie les vieux éléments.', { label: 'Exporter', attrs: 'data-a="export"' });
  else C('size', 'ok', 'Taille des données', 'Le plus gros document fait ' + kb + ' Ko (limite : 1 024 Ko).');
  // 5. Solde vérifié avec la banque
  const setK = real.filter(k => k <= nk && S.months[k].bankBalance != null).pop();
  if (!setK) C('bal', 'info', 'Solde jamais vérifié avec ta banque', 'Les soldes sont calculés depuis le début : une petite erreur ancienne se propage. Recopie une fois le solde de ta banque.', { label: 'Saisir le solde', attrs: 'data-a="bank"' });
  else if (kIndex(nk) - kIndex(setK) > 3) C('bal', 'info', 'Solde à revérifier', 'Dernier solde recopié depuis ta banque : ' + mlab(setK).toLowerCase() + '.', { label: 'Vérifier', attrs: 'data-a="bank"' });
  else C('bal', 'ok', 'Solde vérifié', 'Recopié depuis ta banque en ' + mlab(setK).toLowerCase() + '.');
  // 6. Relevé du mois précédent
  const pk = shiftK(nk, -1), pm = S.months[pk];
  if (featOn('releve') && pm && !isDraft(pm) && pm.expenses.length >= 3 && !isSavAcc()) {
    const r = pm.rec || {};
    if (!r.at) C('stm', 'info', 'Relevé de ' + mlab(pk).toLowerCase() + ' pas pointé', 'Dépose le relevé de ta banque pour vérifier que rien ne manque.', { label: 'Pointer', attrs: 'data-view="releves"' });
    else if (!r.done && (r.todo || r.gap)) C('stm', 'warn', 'Relevé de ' + mlab(pk).toLowerCase() + ' : à finir', (r.todo ? r.todo + ' point(s) à vérifier' : '') + (r.todo && r.gap ? ' · ' : '') + (r.gap ? 'écart de ' + eur(c2e(Math.abs(r.gap))) : '') + '.', { label: 'Terminer', attrs: 'data-view="releves"' });
    else C('stm', 'ok', 'Relevé de ' + mlab(pk).toLowerCase(), 'Pointé avec ta banque.');
  }
  // 7. Paiements passés jamais cochés
  let late = 0; [nk, shiftK(nk, -1), shiftK(nk, -2)].forEach(k => { const m = S.months[k]; if (!m || isDraft(m)) return; late += m.expenses.filter(x => !x.xfer && dueState(x, 'expenses', k) === 'late').length; });
  if (late) C('late', 'warn', late + ' paiement' + (late > 1 ? 's' : '') + ' en retard', 'Date passée mais pas marqué' + (late > 1 ? 's' : '') + ' « Payé ». Ils pèsent sur ton « reste à payer ».', { label: 'Voir', attrs: 'data-a="flt" data-go="mouvements" data-v="todo"' });
  else C('late', 'ok', 'Aucun paiement en retard', 'Tout ce qui est passé est marqué payé.');
  // 8. Sans catégorie · 9. Doublons probables (3 derniers mois)
  let none = 0; const dup = new Map();
  [nk, shiftK(nk, -1), shiftK(nk, -2)].forEach(k => { const m = S.months[k]; if (!m || isDraft(m)) return;
    m.expenses.forEach(e => {
      if (!e.xfer && !e.nc && !e.debt && !e.isFixed && (!e.cat || e.cat === 'Autre')) none++;
      if (!e.isFixed && !e.xfer && e.date) { const key = k + '|' + norm(e.name) + '|' + num(e.amount) + '|' + e.date; dup.set(key, (dup.get(key) || []).concat([e])); }
    }); });
  if (none) C('cat', 'info', none + ' mouvement' + (none > 1 ? 's' : '') + ' sans vraie catégorie', 'Rangé' + (none > 1 ? 's' : '') + ' dans « Autre » : tes camemberts sont moins justes. Une règle classe les prochains tout seul.', { label: 'Créer une règle', attrs: 'data-view="parametres" data-pt="compte"' });
  else C('cat', 'ok', 'Catégories', 'Tes mouvements récents sont bien rangés.');
  const dups = [...dup.values()].filter(v => v.length > 1);
  if (dups.length) C('dup', 'warn', dups.length + ' doublon' + (dups.length > 1 ? 's' : '') + ' probable' + (dups.length > 1 ? 's' : ''), 'Même libellé, même montant, même jour : ' + dups.slice(0, 3).map(v => '« ' + v[0].name + ' » ' + eur(v[0].amount) + ' le ' + v[0].date).join(' · ') + '.', { label: 'Voir', attrs: 'data-view="mouvements"' });
  // 10. Demandes en attente · 11. Abonnements
  let pend = 0; try { pend = payConfirmsForMe().length + xfUnknown().length; } catch (e) {}
  if (pend) C('pend', 'info', pend + ' demande' + (pend > 1 ? 's' : '') + ' à traiter', 'Quelqu’un attend ta réponse (remboursement ou virement).', { label: 'Ouvrir', attrs: 'data-view="messages"' });
  const ds = subList();
  if (ds.length) C('subs', 'info', ds.length + ' abonnement' + (ds.length > 1 ? 's' : '') + ' non suivi' + (ds.length > 1 ? 's' : ''), 'Des achats ressemblent à des abonnements absents de tes charges fixes (≈ ' + eur0(sum(ds, x => x.yearly)) + ' par an).', { label: 'Voir', attrs: 'data-a="subs-open"' });
  if (ds.length) L[L.length - 1].quiet = true;                                     // simple rappel : ne fait pas grimper la pastille
  return L;
}
const healthCount = () => { try { return healthChecks().filter(x => x.st !== 'ok' && !x.quiet).length; } catch (e) { return 0; } };
function healthHTML() {
  const L = healthChecks(), todo = L.filter(x => x.st !== 'ok'), count = todo.filter(x => !x.quiet).length, ic = { ok: '✓', warn: '⚠', info: 'ℹ' };
  const row = x => `<div class="hrow ${x.st}"><span class="hic" aria-hidden="true">${ic[x.st]}</span><span class="rt"><b>${esc(x.t)}</b><small>${esc(x.d)}</small></span>${x.act ? `<button class="btn sm" ${x.act.attrs}>${esc(x.act.label)}</button>` : ''}</div>`;
  return `<section class="card" id="health" style="display:flex;flex-direction:column;gap:4px"><h2>Santé des données</h2>
    <p class="note" style="font-weight:700;color:var(${L.some(x => x.st === 'warn') ? '--warn' : count ? '--ink2' : '--ok'})">${count ? count + ' point' + (count > 1 ? 's' : '') + ' à regarder' : '✓ Tout est en ordre'}</p>
    ${todo.map(row).join('')}
    <details><summary class="note" style="cursor:pointer;padding:6px 0">Voir ce qui va bien (${L.length - todo.length})</summary>${L.filter(x => x.st === 'ok').map(row).join('')}</details>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-a="diag">Copier le diagnostic</button></div>
    <small class="note">Rien ici n’envoie tes données ailleurs : les vérifications sont faites sur ton appareil.</small>
  </section>`;
}

/* ---------- Actions (branchées dans app4.js) ---------- */
function nvAction(a, b) {
  switch (a) {
    case 'rule-add': return ruleAdd();
    case 'rule-del': return ruleDel(b.dataset.id);
    case 'rule-apply': return ruleApply();
    case 'sub-add': return subAdd(b.dataset.id);
    case 'sub-ign': return subIgnore(b.dataset.id);
    case 'cat-add': return catAdd(b.dataset.id);
    case 'subs-open': return subsOpen();
    case 'help-open': return helpOpen();
  }
}
