// Espace pro de Corentin Cron : connexion sécurisée (mot de passe + code à 6 chiffres), navigation, recherche, alertes en temps réel
import { html, ic, mount, $, $$, toast, openModal, closeModal, nom, telAff, norm, bip, copier, identifiant, idCourt, ressembleCode, forceMdp } from './core.js';
import { sb, DB, DEMO, loadAll, ecouter, arreterEcoute, byId, update, noter } from './store.js';
import { ouvertes, dues, titreBien, modeleDeTache, docsManquants, DOCS } from './logic.js';
import { ACTIONS, act, setRefresh, refresh, composer, planifier, reporter, faire, issueAppel, LEAD_LABEL } from './ui.js';
import * as Jour from './views/jour.js';
import * as Contacts from './views/contacts.js';
import * as Acq from './views/acquereurs.js';
import * as Biens from './views/biens.js';
import * as Rel from './views/relances.js';
import * as Est from './views/estimations.js';
import * as Avis from './views/avis.js';
import * as Pige from './views/pige.js';
import * as Reg from './views/reglages.js';
import { formContact, formAcquereur, formBien, formEstimation } from './forms.js';

const app = $('#app');

// ---------- écrans de connexion ----------
function ecranAuth(contenu) {
  mount(app, html`<main class="auth"><div class="auth__box">
    <div class="auth__logo"><span class="logo__mark">CC</span><div><b>Corentin Cron</b><span>Espace pro · Laforêt Saumur</span></div></div>
    ${contenu}
    <p class="auth__foot">${ic('lock', 'ic ic--s')}Accès réservé · connexion en deux étapes</p>
  </div></main>`);
}
const erreurAuth = (f, msg) => { const e = f.querySelector('.auth__err'); e.textContent = msg; };

function oeil(champ) {
  const b = champ.parentElement.querySelector('.pw__eye');
  if (b) b.addEventListener('click', () => { const v = champ.type === 'password'; champ.type = v ? 'text' : 'password'; b.setAttribute('aria-label', v ? 'Masquer le mot de passe' : 'Afficher le mot de passe'); b.classList.toggle('is-on', v); });
}

function ecranConnexion(msg = '', email = '') {
  ecranAuth(html`<h1 class="auth__t">Connexion</h1>${msg ? html`<p class="auth__msg">${msg}</p>` : ''}
    <form id="f-login" class="form" novalidate>
      <div class="f"><label for="l-id">Identifiant</label><input id="l-id" name="ident" type="text" inputmode="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required value="${email ? idCourt(email) : ''}" placeholder="corentin"></div>
      <div class="f"><label for="l-mdp">Mot de passe <span class="auth__ou">ou code d’accès</span></label>
        <div class="pw"><input id="l-mdp" name="mdp" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required><button class="pw__eye" type="button" aria-label="Afficher le mot de passe">${ic('eye')}</button></div>
        <small>Première connexion : tapez ici le code d’accès reçu, du type 3F7A2-91BC0.</small></div>
      <p class="auth__err" role="alert"></p>
      <button class="btn btn--dark btn--full" type="submit">Continuer</button>
    </form>
    <details class="auth__oubli"><summary>Mot de passe oublié ?</summary>
      <p>Demandez un nouveau code d’accès à votre administrateur (Réglages, Équipe). Tapez-le ici à la place du mot de passe : vous choisirez un nouveau mot de passe et vous scannerez un nouveau QR code.</p></details>`);
  const f = $('#f-login');
  oeil(f.mdp);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    erreurAuth(f, '');
    const email = identifiant(f.ident.value), secret = f.mdp.value;
    if (!email || !secret) { erreurAuth(f, 'Identifiant et mot de passe (ou code d’accès) requis.'); return; }
    const btn = f.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      if (ressembleCode(secret)) {
        const { data, error } = await sb.rpc('cc_code_valide', { p_email: email, p_code: secret });
        if (!error && data && data.ok) { ecranCreation(email, secret, data); return; }
        if (!error && data && data.raison && data.raison !== 'aucune') { erreurAuth(f, data.erreur); return; }
      }
      const { error } = await sb.auth.signInWithPassword({ email, password: secret });
      if (error) {
        erreurAuth(f, /invalid/i.test(error.message) ? 'Identifiant ou mot de passe incorrect. Première connexion ? Utilisez le code d’accès reçu à la place du mot de passe.' : /rate|many/i.test(error.message) ? 'Trop de tentatives, réessayez dans quelques minutes.' : 'Connexion impossible : ' + error.message);
        return;
      }
      etapeCode();
    } catch (x) {
      erreurAuth(f, 'Connexion impossible pour le moment : vérifiez votre connexion internet.');
    } finally { btn.disabled = false; }
  });
  (email ? f.mdp : f.ident).focus();
}

