/* Tests des règles de sécurité sur le VRAI émulateur Firestore (données fictives, aucun accès au projet réel).
   ⛔ = une attaque qui doit être refusée · ✔ = un usage normal qui doit rester permis.
   Lancement : voir tests/rules/run.sh */
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const firebase = require('firebase/compat/app'); require('firebase/compat/firestore');
const fs = require('fs'), path = require('path');
const FV = firebase.firestore.FieldValue;

const RULES = process.env.RULES_FILE || path.join(__dirname, '..', '..', 'firestore.rules');
const U = {
  alice: ['uA', 'alice@test.fr'], bruno: ['uB', 'bruno@test.fr'], mallory: ['uM', 'mallory@test.fr'],
  mallory2: ['uM2', 'mallory2@test.fr'], paul: ['uP', 'paul@test.fr'], boss: ['uR', 'boss@test.fr']
};
let env;
const as = (who, verified = true) => env.authenticatedContext(U[who][0], { email: U[who][1], email_verified: verified }).firestore();
const seed = fn => env.withSecurityRulesDisabled(async c => fn(c.firestore()));

// ---------- Données de départ ----------
const account = (extra = {}) => Object.assign({ name: 'Compte joint', bank: '', color: '#4338CA', owner: 'uA', members: ['uA', 'uB'],
  memberEmails: { uA: 'alice@test.fr', uB: 'bruno@test.fr' }, meta: '{}', createdAt: 1, updatedAt: 1, updatedBy: 'uA' }, extra);
const link = (a, b, status = 'accepted') => {
  const emails = [U[a][1], U[b][1]].sort();
  return [emails.join('__'), { emails, from: U[a][0], fromEmail: U[a][1], to: U[b][1], status, at: 1,
    uids: status === 'accepted' ? { [U[a][0]]: U[a][1], [U[b][0]]: U[b][1] } : { [U[a][0]]: U[a][1] } }];
};
const side = (who, acc) => ({ kind: 'user', uid: U[who][0], email: U[who][1], acc, accName: 'x' });
const pdebt = (a, b, extra = {}) => Object.assign({ id: 'd1', name: 'Resto', amount: 40, payments: [], at: 1,
  lender: side(a, 'accA'), borrower: side(b, 'accB'), members: [U[a][0], U[b][0]],
  emails: { [U[a][0]]: U[a][1], [U[b][0]]: U[b][1] }, createdBy: U[a][0], updatedAt: 1 }, extra);
const invite = (acc, from, to, status = 'pending') => [acc + '_' + U[to][1], { acc, accName: 'Compte joint', from: U[from][0], fromEmail: U[from][1], to: U[to][1], status, at: 1 }];
const transfer = (from, to, extra = {}) => Object.assign({ from: U[from][0], fromEmail: U[from][1], to: U[to][1], amount: 10, label: 'x', date: '2026-12-01', k: '2026-12', status: 'sent', at: 1 }, extra);
const shfix = (extra = {}) => Object.assign({ members: ['uA', 'uB'], emails: { uA: 'alice@test.fr', uB: 'bruno@test.fr' }, from: 'uA', fromEmail: 'alice@test.fr', fromAcc: 'joint', tmplId: 't1',
  to: 'uB', toEmail: 'bruno@test.fr', status: 'pending', at: 1, tpl: { name: 'Box', amount: 30, date: '5', cat: 'Abonnement' } }, extra);

const put = (col, id, data) => seed(db => db.collection(col).doc(id).set(data));
const base = async () => {
  await env.clearFirestore();
  await put('accounts', 'joint', account());
  await put('links', ...link('alice', 'bruno'));
};

const T = [];
const test = (name, fn) => T.push([name, fn]);
const no = p => assertFails(p), yes = p => assertSucceeds(p);

