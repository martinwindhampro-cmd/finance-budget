// Mini Firestore partagé entre plusieurs fenêtres (simulation de plusieurs appareils/utilisateurs)
module.exports = function install(win, shared, user) {
  const S = shared;                       // { store: Map, listeners: Set, seq }
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  const P = win.Promise;
  const FV = { arrayUnion: (...v) => ({ __op: 'union', v }), arrayRemove: (...v) => ({ __op: 'remove', v }), delete: () => ({ __op: 'del' }), increment: n => ({ __op: 'inc', v: n }), serverTimestamp: () => Date.now() };
  const err = code => { const e = new Error(code); e.code = code; return e; };
  const parent = p => p.split('/').slice(0, -1).join('/');
  const accOf = p => { const m = p.match(/^accounts\/([^/]+)/); return m ? m[1] : null; };
  const me = () => win.__auth.user;
  // Journal des opérations (OPLOG=fichier), rejoué ensuite contre les vraies règles : voir rules/rejouer.js
  const LOG = process.env.OPLOG;
  if (LOG && !S.oplog) { S.oplog = []; S.shadow = new Map(); S.seen = new Set(); process.on('exit', () => require('fs').writeFileSync(LOG, JSON.stringify(S.oplog))); }
  function syncDiff() {              // ce qui a changé dans le magasin sans passer par le journal (préparé à la main par un test)
    const d = [];
    S.store.forEach((v, p) => { const j = JSON.stringify(v); if (S.shadow.get(p) !== j) { d.push([p, JSON.parse(j)]); S.shadow.set(p, j); } });
    S.shadow.forEach((v, p) => { if (!S.store.has(p)) { d.push([p, null]); S.shadow.delete(p); } });
    return d;
  }
  function logRead(e) {
    if (!LOG || !me()) return;
    const key = JSON.stringify([me().uid, e.t, e.path, e.filters, e.ok, e.exists]);
    if (S.seen.has(key)) return; S.seen.add(key);
    S.oplog.push(Object.assign(e, { u: { uid: me().uid, email: me().email }, sync: syncDiff() }));
  }
  const isAdmin = u => S.store.has('admins/' + u.uid);
  function canRead(p, d) {
    const u = me(); if (!u) return false;
    if (p.startsWith('users/')) return p.split('/')[1] === u.uid;
    if (p.startsWith('config/')) return true;
    if (p.startsWith('admins/')) return p.split('/')[1] === u.uid;
    if (p.startsWith('mappingHistory/') || p.startsWith('suggestions/') || p.startsWith('reports/')) return isAdmin(u);
    if (p.startsWith('invites/')) return d && (d.from === u.uid || d.to === u.email.toLowerCase());
    if (p.startsWith('directory/')) { const e = p.split('/')[1], m = u.email.toLowerCase(), l = S.store.get('links/' + [e, m].sort().join('__')); return e === m || (!!l && l.status === 'accepted'); }
    if (p.startsWith('links/')) return !d || (d.emails || []).includes(u.email.toLowerCase());
    if (p.startsWith('pdebts/')) return !d || (d.members || []).includes(u.uid);
    if (p.startsWith('transfers/')) return !d || d.from === u.uid || d.to === u.email.toLowerCase();
    if (p.startsWith('shfix/')) return !d || (d.members || []).includes(u.uid);
    const a = accOf(p); if (a) { const ad = S.store.get('accounts/' + a); return !!ad && (ad.members || []).includes(u.uid); }
    return false;
  }
  function canWrite(p, before, after) {
    const u = me(); if (!u) return false;
    if (p.startsWith('admins/')) return false;
    if (p.startsWith('closedAccounts/')) return !before && !!after && S.store.get('accounts/' + p.split('/')[1])?.owner === u.uid;
    if (p.startsWith('reports/')) {
      const mineSlot = new RegExp('^' + u.uid + '_[0-4]$').test(p.split('/')[1]);
      if (after === undefined) return isAdmin(u) || mineSlot;
      return !before && mineSlot && Object.keys(after).every(k => ['text', 'diag', 'email', 'v', 'at'].includes(k)) && typeof after.text === 'string' && after.text.length >= 5 && after.text.length <= 600
        && typeof after.diag === 'string' && after.diag.length <= 4000 && after.email === u.email && typeof after.v === 'string' && typeof after.at === 'number';
    }
    if (p.startsWith('suggestions/')) {
      if (after === undefined) return isAdmin(u);
      const okShape = Object.keys(after).every(k => ['label', 'cat', 'n', 'at'].includes(k)) && typeof after.label === 'string' && after.label.length >= 2 && after.label.length <= 60 && typeof after.cat === 'string' && after.cat.length <= 40 && typeof after.at === 'number';
      if (!u.emailVerified) return false;
      return before ? okShape && after.n === before.n + 1 : okShape && after.n === 1 && /^[a-z0-9_]{2,60}$/.test(p.split('/')[1]);
    }
    if (p === 'config/taux') return !!after && isAdmin(u) && Object.keys(after).every(k => ['items', 'v', 'at', 'by'].includes(k))
      && Array.isArray(after.items) && after.items.length <= 300 && Number.isInteger(after.v) && after.by === u.uid;
    if (p === 'config/titres') return !!after && isAdmin(u) && Object.keys(after).every(k => ['items', 'v', 'at', 'by'].includes(k))
      && Array.isArray(after.items) && after.items.length <= 600 && Number.isInteger(after.v) && after.by === u.uid;
    if (p === 'config/catalog') return !!after && isAdmin(u) && Object.keys(after).every(k => ['items', 'v', 'at', 'by'].includes(k))
      && Array.isArray(after.items) && after.items.length <= 1000 && Number.isInteger(after.v) && after.by === u.uid;
    if (p === 'config/starter') return !!after && isAdmin(u) && Object.keys(after).every(k => ['cats', 'budgets', 'off', 'on', 'v', 'at', 'by'].includes(k))
      && Array.isArray(after.cats) && after.cats.length <= 30 && Array.isArray(after.budgets) && after.budgets.length <= 20 && Array.isArray(after.off) && after.off.length <= 10
      && typeof after.on === 'boolean' && Number.isInteger(after.v) && after.by === u.uid;
    if (p === 'config/announcement') return !!after && isAdmin(u) && Object.keys(after).every(k => ['text', 'kind', 'on', 'v', 'until', 'at', 'by'].includes(k))
      && typeof after.text === 'string' && after.text.length <= 300 && ['info', 'warn'].includes(after.kind) && typeof after.on === 'boolean' && Number.isInteger(after.v) && Number.isInteger(after.until) && after.by === u.uid;
    if (p.startsWith('config/')) return !!after && isAdmin(u) && p === 'config/mapping' && Object.keys(after).every(k => ['items', 'v', 'at', 'by'].includes(k))
      && Array.isArray(after.items) && after.items.length <= 8000 && Number.isInteger(after.v) && after.by === u.uid;
    if (p.startsWith('mappingHistory/')) return isAdmin(u) && !(before && after);
    if (p.startsWith('users/')) return p.split('/')[1] === u.uid;
    if (p.startsWith('invites/')) { const d = before || after; return d.from === u.uid || (d.to === u.email.toLowerCase() && (!after || u.emailVerified)); }
    if (p.startsWith('directory/')) return p.split('/')[1] === u.email.toLowerCase() && (!after || after.uid === u.uid);
    if (p.startsWith('links/')) { const m = u.email.toLowerCase();
      if (!before) return after.from === u.uid && after.status === 'pending' && after.emails.includes(m) && p.split('/')[1] === after.emails.slice().sort().join('__') && after.to !== m;
      if (!after) return before.emails.includes(m);
      const ch = Object.keys(Object.assign({}, before, after)).filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
      return before.to === m && before.status === 'pending' && ['accepted', 'declined'].includes(after.status) && ch.every(k => ['status', 'answeredAt', 'uids'].includes(k)); }
    if (p.startsWith('pdebts/')) { if (!before) return (after.members || []).includes(u.uid) && after.members.length === 2;
      if (!after) return before.members.includes(u.uid) && before.closed === true;
      return before.members.includes(u.uid) && JSON.stringify(before.members) === JSON.stringify(after.members); }
    if (p.startsWith('shfix/')) {
      if (!before) return after.from === u.uid && (after.members || []).includes(u.uid) && after.members.length === 2 && after.status === 'pending';
      if (!after) return before.members.includes(u.uid);
      if (!before.members.includes(u.uid) || JSON.stringify(before.members) !== JSON.stringify(after.members) || before.from !== after.from) return false;
      const ch = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
      return before.from === u.uid || ch.every(k => ['status', 'answeredAt', 'toAcc', 'toAccName'].includes(k));
    }
    if (p.startsWith('transfers/')) {
      const em = u.email.toLowerCase();
      if (!before) return after.from === u.uid && after.status === 'sent';
      if (!after) return before.from === u.uid || before.to === em;
      if (before.from === u.uid && before.status === 'sent' && after.from === u.uid) return true;
      if (before.to === em && before.status === 'sent' && after.status === 'received') {
        const ch = new Set([...Object.keys(before), ...Object.keys(after)].filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k])));
        return [...ch].every(k => ['status', 'toAcc', 'toAccName', 'receivedAt'].includes(k));
      }
      return false;
    }
    const a = accOf(p); if (!a) return false;
    if (p === 'accounts/' + a) {
      if (!before) return !S.store.has('closedAccounts/' + a) && after.owner === u.uid && JSON.stringify(after.members) === JSON.stringify([u.uid]);
      if ((before.members || []).includes(u.uid)) return true;
      const inv = S.store.get('invites/' + a + '_' + u.email.toLowerCase());
      return !!(after && inv && inv.status === 'pending' && u.emailVerified);
    }
    const ad = S.store.get('accounts/' + a); return !!ad && (ad.members || []).includes(u.uid);
  }
  function applyUpdate(d, upd) {
    d = clone(d) || {};
    for (const [k, v] of Object.entries(upd)) {
      const path = k.split('.'); let o = d; for (let i = 0; i < path.length - 1; i++) o = o[path[i]] = o[path[i]] || {};
      const last = path[path.length - 1];
      if (v && v.__op === 'union') { o[last] = o[last] || []; v.v.forEach(x => { if (!o[last].includes(x)) o[last].push(x); }); }
      else if (v && v.__op === 'remove') o[last] = (o[last] || []).filter(x => !v.v.includes(x));
      else if (v && v.__op === 'del') delete o[last];
      else if (v && v.__op === 'inc') o[last] = (+o[last] || 0) + v.v;
      else o[last] = clone(v);
    }
    return d;
  }
  function write(ops) {             // ops: [{type, path, data, opt}]
    if (S.fail) return P.reject(err(S.fail));   // panne simulée par un test (ex. 'unavailable')
    if (win.__offline) return P.reject(err('unavailable'));   // cet appareil seulement est sans réseau (win.__offline = true ; false puis shared.notify() au retour)
    const staged = new Map();
    const get = p => staged.has(p) ? staged.get(p) : S.store.get(p);
    const entry = LOG && me() ? { t: 'w', u: { uid: me().uid, email: me().email }, sync: syncDiff(), ok: true,
      ops: JSON.parse(JSON.stringify(ops.map(o => ({ type: o.type, path: o.path, data: o.data, merge: !!(o.opt && o.opt.merge), before: S.store.get(o.path) === undefined ? null : S.store.get(o.path) })))) } : null;
    if (entry) S.oplog.push(entry);
    for (const op of ops) {
      const before = get(op.path); let after;
      if (op.type === 'set') after = op.opt && op.opt.merge ? applyUpdate(before, op.data) : applyUpdate({}, op.data);
      else if (op.type === 'update') { if (!before) return P.reject(err('not-found')); after = applyUpdate(before, op.data); }
      else after = undefined;
      if (!canWrite(op.path, before, after)) { if (entry) entry.ok = false; return P.reject(err('permission-denied')); }
      if (after !== undefined && JSON.stringify(after).length > 1048576) { if (entry) entry.ok = false; return P.reject(err('invalid-argument')); }   // Firestore refuse un document de plus de 1 Mo
      staged.set(op.path, after);
    }
    S.writes = (S.writes || 0) + 1;
    staged.forEach((v, p) => v === undefined ? S.store.delete(p) : S.store.set(p, v));
    if (entry) staged.forEach((v, p) => v === undefined ? S.shadow.delete(p) : S.shadow.set(p, JSON.stringify(v)));
    S.notify(); return P.resolve();
  }
  function snapDoc(p) { const d = S.store.get(p); return { id: p.split('/').pop(), exists: d !== undefined, data: () => clone(d), ref: docRef(p), metadata: { hasPendingWrites: false, fromCache: false } }; }
  function docRef(p) {
    return { id: p.split('/').pop(), path: p,
      collection: n => colRef(p + '/' + n),
      get: () => { const d = S.store.get(p), no = d !== undefined && !canRead(p, d); logRead({ t: 'g', path: p, ok: !no, exists: d !== undefined }); if (no) return P.reject(err('permission-denied')); return P.resolve(snapDoc(p)); },
      set: (data, opt) => write([{ type: 'set', path: p, data, opt }]),
      update: data => write([{ type: 'update', path: p, data }]),
      delete: () => write([{ type: 'delete', path: p }]),
      onSnapshot(a, b, c) { const cb = typeof a === 'function' ? a : b, eb = typeof a === 'function' ? b : c;
        const L = { win, fire() { if (win.__offline) return; const d = S.store.get(p); logRead({ t: 'g', path: p, ok: d === undefined || !!canRead(p, d), exists: d !== undefined });
            if (!canRead(p, d)) { if (this.last !== '§denied') { this.last = '§denied'; eb && eb(err('permission-denied')); } return; }
            const j = JSON.stringify(d === undefined ? null : d); if (j === this.last) return; this.last = j; cb(snapDoc(p)); } };
        S.listeners.add(L); setTimeout(() => L.fire(), 0); return () => S.listeners.delete(L); } };
  }
  function colRef(p, filters = [], ord = null, lim = null) {
    const run = () => {
      let docs = [...S.store.keys()].filter(k => parent(k) === p).map(k => snapDoc(k)).filter(s => canRead(s.ref.path, s.data()));
      filters.forEach(([f, o, v]) => docs = docs.filter(s => o === 'array-contains' ? (s.data()[f] || []).includes(v) : s.data()[f] === v));
      if (ord) docs.sort((x, y) => (x.data()[ord[0]] > y.data()[ord[0]] ? 1 : -1) * (ord[1] === 'desc' ? -1 : 1));
      if (lim) docs = docs.slice(0, lim);
      return docs;
    };
    if (accOf(p) && !canRead(p)) {}
    return { path: p,
      doc: id => docRef(p + '/' + (id || ('auto' + (++S.seq) + Math.random().toString(36).slice(2, 8)))),
      add: data => { const r = docRef(p + '/auto' + (++S.seq)); return r.set(data).then(() => r); },
      where: (f, o, v) => colRef(p, filters.concat([[f, o, v]]), ord, lim),
      orderBy: (f, dir) => colRef(p, filters, [f, dir || 'asc'], lim),
      limit: n => colRef(p, filters, ord, n),
      get: () => { const a = accOf(p), no = a && p !== 'accounts' && !canRead(p + '/x', {}); logRead({ t: 'q', path: p, filters, ord, lim, ok: !no }); if (no) return P.reject(err('permission-denied')); const docs = run(); return P.resolve({ docs, empty: !docs.length, size: docs.length }); },
      onSnapshot(a, b, c) { const cb = typeof a === 'function' ? a : b, eb = typeof a === 'function' ? b : c;
        const L = { win, prev: new Map(), fire() { if (win.__offline) return;
            const acc = accOf(p); logRead({ t: 'q', path: p, filters, ord, lim, ok: !(acc && !canRead(p + '/x', {})) }); if (acc && !canRead(p + '/x', {})) { if (!this.denied) { this.denied = 1; eb && eb(err('permission-denied')); } return; }
            const docs = run(), now = new Map(docs.map(s => [s.id, JSON.stringify(s.data())]));
            const ch = [];
            docs.forEach(s => { const o = this.prev.get(s.id); if (o === undefined) ch.push({ type: 'added', doc: s }); else if (o !== now.get(s.id)) ch.push({ type: 'modified', doc: s }); });
            this.prev.forEach((v, id) => { if (!now.has(id)) ch.push({ type: 'removed', doc: { id, data: () => JSON.parse(v), metadata: { hasPendingWrites: false } } }); });
            if (!ch.length && this.started) return; this.started = 1; this.prev = now;
            cb({ docs, empty: !docs.length, size: docs.length, metadata: { hasPendingWrites: false, fromCache: false }, docChanges: () => ch }); } };
        S.listeners.add(L); setTimeout(() => L.fire(), 0); return () => S.listeners.delete(L); } };
  }
  const fs = { enablePersistence: () => P.resolve(), collection: n => colRef(n),
    async runTransaction(fn) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const ops = [], reads = new Map();
        const tx = { get: async r => { if (win.__offline || S.fail === 'unavailable') throw err('unavailable'); const d = S.store.get(r.path); if (d !== undefined && !canRead(r.path, d)) throw err('permission-denied'); reads.set(r.path, JSON.stringify(d)); return snapDoc(r.path); },
          set: (r, data, opt) => { ops.push({ type: 'set', path: r.path, data, opt }); return tx; },
          update: (r, data) => { ops.push({ type: 'update', path: r.path, data }); return tx; },
          delete: r => { ops.push({ type: 'delete', path: r.path }); return tx; } };
        const res = await fn(tx);
        if (S.txDelay) await new Promise(r => setTimeout(r, S.txDelay));
        if ([...reads].some(([p, j]) => JSON.stringify(S.store.get(p)) !== j)) continue;   // conflit → on rejoue
        if (ops.length) await write(ops);
        return res;
      }
      throw err('aborted');
    },
    batch() { const ops = []; return { set: (r, data, opt) => ops.push({ type: 'set', path: r.path, data, opt }), update: (r, data) => ops.push({ type: 'update', path: r.path, data }), delete: r => ops.push({ type: 'delete', path: r.path }), commit: () => write(ops) }; } };
  win.__auth = { user: null, cb: null };
  const authObj = { languageCode: 'fr', get currentUser() { return win.__auth.user; }, onAuthStateChanged(cb) { win.__auth.cb = cb; }, signOut() { win.__auth.user = null; win.__auth.cb(null); return P.resolve(); } };
  win.firebase = { initializeApp() {}, auth: Object.assign(() => authObj, { EmailAuthProvider: { credential() {} } }), firestore: Object.assign(() => fs, { FieldValue: FV }) };
  win.__login = u => { win.__auth.user = Object.assign({ emailVerified: false, reload: () => P.resolve(), getIdToken: () => P.resolve('t'), sendEmailVerification: () => P.resolve() }, u); win.__auth.cb(win.__auth.user); };
};