// Code accepté : la personne choisit son identifiant et son mot de passe
async function ecranCreation(email, code, info) {
  const prenom = String(info.nom || '').split(/[\s·]+/)[0];
  if (info.compte_existant) {
    const { data } = await sb.rpc('cc_activer_compte', { p_email: email, p_code: code, p_password: null, p_identifiant: null });
    ecranConnexion(data && data.ok ? 'Accès ajouté à votre compte existant : connectez-vous avec votre mot de passe habituel.' : (data && data.erreur) || 'Activation impossible.', email);
    return;
  }
  ecranAuth(html`<h1 class="auth__t">Bienvenue${prenom ? ' ' + prenom : ''}</h1>
    <p class="auth__lead">Code accepté. Choisissez l’identifiant et le mot de passe qui vous serviront pour vous connecter.</p>
    <form id="f-cree" class="form" novalidate>
      <div class="f"><label for="c-id">Votre identifiant</label><input id="c-id" name="ident" type="text" inputmode="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" value="${idCourt(email)}" required>
        <small>Un mot simple suffit, ou votre adresse e-mail.</small></div>
      <div class="f"><label for="c-mdp1">Mot de passe</label>
        <div class="pw"><input id="c-mdp1" name="mdp1" type="password" autocomplete="new-password" minlength="10" required><button class="pw__eye" type="button" aria-label="Afficher le mot de passe">${ic('eye')}</button></div>
        <div class="force" data-n="0" aria-live="polite"><span class="force__bar"><i></i></span><small class="force__txt">10 caractères minimum</small></div></div>
      <div class="f"><label for="c-mdp2">Confirmer le mot de passe</label><input id="c-mdp2" name="mdp2" type="password" autocomplete="new-password" minlength="10" required></div>
      <p class="auth__err" role="alert"></p>
      <button class="btn btn--dark btn--full" type="submit">Créer mon accès</button>
    </form>
    <button class="btn btn--link btn--full" type="button" id="retour">Revenir à la connexion</button>`);
  const f = $('#f-cree');
  oeil(f.mdp1);
  const jauge = () => { const r = forceMdp(f.mdp1.value); f.querySelector('.force').dataset.n = r.n; f.querySelector('.force__txt').textContent = r.txt || '10 caractères minimum'; };
  f.mdp1.addEventListener('input', jauge);
  $('#retour').addEventListener('click', () => ecranConnexion('', email));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    erreurAuth(f, '');
    const ident = identifiant(f.ident.value);
    if (!ident || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(ident)) { erreurAuth(f, 'Identifiant invalide : lettres, chiffres, point ou tiret.'); f.ident.focus(); return; }
    if (f.mdp1.value.length < 10) { erreurAuth(f, 'Le mot de passe doit faire au moins 10 caractères.'); f.mdp1.focus(); return; }
    if (f.mdp1.value !== f.mdp2.value) { erreurAuth(f, 'Les deux mots de passe sont différents.'); f.mdp2.focus(); return; }
    const btn = f.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const { data, error } = await sb.rpc('cc_activer_compte', { p_email: email, p_code: code, p_password: f.mdp1.value, p_identifiant: ident });
      if (error || !data) { erreurAuth(f, 'Activation impossible pour le moment. Réessayez.'); return; }
      if (!data.ok) { erreurAuth(f, data.erreur); return; }
      const r = await sb.auth.signInWithPassword({ email: data.identifiant, password: f.mdp1.value });
      if (r.error) { ecranConnexion('Accès créé : connectez-vous avec votre identifiant et votre mot de passe.', data.identifiant); return; }
      etapeCode();
    } catch (x) {
      erreurAuth(f, 'Activation impossible pour le moment : vérifiez votre connexion internet.');
    } finally { btn.disabled = false; }
  });
  f.mdp1.focus();
}

