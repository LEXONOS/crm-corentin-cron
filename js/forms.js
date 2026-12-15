// Formulaires (contact, projet acquéreur, bien, estimation) et gestes métier (proposer un bien, changer un statut, signer un mandat)
import {
  html, raw, ic, nom, telAff, openModal, closeModal, toast, formData, sel, chipsCheck, intOrNull, numOrNull, nullIfEmpty,
  isoDate, addDays, today0, confirmer, eur, m2, plur, norm,
} from './core.js';
import { DB, byId, insert, update, remove, removeWhere, upsertDocs, noter } from './store.js';
import {
  STATUT_CONTACT, ROLES, TYPES_BIEN, CRITERES, FINANCEMENT, MANDAT_RECH, STATUT_ESTIM, STATUT_BIEN, ORIGINE, COMMUNES,
  SECTEUR_SAUMUR, SECTEUR_NORD79, DOCS, label, doublon, titreBien, specs, docsManquants, besoinMandatRecherche, score,
} from './logic.js';
import { refresh, go, composer, aHeure, dateHeure, planifier, blocReperes } from './ui.js';

// ---------- champs génériques ----------
export function champs(defs, v = {}) {
  return defs.map((d) => {
    if (d.t === 'titre') return html`<div class="fs__t">${d.l}</div>`;
    const val = v[d.n];
    let input;
    if (d.t === 'select') {
      const opts = d.o.map((o) => (Array.isArray(o) ? o : [o, o]));
      input = html`<select name="${d.n}" id="f-${d.n}">${d.vide != null ? html`<option value="">${d.vide}</option>` : ''}${sel(opts, val ?? d.def ?? '')}</select>`;
    } else if (d.t === 'textarea') {
      input = html`<textarea name="${d.n}" id="f-${d.n}" rows="${d.rows || 3}" placeholder="${d.ph || ''}">${val || ''}</textarea>`;
    } else if (d.t === 'chips') {
      input = html`<div class="chips">${chipsCheck(d.n, d.o, val || [])}</div>`;
    } else if (d.t === 'list') {
      input = html`<input name="${d.n}" id="f-${d.n}" list="dl-${d.n}" value="${Array.isArray(val) ? val.join(', ') : val || ''}" placeholder="${d.ph || ''}" autocomplete="off"><datalist id="dl-${d.n}">${d.o.map((o) => html`<option value="${o}">`)}</datalist>`;
    } else {
      const type = d.t === 'eur' || d.t === 'int' || d.t === 'dec' ? 'text' : d.t || 'text';
      const mode = d.t === 'eur' || d.t === 'int' ? raw('inputmode="numeric"') : d.t === 'dec' ? raw('inputmode="decimal"') : d.t === 'tel' ? raw('inputmode="tel"') : '';
      const shown = d.t === 'eur' && val != null && val !== '' ? Number(val).toLocaleString('fr-FR') : val ?? '';
      input = html`<input type="${type}" name="${d.n}" id="f-${d.n}" value="${shown}" placeholder="${d.ph || ''}" ${d.req ? raw('required') : ''} ${mode} ${d.auto ? raw('autocomplete="' + d.auto + '"') : raw('autocomplete="off"')}>${d.suffixe ? html`<span class="f__suf">${d.suffixe}</span>` : ''}`;
    }
    return html`<div class="f f--${d.w || 'full'} ${d.suffixe ? 'f--suf' : ''}"><label for="f-${d.n}">${d.l}${d.req ? html`<i aria-hidden="true">*</i>` : ''}</label>${input}${d.aide ? html`<small>${d.aide}</small>` : ''}</div>`;
  });
}
export function lire(form, defs) {
  const o = formData(form);
  const out = {};
  defs.forEach((d) => {
    if (!d.n) return;
    let v = o[d.n];
    if (d.t === 'eur' || d.t === 'int') v = intOrNull(v);
    else if (d.t === 'dec') v = numOrNull(v);
    else if (d.t === 'chips') v = o[d.n] || [];
    else if (d.t === 'list' && d.multi) v = String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
    else v = nullIfEmpty(v);
    out[d.n] = v;
  });
  return out;
}
function boutons(supprimer) {
  return html`<div class="row row--end">${supprimer ? html`<button class="btn btn--ghost btn--danger-txt" type="button" data-sup>${supprimer}</button><span class="sp"></span>` : ''}<button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Enregistrer</button></div>`;
}