// ========== COMPTES ==========
test('⛔ un membre retire le propriétaire et prend sa place', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').update({ owner: 'uB', members: ['uB'] }));
});
test('⛔ un membre supprime la fiche du compte', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').delete());
});
test('⛔ un membre ajoute un inconnu au compte', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').update({ members: FV.arrayUnion('uM') }));
});
test('⛔ un membre falsifie l\'email d\'un autre membre', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').update({ 'memberEmails.uA': 'faux@test.fr' }));
});
test('⛔ le propriétaire ajoute quelqu\'un sans son accord (sans invitation)', async () => {
  await base(); await no(as('alice').collection('accounts').doc('joint').update({ members: FV.arrayUnion('uP') }));
});
test('⛔ une couleur de compte contenant du code est enregistrée', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').update({ color: '"><img src=x onerror=alert(1)>' }));
});
test('⛔ un inconnu lit un compte', async () => {
  await base(); await no(as('mallory').collection('accounts').doc('joint').get());
});
test('⛔ une personne non connectée à l\'app lit un compte', async () => {
  await base(); await no(env.unauthenticatedContext().firestore().collection('accounts').doc('joint').get());
});
test('✔ un membre modifie les réglages, la couleur et le résumé du compte', async () => {
  await base();
  await yes(as('bruno').collection('accounts').doc('joint').update({ meta: '{"a":1}', summary: { k: '2026-12', current: 1, est: 1, rav: 1 }, updatedAt: 2, updatedBy: 'uB' }));
  await yes(as('bruno').collection('accounts').doc('joint').update({ color: '#0F766E' }));
});
test('✔ un membre écrit un mois et un relevé', async () => {
  await base();
  await yes(as('bruno').collection('accounts').doc('joint').collection('months').doc('2026-12').set({ data: '{}', updatedAt: 1, updatedBy: 'uB' }));
  await yes(as('bruno').collection('accounts').doc('joint').collection('statements').doc('a_b').set({ lines: '[]', by: 'uB' }));
});
test('✔ un membre quitte le compte', async () => {
  await base(); await yes(as('bruno').collection('accounts').doc('joint').update({ members: FV.arrayRemove('uB'), 'memberEmails.uB': FV.delete() }));
});
test('✔ le propriétaire retire un membre', async () => {
  await base(); await yes(as('alice').collection('accounts').doc('joint').update({ members: FV.arrayRemove('uB'), 'memberEmails.uB': FV.delete() }));
});
test('✔ le propriétaire quitte en transmettant la propriété', async () => {
  await base(); await yes(as('alice').collection('accounts').doc('joint').update({ members: FV.arrayRemove('uA'), 'memberEmails.uA': FV.delete(), owner: 'uB' }));
});
test('✔ créer son propre compte', async () => {
  await base(); await yes(as('paul').collection('accounts').doc('p1').set(account({ owner: 'uP', members: ['uP'], memberEmails: { uP: 'paul@test.fr' }, updatedBy: 'uP' })));
});

// ========== INVITATIONS ==========
const join = (who, id) => { const db = as(who), b = db.batch();
  b.update(db.collection('accounts').doc('joint'), { members: FV.arrayUnion(U[who][0]), ['memberEmails.' + U[who][0]]: U[who][1] });
  b.update(db.collection('invites').doc(id), { status: 'accepted', answeredAt: 2 }); return b.commit(); };
test('✔ inviter puis rejoindre un compte (email confirmé)', async () => {
  await base(); const [id, inv] = invite('joint', 'bruno', 'paul');
  await yes(as('bruno').collection('invites').doc(id).set(inv));
  await yes(join('paul', id));
});
test('⛔ membre retiré qui revient avec une invitation non consommée', async () => {
  await base(); const [id, inv] = invite('joint', 'alice', 'paul'); await put('invites', id, inv);
  await no(as('paul').collection('accounts').doc('joint').update({ members: FV.arrayUnion('uP'), 'memberEmails.uP': 'paul@test.fr' }));
});
test('⛔ recréer un compte supprimé pour lire ce qui en resterait', async () => {
  await base(); await yes(as('alice').collection('closedAccounts').doc('joint').set({ at: 1 })); await yes(as('alice').collection('accounts').doc('joint').delete());
  await no(as('bruno').collection('accounts').doc('joint').set(account({ owner: 'uB', members: ['uB'], memberEmails: { uB: 'bruno@test.fr' } })));
});
test('⛔ marquer comme supprimé le compte d’un autre, ou effacer la marque', async () => {
  await base(); await no(as('bruno').collection('closedAccounts').doc('joint').set({ at: 1 })); await no(as('mallory').collection('closedAccounts').doc('nouveau').set({ at: 1 }));
  await yes(as('alice').collection('closedAccounts').doc('joint').set({ at: 1 })); await no(as('alice').collection('closedAccounts').doc('joint').delete());
});
test('⛔ rejoindre sans email confirmé', async () => {
  await base(); const [id, inv] = invite('joint', 'alice', 'paul'); await put('invites', id, inv);
  const db = as('paul', false), b = db.batch();
  b.update(db.collection('accounts').doc('joint'), { members: FV.arrayUnion('uP'), 'memberEmails.uP': 'paul@test.fr' });
  b.update(db.collection('invites').doc(id), { status: 'accepted', answeredAt: 2 });
  await no(b.commit());
});
test('⛔ une personne retirée réactive son ancienne invitation', async () => {
  await base(); await put('accounts', 'joint', account({ members: ['uA'], memberEmails: { uA: 'alice@test.fr' } }));
  const [id, inv] = invite('joint', 'alice', 'mallory', 'accepted'); await put('invites', id, inv);
  await no(as('mallory').collection('invites').doc(id).update({ status: 'pending' }));
});
test('⛔ une personne retirée revient avec une invitation envoyée à sa 2e adresse', async () => {
  await base(); await put('accounts', 'joint', account({ members: ['uA'], memberEmails: { uA: 'alice@test.fr' } }));
  const [id, inv] = invite('joint', 'mallory', 'mallory2'); await put('invites', id, inv);
  await no(join('mallory2', id));
});
test('⛔ une personne retirée remet « en attente » une invitation qu\'elle avait envoyée', async () => {
  await base(); await put('accounts', 'joint', account({ members: ['uA'], memberEmails: { uA: 'alice@test.fr' } }));
  const [id, inv] = invite('joint', 'mallory', 'mallory2', 'declined'); await put('invites', id, inv);
  await no(as('mallory').collection('invites').doc(id).update({ status: 'pending' }));
});
test('⛔ la personne invitée écrit du code dans le statut de l\'invitation', async () => {
  await base(); const [id, inv] = invite('joint', 'alice', 'paul'); await put('invites', id, inv);
  await no(as('paul').collection('invites').doc(id).update({ status: '<img src=x onerror=alert(1)>' }));
});
test('✔ refuser une invitation, puis être réinvité', async () => {
  await base(); const [id, inv] = invite('joint', 'alice', 'paul'); await put('invites', id, inv);
  await yes(as('paul').collection('invites').doc(id).update({ status: 'declined', answeredAt: 2 }));
  await yes(as('alice').collection('invites').doc(id).set(inv));
});
test('✔ un membre peut réinviter une personne invitée par quelqu\'un qui a quitté le compte', async () => {
  await base(); const [id, inv] = invite('joint', 'mallory', 'paul'); await put('invites', id, inv);
  await yes(as('alice').collection('invites').doc(id).set(Object.assign({}, inv, { from: 'uA', fromEmail: 'alice@test.fr' })));
});