function champCode(f, valider) {
  const inp = f.querySelector('.otp');
  inp.addEventListener('input', () => {
    inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
    if (inp.value.length === 6) valider();
  });
  f.addEventListener('submit', (e) => { e.preventDefault(); valider(); });
  inp.focus();
}

async function etapeCode() {
  const { data: aal, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !aal) { await sb.auth.signOut(); ecranConnexion('Session expirée, reconnectez-vous.'); return; }
  if (aal.currentLevel === 'aal2') { demarrer(); return; }
  const { data: lf } = await sb.auth.mfa.listFactors();
  const f = lf && lf.totp && lf.totp[0];
  if (f) ecranCode(f); else ecranEnrolement();
}

function ecranCode(facteur) {
  ecranAuth(html`<h1 class="auth__t">Code de vérification</h1>
    <p class="auth__lead">Ouvrez votre application d’authentification et saisissez le code à 6 chiffres de « Corentin Cron · Espace pro ».</p>
    <form id="f-code" class="form" novalidate>
      <div class="f"><label for="c-code">Code à 6 chiffres</label><input id="c-code" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>
      <p class="auth__err" role="alert"></p>
      <button class="btn btn--dark btn--full" type="submit">Valider</button>
    </form>
    <button class="btn btn--link btn--full" type="button" id="deco">Changer de compte</button>
    <p class="auth__aide">Téléphone perdu ou changé ? Demandez un nouveau code d’accès à votre administrateur.</p>`);
  const f = $('#f-code');
  let enCours = false;
  champCode(f, async () => {
    const code = f.code.value.replace(/\D/g, '');
    if (code.length !== 6 || enCours) return;
    enCours = true;
    erreurAuth(f, '');
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: facteur.id, code });
    enCours = false;
    if (error) { erreurAuth(f, /rate|many/i.test(error.message) ? 'Trop d’essais, patientez une minute.' : 'Code incorrect ou expiré. Utilisez le code affiché en ce moment.'); f.code.value = ''; f.code.focus(); return; }
    demarrer();
  });
  $('#deco').addEventListener('click', async () => { await sb.auth.signOut(); ecranConnexion(); });
}

function srcQr(qr) {
  if (!qr) return '';
  const svg = qr.replace(/^data:image\/svg\+xml;utf-?8,/, '');
  return svg.trim().startsWith('<') ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : qr;
}
async function ecranEnrolement() {
  const { data: lf } = await sb.auth.mfa.listFactors();
  for (const x of (lf && lf.all) || []) {
    if (x.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: x.id }).catch(() => {});
  }
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Espace pro ' + Date.now().toString(36), issuer: 'Corentin Cron · Espace pro' });
  if (error || !data) {
    ecranAuth(html`<h1 class="auth__t">Sécurisation</h1><p class="auth__msg">La configuration du code n’a pas pu démarrer (${error ? error.message : 'erreur'}).</p><button class="btn btn--dark btn--full" type="button" id="re">Réessayer</button>`);
    $('#re').addEventListener('click', ecranEnrolement);
    return;
  }
  const surTel = window.matchMedia('(max-width: 899px), (pointer: coarse)').matches;
  ecranAuth(html`<h1 class="auth__t">Dernière étape : le code de sécurité</h1>
    <p class="auth__lead">À chaque connexion, en plus du mot de passe, un code à 6 chiffres vous sera demandé. Il s’affiche dans une application de votre téléphone.</p>
    <ol class="steps"><li>Installez <b>Google Authenticator</b>, ou utilisez l’app <b>Mots de passe</b> de l’iPhone.</li>
      <li>${surTel ? html`Touchez « Ajouter dans mon application » ci-dessous.` : html`Scannez ce QR code avec l’application.`}</li><li>Saisissez le code à 6 chiffres qu’elle affiche.</li></ol>
    ${data.totp.uri ? html`<a class="btn btn--gold btn--full btn--otp" href="${data.totp.uri}">${ic('shield')}<span>Ajouter dans mon application</span></a>` : ''}
    <div class="qr ${surTel ? 'qr--small' : ''}"><img src="${srcQr(data.totp.qr_code)}" alt="QR code à scanner avec l’application d’authentification" width="184" height="184"></div>
    <details class="secret"><summary>Impossible de scanner ? Saisir la clé à la main</summary><p class="mono">${data.totp.secret}</p><button class="btn btn--ghost btn--sm" type="button" id="copie-cle">Copier la clé</button></details>
    <form id="f-enr" class="form" novalidate>
      <div class="f"><label for="e-code">Code à 6 chiffres</label><input id="e-code" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>
      <p class="auth__err" role="alert"></p>
      <button class="btn btn--dark btn--full" type="submit">Activer et entrer</button>
    </form>`);
  $('#copie-cle').addEventListener('click', () => copier(data.totp.secret));
  const f = $('#f-enr');
  let enCours = false;
  champCode(f, async () => {
    const code = f.code.value.replace(/\D/g, '');
    if (code.length !== 6 || enCours) return;
    enCours = true;
    erreurAuth(f, '');
    const { error: err } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code });
    enCours = false;
    if (err) { erreurAuth(f, 'Code incorrect. Vérifiez l’heure de votre téléphone et saisissez le code affiché en ce moment.'); f.code.value = ''; f.code.focus(); return; }
    toast('Double authentification activée');
    demarrer();
  });
}

