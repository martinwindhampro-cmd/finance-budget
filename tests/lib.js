// Outils communs aux scénarios des nouveautés (jsdom + faux Firebase)
const { JSDOM } = require('jsdom'); const fs = require('fs'); const install = require('./fsmock.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const errs = [];
const ok = (n, c, info) => { console.log((c ? '✅' : '❌') + ' ' + n + (!c && info !== undefined ? '  → ' + info : '')); if (!c) fails++; };
function world(file, withWorld) {      // withWorld : un autre monde (ex. l'appli) dont on partage la base, pour tester appli + page d'administration ensemble
  const src = fs.readFileSync(file, 'utf8').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link [^>]*>/g, '');
  const shared = withWorld ? Object.create(withWorld) : { store: new Map(), listeners: new Set(), seq: 0 };
  if (!withWorld) shared.notify = () => setTimeout(() => shared.listeners.forEach(L => { if (!L.win.document) { shared.listeners.delete(L); return; } try { L.fire(); } catch (e) { console.error('listener', e); } }), 3);
  shared.client = name => {
    const dom = new JSDOM(src, { runScripts: 'dangerously', url: 'https://x.test/' + name, pretendToBeVisual: true, beforeParse(w) {
      install(w, shared); w.Chart = class { destroy() {} }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      { const sw = require('node:stream/web'), ut = require('node:util'); w.CompressionStream = sw.CompressionStream; w.DecompressionStream = sw.DecompressionStream; w.TextEncoder = ut.TextEncoder; w.TextDecoder = ut.TextDecoder; }   // le vrai navigateur sait compresser
      w.scrollTo = () => {}; w.Element.prototype.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.matchMedia = () => ({ matches: false, addEventListener() {} }); w.confirm = () => true; w.alert = () => {};
      w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ date: '2026-11-30', rates: { RON: 5, USD: 1.25 } }) });
    } });
    const w = dom.window; w.addEventListener('error', e => { if (!/^TEST:/.test(e.message)) errs.push(name + ': ' + e.message); }); return w;   // « TEST: » = erreur provoquée exprès par un scénario
  };
  return shared;
}
const $q = (w, s) => w.document.querySelector(s);
const click = async (w, s) => { const el = typeof s === 'string' ? $q(w, s) : s; if (!el) throw new Error('introuvable : ' + s); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await wait(40); };
const type = async (w, s, v) => { const el = $q(w, s); if (!el) throw new Error('introuvable : ' + s); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(40); };
const change = async (w, s, v) => { const el = $q(w, s); if (!el) throw new Error('introuvable : ' + s); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(80); };
const J = (w, js) => JSON.parse(w.eval('JSON.stringify(' + js + ')'));
const text = (w, s) => ($q(w, s)?.textContent || '').replace(/\s+/g, ' ');
async function login(S, name = 'robin', uid = 'uA') { const w = S.client(name); await wait(20); w.__login({ uid, email: name + '@test.fr', emailVerified: true }); await wait(600); return w; }
function end() { ok('Aucune erreur dans la page', !errs.length, errs.slice(0, 3).join(' | ')); process.exit(0); }
const run = fn => fn().catch(e => { console.log('CRASH', e.stack || e); process.exit(1); });
module.exports = { wait, ok, world, $q, click, type, change, J, text, login, end, run };
