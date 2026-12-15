// Réglages : compte et sécurité, fiche Google, messages types, équipe (codes d'accès), export des données
import { html, ic, esc, mount, $, toast, copier, openModal, closeModal, confirmer, ilya, dateCourte, plur, nom, telAff, identifiant, idCourt, forceMdp } from '../core.js';
import { DB, sb, DEMO, saveReglages } from '../store.js';
import { MODELES_DEFAUT, MODELES_NOMS, lienAvis } from '../logic.js';
import { act, refresh, titreSec, chip } from '../ui.js';

export function render() {
  const modeles = { ...MODELES_DEFAUT, ...((DB.reglages && DB.reglages.modeles) || {}) };
  const admin = DB.moi && DB.moi.role === 'admin';
  const dernierLead = DB.leads[0];
  return html`<header class="page__h"><div><p class="eyebrow">Espace pro</p><h1 class="h1">Réglages</h1></div></header>
  <div class="grid grid--reg">
    <div class="col">
      <section class="card sec" id="compte">${titreSec('Mon compte')}
        <dl class="facts facts--col"><div><dt>Nom</dt><dd>${(DB.moi && DB.moi.nom) || '—'}</dd></div>
          <div><dt>Identifiant de connexion</dt><dd id="moi-email"><b>${idCourt((DB.moi && DB.moi.email) || '') || '—'}</b></dd></div>
          <div><dt>Rôle</dt><dd>${admin ? 'Administrateur' : 'Collaborateur'}</dd></div></dl>
        <details class="reg-det"><summary>Changer d’identifiant</summary>
          <form class="form" data-submit="ident" novalidate autocomplete="off">
            <div class="f f--half"><label for="id-n">Nouvel identifiant</label><input id="id-n" name="ident" type="text" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="corentin" required><small>Un mot simple suffit, ou une adresse e-mail.</small></div>
            <div class="f f--half"><label for="id-m">Mot de passe actuel</label><input id="id-m" name="mdp" type="password" autocomplete="current-password" required></div>
            <div class="row row--end"><button class="btn btn--dark btn--sm" type="submit">Changer l’identifiant</button></div>
          </form></details>
        <details class="reg-det"><summary>Changer le mot de passe</summary>
          <form class="form" data-submit="mdp" novalidate autocomplete="off">
            <input type="text" name="u" autocomplete="username" value="${(DB.moi && DB.moi.email) || ''}" hidden>
            <div class="f"><label for="mdp0">Mot de passe actuel</label><input id="mdp0" name="mdp0" type="password" autocomplete="current-password" required></div>
            <div class="f f--half"><label for="mdp1">Nouveau mot de passe</label><input id="mdp1" name="mdp1" type="password" autocomplete="new-password" minlength="10" data-inp="force-mdp" required>
              <div class="force" data-n="0"><span class="force__bar"><i></i></span><small class="force__txt">10 caractères minimum</small></div></div>
            <div class="f f--half"><label for="mdp2">Confirmer</label><input id="mdp2" name="mdp2" type="password" autocomplete="new-password" minlength="10" required></div>
            <div class="row row--end"><button class="btn btn--dark btn--sm" type="submit">Changer le mot de passe</button></div>
            <small class="muted">Vos autres appareils seront déconnectés, celui-ci reste connecté.</small>
          </form></details>
      </section>

      <section class="card sec">${titreSec('Sécurité')}
        <div id="secu"><p class="muted">Chargement…</p></div>
        <ul class="list-check">
          <li>Connexion en deux étapes : mot de passe puis code à 6 chiffres de votre application d’authentification.</li>
          <li>Données hébergées en France (Paris), accès réservé aux comptes de l’équipe, chiffrées en transit.</li>
          <li>Le site ne peut que déposer une demande : il ne peut rien lire de votre fichier.</li>
        </ul>
        <div class="row"><button class="btn btn--ghost btn--sm" type="button" data-act="deco-partout">${ic('logout')}<span>Déconnecter tous mes appareils</span></button></div>
      </section>

      <section class="card sec">${titreSec('Avis Google')}
        <form class="form" data-submit="place" novalidate>
          <div class="f"><label for="place">Identifiant de votre fiche Google (Place ID)</label><input id="place" name="place" value="${(DB.reglages && DB.reglages.google_place_id) || ''}" placeholder="ChIJ…" autocomplete="off">
            <small>Trouvez-le en cherchant votre agence sur <a href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder" target="_blank" rel="noopener">l’outil Place ID de Google</a>.${lienAvis() ? html` <a href="${lienAvis()}" target="_blank" rel="noopener">Tester le lien actuel</a>` : ''}</small></div>
          <div class="row row--end"><button class="btn btn--ghost btn--sm" type="submit">Enregistrer</button></div>
        </form>
      </section>

      <section class="card sec">${titreSec('Votre site')}
        <p>Les formulaires de <a href="https://vendre-maison-saumur.fr" target="_blank" rel="noopener">vendre-maison-saumur.fr</a> arrivent ici automatiquement : contact créé ou retrouvé par son numéro, projet préparé, rappel programmé tout en haut de « Aujourd’hui ».</p>
        <p class="muted">${dernierLead ? 'Dernière demande reçue ' + ilya(dernierLead.created_at) + '.' : 'Aucune demande reçue pour l’instant.'}</p>
      </section>

      <section class="card sec">${titreSec('Sur votre téléphone')}
        <p><b>iPhone</b> : ouvrez l’espace pro dans Safari, touchez Partager puis « Sur l’écran d’accueil ».<br><b>Android</b> : dans Chrome, menu ⋮ puis « Ajouter à l’écran d’accueil ».</p>
        <p class="muted">L’espace pro s’ouvre alors comme une application, et les appels et messages partent directement de votre téléphone.</p>
      </section>
    </div>

    <div class="col">
      ${admin ? html`<section class="card sec">${titreSec('Équipe et codes d’accès')}
        <div id="equipe"><p class="muted">Chargement…</p></div>
        <form class="form" data-submit="inviter" novalidate>
          <div class="fs__t">Donner un accès</div>
          <div class="f f--half"><label for="inv-email">Identifiant</label><input id="inv-email" name="email" type="text" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" required placeholder="prenom" autocomplete="off"></div>
          <div class="f f--half"><label for="inv-nom">Nom</label><input id="inv-nom" name="nom" required autocomplete="off"></div>
          <div class="f f--half"><label for="inv-role">Rôle</label><select id="inv-role" name="role"><option value="conseiller">Collaborateur</option><option value="admin">Administrateur</option></select></div>
          <div class="f f--half f--end"><button class="btn btn--dark" type="submit">Créer un code d’accès</button></div>
          <small class="muted">Le code est valable 7 jours et 5 essais. La personne le tape à la place du mot de passe, puis choisit son identifiant et son mot de passe. Pour un mot de passe oublié ou un téléphone perdu, créez-lui simplement un nouveau code.</small>
        </form>
      </section>` : ''}

      <section class="card sec">${titreSec('Messages types')}
        <p class="muted small">Variables : {prenom} {bien} {specs} {prix} {lien} {commune} {documents} {projet} {activite} {date} {lien_avis}</p>
        <form class="form" data-submit="modeles" novalidate>
          ${Object.keys(MODELES_NOMS).map((k) => html`<div class="f"><label for="mod-${k}">${MODELES_NOMS[k]}</label><textarea id="mod-${k}" name="${k}" rows="3">${modeles[k]}</textarea></div>`)}
          <div class="row row--end"><button class="btn btn--link btn--sm" type="button" data-act="modeles-reset">Revenir aux textes d’origine</button><button class="btn btn--dark btn--sm" type="submit">Enregistrer les messages</button></div>
        </form>
      </section>

      <section class="card sec">${titreSec('Vos données')}
        <p class="muted">Exportez votre fichier à tout moment (Excel, séparateur point-virgule).</p>
        <div class="acts"><button class="btn btn--ghost btn--sm" type="button" data-act="export" data-k="contacts">${ic('download')}<span>Contacts</span></button>
          <button class="btn btn--ghost btn--sm" type="button" data-act="export" data-k="acquereurs">${ic('download')}<span>Acquéreurs</span></button>
          <button class="btn btn--ghost btn--sm" type="button" data-act="export" data-k="biens">${ic('download')}<span>Biens</span></button></div>
      </section>
    </div>
  </div>`;
}