// ---------- contact ----------
const SOURCES = ['Site internet', 'Appel entrant', 'Recommandation', 'Laforêt.com', 'Leboncoin', 'SeLoger', 'Vitrine de l’agence', 'Pige', 'Réseau / bouche-à-oreille', 'Autre'];
const DEF_CONTACT = [
  { n: 'prenom', l: 'Prénom', w: 'half', auto: 'off' }, { n: 'nom', l: 'Nom', w: 'half' },
  { n: 'tel', l: 'Téléphone', t: 'tel', w: 'half' }, { n: 'email', l: 'E-mail', t: 'email', w: 'half' },
  { n: 'commune', l: 'Commune', t: 'list', o: COMMUNES, w: 'half' }, { n: 'adresse', l: 'Adresse', w: 'half' },
  { n: 'roles', l: 'Rôle', t: 'chips', o: ROLES.map((r) => r[1]) },
  { n: 'statut', l: 'Statut', t: 'select', o: STATUT_CONTACT, w: 'half' }, { n: 'source', l: 'Origine', t: 'select', o: SOURCES, vide: '—', w: 'half' },
  { n: 'notes', l: 'Notes', t: 'textarea', rows: 3 },
];
const roleCode = (lbl) => (ROLES.find((r) => r[1] === lbl) || [lbl])[0];
const roleLabel = (code) => (ROLES.find((r) => r[0] === code) || [code, code])[1];

function surveillerDoublon(f, ignorerId) {
  const tel = f.querySelector('[name=tel]');
  if (!tel) return;
  const aide = document.createElement('small');
  aide.className = 'alerte';
  tel.parentElement.appendChild(aide);
  const verif = () => {
    const d = tel.value.replace(/\D/g, '').length >= 9 ? doublon(tel.value) : null;
    if (d && d.id !== ignorerId) aide.innerHTML = 'Ce numéro existe déjà : <a href="#/contact/' + d.id + '">' + nom(d).replace(/</g, '&lt;') + '</a>';
    else aide.textContent = '';
  };
  tel.addEventListener('input', verif);
  verif();
}

export function formContact(c = null, { roles = [] } = {}) {
  const v = c ? { ...c, roles: (c.roles || []).map(roleLabel) } : { statut: 'nouveau', roles: roles.map(roleLabel), source: 'Appel entrant' };
  const w = openModal(c ? 'Modifier le contact' : 'Nouveau contact', html`<form class="form" novalidate>${champs(DEF_CONTACT, v)}${boutons(c ? 'Supprimer le contact' : '')}</form>`);
  const f = w.querySelector('form');
  surveillerDoublon(f, c && c.id);
  const sup = w.querySelector('[data-sup]');
  if (sup) sup.addEventListener('click', async () => {
    closeModal();
    if (await confirmer('Supprimer ' + nom(c) + ' et tout son historique (demandes du site, projets, relances, notes) ? C’est définitif.', 'Supprimer', true)) {
      await removeWhere('leads', 'contact_id', c.id);
      await remove('contacts', c.id);
      DB.acquereurs = DB.acquereurs.filter((a) => a.contact_id !== c.id);
      DB.taches = DB.taches.filter((t) => t.contact_id !== c.id);
      toast('Contact supprimé');
      go('#/contacts');
    }
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = lire(f, DEF_CONTACT);
    if (!o.tel && !o.email && !o.nom && !o.prenom) { toast('Indiquez au moins un nom ou un téléphone', 'err'); return; }
    o.roles = (o.roles || []).map(roleCode);
    o.source = o.source || null;
    closeModal();
    const r = c ? await update('contacts', c.id, o) : await insert('contacts', { ...o, dernier_contact: new Date().toISOString() });
    toast(c ? 'Contact modifié' : 'Contact créé');
    if (!c) go('#/contact/' + r.id); else refresh();
  });
}