// ========== IDENTITÉ / CONNEXIONS ==========
test('⛔ sans email confirmé, lire les virements envoyés à cette adresse', async () => {
  await base(); await put('transfers', 't1', transfer('alice', 'paul'));
  await no(as('paul', false).collection('transfers').where('to', '==', 'paul@test.fr').get());
});
test('⛔ sans email confirmé, lire et accepter une demande de connexion', async () => {
  await base(); const [id, l] = link('alice', 'paul', 'pending'); await put('links', id, l);
  await no(as('paul', false).collection('links').doc(id).get());
  await no(as('paul', false).collection('links').doc(id).update({ status: 'accepted', answeredAt: 2, 'uids.uP': 'paul@test.fr' }));
});
test('⛔ à l\'acceptation, attribuer un identifiant à l\'adresse d\'un autre', async () => {
  await base(); const [id, l] = link('alice', 'paul', 'pending'); await put('links', id, l);
  await no(as('paul').collection('links').doc(id).update({ status: 'accepted', answeredAt: 2, 'uids.uA': 'paul@test.fr' }));
});
test('⛔ envoyer un virement au nom de quelqu\'un d\'autre', async () => {
  await base(); await no(as('mallory').collection('transfers').doc('t2').set(transfer('mallory', 'bruno', { fromEmail: 'alice@test.fr' })));
});
test('⛔ envoyer une invitation au nom de quelqu\'un d\'autre', async () => {
  await base(); const [id, inv] = invite('joint', 'bruno', 'paul');
  await no(as('bruno').collection('invites').doc(id).set(Object.assign(inv, { fromEmail: 'alice@test.fr' })));
});
test('✔ demander et accepter une connexion', async () => {
  await base(); const [id, l] = link('alice', 'paul', 'pending');
  await yes(as('alice').collection('links').doc(id).set(l));
  await yes(as('paul').collection('links').where('emails', 'array-contains', 'paul@test.fr').get());
  await yes(as('paul').collection('links').doc(id).update({ status: 'accepted', answeredAt: 2, 'uids.uP': 'paul@test.fr' }));
});
test('✔ virement : envoyer, corriger, recevoir', async () => {
  await base(); const ref = who => as(who).collection('transfers').doc('t3');
  await yes(ref('alice').set(transfer('alice', 'bruno')));
  await yes(ref('alice').update({ amount: 12, date: '2026-12-02', label: 'y' }));
  await yes(as('bruno').collection('transfers').where('to', '==', 'bruno@test.fr').get());
  await yes(ref('bruno').update({ status: 'received', toAcc: 'b', toAccName: 'B', receivedAt: 3 }));
});
test('✔ annuaire : visible par les personnes connectées seulement', async () => {
  await base(); await yes(as('alice').collection('directory').doc('alice@test.fr').set({ uid: 'uA', accounts: [] }, { merge: true }));
  await yes(as('bruno').collection('directory').doc('alice@test.fr').get());
  await no(as('mallory').collection('directory').doc('alice@test.fr').get());
});
test('✔ sans email confirmé, ses propres comptes restent utilisables', async () => {
  await base(); const db = as('alice', false);
  await yes(db.collection('users').doc('uA').set({ accounts: ['joint'] }));
  await yes(db.collection('accounts').doc('joint').get());
  await yes(db.collection('accounts').where('members', 'array-contains', 'uA').get());
  await yes(db.collection('accounts').doc('joint').collection('months').doc('2026-12').set({ data: '{}' }));
});