// Parties chargées après l'affichage
export async function apres() {
  if (DEMO) {
    mount($('#secu'), html`<p>${chip('Double authentification active', 'green')}</p>`);
    if ($('#equipe')) mount($('#equipe'), html`<p class="muted">Mode démonstration.</p>`);
    return;
  }
  try {
    const { data } = await sb.auth.mfa.listFactors();
    const f = ((data && data.totp) || [])[0];
    mount($('#secu'), html`<p>${chip(f ? 'Double authentification active' : 'Double authentification à configurer', f ? 'green' : 'red')}${f ? html` <span class="muted small">depuis le ${dateCourte(f.created_at)}</span>` : ''}</p>`);
  } catch (e) { mount($('#secu'), ''); }
  if ($('#equipe')) chargerEquipe();
}

async function chargerEquipe() {
  const [eq, inv] = await Promise.all([sb.rpc('cc_equipe'), sb.rpc('cc_invitations_en_cours')]);
  if (eq.error) { mount($('#equipe'), html`<p class="muted">Équipe indisponible.</p>`); return; }
  const moi = DB.moi && DB.moi.user_id;
  mount($('#equipe'), html`<ul class="team">${(eq.data || []).map((m) => html`<li class="team__m ${m.actif ? '' : 'is-off'}">
      <div><b>${m.nom}</b><span class="muted">Identifiant : ${idCourt(m.email)}</span><small class="muted">${m.role === 'admin' ? 'Administrateur' : 'Collaborateur'} · ${m.derniere_connexion ? 'connecté ' + ilya(m.derniere_connexion) : 'jamais connecté'} · ${m.double_auth ? 'double authentification active' : 'double authentification à configurer'}</small></div>
      ${m.user_id === moi ? chip('Vous', 'line') : html`<div class="acts">
        ${m.double_auth ? html`<button class="btn btn--link btn--sm" type="button" data-act="reset-2fa" data-id="${m.user_id}" data-nom="${m.nom}">Téléphone perdu</button>` : ''}
        <button class="btn btn--ghost btn--sm" type="button" data-act="acces" data-id="${m.user_id}" data-on="${m.actif ? '0' : '1'}" data-nom="${m.nom}">${m.actif ? 'Retirer l’accès' : 'Rétablir l’accès'}</button></div>`}
    </li>`)}</ul>
    ${(inv.data || []).length ? html`<div class="sub"><span class="label">Codes d’accès en attente</span>${inv.data.map((i) => html`<div class="inv"><p class="small"><b>${i.nom}</b> · ${idCourt(i.email)} · valable jusqu’au ${dateCourte(i.expire_le)}</p><button class="btn btn--link btn--sm" type="button" data-act="inv-annuler" data-email="${i.email}" data-nom="${i.nom}">Annuler le code</button></div>`)}</div>` : ''}`);
}