// ---------- projet d'achat ----------
const DELAIS = ['Dès que possible', 'Moins de 3 mois', '3 à 6 mois', 'Plus de 6 mois', 'Pas pressé'];
function defAcq(avecContact) {
  return [
    ...(avecContact ? [{ t: 'titre', l: 'Contact' }, { n: 'prenom', l: 'Prénom', w: 'half' }, { n: 'nom', l: 'Nom', w: 'half' }, { n: 'tel', l: 'Téléphone', t: 'tel', w: 'half' }, { n: 'email', l: 'E-mail', t: 'email', w: 'half' }, { t: 'titre', l: 'Projet' }] : []),
    { n: 'types', l: 'Type de bien', t: 'chips', o: TYPES_BIEN },
    { n: 'budget_min', l: 'Budget mini', t: 'eur', w: 'half', suffixe: '€' }, { n: 'budget_max', l: 'Budget maxi', t: 'eur', w: 'half', suffixe: '€' },
    { n: 'communes', l: 'Secteur (communes séparées par des virgules)', t: 'list', multi: true, o: COMMUNES, aide: 'Raccourcis : ' },
    { n: 'chambres_min', l: 'Chambres mini', t: 'int', w: 'third' }, { n: 'surface_min', l: 'Surface mini', t: 'int', w: 'third', suffixe: 'm²' }, { n: 'terrain_min', l: 'Terrain mini', t: 'int', w: 'third', suffixe: 'm²' },
    { n: 'criteres', l: 'Critères', t: 'chips', o: CRITERES },
    { n: 'financement', l: 'Financement', t: 'select', o: FINANCEMENT, w: 'half' }, { n: 'apport', l: 'Apport', t: 'eur', w: 'half', suffixe: '€' },
    { n: 'delai', l: 'Délai', t: 'select', o: DELAIS, vide: '—', w: 'half' }, { n: 'statut', l: 'Statut du projet', t: 'select', o: [['actif', 'Actif'], ['en_pause', 'En pause'], ['a_trouve', 'A trouvé'], ['perdu', 'Abandonné']], w: 'half' },
    { n: 'mandat_recherche', l: 'Mandat de recherche', t: 'select', o: MANDAT_RECH, w: 'half' }, { n: 'mandat_recherche_date', l: 'Signé le', t: 'date', w: 'half' },
    { n: 'notes', l: 'Notes', t: 'textarea', rows: 3, ph: 'Contexte, contraintes, ce qui compte vraiment pour eux…' },
  ];
}
export function formAcquereur(a = null, contactId = null) {
  const avecContact = !a && !contactId;
  const defs = defAcq(avecContact);
  const v = a || { statut: 'actif', financement: 'inconnu', mandat_recherche: 'non' };
  const w = openModal(a ? 'Projet d’achat' : avecContact ? 'Nouvel acquéreur' : 'Nouveau projet d’achat', html`<form class="form" novalidate>${champs(defs, v)}${boutons(a ? 'Supprimer le projet' : '')}</form>`, { large: true });
  const f = w.querySelector('form');
  if (avecContact) surveillerDoublon(f, null);
  const com = f.querySelector('[name=communes]');
  const aide = com.parentElement.querySelector('small');
  [['Saumur et alentours', SECTEUR_SAUMUR.slice(0, 8)], ['Nord Deux-Sèvres', SECTEUR_NORD79.slice(0, 7)]].forEach(([lib, liste]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lien'; b.textContent = lib;
    b.addEventListener('click', () => {
      const cur = com.value.split(',').map((s) => s.trim()).filter(Boolean);
      com.value = [...new Set([...cur, ...liste])].join(', ');
    });
    aide.appendChild(b);
    aide.appendChild(document.createTextNode(' '));
  });
  const sup = w.querySelector('[data-sup]');
  if (sup) sup.addEventListener('click', async () => { closeModal(); if (await confirmer('Supprimer ce projet d’achat ?', 'Supprimer', true)) { await remove('acquereurs', a.id); refresh(); } });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = lire(f, defs);
    let cid = contactId || (a && a.contact_id);
    if (avecContact) {
      if (!o.tel && !o.nom && !o.prenom) { toast('Indiquez au moins un nom ou un téléphone', 'err'); return; }
      const ex = o.tel ? doublon(o.tel) : null;
      if (ex) {
        cid = ex.id;
        if (!(ex.roles || []).includes('acquereur')) await update('contacts', ex.id, { roles: [...(ex.roles || []), 'acquereur'] });
      } else {
        const c = await insert('contacts', { prenom: o.prenom, nom: o.nom, tel: o.tel, email: o.email, roles: ['acquereur'], statut: 'en_cours', source: 'Appel entrant', dernier_contact: new Date().toISOString() });
        cid = c.id;
      }
      ['prenom', 'nom', 'tel', 'email'].forEach((k) => delete o[k]);
    }
    if (o.mandat_recherche === 'signe' && !o.mandat_recherche_date) o.mandat_recherche_date = isoDate(new Date());
    if (o.mandat_recherche_date && !o.mandat_recherche_fin) o.mandat_recherche_fin = isoDate(addDays(new Date(o.mandat_recherche_date), 90));
    closeModal();
    if (a) await update('acquereurs', a.id, o);
    else {
      await insert('acquereurs', { ...o, contact_id: cid, source: avecContact ? 'Saisie' : null });
      const c = byId('contacts', cid);
      if (c && !(c.roles || []).includes('acquereur')) await update('contacts', cid, { roles: [...(c.roles || []), 'acquereur'] });
    }
    toast('Projet enregistré');
    if (avecContact) go('#/contact/' + cid); else refresh();
  });
}

