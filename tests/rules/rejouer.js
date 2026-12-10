/* Non-régression : rejoue sur le VRAI émulateur Firestore toutes les lectures et écritures faites par les
   scénarios de l'appli (tests/t*.js). Une opération normale refusée par les règles = une fonction cassée.
   Les journaux sont produits avec OPLOG=fichier (voir run.sh). Les emails sont considérés comme confirmés. */
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const firebase = require('firebase/compat/app'); require('firebase/compat/firestore');
const fs = require('fs'), path = require('path');
const FV = firebase.firestore.FieldValue;
const RULES = process.env.RULES_FILE || path.join(__dirname, '..', '..', 'firestore.rules');
const DIR = process.argv[2];

const conv = v => {
  if (Array.isArray(v)) return v.map(conv);
  if (v && typeof v === 'object') {
    if (v.__op === 'union') return FV.arrayUnion(...v.v);
    if (v.__op === 'remove') return FV.arrayRemove(...v.v);
    if (v.__op === 'del') return FV.delete();
    if (v.__op === 'inc') return FV.increment(v.v);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conv(x)]));
  }
  return v;
};
const shape = p => p.split('/').map((s, i) => i % 2 ? '*' : s).join('/');
const quiet = console.warn; console.warn = () => {}; const cerr = console.error; console.error = () => {};

(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-securite', firestore: { rules: fs.readFileSync(RULES, 'utf8') } });
  const dbs = new Map();
  const as = u => { const k = u.uid + u.email; if (!dbs.has(k)) dbs.set(k, env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore()); return dbs.get(k); };
  const admin = fn => env.withSecurityRulesDisabled(async c => fn(c.firestore()));
  const restore = list => admin(async db => { for (let i = 0; i < list.length; i += 400) { const b = db.batch(); list.slice(i, i + 400).forEach(([p, d]) => d === null ? b.delete(db.doc(p)) : b.set(db.doc(p), d)); await b.commit(); } });
  const broken = new Map(), laxer = new Map(); let n = 0;
  const note = (map, sig, file, detail) => { const x = map.get(sig) || { count: 0, files: new Set(), detail }; x.count++; x.files.add(file); map.set(sig, x); };
  for (const file of fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort()) {
    await env.clearFirestore(); dbs.clear();
    for (const e of JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'))) {
      if (e.sync.length) await restore(e.sync);
      n++;
      const db = as(e.u); let allowed = true, why = '';
      try {
        if (e.t === 'w') {
          const b = db.batch();
          for (const o of e.ops) {
            const ref = db.doc(o.path);
            if (o.type === 'set') o.merge ? b.set(ref, conv(o.data), { merge: true }) : b.set(ref, conv(o.data));
            else if (o.type === 'update') b.update(ref, conv(o.data));
            else b.delete(ref);
          }
          await b.commit();
        } else if (e.t === 'g') await db.doc(e.path).get({ source: 'server' });
        else {
          let q = db.collection(e.path);
          (e.filters || []).forEach(f => q = q.where(...f)); if (e.ord) q = q.orderBy(...e.ord); if (e.lim) q = q.limit(e.lim);
          await q.get({ source: 'server' });
        }
      } catch (er) { allowed = false; why = String(er.code || er.message).split('\n')[0]; }
      const sig = e.t === 'w' ? e.ops.map(o => `${o.type} ${shape(o.path)} {${Object.keys(o.data || {}).sort().join(',').slice(0, 90)}}`).join(' + ') : `${e.t === 'g' ? 'lecture' : 'requête'} ${shape(e.path)} ${JSON.stringify((e.filters || []).map(f => f[0]))}${e.t === 'g' ? (e.exists ? '' : ' (absent)') : ''}`;
      // Deux limites connues de l'imitation (fsmock), où un refus du vrai Firebase est normal :
      //  • écouteur resté ouvert après un changement d'utilisateur : il demande les données de quelqu'un d'autre ;
      //  • lecture d'un document qui n'existe pas (compte inconnu, annuaire d'une personne non connectée) : l'appli gère le refus.
      const stale = e.t === 'q' && (e.filters || []).some(f => f[2] !== e.u.uid && String(f[2]).toLowerCase() !== e.u.email.toLowerCase() && ['to', 'from', 'emails', 'members'].includes(f[0]));
      const absent = e.t === 'g' && !e.exists && /^(accounts|directory)\//.test(e.path);
      if (e.ok && !allowed && !stale && !absent) note(broken, sig, file, why + ' · ' + e.u.email + ' · ' + JSON.stringify(e.t === 'w' ? e.ops.map(o => o.path) : [e.path, e.filters]).slice(0, 140));
      if (!e.ok && allowed && e.t === 'w') note(laxer, sig, file, e.u.email);
      if (e.t === 'w') {                                   // on réaligne l'émulateur sur l'état attendu par le scénario
        if (e.ok && !allowed) await admin(async d => { const b = d.batch(); for (const o of e.ops) { const ref = d.doc(o.path); if (o.type === 'set') o.merge ? b.set(ref, conv(o.data), { merge: true }) : b.set(ref, conv(o.data)); else if (o.type === 'update') b.update(ref, conv(o.data)); else b.delete(ref); } await b.commit(); });
        if (!e.ok && allowed) await restore(e.ops.map(o => [o.path, o.before]));
      }
    }
    process.stdout.write('.');
  }
  const show = (title, map) => { console.log(`\n${title} : ${map.size}`); [...map].forEach(([s, x]) => console.log(`  • ${s}\n      ×${x.count} (${[...x.files].map(f => f.replace('.json', '')).slice(0, 6).join(' ')}) ${x.detail}`)); };
  console.log(`\n${n} opérations rejouées`);
  show('Usages normaux REFUSÉS (fonction cassée)', broken);
  show('Refus attendus par un scénario mais acceptés', laxer);
  await env.cleanup(); process.exit(broken.size ? 1 : 0);
})().catch(e => { cerr(e); process.exit(2); });