// ---------- démarrage de l'espace ----------
async function demarrer() {
  const { data: u } = await sb.auth.getUser();
  const user = u && u.user;
  if (!user) { ecranConnexion('Session expirée, reconnectez-vous.'); return; }
  const { data: m } = await sb.from('cc_membres').select('*').eq('user_id', user.id).maybeSingle();
  if (!m || !m.actif) {
    await sb.auth.signOut();
    ecranConnexion(!m ? 'Ce compte n’a pas accès à l’espace pro.' : 'Votre accès a été retiré. Contactez votre administrateur.');
    return;
  }
  DB.moi = { ...m, email: user.email };
  shell();
  mount($('#main'), html`<div class="chargement"><span class="spin"></span>Chargement de votre fichier…</div>`);
  try { await loadAll(); } catch (e) {
    console.error(e);
    mount($('#main'), html`<div class="vide"><b>Chargement impossible</b><p>Vérifiez votre connexion internet puis réessayez.</p><button class="btn btn--dark" type="button" data-act="recharger">Réessayer</button></div>`);
    return;
  }
  route();
  try { const { data: s } = await sb.auth.getSession(); if (s && s.session) sb.realtime.setAuth(s.session.access_token); } catch (e) { /* le temps réel reste facultatif */ }
  ecouter(nouvelleDemande, () => { majBadges(); if (!saisieEnCours()) refresh(); });
}

const NAV = [
  ['#/', 'Aujourd’hui', 'sun', 'jour'], ['#/contacts', 'Contacts', 'users', 'contacts'], ['#/acquereurs', 'Acquéreurs', 'target', 'acquereurs'],
  ['#/biens', 'Biens et mandats', 'house', 'biens'], ['#/prospection', 'Prospection', 'pin', 'prospection'],
  ['#/relances', 'Relances', 'bell', 'relances'], ['#/agenda', 'Agenda', 'cal', 'agenda'],
  ['#/estimations', 'Estimations', 'key', 'estimations'], ['#/avis', 'Avis Google', 'star', 'avis'], ['#/reglages', 'Réglages', 'gear', 'reglages'],
];
const NAV_MOBILE = ['jour', 'contacts', 'biens', 'relances'];
const NOMS_MOBILE = { jour: 'Aujourd’hui', contacts: 'Contacts', biens: 'Biens', relances: 'Relances' };