// ---------- bien ----------
const DEF_BIEN = [
  { n: 'titre', l: 'Titre', ph: 'Maison familiale avec jardin' },
  { n: 'origine', l: 'Origine', t: 'select', o: ORIGINE, w: 'half' }, { n: 'statut', l: 'Statut', t: 'select', o: STATUT_BIEN, w: 'half' },
  { n: 'type', l: 'Type', t: 'select', o: TYPES_BIEN, w: 'half' }, { n: 'ref', l: 'Référence', w: 'half', ph: 'Réf. AC3 / annonce' },
  { n: 'commune', l: 'Commune', t: 'list', o: COMMUNES, w: 'half' }, { n: 'cp', l: 'Code postal', w: 'half', t: 'int' },
  { n: 'adresse', l: 'Adresse', ph: 'Visible par vous seul' },
  { n: 'prix', l: 'Prix affiché', t: 'eur', w: 'half', suffixe: '€' }, { n: 'agence', l: 'Agence', w: 'half', ph: 'Si bien d’une autre agence' },
  { n: 'surface', l: 'Surface', t: 'dec', w: 'third', suffixe: 'm²' }, { n: 'pieces', l: 'Pièces', t: 'int', w: 'third' }, { n: 'chambres', l: 'Chambres', t: 'int', w: 'third' },
  { n: 'terrain', l: 'Terrain', t: 'int', w: 'third', suffixe: 'm²' }, { n: 'dpe', l: 'DPE', t: 'select', o: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], vide: '—', w: 'third' }, { n: 'annee', l: 'Année', t: 'int', w: 'third' },
  { t: 'titre', l: 'Mandat' },
  { n: 'mandat_numero', l: 'N° de mandat', w: 'half' }, { n: 'mandat_type', l: 'Type de mandat', t: 'select', o: ['Simple', 'Exclusif', 'Semi-exclusif'], vide: '—', w: 'half' },
  { n: 'mandat_date', l: 'Signé le', t: 'date', w: 'half' }, { n: 'mandat_fin', l: 'Fin du mandat', t: 'date', w: 'half' },
  { n: 'vendeur', l: 'Vendeur', t: 'list', o: [], ph: 'Nom ou téléphone du vendeur' },
  { t: 'titre', l: 'Annonce' },
  { n: 'url', l: 'Lien de l’annonce', t: 'url' }, { n: 'photos', l: 'Photos (une adresse par ligne)', t: 'textarea', rows: 2 },
  { n: 'description', l: 'Description', t: 'textarea', rows: 4 },
];
export function formBien(b = null, preset = {}) {
  const vend = new Map(DB.contacts.map((c) => [nom(c) + (c.tel ? ' · ' + telAff(c.tel) : ''), c.id]));
  const defs = DEF_BIEN.map((d) => (d.n === 'vendeur' ? { ...d, o: [...vend.keys()] } : d));
  const vc = b && b.vendeur_id ? byId('contacts', b.vendeur_id) : preset.vendeurId ? byId('contacts', preset.vendeurId) : null;
  const v = { origine: 'mandat', statut: 'mandat', type: 'Maison', ...preset, ...(b || {}) };
  v.vendeur = vc ? nom(vc) + (vc.tel ? ' · ' + telAff(vc.tel) : '') : '';
  v.photos = (v.photos || []).join('\n');
  const w = openModal(b ? 'Modifier le bien' : 'Nouveau bien', html`<form class="form" novalidate>${champs(defs, v)}${boutons(b ? 'Supprimer le bien' : '')}</form>`, { large: true });
  const f = w.querySelector('form');
  const sup = w.querySelector('[data-sup]');
  if (sup) sup.addEventListener('click', async () => { closeModal(); if (await confirmer('Supprimer ' + titreBien(b) + ' et ses documents, propositions et relances ?', 'Supprimer', true)) { await remove('biens', b.id); toast('Bien supprimé'); go('#/biens'); } });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = lire(f, defs);
    o.vendeur_id = o.vendeur ? vend.get(o.vendeur) || (b ? b.vendeur_id : null) : null;
    delete o.vendeur;
    o.photos = String(o.photos || '').split(/\s+/).filter((u) => /^https:\/\//.test(u));
    o.cp = o.cp == null ? null : String(o.cp);
    if (!o.titre) o.titre = [o.type, o.commune && 'à ' + o.commune].filter(Boolean).join(' ');
    if (o.mandat_date && !o.mandat_fin) o.mandat_fin = isoDate(addDays(new Date(o.mandat_date), 90));
    closeModal();
    const r = b ? await update('biens', b.id, o) : await insert('biens', o);
    if (o.vendeur_id) {
      const c = byId('contacts', o.vendeur_id);
      if (c && !(c.roles || []).includes('vendeur')) await update('contacts', c.id, { roles: [...(c.roles || []), 'vendeur'] }, { silencieux: true }).catch(() => {});
    }
    if (!b && o.origine === 'mandat') setTimeout(() => import('./store.js').then((s) => s.rafraichir(['documents']).then(refresh)), 800);
    toast(b ? 'Bien modifié' : 'Bien ajouté');
    if (!b) go('#/bien/' + r.id); else refresh();
  });
}