// ========== AVANCES PARTAGÉES ==========
test('⛔ un inconnu (non connecté à moi) ajoute une avance chez moi', async () => {
  await base(); await no(as('mallory').collection('pdebts').doc('d1').set(pdebt('mallory', 'bruno')));
});
test('⛔ une seule personne clôture puis supprime l\'avance', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno'));
  await no(as('bruno').collection('pdebts').doc('d1').update({ closed: true }));
});
test('⛔ elle fabrique elle-même l\'accord de l\'autre', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno'));
  await no(as('bruno').collection('pdebts').doc('d1').update({ 'delAsk.uA': true }));
});
test('⛔ le créateur annule une part déjà acceptée pour pouvoir la supprimer', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno', { invite: { status: 'accepted', at: 1 } }));
  await no(as('alice').collection('pdebts').doc('d1').update({ invite: { status: 'declined', at: 1 } }));
  await no(as('alice').collection('pdebts').doc('d1').update({ closed: true }));
});
test('⛔ le créateur accepte la part à la place de l\'autre', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno', { invite: { status: 'pending', at: 1 } }));
  await no(as('alice').collection('pdebts').doc('d1').update({ invite: { status: 'accepted', at: 1 } }));
});
test('⛔ changer le créateur ou les membres d\'une avance', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno'));
  await no(as('bruno').collection('pdebts').doc('d1').update({ createdBy: 'uB' }));
  await no(as('bruno').collection('pdebts').doc('d1').update({ members: ['uB', 'uM'] }));
});
test('✔ créer une avance avec une personne connectée et la modifier à deux', async () => {
  await base(); await yes(as('alice').collection('pdebts').doc('d1').set(pdebt('alice', 'bruno')));
  await yes(as('bruno').collection('pdebts').where('members', 'array-contains', 'uB').get());
  await yes(as('bruno').collection('pdebts').doc('d1').update({ payments: [{ id: 'p', amount: 5 }] }));
});
test('✔ suppression à deux : l\'un demande, l\'autre accepte', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno'));
  await yes(as('alice').collection('pdebts').doc('d1').update({ delAsk: { uA: true }, reqs: [{ id: 'r', by: 'uA', type: 'debt', status: 'pending' }] }));
  await yes(as('bruno').collection('pdebts').doc('d1').update({ closed: true }));
  await yes(as('bruno').collection('pdebts').doc('d1').delete());
});
test('✔ part refusée : le créateur peut la renvoyer ou la retirer', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno', { invite: { status: 'pending', at: 1 } }));
  await yes(as('bruno').collection('pdebts').doc('d1').update({ invite: { status: 'declined', at: 1, answeredAt: 2 } }));
  await yes(as('alice').collection('pdebts').doc('d1').update({ invite: { status: 'pending', at: 3 } }));
  await yes(as('alice').collection('pdebts').doc('d1').update({ closed: true }));
  await yes(as('alice').collection('pdebts').doc('d1').delete());
});

test('⛔ l’autre programme un remboursement automatique à mon nom (mon appli l’exécuterait)', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno'));
  await no(as('bruno').collection('pdebts').doc('d1').update({ auto: { by: 'uA', amount: 20, day: 1, next: '2026-12' } }));
  await no(as('bruno').collection('pdebts').doc('d2').set(pdebt('bruno', 'alice', { id: 'd2', auto: { by: 'uA', amount: 20 } })));
});
test('✔ programmer, avancer et arrêter MON remboursement automatique', async () => {
  await base(); await put('pdebts', 'd1', pdebt('alice', 'bruno'));
  await yes(as('bruno').collection('pdebts').doc('d1').update({ auto: { by: 'uB', amount: 20, day: 1, next: '2026-12' } }));
  await yes(as('bruno').collection('pdebts').doc('d1').update({ 'auto.next': '2027-01' }));
  await yes(as('alice').collection('pdebts').doc('d1').update({ payments: [{ id: 'q', amount: 1 }] }));
  await yes(as('alice').collection('pdebts').doc('d1').update({ auto: FV.delete() }));
});