function afficherCode(email, nomM, code) {
  const lien = location.origin + '/';
  const msg = 'Bonjour ' + nomM.split(' ')[0] + ',\nVoici votre accès à l’espace pro : ' + lien + '\n\n1. Identifiant : ' + idCourt(email) + '\n2. À la place du mot de passe, tapez ce code d’accès : ' + code + ' (valable 7 jours)\n3. Choisissez votre mot de passe.\n4. Installez Google Authenticator (ou utilisez l’app Mots de passe de l’iPhone) pour le code de sécurité à 6 chiffres.';
  const w = openModal('Code d’accès créé', html`<div class="code-box"><span class="label">Code d’accès de ${nomM}</span><b class="code">${code}</b><small class="muted">Affiché une seule fois. Il n’est stocké que chiffré.</small></div>
    <div class="f"><label for="code-msg">Message à lui envoyer</label><textarea id="code-msg" rows="8" readonly>${msg}</textarea></div>
    <div class="row row--end"><button class="btn btn--dark" type="button" data-copier>Copier le message</button></div>`, { noFocus: true });
  w.querySelector('[data-copier]').addEventListener('click', () => copier(msg));
}

act('force-mdp', (el) => { const r = forceMdp(el.value); const b = el.parentElement.querySelector('.force'); if (b) { b.dataset.n = r.n; b.querySelector('.force__txt').textContent = r.txt || '10 caractères minimum'; } });
act('mdp', async (f) => {
  if (!f.mdp0.value) { toast('Tapez votre mot de passe actuel', 'err'); return; }
  if (f.mdp1.value.length < 10) { toast('Le nouveau mot de passe doit faire au moins 10 caractères', 'err'); return; }
  if (f.mdp1.value !== f.mdp2.value) { toast('Les deux mots de passe sont différents', 'err'); return; }
  if (DEMO) { toast('Mode démonstration'); return; }
  const { data, error } = await sb.rpc('cc_changer_mdp', { p_actuel: f.mdp0.value, p_nouveau: f.mdp1.value });
  if (error || !data || !data.ok) { toast((data && data.erreur) || 'Changement impossible, réessayez', 'err', 5000); return; }
  f.reset();
  f.closest('details').open = false;
  toast('Mot de passe changé. Vos autres appareils sont déconnectés.', 'ok', 5000);
});
act('ident', async (f) => {
  const nouvel = identifiant(f.ident.value);
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(nouvel)) { toast('Identifiant invalide : lettres, chiffres, point ou tiret', 'err'); return; }
  if (!f.mdp.value) { toast('Tapez votre mot de passe actuel', 'err'); return; }
  if (DEMO) { DB.moi.email = nouvel; toast('Identifiant changé'); refresh(); return; }
  const { data, error } = await sb.rpc('cc_changer_identifiant', { p_nouveau: nouvel, p_mdp: f.mdp.value });
  if (error || !data || !data.ok) { toast((data && data.erreur) || 'Changement impossible, réessayez', 'err', 5000); return; }
  DB.moi.email = data.identifiant;
  try { await sb.auth.refreshSession(); } catch (e) { /* la session reste valable */ }
  toast('Identifiant changé : connectez-vous désormais avec « ' + idCourt(data.identifiant) + ' »', 'ok', 6000);
  refresh();
});
act('place', async (f) => { await saveReglages({ google_place_id: f.place.value.trim() }); toast('Fiche Google enregistrée'); refresh(); });
act('modeles', async (f) => {
  const modeles = {};
  Object.keys(MODELES_NOMS).forEach((k) => { const v = f[k].value.trim(); if (v && v !== MODELES_DEFAUT[k]) modeles[k] = v; });
  await saveReglages({ modeles });
  toast('Messages enregistrés');
});
act('modeles-reset', async () => {
  if (!(await confirmer('Revenir aux textes d’origine pour tous les messages ?', 'Oui'))) return;
  await saveReglages({ modeles: {} });
  refresh();
});
act('deco-partout', async () => {
  if (!(await confirmer('Déconnecter tous vos appareils, y compris celui-ci ?', 'Déconnecter'))) return;
  if (!DEMO) await sb.auth.signOut({ scope: 'global' });
  location.reload();
});
act('inviter', async (f) => {
  const email = identifiant(f.email.value), n = f.nom.value.trim();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || !n) { toast('Identifiant et nom requis', 'err'); return; }
  const { data, error } = await sb.rpc('cc_inviter', { p_email: email, p_nom: n, p_role: f.role.value });
  if (error || !data || !data.ok) { toast('Création impossible', 'err'); return; }
  f.reset();
  afficherCode(email, n, data.code);
  chargerEquipe();
});
act('inv-annuler', async (el) => {
  if (!(await confirmer('Annuler le code d’accès de ' + el.dataset.nom + ' ? Il ne fonctionnera plus.', 'Annuler le code', true))) return;
  const { data, error } = await sb.rpc('cc_annuler_invitation', { p_email: el.dataset.email });
  if (error || !data || !data.ok) { toast('Action impossible', 'err'); return; }
  toast('Code annulé');
  chargerEquipe();
});
act('acces', async (el) => {
  const on = el.dataset.on === '1';
  if (!on && !(await confirmer('Retirer l’accès de ' + el.dataset.nom + ' ? Ses sessions ouvertes sont fermées.', 'Retirer', true))) return;
  const { data, error } = await sb.rpc('cc_acces', { p_user: el.dataset.id, p_actif: on });
  if (error || !data.ok) { toast((data && data.erreur) || 'Action impossible', 'err'); return; }
  toast(on ? 'Accès rétabli' : 'Accès retiré');
  chargerEquipe();
});
act('reset-2fa', async (el) => {
  if (!(await confirmer('Réinitialiser la double authentification de ' + el.dataset.nom + ' ? À sa prochaine connexion, il scannera un nouveau QR code.', 'Réinitialiser'))) return;
  const { data, error } = await sb.rpc('cc_reset_2fa', { p_user: el.dataset.id });
  if (error || !data.ok) { toast('Action impossible', 'err'); return; }
  toast('Double authentification réinitialisée');
  chargerEquipe();
});