// ---------- estimation ----------
const ETATS = ['À rénover', 'Rafraîchissement', 'Bon état', 'Rénové', 'Récent / neuf'];
const MOTIVATIONS = ['Achat d’un autre bien', 'Mutation', 'Succession', 'Séparation', 'Retraite', 'Investissement', 'Simple curiosité', 'Autre'];
const ATOUTS_E = ['Jardin', 'Garage', 'Piscine', 'Dépendance', 'Terrasse', 'Plain-pied', 'Cave', 'Vue dégagée'];
function defEstim(avecContact) {
  return [
    ...(avecContact ? [{ t: 'titre', l: 'Propriétaire' }, { n: 'prenom', l: 'Prénom', w: 'half' }, { n: 'nom', l: 'Nom', w: 'half' }, { n: 'tel', l: 'Téléphone', t: 'tel', w: 'half' }, { n: 'email', l: 'E-mail', t: 'email', w: 'half' }, { t: 'titre', l: 'Bien à estimer' }] : []),
    { n: 'type', l: 'Type', t: 'select', o: TYPES_BIEN, w: 'half' }, { n: 'commune', l: 'Commune', t: 'list', o: COMMUNES, w: 'half' },
    { n: 'adresse', l: 'Adresse' },
    { n: 'surface', l: 'Surface', t: 'dec', w: 'third', suffixe: 'm²' }, { n: 'pieces', l: 'Pièces', t: 'int', w: 'third' }, { n: 'chambres', l: 'Chambres', t: 'int', w: 'third' },
    { n: 'terrain', l: 'Terrain', t: 'int', w: 'half', suffixe: 'm²' }, { n: 'etat', l: 'État', t: 'select', o: ETATS, vide: '—', w: 'half' },
    { n: 'atouts', l: 'Atouts', t: 'chips', o: ATOUTS_E },
    { n: 'motivation', l: 'Pourquoi vendre ?', t: 'select', o: MOTIVATIONS, vide: '—', w: 'half' }, { n: 'delai', l: 'Délai de vente', t: 'select', o: DELAIS, vide: '—', w: 'half' },
    { n: 'concurrence', l: 'Autres agences consultées', ph: 'Qui, quel prix annoncé ?' },
    { t: 'titre', l: 'Rendez-vous et avis de valeur' },
    { n: 'date_rdv', l: 'Date du rendez-vous', t: 'date', w: 'half' }, { n: 'heure_rdv', l: 'Heure', t: 'time', w: 'half' },
    { n: 'prix_bas', l: 'Fourchette basse', t: 'eur', w: 'third', suffixe: '€' }, { n: 'prix_haut', l: 'Fourchette haute', t: 'eur', w: 'third', suffixe: '€' }, { n: 'prix_conseille', l: 'Prix conseillé', t: 'eur', w: 'third', suffixe: '€' },
    { n: 'statut', l: 'Où en est-on ?', t: 'select', o: STATUT_ESTIM },
    { n: 'notes', l: 'Notes', t: 'textarea', rows: 3 },
  ];
}
export function formEstimation(e = null, contactId = null) {
  const avecContact = !e && !contactId;
  const defs = defEstim(avecContact);
  const v = e ? { ...e, date_rdv: e.date_rdv ? isoDate(e.date_rdv) : '', heure_rdv: e.date_rdv ? new Date(e.date_rdv).toTimeString().slice(0, 5) : '' } : { statut: 'a_planifier', type: 'Maison' };
  const w = openModal(e ? 'Estimation' : 'Nouvelle estimation', html`<form class="form" novalidate>${e ? blocReperes(e) : ''}${champs(defs, v)}${boutons(e ? 'Supprimer l’estimation' : '')}</form>`, { large: true });
  const f = w.querySelector('form');
  if (avecContact) surveillerDoublon(f, null);
  const sup = w.querySelector('[data-sup]');
  if (sup) sup.addEventListener('click', async () => { closeModal(); if (await confirmer('Supprimer cette estimation ?', 'Supprimer', true)) { await remove('estimations', e.id); refresh(); } });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const o = lire(f, defs);
    let cid = contactId || (e && e.contact_id);
    if (avecContact) {
      if (!o.tel && !o.nom && !o.prenom) { toast('Indiquez au moins un nom ou un téléphone', 'err'); return; }
      const ex = o.tel ? doublon(o.tel) : null;
      if (ex) { cid = ex.id; if (!(ex.roles || []).includes('vendeur')) await update('contacts', ex.id, { roles: [...(ex.roles || []), 'vendeur'] }); }
      else cid = (await insert('contacts', { prenom: o.prenom, nom: o.nom, tel: o.tel, email: o.email, roles: ['vendeur'], statut: 'en_cours', source: 'Appel entrant', commune: o.commune, dernier_contact: new Date().toISOString() })).id;
      ['prenom', 'nom', 'tel', 'email'].forEach((k) => delete o[k]);
    }
    const rdv = o.date_rdv ? dateHeure(o.date_rdv, o.heure_rdv || '10:00') : null;
    delete o.heure_rdv;
    o.date_rdv = rdv;
    if (rdv && o.statut === 'a_planifier') o.statut = 'planifiee';
    closeModal();
    const r = e ? await update('estimations', e.id, o) : await insert('estimations', { ...o, contact_id: cid, source: 'Saisie' });
    if (rdv) await rdvEstimation(r);
    toast('Estimation enregistrée');
    if (avecContact) go('#/contact/' + cid); else refresh();
  });
}
// Le rendez-vous d'estimation apparaît dans l'agenda (une seule tâche par estimation)
export async function rdvEstimation(e) {
  const c = byId('contacts', e.contact_id);
  const cle = 'estim-rdv:' + e.id;
  const row = { titre: 'Estimation · ' + (c ? nom(c) : '') + (e.commune ? ' · ' + e.commune : ''), type: 'estimation', echeance: e.date_rdv, heure_fixe: true, duree_min: 60, lieu: [e.adresse, e.commune].filter(Boolean).join(', ') || null, contact_id: e.contact_id, estimation_id: e.id, auto: true, cle, fait: false };
  const ex = DB.taches.find((t) => t.cle === cle);
  if (ex) await update('taches', ex.id, row, { silencieux: true }).catch(() => {});
  else await insert('taches', row, { silencieux: true }).catch(() => {});
}

