// Composants partagés, actions (délégation d'événements) et fenêtres de travail : message, relance, report, issue d'appel
import {
  html, raw, ic, nom, initiales, telAff, hrefTel, hrefWa, hrefSms, hrefMail, jourRel, hhmm, openModal, closeModal, toast,
  formData, sel, isoDate, addDays, today0, copier, confirmer, dateLongue, norm, eur, m2, plur,
} from './core.js';
import { DB, byId, insert, update, remove, noter } from './store.js';
import { label, STATUT_CONTACT, TYPE_TACHE, ROLES, message, MODELES_NOMS, contactDeTache, titreBien, reperes } from './logic.js';

// ---------- actions ----------
export const ACTIONS = {};
export function act(nomAction, fn) { ACTIONS[nomAction] = fn; }
let _refresh = () => {};
export function setRefresh(fn) { _refresh = fn; }
export function refresh() { _refresh(); }
export function go(hash) { if (location.hash === hash) refresh(); else location.hash = hash; }

// ---------- petits composants ----------
export const TON_STATUT = { nouveau: 'gold', a_rappeler: 'gold', en_cours: 'blue', chaud: 'red', froid: 'grey', client: 'green', perdu: 'mute' };
export const chip = (txt, ton = '') => html`<span class="chip ${ton ? 'chip--' + ton : ''}">${txt}</span>`;
export const chipStatut = (s) => chip(label(STATUT_CONTACT, s), TON_STATUT[s]);
export const chipsRoles = (roles = []) => (roles || []).map((r) => chip(label(ROLES, r), 'line'));
export const avatar = (c, cls = '') => html`<span class="av av--${TON_STATUT[c && c.statut] || 'grey'} ${cls}" aria-hidden="true">${initiales(c)}</span>`;
export const vide = (titre, texte, action = '') => html`<div class="vide"><b>${titre}</b><p>${texte}</p>${action}</div>`;
export const barre = (pct, ton = '') => html`<span class="bar ${ton ? 'bar--' + ton : ''}" role="img" aria-label="${pct} %"><i style="width:${Math.max(4, Math.min(100, pct))}%"></i></span>`;
export const titreSec = (t, extra = '') => html`<div class="sec__h"><h2 class="sec__t">${t}</h2>${extra}</div>`;

export function aHeure(d, h = 9, m = 0) { const x = new Date(d); x.setHours(h, m, 0, 0); return x.toISOString(); }
export function dateHeure(dateStr, timeStr) {
  if (!dateStr) return null;
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = (timeStr || '09:00').split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi || 0).toISOString();
}
export function prochainLundi() { const d = today0(); const j = d.getDay(); return addDays(d, ((8 - j) % 7) || 7); }

