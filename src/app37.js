/* ============================== ÉPARGNE : VERSEMENTS ET VRAIS GAINS (v69) ==============================
   gPts(clé) = points de basePts avec g = ce que le compte a GAGNÉ depuis son solde de départ (intérêts, hausse ou baisse des titres). Versé = valeur − départ − g : rien d'autre à enregistrer.
   PEA, compte-titres : argent versé = espèces + prix d'achat des titres − a.rg (gains encaissés : ventes, dividendes). Noté chaque jour dans a.days[].k ; avant la v69, les versements sont replacés sur les plus fortes hausses, le total reste juste.
   Livret, compte d'épargne : gain = intérêts versés ; le reste est un versement. Assurance-vie, crypto : gain = ce que « Verser » ou « Retirer » n'explique pas (a.fl = [{ id, d, v }]).
   savCfg[clé].adj = correction saisie par la personne sur le total versé.                                                                                                                      */
const pfCap = a => { const p = pfOf(a); return r2(p.cash + sum(p.lines, l => num(l.qty) * num(l.pru)) - num(a.rg)); };
const plFlow = (a, v) => { if (!isPf(a)) a.fl = [...(a.fl || []), { id: uid(), d: todayISO(), v: r2(v) }]; };
const tiny = (x, v) => Math.abs(x) < Math.min(1, Math.abs(v) * .01);      // petit écart en recopiant le solde de la banque : des intérêts, pas un versement
// Gains pas à pas → cumul
const gSum = (P, fn) => { let g = 0; return P.map((p, i) => i ? g += fn(p, P[i - 1]) : 0); };
function plGain(a, P) {
  const paid = taRun(a)?.paid || [], fl = a.fl || [], free = TA_NO.includes(a.type);
  return gSum(P, (p, q) => { const d = p.v - q.v; if (free) return d - sum(fl.filter(x => x.d > q.id && x.d <= p.id), x => num(x.v)); const i = sum(paid.filter(x => x.id >= q.id && x.id < p.id), x => x.v), r = d - i; return i + (tiny(r, p.v) ? r : 0); });
}
function accGain(id, P) {
  const I = inAcc(id, () => { const R = savDayRun(), L = R ? R.paid.map(p => [p.id, p.v]) : [];
    Object.keys(S.months).forEach(k => S.months[k].incomes.forEach(i => { if (i.status === 'Reçu' && !(R?.months[k] && i.id === 'int-' + k) && (i.int || incOf(i) === 'Intérêts et dividendes')) L.push([k + '-' + String(Math.min(parseInt(i.date) || 1, dim(k))).padStart(2, '0'), num(i.amount)]); })); return L; }) || [];
  return gSum(P, (p, q) => { const i = sum(I.filter(x => x[0] > q.id && x[0] <= p.id), x => x[1]), r = p.v - q.v - i; return i + (tiny(r, p.v) ? r : 0); });
}
function pfGain(a, P) {
  const K = new Map((a.days || []).filter(x => x.k != null).map(x => [x.id, num(x.k)])), n = P.length, f = Array(n).fill(0); K.set(P[n - 1].id, pfCap(a));
  for (let i = 0, j = 1; j < n; j++) {
    if (!K.has(P[j].id)) continue; const sure = K.has(P[i].id); let F = K.get(P[j].id) - (sure ? K.get(P[i].id) : P[i].v); const s = Math.sign(F), T = Math.abs(F);
    if (T > .005 && !(i === 0 && tiny(F, P[j].v) && !sure)) {
      let left = T; const J = []; for (let x = i + 1; x <= j; x++) { const d = (P[x].v - P[x - 1].v) * s; if (d > 0 && (s > 0 || sure || d >= P[x - 1].v * .05)) J.push([x, d]); } J.sort((x, y) => y[1] - x[1]);
      J.forEach(([x, d]) => { const t = Math.min(left, d); f[x] += t * s; left -= t; });
      if (left > 0 && (sure || left < T / 2)) f[J.length ? J[0][0] : j] += left * s;      // sinon : une perte ou un gain d'avant le départ, pas un versement
    }
    i = j;
  }
  return gSum(P.map((p, i) => ({ ...p, f: f[i] })), (p, q) => p.v - q.v - p.f);
}
function gPts(key) {
  const P = basePts(key), id = keyAcc(key), a = keyPl(key); if (P.length < 2) return P.map(p => ({ ...p, g: 0 }));
  const G = id ? accGain(id, P) : isPf(a) ? pfGain(a, P) : plGain(a, P), adj = num(savOpt(key).adj); return P.map((p, i) => ({ ...p, g: i ? G[i] - adj : 0 }));
}
const gEnd = key => { const P = gPts(key), z = P[P.length - 1]; return z ? { n: P.length, gain: r2(z.g), put: r2(z.v - P[0].v - z.g), pct: gPct(P) } : { n: 0 }; };
// Gain en % de l'argent réellement placé : chaque versement compte pour le temps où il était là
function gPct(L) {
  const X = p => p.x ?? +isoDay(p.id), z = L[L.length - 1], x0 = X(L[0]), T = X(z) - x0, g = z.g - L[0].g; if (!(T > 0)) return null; let m = L[0].v;
  for (let i = 1; i < L.length; i++) m += (L[i].v - L[i - 1].v - L[i].g + L[i - 1].g) * (X(z) - X(L[i])) / T;
  return m > .01 && Math.abs(g) < m * 20 ? g / m * 100 : null;
}
function gHead(c, L, when) {      // sous le montant : le gain, puis ce qui a été versé
  const z = L[L.length - 1], g = z.g - L[0].g, f = z.v - L[0].v - g, p = L.length > 1 ? gPct(L) : 0, no = Math.abs(g) < .005, s = Math.abs(f) < .005 ? 0 : f;
  return `<b class="num${g < 0 && !no ? ' dn' : ''}">${no ? '' : g < 0 ? '▼ −' : '▲ +'}${c.fmt(Math.abs(g))}${p == null ? '' : ' (' + pctLab(p) + ')'}</b> ${g < 0 && !no ? 'perdus' : 'gagnés'} ${esc(when)}<small class="hput">${s < 0 ? 'Retiré' : 'Versé'} : <span class="num">${s ? (s < 0 ? '−' : '+') + c.fmt(Math.abs(s)) : c.fmt(0)}</span></small>`;
}
function gKvHTML(key) {
  const e = gEnd(key); if (e.n < 2) return ''; const K = `data-id="${esc(key)}"`;
  return `<div class="kv"><span>Versé depuis le départ</span><span><b class="num">${e.put < 0 ? '−' : ''}${eur(Math.abs(e.put))}</b>${savOpt(key).adj ? '' : ' <small>calculé</small>'} ${lnk('Modifier', 'sav-put', K)}</span></div>
    <div class="kv"><span>${e.gain < 0 ? 'Perdu' : 'Gagné'} depuis le départ</span><b class="num">${sgn(e.gain)}${e.pct == null ? '' : ' (' + pctLab(e.pct) + ')'}</b></div>`;
}
function putDialog(key) {
  const e = gEnd(key), c0 = num(savOpt(key).adj);
  formDialog({ title: 'Versé depuis le départ', intro: 'Tes versements moins tes retraits, sans le solde de départ. Le reste de l’évolution est compté comme un gain. Ton solde ne change pas.',
    fields: [{ id: 'v', label: 'Total versé', value: String(e.put).replace('.', ',') }], delLabel: 'Automatique', onDelete: c0 ? () => cfgSet(key, { adj: null }, 'Versements calculés automatiquement') : null,
    onSave: v => { const t = String(v.v).trim().replace(/^[−–]/, '-'), x = t.startsWith('-') ? -parseAmt(t.slice(1)) : parseAmt(t); const er = t === '' ? 'Saisis un montant' : amtErr(t, { neg: 1 }); if (er) return bad('v', er); cfgSet(key, { adj: r2(c0 + x - e.put) || null }, 'Versements corrigés'); } });
}