// Estimation gagnée : le mandat se crée avec la checklist de documents
export async function signerMandat(e) {
  const c = byId('contacts', e.contact_id);
  const w = openModal('Mandat signé', html`<form class="form" novalidate>
    <p class="mo__q">Le bien passe dans vos mandats, avec la liste des documents à réunir et les acquéreurs compatibles.</p>
    ${champs([{ n: 'prix', l: 'Prix de mise en vente', t: 'eur', w: 'half', suffixe: '€' }, { n: 'mandat_type', l: 'Type de mandat', t: 'select', o: ['Simple', 'Exclusif', 'Semi-exclusif'], w: 'half' }, { n: 'mandat_numero', l: 'N° de mandat', w: 'half' }, { n: 'mandat_date', l: 'Signé le', t: 'date', w: 'half' }], { prix: e.prix_conseille || e.prix_haut, mandat_date: isoDate(new Date()), mandat_type: 'Simple' })}
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Créer le mandat</button></div></form>`);
  const f = w.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const o = lire(f, [{ n: 'prix', t: 'eur' }, { n: 'mandat_type' }, { n: 'mandat_numero' }, { n: 'mandat_date', t: 'date' }]);
    closeModal();
    const b = await insert('biens', {
      origine: 'mandat', statut: 'mandat', type: e.type || 'Maison', titre: [e.type || 'Maison', e.commune && 'à ' + e.commune].filter(Boolean).join(' '),
      commune: e.commune, adresse: e.adresse, surface: e.surface, pieces: e.pieces, chambres: e.chambres, terrain: e.terrain, etat: e.etat, atouts: e.atouts || [],
      prix: o.prix, prix_estime_bas: e.prix_bas, prix_estime_haut: e.prix_haut, mandat_type: o.mandat_type, mandat_numero: o.mandat_numero,
      mandat_date: o.mandat_date, mandat_fin: o.mandat_date ? isoDate(addDays(new Date(o.mandat_date), 90)) : null, vendeur_id: e.contact_id, agence: 'Laforêt',
    });
    await update('estimations', e.id, { statut: 'mandat', bien_id: b.id });
    if (c) { await update('contacts', c.id, { statut: 'client' }, { silencieux: true }).catch(() => {}); await noter(c.id, 'mandat', 'Mandat signé · ' + titreBien(b) + (o.prix ? ' · ' + eur(o.prix) : ''), {}, b.id); }
    const { rafraichir } = await import('./store.js');
    await rafraichir(['documents', 'taches']);
    toast('Mandat créé');
    go('#/bien/' + b.id);
  });
}