function shell() {
  mount(app, html`<div class="shell">
    <aside class="side" aria-label="Navigation">
      <a class="side__logo" href="#/"><span class="logo__mark">CC</span><span><b>Corentin Cron</b><small>Espace pro · Laforêt</small></span></a>
      <button class="side__search" type="button" data-act="recherche">${ic('search')}<span>Rechercher</span><kbd>Ctrl K</kbd></button>
      <nav class="side__nav">${NAV.map(([h, l, i, k]) => html`<a href="${h}" data-nav="${k}">${ic(i)}<span>${l}</span><em class="badge" data-badge="${k}"></em></a>`)}</nav>
      <button class="btn btn--gold btn--full" type="button" data-act="ajout">${ic('plus')}<span>Nouveau</span></button>
      <div class="side__me"><span>${DB.moi ? DB.moi.nom : ''}</span><button class="icobtn icobtn--dark" type="button" data-act="deconnexion" title="Se déconnecter" aria-label="Se déconnecter">${ic('logout')}</button></div>
    </aside>
    <header class="top"><a class="top__logo" href="#/"><span class="logo__mark">CC</span><b>Espace pro</b></a>
      <div class="top__acts"><button class="icobtn icobtn--dark" type="button" data-act="recherche" aria-label="Rechercher">${ic('search')}</button>
      <button class="icobtn icobtn--gold" type="button" data-act="ajout" aria-label="Nouveau">${ic('plus')}</button></div></header>
    <main class="main" id="main" tabindex="-1"></main>
    <nav class="tabbar" aria-label="Navigation principale">${NAV_MOBILE.map((k) => { const n = NAV.find((x) => x[3] === k); return html`<a href="${n[0]}" data-nav="${k}">${ic(n[2])}<span>${NOMS_MOBILE[k]}</span><em class="badge" data-badge="${k}"></em></a>`; })}
      <button type="button" data-act="plus-menu" data-nav="plus">${ic('menu')}<span>Plus</span></button></nav>
  </div>`);
}

// ---------- routes ----------
let courant = null;
function route() {
  if (!$('#main')) return;
  const [p, id, section] = location.hash.replace(/^#\/?/, '').split('/');
  const R = {
    '': ['jour', () => Jour.render()], contacts: ['contacts', () => Contacts.liste()], contact: ['contacts', () => Contacts.fiche(id)],
    acquereurs: ['acquereurs', () => Acq.render()], biens: ['biens', () => Biens.liste()], bien: ['biens', () => Biens.fiche(id)],
    relances: ['relances', () => Rel.relances()], agenda: ['agenda', () => Rel.agenda()], estimations: ['estimations', () => Est.render()],
    prospection: ['prospection', () => Pige.render()], avis: ['avis', () => Avis.render()], reglages: ['reglages', () => Reg.render()],
  };
  const [key, view] = R[p] || R[''];
  courant = { key, view, section, apres: key === 'reglages' ? Reg.apres : null };
  afficher(true);
}
function afficher(nouvelle) {
  const main = $('#main');
  if (!main || !courant) return;
  const y = window.scrollY;
  mount(main, courant.view());
  $$('[data-nav]').forEach((a) => a.classList.toggle('is-on', a.dataset.nav === courant.key));
  majBadges();
  if (courant.apres) courant.apres();
  if (nouvelle) {
    const cible = courant.section && document.getElementById(courant.section);
    if (cible) cible.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  } else window.scrollTo(0, y);
}
setRefresh(() => afficher(false));
window.addEventListener('hashchange', () => { closeModal(); route(); });

function majBadges() {
  const open = ouvertes();
  const leads = open.filter((t) => t.cle && t.cle.startsWith('lead:')).length;
  const rel = dues().filter((t) => !(t.cle && t.cle.startsWith('lead:'))).length;
  const set = (k, n) => $$('[data-badge="' + k + '"]').forEach((b) => { b.textContent = n ? String(n) : ''; b.classList.toggle('is-on', !!n); });
  set('jour', leads);
  set('relances', rel);
  set('prospection', (DB.pistes || []).filter((p) => p.statut === 'nouveau').length);
  set('avis', DB.avis.filter((a) => a.statut === 'a_demander').length);
  document.title = (leads ? '(' + leads + ') ' : '') + 'Espace pro · Corentin Cron';
}
const saisieEnCours = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && (a.closest('#main') || a.closest('.mo')); };

// ---------- alertes : une demande arrive du site ----------
function nouvelleDemande(lead) {
  const qui = (lead && (lead.prenom || telAff(lead.tel))) || 'un visiteur';
  const quoi = (lead && LEAD_LABEL[lead.kind]) || 'Nouvelle demande';
  toast(quoi + ' · ' + qui, 'gold', 7000);
  bip();
  if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
    try {
      const n = new Notification('Nouvelle demande du site', { body: quoi + ' · ' + qui, icon: '/assets/img/icon-192.png', tag: lead ? lead.id : 'lead' });
      n.onclick = () => { window.focus(); location.hash = '#/'; n.close(); };
    } catch (e) { /* notifications indisponibles */ }
  }
  majBadges();
  if (!saisieEnCours()) refresh();
}

