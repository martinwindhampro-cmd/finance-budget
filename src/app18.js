
/* ============================== VOYAGES À PLUSIEURS ==============================
   S.trips = [{ id, name, from, to (AAAA-MM-JJ), cur, budget (€, pour ma part), self (qui je suis), people:[{id,name}],
                ext:[{id,date,label,amount (€),fx?,cat,by,for[],pay?}] }]
   • Mes dépenses restent dans mon compte ; elles portent seulement « trip » (et « tripFor » si elles ne concernent pas tout le monde).
   • « ext » : ce que les amis ont payé (ou les remboursements « pay ») : rien ne change dans mon compte.
   Les amis n'ont pas besoin de l'appli : un récapitulatif se copie et s'envoie.                                        */
const trips = () => S.trips = S.trips || [];
const tripById = id => trips().find(t => t.id === id);
const isoShift = (iso, n) => { const [y, m, d] = iso.split('-').map(Number), x = new Date(y, m - 1, d + n); return mkey(x) + '-' + String(x.getDate()).padStart(2, '0'); };
const tripActive = (day = todayISO()) => trips().find(t => t.from && t.to && day >= t.from && day <= t.to) || null;
const pname = (t, id) => t.people.find(p => p.id === id)?.name || '?';
const dmyShort = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';

// Mes dépenses rattachées au voyage (tous les mois du compte)
function tripMine(t) {
  const out = [];
  Object.keys(S.months).sort().forEach(k => { if (isDraft(S.months[k])) return; S.months[k].expenses.forEach(e => {
    if (e.trip === t.id && !e.nc) out.push({ id: e.id, k, mine: true, date: k + '-' + String(e.date || 1).padStart(2, '0'), label: e.name || e.cat, amount: num(e.amount), fx: e.fx, cat: e.cat, by: t.self, for: e.tripFor });
  }); });
  return out;
}
const tripItems = t => tripMine(t).concat(t.ext || []).sort((a, b) => a.date < b.date ? 1 : -1);
const tripWho = (t, i) => { const L = (i.for || []).filter(id => t.people.some(p => p.id === id)); return L.length ? L : t.people.map(p => p.id); };
// Calcul en centimes entiers : les parts font toujours exactement le total
function tripBalances(t) {
  const paid = {}, share = {}, net = {};
  t.people.forEach(p => { paid[p.id] = 0; share[p.id] = 0; net[p.id] = 0; });
  let spent = 0, local = 0, turn = 0;
  const rate = t.cur && t.cur !== 'EUR' ? fxRate(t.cur) : null;
  tripItems(t).slice().reverse().forEach(i => {
    const cents = Math.round(num(i.amount) * 100), who = tripWho(t, i), by = t.people.some(p => p.id === i.by) ? i.by : t.self;
    net[by] += cents; paid[by] += i.pay ? 0 : cents;
    const base = Math.floor(cents / who.length), rest = cents - base * who.length;
    who.forEach((id, n) => { const part = base + (((n - turn % who.length + who.length) % who.length) < rest ? 1 : 0); net[id] -= part; if (!i.pay) share[id] += part; });
    turn += rest;
    if (!i.pay) { spent += cents; if (rate || i.fx?.cur === t.cur) local += i.fx && i.fx.cur === t.cur ? num(i.fx.amt) : num(i.amount) * rate; }
  });
  const euros = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / 100]));
  return { spent: spent / 100, local: Math.round(local * 100) / 100, paid: euros(paid), share: euros(share), net: euros(net) };
}
// Le moins de virements possible pour que chacun soit quitte
function tripSettle(t) {
  const net = tripBalances(t).net, L = Object.entries(net).map(([id, v]) => ({ id, c: Math.round(v * 100) })).filter(x => x.c);
  const owe = L.filter(x => x.c < 0).sort((a, b) => a.c - b.c), due = L.filter(x => x.c > 0).sort((a, b) => b.c - a.c), out = [];
  let i = 0, j = 0;
  while (i < owe.length && j < due.length) {
    const v = Math.min(-owe[i].c, due[j].c); out.push({ from: owe[i].id, to: due[j].id, amount: v / 100 });
    owe[i].c += v; due[j].c -= v; if (!owe[i].c) i++; if (!due[j].c) j++;
  }
  return out;
}
const tripDays = t => { if (!t.from) return 1; const end = t.to && t.to < todayISO() ? t.to : todayISO(); return end < t.from ? 1 : Math.round((new Date(end + 'T12:00') - new Date(t.from + 'T12:00')) / 864e5) + 1; };
function tripRecap(t) {
  const b = tripBalances(t), S_ = tripSettle(t);
  return ['✈️ ' + t.name + (t.from ? ' (' + dmyShort(t.from) + ' – ' + dmyShort(t.to) + ')' : ''),
    'Total : ' + eur(b.spent) + (b.local && t.cur !== 'EUR' ? ' (≈ ' + fxFmt(b.local, t.cur) + ')' : ''),
    ...t.people.map(p => '• ' + p.name + ' : part ' + eur(b.share[p.id]) + ', a payé ' + eur(b.paid[p.id])),
    S_.length ? 'Pour être quittes :' : 'Tout le monde est quitte ✓', ...S_.map(s => '→ ' + pname(t, s.from) + ' doit ' + eur(s.amount) + ' à ' + pname(t, s.to))].join('\n').replace(/\s(?<!\n)/g, ' ');
}