// ========== CHARGES FIXES PARTAGÉES ==========
test('⛔ l\'expéditeur déclare la charge « acceptée » à la place de l\'autre', async () => {
  await base(); await put('shfix', 's1', shfix());
  await no(as('alice').collection('shfix').doc('s1').update({ status: 'accepted' }));
});
test('⛔ un inconnu envoie une demande de charge fixe', async () => {
  await base(); await no(as('mallory').collection('shfix').doc('s2').set(shfix({ members: ['uM', 'uB'], emails: { uM: 'mallory@test.fr', uB: 'bruno@test.fr' }, from: 'uM', fromEmail: 'mallory@test.fr' })));
});
test('✔ proposer puis accepter une charge fixe partagée', async () => {
  await base(); await yes(as('alice').collection('shfix').doc('s1').set(shfix()));
  await yes(as('bruno').collection('shfix').doc('s1').update({ status: 'accepted', answeredAt: 2, toAcc: 'b', toAccName: 'B' }));
});

// ========== SAUVEGARDES & JOURNAL ==========
const bk = () => as('bruno').collection('accounts').doc('joint').collection('backups').doc('2026-12-01');
const bkData = () => ({ budgetData: '{}', kind: 'quotidienne', by: 'bruno@test.fr', createdAt: Date.now() });
test('✔ un membre crée et lit une sauvegarde', async () => { await base(); await yes(bk().set(bkData())); await yes(bk().get()); });
test('⛔ un membre efface les sauvegardes', async () => {
  await base(); await seed(db => db.doc('accounts/joint/backups/2026-12-01').set(bkData())); await no(bk().delete());
});
test('⛔ un membre réécrit une sauvegarde existante', async () => {
  await base(); await seed(db => db.doc('accounts/joint/backups/2026-12-01').set(bkData())); await no(bk().set(Object.assign(bkData(), { budgetData: 'vide' })));
});
test('✔ le propriétaire peut faire le ménage des sauvegardes', async () => {
  await base(); await seed(db => db.doc('accounts/joint/backups/2026-12-01').set(bkData()));
  await yes(as('alice').collection('accounts').doc('joint').collection('backups').doc('2026-12-01').delete());
});
test('⛔ un membre écrit un message au nom d\'un autre', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').collection('activity').add({ by: 'uA', byEmail: 'alice@test.fr', text: 'x', at: 1 }));
});
test('✔ un membre ajoute un message au journal', async () => {
  await base(); await yes(as('bruno').collection('accounts').doc('joint').collection('activity').add({ by: 'uB', byEmail: 'bruno@test.fr', text: 'x', at: 1, month: '2026-12' }));
});
test('⛔ un membre écrit dans un dossier inconnu du compte', async () => {
  await base(); await no(as('bruno').collection('accounts').doc('joint').collection('autre').doc('x').set({ a: 1 }));
});

// ---------- Table de correspondances (administrateur) ----------
const MAPDOC = (extra = {}) => Object.assign({ items: [{ id: 'a1', w: 'carrefour', cat: 'Alimentation', site: 'carrefour.com', on: true }], v: 1, at: 1, by: 'uR' }, extra);
const withAdmin = async () => { await base(); await put('admins', 'uR', { ok: true }); await put('config', 'mapping', MAPDOC()); };
test('✔ tout utilisateur connecté lit la table', async () => { await withAdmin(); await yes(as('bruno').doc('config/mapping').get()); });
test('⛔ un visiteur non connecté ne lit pas la table', async () => { await withAdmin(); await no(env.unauthenticatedContext().firestore().doc('config/mapping').get()); });
test('⛔ un utilisateur ordinaire modifie la table', async () => { await withAdmin(); await no(as('bruno').doc('config/mapping').set(MAPDOC({ by: 'uB', v: 2 }))); });
test('⛔ un utilisateur ordinaire crée la table', async () => { await base(); await no(as('bruno').doc('config/mapping').set(MAPDOC({ by: 'uB' }))); });
test('⛔ un utilisateur ordinaire se nomme administrateur', async () => { await base(); await no(as('bruno').doc('admins/uB').set({ ok: true })); });
test('⛔ même l\'administrateur ne peut pas écrire dans admins', async () => { await withAdmin(); await no(as('boss').doc('admins/uM').set({ ok: true })); });
test('⛔ lire la fiche administrateur d\'un autre', async () => { await withAdmin(); await no(as('bruno').doc('admins/uR').get()); });
test('✔ chacun peut vérifier s\'il est administrateur', async () => { await withAdmin(); await yes(as('boss').doc('admins/uR').get()); await yes(as('bruno').doc('admins/uB').get()); });
test('✔ l\'administrateur modifie la table', async () => { await withAdmin(); await yes(as('boss').doc('config/mapping').set(MAPDOC({ v: 2, at: 5 }))); });
test('⛔ l\'administrateur écrit au nom d\'un autre', async () => { await withAdmin(); await no(as('boss').doc('config/mapping').set(MAPDOC({ by: 'uA' }))); });
test('⛔ l\'administrateur ajoute un champ inconnu', async () => { await withAdmin(); await no(as('boss').doc('config/mapping').set(MAPDOC({ x: 1 }))); });
test('⛔ l\'administrateur met une table qui n\'est pas une liste', async () => { await withAdmin(); await no(as('boss').doc('config/mapping').set(MAPDOC({ items: 'oups' }))); });
test('⛔ l\'administrateur dépasse 8000 entrées', async () => { await withAdmin(); await no(as('boss').doc('config/mapping').set(MAPDOC({ items: Array.from({ length: 8001 }, (_, i) => ({ id: 'i' + i, w: 'ab', cat: 'x' })) }))); });
test('⛔ l\'administrateur écrit un autre document de config', async () => { await withAdmin(); await no(as('boss').doc('config/autre').set(MAPDOC())); });
test('⛔ personne ne supprime la table', async () => { await withAdmin(); await no(as('boss').doc('config/mapping').delete()); });
test('⛔ un utilisateur ordinaire lit ou écrit l\'historique', async () => {
  await withAdmin(); await put('mappingHistory', 'h1', { at: 1, by: 'uR', action: 'x', v: 1, n: 1, items: [] });
  await no(as('bruno').doc('mappingHistory/h1').get()); await no(as('bruno').doc('mappingHistory/h2').set({ at: 1 })); await no(as('bruno').doc('mappingHistory/h1').delete());
});
test('✔ l\'administrateur ajoute, lit et nettoie l\'historique ; ⛔ pas de réécriture', async () => {
  await withAdmin(); const h = as('boss').doc('mappingHistory/h1');
  await yes(h.set({ at: 1, by: 'uR', action: 'x', v: 1, n: 0, items: [] })); await yes(h.get()); await no(h.update({ action: 'truqué' })); await yes(h.delete());
});
test('⛔ la table reste invisible sans les règles : un dossier voisin ne l\'ouvre pas', async () => { await withAdmin(); await no(as('bruno').doc('config/mapping/sous/x').set({ a: 1 })); });