// ---------- export CSV ----------
function csv(rows, cols) {
  const cell = (v) => { const s = Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '﻿' + [cols.map((c) => c[1]).join(';'), ...rows.map((r) => cols.map((c) => cell(typeof c[0] === 'function' ? c[0](r) : r[c[0]])).join(';'))].join('\r\n');
}
act('export', (el) => {
  const k = el.dataset.k;
  const byC = new Map(DB.contacts.map((c) => [c.id, c]));
  const defs = {
    contacts: [['prenom', 'Prénom'], ['nom', 'Nom'], [(r) => telAff(r.tel), 'Téléphone'], ['email', 'E-mail'], ['adresse', 'Adresse'], ['commune', 'Commune'], ['roles', 'Rôles'], ['statut', 'Statut'], ['source', 'Origine'], ['notes', 'Notes'], ['created_at', 'Créé le']],
    acquereurs: [[(r) => nom(byC.get(r.contact_id)), 'Contact'], [(r) => telAff((byC.get(r.contact_id) || {}).tel), 'Téléphone'], ['statut', 'Statut'], ['types', 'Types'], ['budget_min', 'Budget mini'], ['budget_max', 'Budget maxi'], ['communes', 'Secteur'], ['chambres_min', 'Chambres mini'], ['surface_min', 'Surface mini'], ['criteres', 'Critères'], ['financement', 'Financement'], ['mandat_recherche', 'Mandat de recherche'], ['notes', 'Notes']],
    biens: [['ref', 'Réf.'], ['origine', 'Origine'], ['statut', 'Statut'], ['type', 'Type'], ['titre', 'Titre'], ['commune', 'Commune'], ['prix', 'Prix'], ['surface', 'Surface'], ['pieces', 'Pièces'], ['chambres', 'Chambres'], ['terrain', 'Terrain'], ['mandat_numero', 'N° mandat'], ['mandat_date', 'Mandat signé le'], ['mandat_fin', 'Fin du mandat'], ['prix_vente', 'Prix de vente'], ['url', 'Annonce']],
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv(DB[k], defs[k])], { type: 'text/csv;charset=utf-8' }));
  a.download = k + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  toast(plur(DB[k].length, 'ligne') + ' exportées');
});
export { esc, closeModal };