// ---------- recherche globale ----------
function recherche() {
  const w = openModal('Rechercher', html`<div class="srch"><label class="search">${ic('search')}<input type="search" id="q-global" placeholder="Nom, téléphone, commune, référence…" autocomplete="off" aria-label="Rechercher"></label><div id="q-res" class="srch__res"></div></div>`, { noFocus: true });
  const inp = w.querySelector('#q-global');
  const res = w.querySelector('#q-res');
  setTimeout(() => inp.focus(), 30);
  inp.addEventListener('input', () => {
    const q = norm(inp.value), qd = inp.value.replace(/\D/g, '');
    if (q.length < 2) { res.innerHTML = ''; return; }
    const cs = DB.contacts.filter((c) => (qd.length >= 3 && (c.tel_norm || '').includes(qd)) || norm([c.prenom, c.nom, c.email, c.commune].join(' ')).includes(q)).slice(0, 8);
    const bs = DB.biens.filter((b) => norm([b.titre, b.commune, b.ref, b.type].join(' ')).includes(q)).slice(0, 6);
    mount(res, html`${cs.length ? html`<span class="label">Contacts</span>${cs.map((c) => html`<a class="srch__i" href="#/contact/${c.id}" data-mo-close>${ic('user')}<b>${nom(c)}</b><span>${[telAff(c.tel), c.commune].filter(Boolean).join(' · ')}</span></a>`)}` : ''}
      ${bs.length ? html`<span class="label">Biens</span>${bs.map((b) => html`<a class="srch__i" href="#/bien/${b.id}" data-mo-close>${ic('house')}<b>${titreBien(b)}</b><span>${[b.commune, b.ref && 'réf. ' + b.ref].filter(Boolean).join(' · ')}</span></a>`)}` : ''}
      ${!cs.length && !bs.length ? html`<p class="muted">Aucun résultat pour « ${inp.value} ».</p>` : ''}`);
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = res.querySelector('a'); if (a) { e.preventDefault(); location.hash = a.getAttribute('href'); } } });
}

function ajout() {
  const w = openModal('Ajouter', html`<div class="add-grid">
    <button type="button" data-a="contact">${ic('user')}<b>Contact</b><span>Quelqu’un qui a appelé</span></button>
    <button type="button" data-a="acq">${ic('target')}<b>Acquéreur</b><span>Contact et projet d’achat</span></button>
    <button type="button" data-a="estim">${ic('key')}<b>Estimation</b><span>Un propriétaire qui pense vendre</span></button>
    <button type="button" data-a="bien">${ic('house')}<b>Bien</b><span>Mandat ou bien d’un confrère</span></button>
    <button type="button" data-a="relance">${ic('bell')}<b>Relance</b><span>Ne rien laisser filer</span></button>
    <button type="button" data-a="rdv">${ic('cal')}<b>Rendez-vous</b><span>Visite, estimation, signature</span></button>
  </div>`, { noFocus: true });
  const F = { contact: () => formContact(), acq: () => formAcquereur(), estim: () => formEstimation(), bien: () => formBien(), relance: () => planifier({}), rdv: () => planifier({ rdv: true, type: 'rdv', heure: '10:00' }) };
  w.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => F[b.dataset.a]()));
}

function plusMenu() {
  openModal('Menu', html`<nav class="menu-plus">${NAV.filter((n) => !NAV_MOBILE.includes(n[3])).map(([h, l, i, k]) => html`<a href="${h}" data-mo-close>${ic(i)}<span>${l}</span><em class="badge ${k === 'avis' && DB.avis.some((a) => a.statut === 'a_demander') ? 'is-on' : ''}">${k === 'avis' ? DB.avis.filter((a) => a.statut === 'a_demander').length || '' : ''}</em></a>`)}
    <button type="button" data-act="deconnexion">${ic('logout')}<span>Se déconnecter</span></button></nav>`, { noFocus: true });
}