const ANNDOC = (extra = {}) => Object.assign({ text: 'Nouveauté', kind: 'info', on: true, v: 1, until: 0, at: 1, by: 'uR' }, extra);
test('✔ l’administrateur publie une annonce, tout le monde la lit', async () => { await withAdmin(); await yes(as('boss').doc('config/announcement').set(ANNDOC())); await yes(as('bruno').doc('config/announcement').get()); });
test('⛔ un utilisateur ordinaire publie une annonce', async () => { await withAdmin(); await no(as('bruno').doc('config/announcement').set(ANNDOC({ by: 'uB' }))); });
test('⛔ annonce de plus de 300 caractères', async () => { await withAdmin(); await no(as('boss').doc('config/announcement').set(ANNDOC({ text: 'x'.repeat(301) }))); });
test('⛔ annonce d’un type inconnu', async () => { await withAdmin(); await no(as('boss').doc('config/announcement').set(ANNDOC({ kind: 'script' }))); });
test('⛔ annonce avec un champ en trop ou au nom d’un autre', async () => { await withAdmin(); await no(as('boss').doc('config/announcement').set(ANNDOC({ html: '<b>' }))); await no(as('boss').doc('config/announcement').set(ANNDOC({ by: 'uA' }))); });
test('⛔ personne ne supprime l’annonce', async () => { await withAdmin(); await put('config', 'announcement', ANNDOC()); await no(as('boss').doc('config/announcement').delete()); });

