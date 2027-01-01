/* ============================== ÉPARGNE : TYPE, COMPTÉ OU NON, SOLDE DE DÉPART, COURBE (v68) ==============================
   Réglages d'un compte d'épargne dans le profil : U.savCfg = { clé: { kind: 'd' disponible | 'l' long terme, off: 1, s0: solde de départ } } ; clé = id d'un placement ou 'acc:ID'.
   Un champ absent = valeur par défaut, rien n'est écrit tant que la personne ne choisit pas. Compté ou non, pour un compte d'épargne non rattaché : toujours U.savIncl.
   La courbe est recalculée à partir de l'historique de CHAQUE compte compté : en décocher un le retire de tous les jours passés, jamais une chute.
   Avant son premier jour, un compte vaut son solde de départ : l'ajouter n'est jamais un gain.                                                                                              */
const SAV_KINDS = [['d', 'Disponible'], ['l', 'Long terme']], KIND_LONG = ['PEA', 'CTO', 'PEL', 'Assurance-vie', 'Crypto'];
const savOpt = key => (U.savCfg || {})[key] || {}, keyAcc = key => String(key).startsWith('acc:') ? key.slice(4) : null, keyPl = key => accs().find(a => a.id === key) || null;
const savOn = key => { const id = keyAcc(key); return id && !savLinkIds().includes(id) ? savIncluded(id) : !savOpt(key).off; };
const keyType = key => { const id = keyAcc(key); return id ? (id === active ? S.sav : accSav(id))?.type || '' : keyPl(key)?.type || ''; };
const savKind = key => savOpt(key).kind || (KIND_LONG.includes(keyType(key)) ? 'l' : 'd');
const savKeys = () => [...accs().map(a => a.id).filter(savOn), ...savCountIds().map(id => 'acc:' + id)];      // comptes comptés
const keyBal = key => { const id = keyAcc(key); return id ? accBal(id) : (a => a ? aBal(a) : 0)(keyPl(key)); };
function cfgSet(key, o, msg) { userMut(() => { const c = { ...savOpt(key), ...o }; Object.keys(c).forEach(k => { if (c[k] == null) delete c[k]; }); U.savCfg = { ...U.savCfg, [key]: c }; }, msg); }
function savSetOn(key, on) {
  const id = keyAcc(key), msg = on ? 'Compté dans ton épargne' : 'Retiré de ton épargne, courbe comprise';
  if (id && !savLinkIds().includes(id)) userMut(() => { U.savIncl[id] = on; }, msg); else cfgSet(key, { off: on ? null : 1 }, msg);
}

/* ---------- Historique d'un compte ---------- */
function rawPts(key) {
  const id = keyAcc(key), now = todayISO(), a = keyPl(key), M = {}; if (id) return accPts(id) || [{ id: now, v: accBal(id) }]; if (!a) return [];
  const D = a.pf ? a.days || [] : a.st || [], d0 = a.pf && D.length ? D[0].id : now;
  Object.keys(a.hist || {}).forEach(k => { const d = k + '-' + String(dim(k)).padStart(2, '0'); if (d < d0) M[d] = num(a.hist[k]); });
  D.forEach(x => { M[x.id] = num(x.v); }); M[now] = aBal(a);
  return Object.keys(M).filter(d => d <= now).sort().map(d => ({ id: d, v: M[d] }));
}
// À partir du solde de départ. Automatique : le premier solde connu. Saisi : les soldes partiels notés avant de l'atteindre sont ignorés (rien n'est effacé)
function basePts(key) {
  const L = rawPts(key), c = savOpt(key).s0, s0 = c == null ? null : num(c); let i = s0 == null ? -1 : L.findIndex(p => p.v > 0 && p.v >= s0 - .005); if (i < 0) i = L.findIndex(p => p.v > 0); if (i < 0) return L.slice(-1);
  const P = L.slice(i); if (s0 != null && Math.abs(P[0].v - s0) > .004) P.unshift({ id: dayAdd(P[0].id, -1), v: s0 }); return P;
}
const startBal = key => basePts(key)[0]?.v || 0;
const atDay = (P, d, f = 'v') => { let v = P.length ? P[0][f] : 0; for (const p of P) { if (p.id > d) break; v = p[f]; } return v; };
// Ce que les projets gardent sur ce compte, ce jour-là
const keyRes = (key, d, v) => Math.min(Math.max(0, v), sum(goals().filter(g => g.src === key), g => gAt(g, d, 1))), keyNet = key => { const v = keyBal(key); return v - keyRes(key, todayISO(), v); };
function totPts(keys) {
  const now = todayISO(), B = keys.map(k => [k, gPts(k), goals().some(g => g.src === k)]), D = [...new Set([...B.flatMap(x => x[1].map(p => p.id)), now])].sort();
  return D.map(d => ({ id: d, v: r2(Math.max(0, sum(B, ([k, P, g]) => { const v = d === now ? keyBal(k) : atDay(P, d); return g ? v - keyRes(k, d, v) : v; }))), g: sum(B, x => atDay(x[1], d, 'g')) }));
}

/* ---------- Réglages, les mêmes pour tous les comptes d'épargne ---------- */
function savOptHTML(key) {
  const id = keyAcc(key), on = savOn(key), k = savKind(key), K = `data-id="${esc(key)}"`, link = id && savLinkIds().includes(id), own = savOpt(key).s0 != null;
  return `<section class="card sl" aria-label="Dans mon épargne">${secH('Dans mon épargne')}
    <label class="swr"><span>Compter dans l’épargne</span><span class="swi"><input type="checkbox" data-a="sav-on" ${K} ${on ? 'checked' : ''} aria-label="Compter dans l’épargne"><i></i></span></label>
    <div class="skc"><span>Type d’épargne</span><div class="chips" role="group" aria-label="Type d’épargne">${SAV_KINDS.map(([v, l]) => `<button class="chip${k === v ? ' on' : ''}" aria-pressed="${k === v}" data-a="sav-type" ${K} data-v="${v}">${l}</button>`).join('')}</div><small>${k === 'd' ? 'Argent mis de côté que tu utilises souvent.' : 'Placement financier, pour plusieurs années.'}</small></div>
    <div class="kv"><span>Solde de départ</span><span><b class="num">${eur(startBal(key))}</b>${own ? '' : ' <small>automatique</small>'} ${lnk('Modifier', 'sav-s0', K)}</span></div>
    ${gKvHTML(key)}
    ${link ? `<div class="kv"><span>Rangé avec</span><span><b>${esc(U.savLink[id].bank || ACC[id].bank || 'Sans banque')}</b> ${lnk('Modifier', 'link-open', `data-id="${esc(id)}"`)}</span></div>` : ''}</section>`;
}
function startDialog(key) {
  const own = savOpt(key).s0 != null;
  formDialog({ title: 'Solde de départ', intro: 'Ce que tu avais déjà au début. Ce n’est pas un gain : l’évolution en € et en % se calcule à partir de lui. Ton solde actuel ne change pas.',
    fields: [{ id: 'v', label: 'Solde de départ', type: 'num', value: startBal(key), ph: 'ex. 50' }], delLabel: 'Automatique',
    onDelete: own ? () => cfgSet(key, { s0: null }, 'Solde de départ automatique') : null,
    onSave: v => { const x = r2(v.v); if (!(x > 0)) { toast('Saisis un montant'); return false; } cfgSet(key, { s0: x }, 'Solde de départ : ' + eur(x)); } });
}