// ---------- statut d'un bien ----------
export function changerStatutBien(b, statut) {
  if (statut === 'compromis' || statut === 'vendu') {
    const defs = statut === 'compromis'
      ? [{ n: 'date_compromis', l: 'Compromis signé le', t: 'date', w: 'half' }, { n: 'date_acte', l: 'Acte prévu le', t: 'date', w: 'half' }, { n: 'prix_vente', l: 'Prix net vendeur', t: 'eur', suffixe: '€' }]
      : [{ n: 'date_acte', l: 'Acte signé le', t: 'date', w: 'half' }, { n: 'prix_vente', l: 'Prix de vente', t: 'eur', w: 'half', suffixe: '€' }];
    const vend = b.vendeur_id ? byId('contacts', b.vendeur_id) : null;
    const w = openModal(statut === 'compromis' ? 'Compromis signé' : 'Vente conclue', html`<form class="form" novalidate>
      ${statut === 'vendu' ? html`<p class="mo__q">Bravo ! ${vend ? 'La demande d’avis Google à ' + nom(vend) + ' se prépare automatiquement.' : 'Associez le vendeur au bien pour préparer la demande d’avis Google.'}</p>` : html`<p class="mo__q">La préparation de l’acte se programme une semaine avant la date prévue.</p>`}
      ${champs(defs, { date_compromis: b.date_compromis || isoDate(new Date()), date_acte: b.date_acte || (statut === 'vendu' ? isoDate(new Date()) : isoDate(addDays(new Date(), 90))), prix_vente: b.prix_vente || b.prix })}
      <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Valider</button></div></form>`);
    w.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const o = lire(ev.target, defs);
      if (statut === 'vendu' && b.mandat_date && !b.jours_vente) {
        const base = b.date_compromis ? new Date(b.date_compromis) : new Date(o.date_acte || Date.now());
        o.jours_vente = Math.max(1, Math.round((base - new Date(b.mandat_date)) / 864e5));
      }
      closeModal();
      await update('biens', b.id, { ...o, statut });
      if (vend) await noter(vend.id, statut, (statut === 'vendu' ? 'Vente conclue · ' : 'Compromis signé · ') + titreBien(b) + (o.prix_vente ? ' · ' + eur(o.prix_vente) : ''), {}, b.id);
      const { rafraichir } = await import('./store.js');
      await rafraichir(['taches', 'avis']);
      toast(statut === 'vendu' ? 'Vente enregistrée' : 'Compromis enregistré');
      refresh();
    });
    return;
  }
  update('biens', b.id, { statut }).then(() => { toast('Statut : ' + label(STATUT_BIEN, statut)); refresh(); });
}