const CATDOC = (extra = {}) => Object.assign({ items: [{ id: 'c1', w: 'netflix', name: 'Netflix', price: 13.49, every: 1, cat: 'Abonnement', site: 'netflix.com', on: true }], v: 1, at: 1, by: 'uR' }, extra);
test('✔ l’administrateur écrit le catalogue, tout le monde le lit', async () => { await withAdmin(); await yes(as('boss').doc('config/catalog').set(CATDOC())); await yes(as('bruno').doc('config/catalog').get()); });
test('⛔ un utilisateur ordinaire écrit le catalogue', async () => { await withAdmin(); await no(as('bruno').doc('config/catalog').set(CATDOC({ by: 'uB' }))); });
test('⛔ catalogue : champ en trop, au nom d’un autre, ou plus de 1000 entrées', async () => {
  await withAdmin(); await no(as('boss').doc('config/catalog').set(CATDOC({ x: 1 }))); await no(as('boss').doc('config/catalog').set(CATDOC({ by: 'uA' })));
  await no(as('boss').doc('config/catalog').set(CATDOC({ items: Array.from({ length: 1001 }, (_, i) => ({ id: 'i' + i, w: 'ab' })) })));
});
const TAUDOC = (extra = {}) => Object.assign({ items: [{ id: 'livret-a', bank: '', name: 'Livret A', plans: [{ name: '', r: [{ d: '2026-08-01', t: [{ u: 0, p: 1.7 }] }] }] }], v: 1, at: 1, by: 'uR' }, extra);
test('✔ l’administrateur corrige les taux, tout le monde les lit', async () => { await withAdmin(); await yes(as('boss').doc('config/taux').set(TAUDOC())); await yes(as('bruno').doc('config/taux').get()); });
test('⛔ un utilisateur ordinaire modifie ou supprime les taux', async () => { await withAdmin(); await no(as('bruno').doc('config/taux').set(TAUDOC({ by: 'uB' }))); await put('config', 'taux', TAUDOC()); await no(as('bruno').doc('config/taux').update({ items: [], by: 'uB' })); await no(as('boss').doc('config/taux').delete()); });
test('⛔ taux : champ en trop, au nom d’un autre, ou plus de 300 entrées', async () => {
  await withAdmin(); await no(as('boss').doc('config/taux').set(TAUDOC({ x: 1 }))); await no(as('boss').doc('config/taux').set(TAUDOC({ by: 'uA' })));
  await no(as('boss').doc('config/taux').set(TAUDOC({ items: Array.from({ length: 301 }, (_, i) => ({ id: 'T' + i })) })));
});
const TITDOC = (extra = {}) => Object.assign({ items: [{ c: 'WPEA', name: 'iShares MSCI World PEA', kind: 'e', zone: 'Monde', pea: 1, isin: '', top: true, off: false }], v: 1, at: 1, by: 'uR' }, extra);
test('✔ l’administrateur corrige les titres, tout le monde les lit', async () => { await withAdmin(); await yes(as('boss').doc('config/titres').set(TITDOC())); await yes(as('bruno').doc('config/titres').get()); });
test('⛔ un utilisateur ordinaire modifie ou supprime les titres', async () => { await withAdmin(); await no(as('bruno').doc('config/titres').set(TITDOC({ by: 'uB' }))); await put('config', 'titres', TITDOC()); await no(as('bruno').doc('config/titres').update({ items: [], by: 'uB' })); await no(as('boss').doc('config/titres').delete()); });
test('⛔ titres : champ en trop, au nom d’un autre, ou plus de 600 entrées', async () => {
  await withAdmin(); await no(as('boss').doc('config/titres').set(TITDOC({ x: 1 }))); await no(as('boss').doc('config/titres').set(TITDOC({ by: 'uA' })));
  await no(as('boss').doc('config/titres').set(TITDOC({ items: Array.from({ length: 601 }, (_, i) => ({ c: 'T' + i })) })));
});
const SUG = (extra = {}) => Object.assign({ label: 'Boulangerie Paul', cat: 'Alimentation', n: 1, at: 1 }, extra);
test('✔ un utilisateur confirmé propose un libellé (création avec n = 1)', async () => { await withAdmin(); await yes(as('bruno').doc('suggestions/boulangerie_paul').set(SUG())); });
test('✔ une 2e proposition du même libellé compte +1 (sans rien lire)', async () => {
  await withAdmin(); await put('suggestions', 'boulangerie_paul', SUG());
  await yes(as('alice').doc('suggestions/boulangerie_paul').set({ label: 'Boulangerie Paul', cat: 'Alimentation', n: FV.increment(1), at: 2 }, { merge: true }));
});
test('✔ la création par incrément (premier envoi) est acceptée', async () => { await withAdmin(); await yes(as('bruno').doc('suggestions/nouveau_lieu').set({ label: 'Nouveau lieu', cat: '', n: FV.increment(1), at: 2 }, { merge: true })); });
test('⛔ proposition par un email non confirmé', async () => { await withAdmin(); await no(as('bruno', false).doc('suggestions/boulangerie_paul').set(SUG())); });
test('⛔ proposition sans connexion', async () => { await withAdmin(); await no(env.unauthenticatedContext().firestore().doc('suggestions/boulangerie_paul').set(SUG())); });
test('⛔ proposition truquée : n autre que 1, champ en plus (identifiant), libellé trop court ou trop long', async () => {
  await withAdmin();
  await no(as('bruno').doc('suggestions/a_b').set(SUG({ n: 50 }))); await no(as('bruno').doc('suggestions/a_b').set(SUG({ uid: 'uB' })));
  await no(as('bruno').doc('suggestions/a_b').set(SUG({ label: 'x' }))); await no(as('bruno').doc('suggestions/a_b').set(SUG({ label: 'x'.repeat(61) })));
});
test('⛔ identifiant de document non conforme (majuscules, espaces, chemin)', async () => { await withAdmin(); await no(as('bruno').doc('suggestions/Boulangerie Paul').set(SUG())); await no(as('bruno').doc('suggestions/a').set(SUG())); });
test('⛔ gonfler le compteur (n + 5) ou le remettre à zéro', async () => {
  await withAdmin(); await put('suggestions', 'boulangerie_paul', SUG({ n: 3 }));
  await no(as('bruno').doc('suggestions/boulangerie_paul').set(SUG({ n: 8 }))); await no(as('bruno').doc('suggestions/boulangerie_paul').set(SUG({ n: 1 })));
});
test('⛔ un utilisateur ordinaire lit ou supprime les propositions', async () => {
  await withAdmin(); await put('suggestions', 'boulangerie_paul', SUG());
  await no(as('bruno').doc('suggestions/boulangerie_paul').get()); await no(as('bruno').collection('suggestions').get()); await no(as('bruno').doc('suggestions/boulangerie_paul').delete());
});
test('✔ l’administrateur lit et supprime les propositions', async () => {
  await withAdmin(); await put('suggestions', 'boulangerie_paul', SUG());
  await yes(as('boss').collection('suggestions').orderBy('n', 'desc').limit(50).get()); await yes(as('boss').doc('suggestions/boulangerie_paul').delete());
});