/* ---------- Modifications ---------- */
const tripEdit = (id, fn, msg) => mutate(() => { const t = tripById(id); if (t) fn(t); }, msg);
const tripAddExt = (id, x) => tripEdit(id, t => { (t.ext = t.ext || []).push(Object.assign({ id: uid(), date: todayISO() }, x)); }, x.pay ? 'Remboursement noté' : 'Dépense ajoutée au voyage');
function expenseById(id) { for (const k of Object.keys(S.months)) { const e = S.months[k].expenses.find(x => x.id === id); if (e) return e; } return null; }
function tripDelete(id) {
  mutate(() => { Object.values(S.months).forEach(m => m.expenses.forEach(e => { if (e.trip === id) { delete e.trip; delete e.tripFor; } })); S.trips = trips().filter(t => t.id !== id); }, 'Voyage supprimé · tes dépenses restent dans ton compte');
  UI.trip = null; render();
}
function tripDialog(id) {
  const t = id && tripById(id), curs = curAll();
  formDialog({ title: t ? 'Modifier · ' + t.name : '✈️ Nouveau voyage', ok: t ? 'Enregistrer' : 'Créer le voyage',
    fields: [{ id: 'name', label: 'Nom', value: t?.name || '', ph: 'ex. Roumanie' }, { id: 'from', label: 'Du (AAAA-MM-JJ)', value: t?.from || todayISO() }, { id: 'to', label: 'Au (AAAA-MM-JJ)', value: t?.to || isoShift(todayISO(), 7) },
      { id: 'cur', label: 'Monnaie sur place', type: 'select', options: curs, value: t?.cur || 'EUR' }, { id: 'budget', label: 'Mon budget en € (facultatif, pour ma part)', type: 'num', value: t?.budget || '' },
      { id: 'people', label: 'Qui participe ? (prénoms séparés par des virgules, toi en premier)', value: t ? t.people.map(p => p.name).join(', ') : meName() + ', ', hint: 'Tes amis n\'ont pas besoin de l\'appli.' }],
    onDelete: t ? () => { ask('Supprimer le voyage « ' + t.name + ' » ? Tes dépenses restent dans ton compte ; celles payées par les autres sont effacées.', { ok: 'Supprimer', danger: 1 }).then(yes => yes && tripDelete(t.id)); } : null,
    onSave: r => {
      const names = [...new Map(String(r.people).split(',').map(s => s.trim().slice(0, 30)).filter(Boolean).map(s => [norm(s), s])).values()];
      const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
      if (!String(r.name).trim()) { toast('Donne un nom au voyage'); return false; }
      if (!okDate(r.from) || !okDate(r.to) || r.to < r.from) { toast('Dates à écrire comme 2026-12-24, la fin après le début'); return false; }
      if (!names.length) { toast('Indique au moins une personne'); return false; }
      if (t) {
        const used = new Set(tripItems(t).flatMap(i => [i.by, ...(i.for || [])]));
        const kept = names.map(n => t.people.find(p => norm(p.name) === norm(n)) || { id: uid(), name: n });
        const missing = t.people.filter(p => used.has(p.id) && !kept.some(k => k.id === p.id));
        if (missing.length) { toast(missing[0].name + ' a des dépenses dans ce voyage : garde son prénom'); return false; }
        tripEdit(t.id, x => Object.assign(x, { name: r.name.trim().slice(0, 60), from: r.from, to: r.to, cur: r.cur.slice(0, 3), budget: num(r.budget), people: kept, self: kept.some(p => p.id === x.self) ? x.self : kept[0].id }), 'Voyage mis à jour');
      } else {
        const people = names.map(n => ({ id: uid(), name: n })), nid = uid();
        mutate(() => trips().push({ id: nid, name: r.name.trim().slice(0, 60), from: r.from, to: r.to, cur: r.cur.slice(0, 3), budget: num(r.budget), people, self: people[0].id, ext: [] }), 'Voyage créé ✈️');
        UI.trip = nid;
      }
      render();
    } });
  const sel = $('f_cur'); if (sel) [...sel.options].forEach(o => { o.value = o.textContent; o.textContent = curLabel(o.value); });
}
function tripExtDialog(id) {
  const t = tripById(id); if (!t) return;
  const other = t.people.find(p => p.id !== t.self) || t.people[0];
  formDialog({ title: 'Payé par quelqu\'un · ' + t.name, ok: 'Ajouter', intro: 'Pour ce qu\'un ami a payé. Ton compte ne change pas.',
    fields: [{ id: 'label', label: 'Quoi ?', value: '', ph: 'ex. Hôtel' }, { id: 'amt', label: 'Montant', type: 'num', value: '' }, { id: 'cur', label: 'Monnaie', type: 'select', options: t.cur && t.cur !== 'EUR' ? [t.cur, 'EUR'] : ['EUR'], value: t.cur || 'EUR' },
      { id: 'by', label: 'Qui a payé ?', type: 'select', options: t.people.map(p => p.name), value: other.name },
      { id: 'who', label: 'Pour qui ? (laisser vide = tout le monde)', value: '', ph: t.people.map(p => p.name).join(', ') }],
    onSave: r => {
      const raw = parseAmt($('f_amt').value), rate = r.cur === 'EUR' ? 1 : fxRate(r.cur);
      if (!(raw > 0)) { toast('Indique un montant'); return false; }
      if (!rate) { toast('Taux indisponible : vérifie la connexion'); return false; }
      const by = t.people.find(p => p.name === r.by) || other;
      const names = String(r.who).split(',').map(norm).map(s => s.trim()).filter(Boolean), pour = t.people.filter(p => names.includes(norm(p.name))).map(p => p.id);
      if (names.length !== pour.length) { toast('Un prénom dans « Pour qui » n\'est pas dans le voyage'); return false; }
      const x = { label: String(r.label).trim().slice(0, 80) || 'Dépense', amount: Math.round(raw / rate * 100) / 100, by: by.id };
      if (r.cur !== 'EUR') x.fx = { cur: r.cur.slice(0, 3), amt: raw, rate: Math.round(1 / rate * 1e6) / 1e6, date: FX.date };
      if (pour.length && pour.length < t.people.length) x.for = pour;
      tripAddExt(t.id, x);
    } });
  if (t.cur && t.cur !== 'EUR') fxLoad();
}
function tripLinkDialog(id) {
  const t = tripById(id); if (!t) return;
  const from = isoShift(t.from, -90), L = [];
  Object.keys(S.months).sort().reverse().forEach(k => { if (isDraft(S.months[k])) return; S.months[k].expenses.forEach(e => {
    const d = k + '-' + String(e.date || 1).padStart(2, '0'); if (!e.trip && !e.nc && !e.isFixed && !e.xfer) L.push({ e, d, near: d >= from && d <= isoShift(t.to, 15), inside: d >= t.from && d <= t.to });
  }); });
  L.sort((a, b) => (b.inside - a.inside) || (b.near - a.near) || (a.d < b.d ? 1 : -1));
  const dg = $('dlg'); dg.onclick = null; let all = false, q = '', pour = null;
  const shown = () => L.filter(x => (all || x.near) && (!q || matches(x.e, q))).slice(0, 120);
  const paint = () => {
    const keep = new Set([...dg.querySelectorAll('input[data-tl]:checked')].map(i => i.dataset.tl)), S_ = shown();
    dg.querySelector('#tl-list').innerHTML = S_.map(x => `<label class="chk row"><input type="checkbox" data-tl="${esc(x.e.id)}"${keep.has(x.e.id) ? ' checked' : ''}><span class="rt"><span class="rn">${esc(x.e.name || x.e.cat)}</span><span class="rs">${dmyShort(x.d)} · ${esc(mshort(x.d.slice(0, 7)))}${x.inside ? ' · pendant le voyage' : ''}</span></span><b class="num">${eur(x.e.amount)}</b></label>`).join('') || '<p class="empty">Aucune dépense à rattacher.</p>';
  };
  dg.innerHTML = `<div class="dw"><div class="dh"><h2>Rattacher à « ${esc(t.name)} »</h2><button class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    <p class="note">Coche les dépenses qui comptent dans ce voyage : une par une, ou tout le groupe d'un coup.</p>
    <input class="in" id="tl-q" placeholder="Chercher (libellé, catégorie, montant)" autocomplete="off">
    <div class="chips"><button type="button" class="chip" data-tl-all>Tout cocher / décocher</button><button type="button" class="chip" data-tl-wide>Afficher toutes les dates</button></div>
    ${t.people.length > 1 ? `<div class="fl"><span>Pour qui ?</span><div class="chips" id="tl-for">${t.people.map(p => `<button type="button" class="chip on" data-tl-p="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div></div>` : ''}
    <div id="tl-list" style="display:flex;flex-direction:column;gap:2px;max-height:42vh;overflow:auto"></div>
    <button class="btn p big" data-tl-ok>Rattacher</button></div>`;
  paint();
  dg.oninput = e => { if (e.target.id === 'tl-q') { q = e.target.value; paint(); } };
  dg.onclick = ev => {
    if (ev.target.closest('[data-x]')) return dg.close();
    if (ev.target.closest('[data-tl-wide]')) { all = !all; ev.target.closest('button').textContent = all ? 'Seulement autour du voyage' : 'Afficher toutes les dates'; paint(); return; }
    if (ev.target.closest('[data-tl-all]')) { const bx = [...dg.querySelectorAll('input[data-tl]')], on = bx.some(b => !b.checked); bx.forEach(b => b.checked = on); return; }
    const pb = ev.target.closest('[data-tl-p]');
    if (pb) { pb.classList.toggle('on'); if (!dg.querySelector('[data-tl-p].on')) { pb.classList.add('on'); toast('Garde au moins une personne'); } return; }
    if (!ev.target.closest('[data-tl-ok]')) return;
    const ids = new Set([...dg.querySelectorAll('input[data-tl]:checked')].map(i => i.dataset.tl));
    const sel = [...dg.querySelectorAll('[data-tl-p].on')].map(b => b.dataset.tlP), many = t.people.length > 1 && sel.length < t.people.length;
    dg.close(); if (!ids.size) return;
    mutate(() => Object.values(S.months).forEach(m => m.expenses.forEach(e => { if (ids.has(e.id)) { e.trip = t.id; if (many) e.tripFor = sel; else delete e.tripFor; } })), ids.size + ' dépense(s) rattachée(s)');
  };
  dg.showModal();
}
// Changer « pour qui » d'une de mes dépenses du voyage
function tripForDialog(id, eid) {
  const t = tripById(id), e = expenseById(eid); if (!t || !e) return;
  const cur = new Set(e.tripFor && e.tripFor.length ? e.tripFor : t.people.map(p => p.id));
  const dg = $('dlg'); dg.onclick = null;
  dg.innerHTML = `<div class="dw"><div class="dh"><h2>Pour qui ?</h2><button class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    <p class="note">${esc(e.name || e.cat)} · ${eur(e.amount)}</p><div class="chips">${t.people.map(p => `<button type="button" class="chip${cur.has(p.id) ? ' on' : ''}" data-tl-p="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>
    <button class="btn p big" data-tl-ok>Enregistrer</button></div>`;
  dg.onclick = ev => {
    if (ev.target.closest('[data-x]')) return dg.close();
    const pb = ev.target.closest('[data-tl-p]'); if (pb) return pb.classList.toggle('on');
    if (!ev.target.closest('[data-tl-ok]')) return;
    const sel = [...dg.querySelectorAll('[data-tl-p].on')].map(b => b.dataset.tlP); if (!sel.length) return toast('Garde au moins une personne');
    dg.close(); mutate(() => { const x = expenseById(eid); if (!x) return; if (sel.length === t.people.length) delete x.tripFor; else x.tripFor = sel; }, 'Mis à jour');
  };
  dg.showModal();
}
function tripCopy(id) {
  const t = tripById(id); if (!t) return; const txt = tripRecap(t);
  Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => toast('Récapitulatif copié : colle-le dans ta conversation'))
    .catch(() => formDialog({ title: 'Récapitulatif', ok: 'Fermer', intro: '<span style="white-space:pre-wrap;user-select:all">' + esc(txt) + '</span>', fields: [], onSave: () => {} }));
}
function tripAction(a, b) {
  const id = UI.trip;
  switch (a) {
    case 'trip-new': tripDialog(); return true;
    case 'trip-open': UI.trip = b.dataset.id; go('voyages'); return true;
    case 'trip-list': UI.trip = null; go('voyages'); return true;
    case 'trip-edit': tripDialog(id); return true;
    case 'trip-ext': tripExtDialog(id); return true;
    case 'trip-link': tripLinkDialog(id); return true;
    case 'trip-copy': tripCopy(id); return true;
    case 'trip-for': tripForDialog(id, b.dataset.id); return true;
    case 'trip-mine': { openPanel('expenses'); if (P) { tripChoose(id); paintPanel(); } return true; }   // saisie depuis le voyage : rattachée d'office, en monnaie locale
    case 'trip-unlink': mutate(() => { const e = expenseById(b.dataset.id); if (e) { delete e.trip; delete e.tripFor; } }, 'Retirée du voyage (toujours dans ton compte)'); return true;
    case 'trip-extdel': ask('Retirer cette ligne du voyage ?', { ok: 'Retirer', danger: 1 }).then(yes => yes && tripEdit(id, t => { t.ext = t.ext.filter(x => x.id !== b.dataset.id); }, 'Ligne retirée')); return true;
    case 'trip-paid': { const t = tripById(id), s = t && tripSettle(t)[+b.dataset.v]; if (s) tripAddExt(id, { label: pname(t, s.from) + ' → ' + pname(t, s.to), amount: s.amount, by: s.from, for: [s.to], pay: 1 }); return true; }
  }
  return false;
}

/* ---------- Écran ---------- */
function vVoyages() {
  const V = $('v-voyages'), t = UI.trip && tripById(UI.trip);
  if (!t) {
    const L = trips().slice().sort((a, b) => a.from < b.from ? 1 : -1);
    V.innerHTML = `<section class="card" style="display:flex;flex-direction:column;gap:10px"><div class="ch" style="margin:0"><h2>✈️ Voyages</h2><button class="btn sm p" data-a="trip-new">${svg('plus', 16)} Nouveau voyage</button></div>
      ${L.map(x => { const b = tripBalances(x); return `<button class="row rowb grow-row" data-a="trip-open" data-id="${esc(x.id)}"><span class="ico" style="--c:#0EA5E9">✈️</span><span class="rt"><span class="rn">${esc(x.name)}</span><span class="rs">${dmyShort(x.from)} – ${dmyShort(x.to)} · ${x.people.length} personne${x.people.length > 1 ? 's' : ''}</span></span><b class="num">${eur(b.spent)}</b></button>`; }).join('') || '<p class="empty">Prépare un voyage : dépenses en monnaie locale, budget, et qui doit quoi entre amis.</p>'}</section>`;
    return;
  }
  if (t.cur && t.cur !== 'EUR' && !FX) fxLoad().then(() => { if (UI.view === 'voyages') render(); });
  const b = tripBalances(t), S_ = tripSettle(t), items = tripItems(t), mineShare = b.share[t.self] || 0, many = t.people.length > 1;
  const cats = {}; items.filter(i => !i.pay).forEach(i => { const c = i.cat || 'Autre'; cats[c] = (cats[c] || 0) + num(i.amount); });
  V.innerHTML = `<div style="display:flex;flex-direction:column;gap:16px">
    <div class="ch" style="margin:0"><button class="lnk" data-a="trip-list">‹ Tous les voyages</button><button class="lnk" data-a="trip-edit">Modifier</button></div>
    <section class="card" style="display:flex;flex-direction:column;gap:8px"><h2>✈️ ${esc(t.name)}</h2><span class="note">${dmyShort(t.from)} – ${dmyShort(t.to)}${t.cur !== 'EUR' ? ' · ' + esc(curLabel(t.cur)) : ''}</span>
      <div class="payline"><b class="num">${eur(b.spent)}</b><span>dépensés${t.cur !== 'EUR' && b.local ? ' · ≈ ' + esc(fxFmt(b.local, t.cur)) : ''}</span></div>
      <span>${many ? 'Ta part : <b class="num">' + eur(mineShare) + '</b> · ' : ''}${eur(mineShare / tripDays(t))} par jour pour toi</span>
      ${t.budget > 0 ? `<span class="bar" style="display:block"><i style="width:${Math.min(100, mineShare / t.budget * 100)}%;--c:${mineShare > t.budget ? 'var(--bad)' : 'var(--ok)'}"></i></span><small class="note">${mineShare > t.budget ? 'Budget dépassé de ' + eur(mineShare - t.budget) : 'Il te reste ' + eur(t.budget - mineShare) + ' sur ' + eur(t.budget)}</small>` : ''}
      <div class="chips"><button class="btn p" data-a="trip-mine">+ Ma dépense</button>${many ? '<button class="btn" data-a="trip-ext">+ Payé par un ami</button>' : ''}<button class="btn" data-a="trip-link">Rattacher des dépenses</button></div>
    </section>
    ${many ? `<section class="card" style="display:flex;flex-direction:column;gap:8px"><div class="ch" style="margin:0"><h2>Qui doit quoi</h2><button class="lnk" data-a="trip-copy">Copier le récap</button></div>
      ${S_.map((s, i) => `<div class="row" style="padding:6px 4px;flex-wrap:wrap"><span class="rt" style="min-width:180px"><span class="rn" style="white-space:normal">${esc(pname(t, s.from))} doit <b class="num">${eur(s.amount)}</b> à ${esc(pname(t, s.to))}</span></span><button class="btn sm" data-a="trip-paid" data-v="${i}">Réglé ✓</button></div>`).join('') || '<p class="empty">Tout le monde est quitte 👍</p>'}
      <div class="tw"><table><thead><tr><th>Personne</th><th>A payé</th><th>Sa part</th></tr></thead><tbody>${t.people.map(p => `<tr><td>${esc(p.name)}${p.id === t.self ? ' (moi)' : ''}</td><td class="num">${eur(b.paid[p.id])}</td><td class="num">${eur(b.share[p.id])}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="card" style="display:flex;flex-direction:column;gap:4px"><h2>Dépenses du voyage</h2>
      ${Object.keys(cats).length > 1 ? '<p class="note">' + Object.entries(cats).sort((a, c) => c[1] - a[1]).map(([c, v]) => esc(c) + ' ' + eur(v)).join(' · ') + '</p>' : ''}
      ${items.map(i => `<div class="row" style="padding:6px 4px"><span class="rt"><span class="rn" style="white-space:normal">${i.pay ? '↔ ' : ''}${esc(i.label)}</span><span class="rs" style="white-space:normal">${dmyShort(i.date)}${many && !i.pay ? ' · payé par ' + esc(pname(t, i.by)) : ''}${i.for && !i.pay ? ' · pour ' + esc(tripWho(t, i).map(x => pname(t, x)).join(', ')) : ''}${i.fx ? ' · ' + esc(fxFmt(i.fx.amt, i.fx.cur)) : ''}</span></span><b class="num">${eur(i.amount)}</b>${i.mine && many ? `<button class="x" data-a="trip-for" data-id="${esc(i.id)}" title="Pour qui ?" aria-label="Pour qui ?">${svg('users', 14)}</button>` : ''}<button class="x" ${i.mine ? 'data-a="trip-unlink" title="Retirer du voyage"' : 'data-a="trip-extdel" title="Retirer"'} data-id="${esc(i.id)}" aria-label="Retirer du voyage">${svg('x', 14)}</button></div>`).join('') || '<p class="empty">Aucune dépense pour l\'instant.</p>'}
    </section></div>`;
}
function tripCardHTML(always) {
  if (isSavAcc() || SIMPLE()) return '';
  if (always && !featOn('voyages') && !tripActive()) return '';
  if (!always) {       // accueil : seulement pendant un voyage en cours
    const t = tripActive(); if (!t) return '';
    const b = tripBalances(t), part = b.share[t.self] || 0;
    return `<button class="card tripcard" data-a="trip-open" data-id="${esc(t.id)}"><span>✈️</span><span class="rt"><span class="rn">${esc(t.name)} · jour ${tripDays(t)}</span><span class="rs">Ta part : ${eur(part)}${t.budget > 0 ? ' sur ' + eur(t.budget) : ''}</span></span><b>›</b></button>`;
  }
  // Budgets : la branche « Voyages » (chaque voyage s'ouvre pour suivre ce qui y est rattaché)
  const L = trips().slice().sort((a, b) => a.from < b.from ? 1 : -1);
  return `<section class="card" id="voyages-branche" style="display:flex;flex-direction:column;gap:6px"><div class="ch" style="margin:0"><h2>✈️ Voyages</h2>${featOn('voyages') ? `<button class="btn sm" data-a="trip-new">${svg('plus', 16)} Nouveau</button>` : ''}</div>
    ${L.map(x => { const b = tripBalances(x), n = tripMine(x).length + (x.ext || []).length; return `<button class="row rowb grow-row" data-a="trip-open" data-id="${esc(x.id)}"><span class="ico" style="--c:#0EA5E9">✈️</span><span class="rt"><span class="rn">${esc(x.name)}</span><span class="rs">${dmyShort(x.from)} – ${dmyShort(x.to)} · ${n} opération${n > 1 ? 's' : ''}</span></span><b class="num">${eur(b.spent)}</b></button>`; }).join('') || '<p class="note" style="margin:4px 0">Crée un voyage, puis rattache-y les opérations qui comptent pour suivre son coût (et qui doit quoi entre amis).</p>'}</section>`;
}

/* ---------- Dans la fiche d'une dépense ---------- */
function tripChoose(id) {       // depuis l'écran d'un voyage uniquement (« + Ma dépense »)
  P.trip = id || null; P.tripFor = null;
  const t = id && tripById(id);
  if (t && t.cur && P.isNew && curAll().includes(t.cur)) { P.cur = t.cur; if (t.cur !== 'EUR') fxLoad().then(fxPaint); }
}
// Appelé à l'enregistrement de la fiche
function tripApply(x, type, trip, tripFor) {
  if (type !== 'expenses') return;
  if (trip) { x.trip = trip; if (tripFor) x.tripFor = tripFor; else delete x.tripFor; } else { delete x.trip; delete x.tripFor; }
}