// ---------- actions communes ----------
act('recherche', recherche);
act('ajout', ajout);
act('plus-menu', plusMenu);
act('recharger', () => location.reload());
act('deconnexion', async () => { closeModal(); arreterEcoute(); if (!DEMO) await sb.auth.signOut(); location.hash = '#/'; location.reload(); });
act('notifs', async () => {
  if (!('Notification' in window)) { toast('Votre navigateur ne gère pas les alertes', 'err'); return; }
  const r = await Notification.requestPermission();
  toast(r === 'granted' ? 'Vous serez alerté de chaque nouvelle demande' : 'Alertes refusées : vous pourrez les activer dans les réglages du navigateur', r === 'granted' ? 'ok' : 'err', 5000);
  refresh();
});
act('msg', (el) => composer(el.dataset.contact, el.dataset.cle || 'rappel_absent', { bienId: el.dataset.bien || null, acqId: el.dataset.acq || null }));
act('msg-tache', (el) => {
  const t = byId('taches', el.dataset.id);
  if (!t) return;
  const c = t.contact_id || (t.acquereur_id && (byId('acquereurs', t.acquereur_id) || {}).contact_id);
  const cle = modeleDeTache(t);
  const vars = cle === 'documents' && t.bien_id ? { documents: docsManquants(t.bien_id).map((d) => DOCS[d.kind] || d.kind).join(', ') } : {};
  composer(c, cle, { bienId: t.bien_id, acqId: t.acquereur_id, vars, apres: async () => { await update('taches', t.id, { fait: true, fait_le: new Date().toISOString() }, { silencieux: true }).catch(() => {}); } });
});
act('tache-fait', (el) => { const t = byId('taches', el.dataset.id); if (!t) return; if (t.type === 'appel') issueAppel(t); else faire(t); });
act('tache-defaire', async (el) => { await update('taches', el.dataset.id, { fait: false, fait_le: null }); refresh(); });
act('tache-edit', (el) => { const t = byId('taches', el.dataset.id); if (t) planifier({}, t); });
act('tache-reporter', (el) => { const t = byId('taches', el.dataset.id); if (t) reporter(t); });
act('relance-nouvelle', () => planifier({}));
act('relance-contact', (el) => planifier({ contactId: el.dataset.contact }));
act('rdv-nouveau', () => planifier({ rdv: true, type: 'rdv', heure: '10:00' }));
act('rdv-jour', (el) => planifier({ rdv: true, type: 'rdv', heure: '10:00', date: el.dataset.d + 'T10:00' }));

// ---------- délégation d'événements ----------
let appel = null;
document.addEventListener('click', (e) => {
  const lien = e.target.closest('[data-log="appel"]');
  if (lien && lien.dataset.contact) appel = { contact: lien.dataset.contact, tache: lien.dataset.tache || null, t: Date.now() };
  const el = e.target.closest('[data-act]');
  if (el && ACTIONS[el.dataset.act]) { e.preventDefault(); ACTIONS[el.dataset.act](el, e); }
});
document.addEventListener('change', (e) => { const el = e.target.closest('[data-chg]'); if (el && ACTIONS[el.dataset.chg]) ACTIONS[el.dataset.chg](el, e); });
document.addEventListener('input', (e) => { const el = e.target.closest('[data-inp]'); if (el && ACTIONS[el.dataset.inp]) ACTIONS[el.dataset.inp](el, e); });
document.addEventListener('submit', (e) => { const f = e.target.closest('form[data-submit]'); if (f && ACTIONS[f.dataset.submit]) { e.preventDefault(); ACTIONS[f.dataset.submit](f, e); } });
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && $('.shell')) { e.preventDefault(); recherche(); } });
// Retour dans l'appli après un appel : on propose de noter comment ça s'est passé
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !appel) return;
  const a = appel;
  const duree = Date.now() - a.t;
  if (duree < 4000 || duree > 3 * 3600e3) return;
  appel = null;
  const t = a.tache ? byId('taches', a.tache) : null;
  if (t && t.fait) return;
  issueAppel(t, a.contact);
});

// ---------- lancement ----------
async function boot() {
  if (DEMO) {
    const demo = await import('../tests/demo-data.js');
    demo.charger(DB);
    shell();
    route();
    return;
  }
  sb.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_OUT' && $('.shell')) { arreterEcoute(); ecranConnexion('Vous avez été déconnecté.'); }
  });
  const { data } = await sb.auth.getSession();
  if (!data || !data.session) { ecranConnexion(); return; }
  etapeCode();
}
boot();
export { noter };