const START = (extra = {}) => Object.assign({ cats: ['Logement', 'Alimentation'], budgets: [{ cat: 'Alimentation', amount: 300 }], off: ['voyages'], on: true, v: 1, at: 1, by: 'uR' }, extra);
test('✔ l’administrateur écrit le modèle de départ, un utilisateur le lit', async () => { await withAdmin(); await yes(as('boss').doc('config/starter').set(START())); await yes(as('bruno').doc('config/starter').get()); });
test('⛔ un utilisateur ordinaire écrit le modèle de départ', async () => { await withAdmin(); await no(as('bruno').doc('config/starter').set(START({ by: 'uB' }))); });
test('⛔ modèle de départ : champ en trop, au nom d’un autre, trop de catégories ou de budgets', async () => {
  await withAdmin(); await no(as('boss').doc('config/starter').set(START({ x: 1 }))); await no(as('boss').doc('config/starter').set(START({ by: 'uA' })));
  await no(as('boss').doc('config/starter').set(START({ cats: Array.from({ length: 31 }, (_, i) => 'c' + i) })));
  await no(as('boss').doc('config/starter').set(START({ budgets: Array.from({ length: 21 }, (_, i) => ({ cat: 'c' + i, amount: 1 })) })));
});
test('⛔ modèle de départ : type faux ou suppression', async () => { await withAdmin(); await no(as('boss').doc('config/starter').set(START({ on: 'oui' }))); await put('config', 'starter', START()); await no(as('boss').doc('config/starter').delete()); });

const REP = (who, extra = {}) => Object.assign({ text: 'Le bouton ne répond pas', diag: '', email: who, v: '13 déc. · v51', at: 1 }, extra);
test('✔ je signale un problème, l’administrateur le lit et l’efface', async () => { await withAdmin(); await yes(as('bruno').doc('reports/uB_0').set(REP('bruno@test.fr'))); await yes(as('boss').collection('reports').get()); await yes(as('boss').doc('reports/uB_0').delete()); });
test('⛔ lire les signalements (les miens ou ceux des autres) sans être administrateur', async () => { await withAdmin(); await put('reports', 'uB_0', REP('bruno@test.fr')); await no(as('bruno').doc('reports/uB_0').get()); await no(as('alice').collection('reports').get()); });
test('⛔ signaler au nom d’un autre, avec l’adresse d’un autre, ou hors des 5 places', async () => {
  await no(as('bruno').doc('reports/uA_0').set(REP('bruno@test.fr'))); await no(as('bruno').doc('reports/uB_0').set(REP('alice@test.fr')));
  await no(as('bruno').doc('reports/uB_5').set(REP('bruno@test.fr'))); await no(as('bruno').doc('reports/libre').set(REP('bruno@test.fr')));
});
test('⛔ signalement : champ en trop, texte ou diagnostic trop longs, réécriture', async () => {
  await no(as('bruno').doc('reports/uB_0').set(REP('bruno@test.fr', { x: 1 }))); await no(as('bruno').doc('reports/uB_0').set(REP('bruno@test.fr', { text: 'x'.repeat(601) })));
  await no(as('bruno').doc('reports/uB_0').set(REP('bruno@test.fr', { diag: 'x'.repeat(4001) }))); await put('reports', 'uB_1', REP('bruno@test.fr')); await no(as('bruno').doc('reports/uB_1').set(REP('bruno@test.fr', { text: 'changé après coup' })));
});
test('⛔ effacer le signalement d’un autre', async () => { await put('reports', 'uB_0', REP('bruno@test.fr')); await no(as('alice').doc('reports/uB_0').delete()); });

(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-securite', firestore: { rules: fs.readFileSync(RULES, 'utf8') } });
  let bad = 0;
  for (const [name, fn] of T) {
    try { await fn(); console.log('✅ ' + name); }
    catch (e) { bad++; console.log('❌ ' + name + '  → ' + String(e.message || e).split('\n')[0].slice(0, 90)); }
  }
  console.log(`\n${T.length - bad}/${T.length} réussis (règles : ${path.basename(RULES)})`);
  await env.cleanup(); process.exit(bad ? 1 : 0);
})();
