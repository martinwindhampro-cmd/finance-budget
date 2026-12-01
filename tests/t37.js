// Relais de notifications (push/worker.js) : qui a le droit de s'en servir, et vers où il envoie.
const fs = require('fs'), path = require('path'), crypto = require('crypto').webcrypto;
const ok = (n, c) => console.log((c ? '✅' : '❌') + ' ' + n);
const b64u = b => Buffer.from(b).toString('base64url');
(async () => {
  const rsa = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = Object.assign(await crypto.subtle.exportKey('jwk', rsa.publicKey), { kid: 'k1' });
  const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const code = fs.readFileSync(path.join(__dirname, '..', 'push', 'worker.js'), 'utf8')
    .replace("'__VAPID_PUBLIC__'", `'${b64u(await crypto.subtle.exportKey('raw', vapid.publicKey))}'`)
    .replace("'__VAPID_PRIVATE__'", `'${(await crypto.subtle.exportKey('jwk', vapid.privateKey)).d}'`);
  const worker = (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default;
  const sent = [];
  global.fetch = async (u, o) => String(u).includes('securetoken') ? { json: async () => ({ keys: [jwk] }) } : (sent.push({ u: String(u), o }), { status: 201 });
  const token = async extra => {
    const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' }));
    const p = b64u(JSON.stringify(Object.assign({ aud: 'finance-budget-2026', iss: 'https://securetoken.google.com/finance-budget-2026', sub: 'uA', email: 'a@test.fr', email_verified: true, exp: Date.now() / 1000 + 600 }, extra)));
    return h + '.' + p + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', rsa.privateKey, Buffer.from(h + '.' + p)));
  };
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPub = await crypto.subtle.exportKey('raw', ua.publicKey);
  const sub = endpoint => ({ endpoint, keys: { p256dh: b64u(uaPub), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } });
  const call = async (to, tok, origin = 'https://martinwindhampro-cmd.github.io', extra = {}) => {
    const r = await worker.fetch(new Request('https://relais.test/', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + tok }, body: JSON.stringify(Object.assign({ to, body: 'x' }, extra)) }));
    return { status: r.status, j: await r.json() };
  };
  const good = [sub('https://web.push.apple.com/abc')];
  let r = await call(good, await token({}));
  ok('Utilisateur confirmé : la notification part', r.status === 200 && r.j.res[0] === 201 && sent.length === 1);
  r = await call(good, await token({ email_verified: false }));
  ok('Email non confirmé : refusé', r.status === 401 && sent.length === 1);
  r = await call(good, await token({ aud: 'autre-projet' }));
  ok('Jeton d\'un autre projet : refusé', r.status === 401 && sent.length === 1);
  r = await call(good, (await token({})).slice(0, -6) + 'AAAAAA');
  ok('Signature falsifiée : refusée', r.status === 401 && sent.length === 1);
  r = await call(good, await token({}), 'https://pirate.example');
  ok('Autre site : refusé', r.status === 403 && sent.length === 1);
  r = await call([sub('https://storage.googleapis.com/x'), sub('https://pirate.example/x'), sub('https://web.push.apple.com.pirate.example/x')], await token({}));
  ok('Adresses qui ne sont pas des services de notification : refusées', r.j.res.every(s => s === 400) && sent.length === 1);
  r = await call([sub('https://fcm.googleapis.com/fcm/send/x'), sub('https://updates.push.services.mozilla.com/x'), sub('https://wns2-par.notify.windows.com/x')], await token({}));
  ok('Android, Firefox et Windows restent acceptés', r.j.res.every(s => s === 201) && sent.length === 4);
  r = await call(good, await token({}), undefined, { gros: 'x'.repeat(30000) });
  ok('Message démesuré : refusé', r.status === 413 && sent.length === 4);
  process.exit(0);
})().catch(e => { console.log('CRASH', e.stack || e); process.exit(1); });
