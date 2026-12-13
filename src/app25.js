/* ============================== « SIGNALER UN PROBLÈME » (reports/{uid}_{0..4}) ==============================
   Un message écrit par la personne, avec (si elle le laisse coché) le même diagnostic que « Copier le diagnostic » : jamais de montants ni de noms.
   Lisible par l'administrateur seulement. Cinq signalements en attente au plus par personne : traiter en libère une place. */
const REP_SLOTS = [0, 1, 2, 3, 4];
function reportOpen() {
  let d = $('report-dlg'); if (!d) { d = document.createElement('dialog'); d.id = 'report-dlg'; d.setAttribute('aria-labelledby', 'report-title'); document.body.append(d); }
  const diag = diagText();
  d.innerHTML = `<div class="dw"><div class="dh"><h2 id="report-title">Signaler un problème</h2></div>
    <p class="note">Ton message part à la personne qui s’occupe de l’application, avec <b>ton adresse email</b> pour qu’elle puisse te répondre.</p>
    <label style="display:flex;flex-direction:column;gap:6px;font-weight:700">Que se passe-t-il ?<textarea class="in" id="rp_text" maxlength="600" rows="4" style="font-family:inherit;width:100%;height:112px;padding-top:10px" placeholder="ex. Depuis hier, ma dépense ne s’affiche pas sur mon autre téléphone"></textarea></label>
    <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="rp_diag" checked style="width:20px;height:20px;flex:none"><span>Joindre le diagnostic (version, appareil, dernières erreurs ; jamais tes montants ni tes noms)</span></label>
    <details><summary class="note" style="cursor:pointer">Voir le diagnostic</summary><pre style="white-space:pre-wrap;word-break:break-word;max-height:28vh;overflow:auto;font-size:12px;margin:6px 0 0">${esc(diag)}</pre></details>
    <p class="note" id="rp_err" style="color:var(--bad)" hidden></p>
    <div class="dact"><button type="button" class="btn" data-r="0">Annuler</button><button type="button" class="btn p" data-r="1">Envoyer</button></div></div>`;
  d.onclick = async e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '0') return d.close();
    const err = t => { const m = $('rp_err'); m.hidden = false; m.textContent = t; };
    const text = $('rp_text').value.trim();
    if (text.length < 5) return err('Écris quelques mots sur le problème.');
    if (navigator.onLine === false) return err('Pas de connexion internet : réessaie quand tu auras du réseau.');
    b.disabled = true; const sent = await reportSend(text, $('rp_diag').checked ? diag : ''); b.disabled = false;
    if (sent === 'ok') { d.close(); toast('Signalement envoyé, merci'); return; }
    if (sent === 'refused') { d.close(); return ask('Envoi refusé : tu as déjà 5 signalements en attente, ou ce service n’est pas encore activé. Utilise « Copier le diagnostic » et envoie-le directement à la personne.', { info: true, title: 'Non envoyé' }); }
    err(sent === 'slow' ? 'Pas de réponse : vérifie ta connexion et réessaie.' : 'Échec de l’envoi. Réessaie plus tard.');
  };
  d.showModal(); $('rp_text').focus();
}
async function reportSend(text, diag) {
  const data = { text: text.slice(0, 600), diag: diag.slice(0, 4000), email: currentUser.email, v: APP_VERSION, at: Date.now() };
  for (const i of REP_SLOTS) {                       // une place occupée ne peut pas être réécrite : on essaie la suivante
    try {
      const r = await within(db.collection('reports').doc(currentUser.uid + '_' + i).set(data).then(() => 'ok'), 12000, 'slow');
      return r;
    } catch (e) { if (e.code !== 'permission-denied') { noteErr('signalement')(e); return 'fail'; } }
  }
  return 'refused';
}
const reportsWipe = uid => Promise.all(REP_SLOTS.map(i => db.collection('reports').doc(uid + '_' + i).delete().catch(() => {})));