export function boutonsContact(c, cle = 'rappel_absent', ctx = {}) {
  if (!c) return '';
  return html`<div class="acts">
    ${c.tel ? html`<a class="btn btn--dark btn--sm" href="${hrefTel(c.tel)}" data-log="appel" data-contact="${c.id}">${ic('phone')}<span>Appeler</span></a>` : ''}
    ${c.tel || c.email ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="msg" data-contact="${c.id}" data-cle="${cle}" data-bien="${ctx.bien || ''}" data-acq="${ctx.acq || ''}">${ic('wa')}<span>Message</span></button>` : ''}
  </div>`;
}

// ---------- message (WhatsApp, SMS, e-mail) avec modèles + relance automatique ----------
const DELAI_RELANCE = { proposition: 2, documents: 5, avis: 7, mandat_recherche: 3, suivi_estimation: 7, point_acquereur: 14, demande_offre: 2, rappel_absent: 1, point_vendeur: 7, confirmation_rdv: 0 };
const SUJETS = { proposition: 'Un bien pour votre recherche', mandat_recherche: 'Votre recherche immobilière', documents: 'Documents pour la vente de votre bien', avis: 'Merci pour votre confiance', suivi_estimation: 'Suite à l’estimation de votre bien', point_vendeur: 'Point sur la vente de votre bien', confirmation_rdv: 'Confirmation de notre rendez-vous' };
const CANAUX = { wa: 'WhatsApp', sms: 'SMS', mail: 'E-mail', copie: 'Message copié' };

export function composer(contactId, cle = 'rappel_absent', ctx = {}) {
  const c = byId('contacts', contactId);
  if (!c) return;
  const bien = ctx.bienId ? byId('biens', ctx.bienId) : null;
  const acq = ctx.acqId ? byId('acquereurs', ctx.acqId) : null;
  const vars = { contact: c, bien, ...(ctx.vars || {}) };
  const d0 = ctx.sansRelance ? 0 : DELAI_RELANCE[cle] ?? 3;
  const w = openModal('Message à ' + nom(c), html`<form class="form" novalidate>
    <div class="f"><label for="m-cle">Modèle</label><select id="m-cle" name="cle">${sel(Object.entries(MODELES_NOMS), cle)}</select></div>
    <div class="f"><label for="m-txt">Message</label><textarea id="m-txt" name="texte" rows="8">${message(cle, vars)}</textarea><small>Relisez et ajustez avant d’envoyer : le message part de votre téléphone.</small></div>
    <div class="f f--inline"><label class="chk chk--line"><input type="checkbox" name="relance" data-bool ${d0 ? raw('checked') : ''}><span>Me rappeler de relancer dans</span></label>
      <select name="delai" aria-label="Délai de relance">${sel([[1, '1 jour'], [2, '2 jours'], [3, '3 jours'], [5, '5 jours'], [7, '1 semaine'], [14, '2 semaines'], [30, '1 mois']], d0 || 3)}</select></div>
    <div class="send">
      ${c.tel ? html`<button class="btn btn--wa" name="canal" value="wa">${ic('wa')}<span>WhatsApp</span></button><button class="btn btn--ghost" name="canal" value="sms">${ic('sms')}<span>SMS</span></button>` : ''}
      ${c.email ? html`<button class="btn btn--ghost" name="canal" value="mail">${ic('mail')}<span>E-mail</span></button>` : ''}
      <button class="btn btn--ghost" name="canal" value="copie">Copier</button>
    </div>
  </form>`);
  const f = w.querySelector('form');
  f.cle.addEventListener('change', () => { f.texte.value = message(f.cle.value, vars); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const canal = (e.submitter && e.submitter.value) || 'copie';
    const t = f.texte.value.trim();
    if (!t) return;
    const cleF = f.cle.value;
    if (canal === 'wa') window.open(hrefWa(c.tel, t), '_blank', 'noopener');
    else if (canal === 'sms') location.href = hrefSms(c.tel, t);
    else if (canal === 'mail') location.href = hrefMail(c.email, SUJETS[cleF] || 'Corentin Cron · Laforêt', t);
    else copier(t);
    const o = formData(f);
    closeModal();
    await noter(c.id, 'message', CANAUX[canal] + ' · ' + MODELES_NOMS[cleF], { canal, cle: cleF, texte: t }, bien ? bien.id : null);
    if (o.relance) {
      await insert('taches', {
        titre: 'Relancer ' + nom(c) + ' · ' + MODELES_NOMS[cleF].toLowerCase(), type: 'relance',
        echeance: aHeure(addDays(today0(), +o.delai || 3), 9), contact_id: c.id, bien_id: bien ? bien.id : null, acquereur_id: acq ? acq.id : null,
      }, { silencieux: true }).catch(() => {});
    }
    if (ctx.apres) await ctx.apres(canal, cleF);
    refresh();
  });
}

// ---------- relance / rendez-vous ----------
function optionsContacts() {
  const m = new Map();
  DB.contacts.forEach((c) => m.set(nom(c) + (c.tel ? ' · ' + telAff(c.tel) : ''), c.id));
  return m;
}
function optionsBiens() {
  const m = new Map();
  DB.biens.filter((b) => b.statut !== 'vendu').forEach((b) => m.set(titreBien(b) + (b.ref ? ' · réf. ' + b.ref : ''), b.id));
  return m;
}
export function planifier(preset = {}, tache = null) {
  const t = tache || {};
  const d = t.echeance ? new Date(t.echeance) : preset.date ? new Date(preset.date) : new Date();
  const heure = t.id ? (t.heure_fixe ? hhmm(t.echeance) : '') : preset.heure || '';
  const cId = t.contact_id || preset.contactId || null;
  const bId = t.bien_id || preset.bienId || null;
  const cFix = cId ? byId('contacts', cId) : null;
  const bFix = bId ? byId('biens', bId) : null;
  const oc = optionsContacts(), ob = optionsBiens();
  const w = openModal(t.id ? 'Modifier' : preset.rdv ? 'Nouveau rendez-vous' : 'Nouvelle relance', html`<form class="form" novalidate>
    <div class="f"><label for="p-titre">Quoi ?</label><input id="p-titre" name="titre" required value="${t.titre || preset.titre || ''}" placeholder="${preset.rdv ? 'Visite, estimation, signature…' : 'Rappeler, relancer, envoyer…'}"></div>
    <div class="f f--half"><label for="p-type">Type</label><select id="p-type" name="type">${sel(TYPE_TACHE, t.type || preset.type || (preset.rdv ? 'rdv' : 'relance'))}</select></div>
    <div class="f f--half"><label for="p-date">Quand ?</label><input id="p-date" type="date" name="date" value="${isoDate(d)}"></div>
    <div class="f"><div class="quick" role="group" aria-label="Dates rapides">
      <button type="button" data-j="0">Aujourd’hui</button><button type="button" data-j="1">Demain</button><button type="button" data-j="3">Dans 3 j</button>
      <button type="button" data-j="lundi">Lundi</button><button type="button" data-j="7">Dans 1 sem.</button><button type="button" data-j="30">Dans 1 mois</button></div></div>
    <div class="f f--half"><label for="p-heure">Heure ${preset.rdv ? '' : '(si rendez-vous)'}</label><input id="p-heure" type="time" name="heure" value="${heure}" step="900"></div>
    <div class="f f--half"><label for="p-duree">Durée</label><select id="p-duree" name="duree">${sel([[30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h']], t.duree_min || preset.duree || 60)}</select></div>
    <div class="f"><label for="p-lieu">Lieu</label><input id="p-lieu" name="lieu" value="${t.lieu || preset.lieu || ''}" placeholder="Adresse du rendez-vous (facultatif)"></div>
    ${cFix ? html`<div class="f"><label>Contact</label><div class="fixe">${nom(cFix)}</div><input type="hidden" name="contact_fixe" value="${cFix.id}"></div>`
      : html`<div class="f"><label for="p-contact">Contact</label><input id="p-contact" name="contact" list="dl-p-contact" autocomplete="off" placeholder="Nom ou téléphone (facultatif)"><datalist id="dl-p-contact">${[...oc.keys()].map((k) => html`<option value="${k}">`)}</datalist></div>`}
    ${bFix ? html`<div class="f"><label>Bien</label><div class="fixe">${titreBien(bFix)}</div><input type="hidden" name="bien_fixe" value="${bFix.id}"></div>`
      : html`<div class="f"><label for="p-bien">Bien</label><input id="p-bien" name="bien" list="dl-p-bien" autocomplete="off" placeholder="Titre ou référence (facultatif)"><datalist id="dl-p-bien">${[...ob.keys()].map((k) => html`<option value="${k}">`)}</datalist></div>`}
    <div class="f"><label for="p-notes">Notes</label><textarea id="p-notes" name="notes" rows="2">${t.notes || preset.notes || ''}</textarea></div>
    <div class="row row--end">
      ${t.id ? html`<button class="btn btn--ghost btn--danger-txt" type="button" data-sup>Supprimer</button><span class="sp"></span>` : ''}
      ${t.id && t.heure_fixe ? html`<button class="btn btn--ghost" type="button" data-ics>${ic('download')}<span>Ajouter à mon agenda</span></button>` : ''}
      <button class="btn btn--dark" type="submit">Enregistrer</button>
    </div>
  </form>`);
  const f = w.querySelector('form');
  w.querySelectorAll('[data-j]').forEach((b) => b.addEventListener('click', () => {
    const j = b.dataset.j;
    f.date.value = isoDate(j === 'lundi' ? prochainLundi() : addDays(today0(), +j));
  }));
  const sup = w.querySelector('[data-sup]');
  if (sup) sup.addEventListener('click', async () => { closeModal(); if (await confirmer('Supprimer « ' + t.titre + ' » ?', 'Supprimer', true)) { await remove('taches', t.id); refresh(); } });
  const bIcs = w.querySelector('[data-ics]');
  if (bIcs) bIcs.addEventListener('click', () => telechargerIcs(t));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = formData(f);
    if (!o.titre) { f.titre.focus(); return; }
    const contact_id = o.contact_fixe || (o.contact ? oc.get(o.contact) || null : null);
    const bien_id = o.bien_fixe || (o.bien ? ob.get(o.bien) || null : null);
    const row = {
      titre: o.titre, type: o.type, echeance: dateHeure(o.date || isoDate(new Date()), o.heure || '09:00'), heure_fixe: !!o.heure,
      duree_min: o.heure ? +o.duree : null, lieu: o.lieu || null, notes: o.notes || null, contact_id, bien_id,
      acquereur_id: t.acquereur_id || preset.acqId || null, estimation_id: t.estimation_id || preset.estimationId || null,
    };
    closeModal();
    if (t.id) await update('taches', t.id, row); else await insert('taches', row);
    toast(t.id ? 'Modifié' : o.heure ? 'Rendez-vous ajouté' : 'Relance programmée');
    refresh();
  });
}

export function reporter(t) {
  const garderHeure = (d) => t.heure_fixe ? (() => { const x = new Date(t.echeance); const y = new Date(d); y.setHours(x.getHours(), x.getMinutes(), 0, 0); return y.toISOString(); })() : aHeure(d, 9);
  const w = openModal('Reporter', html`<div class="choix">
      <button class="btn btn--ghost" type="button" data-j="1">Demain</button>
      <button class="btn btn--ghost" type="button" data-j="2">Après-demain</button>
      <button class="btn btn--ghost" type="button" data-j="lundi">Lundi prochain</button>
      <button class="btn btn--ghost" type="button" data-j="7">Dans une semaine</button>
      <button class="btn btn--ghost" type="button" data-j="30">Dans un mois</button>
    </div>
    <form class="form row" novalidate><div class="f f--grow"><label for="r-date">Autre date</label><input id="r-date" type="date" name="date" value="${isoDate(addDays(today0(), 1))}"></div><button class="btn btn--dark" type="submit">OK</button></form>`, { noFocus: true });
  const appliquer = async (d) => { closeModal(); await update('taches', t.id, { echeance: garderHeure(d) }); toast('Reporté à ' + jourRel(d)); refresh(); };
  w.querySelectorAll('[data-j]').forEach((b) => b.addEventListener('click', () => appliquer(b.dataset.j === 'lundi' ? prochainLundi() : addDays(today0(), +b.dataset.j))));
  w.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const v = e.target.date.value; if (v) appliquer(new Date(v + 'T09:00')); });
}

export async function faire(t) {
  await update('taches', t.id, { fait: true, fait_le: new Date().toISOString() });
  if (t.contact_id) await noter(t.contact_id, 'tache', 'Fait : ' + t.titre, { tache_id: t.id }, t.bien_id);
  toast('C’est fait');
  refresh();
}

// Après un appel : on note l'issue et la suite se programme toute seule (avec ou sans relance d'origine)
export function issueAppel(t, contactId = null) {
  const c = t ? contactDeTache(t) : byId('contacts', contactId);
  if (!c) { if (t) faire(t); return; }
  const statutDef = c.statut === 'nouveau' || c.statut === 'a_rappeler' ? 'en_cours' : c.statut;
  const w = openModal('Comment s’est passé l’appel ?', html`<form class="form" novalidate>
    <p class="mo__q">${t ? t.titre : 'Appel avec ' + nom(c)}</p>
    <div class="f"><label for="ia-note">Ce qu’il faut retenir</label><textarea id="ia-note" name="note" rows="3" placeholder="Projet, budget, disponibilités…"></textarea></div>
    <div class="f"><label for="ia-statut">Statut du contact</label><select id="ia-statut" name="statut">${sel(STATUT_CONTACT, statutDef)}</select></div>
    <div class="choix choix--col">
      <button class="btn btn--dark" type="button" data-issue="ok">${ic('check')}<span>Joint, c’est noté</span></button>
      <button class="btn btn--ghost" type="button" data-issue="suite">Joint, je programme la suite</button>
      <button class="btn btn--ghost" type="button" data-issue="absent">Pas de réponse : message et rappel demain</button>
      <button class="btn btn--ghost btn--danger-txt" type="button" data-issue="perdu">Pas intéressé ou faux numéro</button>
      ${t ? '' : html`<button class="btn btn--link" type="button" data-mo-close>Ne rien noter</button>`}
    </div></form>`, { noFocus: true });
  const f = w.querySelector('form');
  w.querySelectorAll('[data-issue]').forEach((b) => b.addEventListener('click', async () => {
    const issue = b.dataset.issue;
    const note = f.note.value.trim();
    const statut = issue === 'perdu' ? 'perdu' : f.statut.value;
    const bienId = t ? t.bien_id : null;
    closeModal();
    if (issue === 'absent') {
      if (t) await update('taches', t.id, { echeance: aHeure(addDays(today0(), 1), 10) });
      else await insert('taches', { titre: 'Rappeler ' + nom(c), type: 'appel', echeance: aHeure(addDays(today0(), 1), 10), contact_id: c.id }, { silencieux: true }).catch(() => {});
      await noter(c.id, 'appel', 'Appel sans réponse' + (note ? ' · ' + note : ''), {}, bienId);
      composer(c.id, 'rappel_absent', { sansRelance: true, bienId });
      return;
    }
    if (t) await update('taches', t.id, { fait: true, fait_le: new Date().toISOString() });
    await noter(c.id, 'appel', (issue === 'perdu' ? 'Appel · sans suite' : 'Appel · joint') + (note ? ' · ' + note : ''), {}, bienId);
    if (statut !== c.statut) await update('contacts', c.id, { statut });
    if (issue === 'suite') planifier({ contactId: c.id, titre: 'Rappeler ' + nom(c), type: 'appel', date: addDays(today0(), 3), bienId });
    else { toast('C’est noté'); refresh(); }
  }));
}

// ---------- agenda du téléphone (.ics) ----------
export function telechargerIcs(t) {
  const d = new Date(t.echeance);
  const fin = new Date(d.getTime() + (t.duree_min || 60) * 60000);
  const f = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const echap = (s) => String(s || '').replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const c = contactDeTache(t);
  const desc = [c ? nom(c) + (c.tel ? ' · ' + telAff(c.tel) : '') : '', t.notes || ''].filter(Boolean).join('\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Corentin Cron//Espace pro//FR', 'BEGIN:VEVENT', 'UID:' + t.id + '@crm.vendre-maison-saumur.fr',
    'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(d), 'DTEND:' + f(fin), 'SUMMARY:' + echap(t.titre),
    t.lieu ? 'LOCATION:' + echap(t.lieu) : '', desc ? 'DESCRIPTION:' + echap(desc) : '', 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + echap(t.titre), 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = norm(t.titre).replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- une ligne de relance ----------
export function ligneTache(t, { sansContact = false } = {}) {
  const c = contactDeTache(t);
  const b = t.bien_id ? byId('biens', t.bien_id) : null;
  const retard = !t.fait && new Date(t.echeance) < today0();
  const quand = t.heure_fixe ? jourRel(t.echeance) + ' · ' + hhmm(t.echeance) : jourRel(t.echeance);
  return html`<div class="tk ${t.fait ? 'is-done' : ''} ${retard ? 'is-late' : ''} ${t.priorite === 1 && !t.fait ? 'is-prio' : ''}">
    <button class="tk__chk" type="button" data-act="${t.fait ? 'tache-defaire' : 'tache-fait'}" data-id="${t.id}" aria-label="${t.fait ? 'Remettre à faire' : 'Marquer comme fait'}" title="${t.fait ? 'Remettre à faire' : 'Fait'}">${ic('check')}</button>
    <div class="tk__main">
      <button class="tk__t" type="button" data-act="tache-edit" data-id="${t.id}">${t.titre}</button>
      <div class="tk__meta">
        <span class="tk__when">${ic(t.heure_fixe ? 'clock' : 'cal', 'ic ic--s')}${retard ? 'En retard · ' : ''}${quand}</span>
        ${c && !sansContact ? html`<a href="#/contact/${c.id}">${ic('user', 'ic ic--s')}${nom(c)}</a>` : ''}
        ${b ? html`<a href="#/bien/${b.id}">${ic('house', 'ic ic--s')}${titreBien(b)}</a>` : ''}
        ${t.lieu ? html`<span>${ic('pin', 'ic ic--s')}${t.lieu}</span>` : ''}
      </div>
      ${t.notes ? html`<div class="tk__notes">${t.notes}</div>` : ''}
    </div>
    ${t.fait ? '' : html`<div class="tk__acts">
      ${c && c.tel ? html`<a class="icobtn" href="${hrefTel(c.tel)}" data-log="appel" data-contact="${c.id}" data-tache="${t.id}" title="Appeler ${nom(c)}" aria-label="Appeler ${nom(c)}">${ic('phone')}</a>` : ''}
      ${c && (c.tel || c.email) ? html`<button class="icobtn" type="button" data-act="msg-tache" data-id="${t.id}" title="Envoyer un message" aria-label="Envoyer un message">${ic('wa')}</button>` : ''}
      <button class="icobtn" type="button" data-act="tache-reporter" data-id="${t.id}" title="Reporter" aria-label="Reporter">${ic('snooze')}</button>
    </div>`}
  </div>`;
}

export function resumeLead(l) {
  const d = l.data || {};
  const parts = [];
  if (l.kind === 'estimation') {
    parts.push(d.type, d.commune, d.adresse, d.surface && d.surface + ' m²', d.terrain && d.terrain + ' m² de terrain', d.pieces && d.pieces + ' pièces', d.chambres && d.chambres + ' ch.', d.etat, (d.atouts || []).join(', '), d.delai && 'Vente : ' + d.delai);
  } else if (l.kind === 'recherche') {
    parts.push(d.type, d.budget && 'Budget ' + d.budget, d.secteur, d.chambres && d.chambres + ' ch. min');
  } else if (l.kind === 'visite') {
    parts.push(d.titre, d.commune, d.ref && 'réf. ' + d.ref);
  } else parts.push(d.quand && 'Disponible : ' + d.quand);
  return parts.filter(Boolean).join(' · ');
}
// Repères de prix (vos ventes + biens en vente du secteur)
export function blocReperes(e) {
  const r = reperes(e);
  if (!r.n) return '';
  return html`<div class="rep">
    <span class="label">${r.local && r.secteur ? 'Repères de vos ventes · ' + r.secteur : 'Repères de toutes vos ventes'}</span>
    <p><b>${eur(Math.round(r.mediane))}/m²</b> en médiane sur ${plur(r.n, 'vente')}${r.min !== r.max ? html` <span class="muted">(de ${eur(Math.round(r.min))} à ${eur(Math.round(r.max))})</span>` : ''}.
      ${r.valeur ? html`Pour ${m2(e.surface)}, ordre de grandeur : <b>${eur(r.valeur)}</b>.` : ''}</p>
    ${r.marche ? html`<p class="muted">${plur(r.marche, 'bien comparable', 'biens comparables')} en vente dans le secteur, ${eur(Math.round(r.medMarche))}/m² affichés en médiane.</p>` : ''}
    <small class="muted">Ordre de grandeur à affiner sur place : état, terrain, exposition, travaux.</small>
  </div>`;
}

export const LEAD_LABEL = { rappel: 'Demande de rappel', estimation: 'Demande d’estimation', visite: 'Demande de visite', recherche: 'Recherche confiée' };
export const dateTitre = () => { const s = dateLongue(new Date()); return s.charAt(0).toUpperCase() + s.slice(1); };
export { telAff, initiales };