// ---------- proposer un bien à un acquéreur ----------
export async function proposer(bienId, acqId) {
  const b = byId('biens', bienId);
  const a = byId('acquereurs', acqId);
  const c = a && byId('contacts', a.contact_id);
  if (!b || !a || !c) return;
  if (besoinMandatRecherche(b, a)) {
    composer(c.id, 'mandat_recherche', {
      acqId: a.id,
      apres: async () => { if (a.mandat_recherche === 'non') await update('acquereurs', a.id, { mandat_recherche: 'propose' }, { silencieux: true }).catch(() => {}); },
    });
    toast('Bien d’une autre agence : faites d’abord signer le mandat de recherche', 'info', 4200);
    return;
  }
  const m = score(b, a);
  composer(c.id, 'proposition', {
    bienId: b.id, acqId: a.id,
    apres: async (canal) => {
      const ex = DB.propositions.find((p) => p.bien_id === b.id && p.acquereur_id === a.id);
      const row = { statut: ex && ex.statut !== 'proposee' ? ex.statut : 'proposee', canal, score: m ? m.score : null, proposee_le: new Date().toISOString() };
      if (ex) await update('propositions', ex.id, row, { silencieux: true }).catch(() => {});
      else await insert('propositions', { bien_id: b.id, acquereur_id: a.id, ...row }, { silencieux: true }).catch(() => {});
    },
  });
}

// Suivi d'une proposition : chaque étape programme la suite
export async function suiviProposition(p, statut) {
  const b = byId('biens', p.bien_id);
  const a = byId('acquereurs', p.acquereur_id);
  const c = a && byId('contacts', a.contact_id);
  await update('propositions', p.id, { statut });
  if (c) await noter(c.id, 'proposition', 'Proposition ' + titreBien(b) + ' : ' + { proposee: 'proposé', interesse: 'intéressé', visite: 'visite faite', offre: 'offre reçue', refus: 'pas intéressé', sans_suite: 'sans suite' }[statut], {}, b && b.id);
  if (statut === 'interesse' && c) planifier({ rdv: true, titre: 'Visite · ' + titreBien(b) + ' · ' + nom(c), type: 'visite', contactId: c.id, bienId: b.id, acqId: a.id, date: addDays(today0(), 2), heure: '17:00', lieu: b.commune || '' });
  if (statut === 'visite' && c) await insert('taches', { titre: 'Retour de visite · ' + nom(c) + ' · ' + titreBien(b), type: 'offre', echeance: aHeure(addDays(today0(), 1), 18), contact_id: c.id, bien_id: b.id, acquereur_id: a.id, auto: true, cle: 'visite:' + p.id }, { silencieux: true }).catch(() => {});
  if (statut === 'offre' && b && b.origine === 'mandat' && b.statut === 'mandat' && await confirmer('Passer « ' + titreBien(b) + ' » en « Sous offre » ?', 'Oui')) await update('biens', b.id, { statut: 'sous_offre' });
  toast('Suivi mis à jour');
  refresh();
}

// ---------- documents du vendeur ----------
export const DOC_STATUTS = [['a_demander', 'À demander'], ['demande', 'Demandé'], ['recu', 'Reçu'], ['non_concerne', 'Non concerné']];
export function demanderDocuments(b) {
  const manquants = docsManquants(b.id);
  const vend = b.vendeur_id ? byId('contacts', b.vendeur_id) : null;
  if (!manquants.length) { toast('Tous les documents sont reçus'); return; }
  if (!vend) { toast('Associez d’abord le vendeur au bien (Modifier le bien)', 'err', 4200); return; }
  const liste = manquants.map((d) => DOCS[d.kind] || d.kind).join(', ');
  composer(vend.id, 'documents', {
    bienId: b.id, vars: { documents: liste },
    apres: async () => {
      const now = new Date().toISOString();
      await upsertDocs(manquants.map((d) => ({ bien_id: b.id, kind: d.kind, statut: 'demande', demande_le: d.demande_le || now })));
    },
  });
}
export function ajouterDocument(b) {
  const deja = new Set(DB.documents.filter((d) => d.bien_id === b.id).map((d) => d.kind));
  const dispo = Object.entries(DOCS).filter(([k]) => !deja.has(k));
  const w = openModal('Ajouter un document à suivre', html`<form class="form" novalidate>
    <div class="f"><label for="doc-kind">Document</label><select id="doc-kind" name="kind">${sel(dispo, dispo[0] && dispo[0][0])}</select></div>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Ajouter</button></div></form>`);
  w.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const kind = ev.target.kind.value;
    closeModal();
    await upsertDocs([{ bien_id: b.id, kind, statut: 'a_demander' }]);
    refresh();
  });
}
export { m2, plur, specs, norm };
