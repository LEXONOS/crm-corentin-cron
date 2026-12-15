// Contacts : liste, recherche, et la fiche complète (projet d'achat, vente, relances, historique)
import { html, raw, ic, nom, telAff, hrefTel, hrefMail, ilya, jourRel, today0, eur, m2, plur, norm, mount, $, sel, dateCourte, joursDepuis } from '../core.js';
import { DB, byId, update, insert, noter } from '../store.js';
import {
  STATUT_CONTACT, FINANCEMENT, STATUT_ESTIM, STATUT_PROP, label, qualite, biensPour, besoinMandatRecherche, resumeProjet, titreBien, specs,
} from '../logic.js';
import { act, refresh, avatar, chip, chipStatut, chipsRoles, vide, ligneTache, barre, titreSec, resumeLead, LEAD_LABEL, composer } from '../ui.js';
import { formContact, formAcquereur, formEstimation, signerMandat, proposer, suiviProposition } from '../forms.js';

// ---------- liste ----------
const etat = { q: '', f: 'tous' };
const FILTRES = [['tous', 'Tous'], ['nouveau', 'À traiter'], ['acquereur', 'Acquéreurs'], ['vendeur', 'Vendeurs'], ['prospect', 'Prospects'], ['chaud', 'Chauds'], ['client', 'Clients']];

function filtrer() {
  const q = norm(etat.q), qd = etat.q.replace(/\D/g, '');
  return DB.contacts.filter((c) => {
    if (etat.f === 'nouveau' && !['nouveau', 'a_rappeler'].includes(c.statut)) return false;
    if (['acquereur', 'vendeur', 'prospect'].includes(etat.f) && !(c.roles || []).includes(etat.f)) return false;
    if (etat.f === 'chaud' && c.statut !== 'chaud') return false;
    if (etat.f === 'client' && c.statut !== 'client') return false;
    if (!q) return true;
    if (qd.length >= 3 && (c.tel_norm || '').includes(qd)) return true;
    return norm([c.prenom, c.nom, c.email, c.commune, c.notes, c.source].join(' ')).includes(q);
  }).sort((a, b) => String(b.dernier_contact || b.created_at).localeCompare(String(a.dernier_contact || a.created_at)));
}

function lignes() {
  const l = filtrer();
  if (!l.length) return vide(etat.q ? 'Aucun résultat' : 'Aucun contact ici', etat.q ? 'Essayez un autre nom, un numéro ou une commune.' : 'Les demandes de votre site arrivent ici automatiquement.');
  const prochaine = new Map();
  DB.taches.forEach((t) => { if (!t.fait && t.contact_id) { const p = prochaine.get(t.contact_id); if (!p || t.echeance < p.echeance) prochaine.set(t.contact_id, t); } });
  return html`<div class="rows">${l.slice(0, 400).map((c) => {
    const p = prochaine.get(c.id);
    return html`<a class="rowc" href="#/contact/${c.id}">${avatar(c)}
      <div class="rowc__main"><b>${nom(c)}</b><span>${[telAff(c.tel), c.commune].filter(Boolean).join(' · ') || c.email || ''}</span></div>
      <div class="rowc__tags">${chipsRoles(c.roles)}${chipStatut(c.statut)}</div>
      <div class="rowc__side">${p ? html`<span class="${new Date(p.echeance) < today0() ? 'late' : ''}">${ic('bell', 'ic ic--s')}${jourRel(p.echeance)}</span>` : ''}<small>${ilya(c.dernier_contact || c.created_at)}</small></div>
    </a>`;
  })}</div>${l.length > 400 ? html`<p class="muted center">400 premiers résultats affichés : affinez la recherche.</p>` : ''}`;
}

export function liste() {
  return html`<header class="page__h"><div><p class="eyebrow">${plur(DB.contacts.length, 'contact')}</p><h1 class="h1">Contacts</h1></div>
    <div class="page__acts"><button class="btn btn--dark" type="button" data-act="contact-nouveau">${ic('plus')}<span>Nouveau contact</span></button></div></header>
    <div class="toolbar"><label class="search">${ic('search')}<input type="search" placeholder="Nom, téléphone, e-mail, commune…" value="${etat.q}" data-inp="contacts-q" aria-label="Rechercher un contact"></label>
      <div class="seg" role="group" aria-label="Filtrer">${FILTRES.map(([k, l]) => html`<button type="button" class="${etat.f === k ? 'is-on' : ''}" data-act="contacts-f" data-f="${k}">${l}</button>`)}</div></div>
    <div id="liste">${lignes()}</div>`;
}
act('contacts-q', (el) => { etat.q = el.value; mount($('#liste'), lignes()); });
act('contacts-f', (el) => { etat.f = el.dataset.f; refresh(); });
act('contact-nouveau', () => formContact());

// ---------- fiche ----------
const KIND_IC = { lead: 'spark', appel: 'phone', message: 'wa', note: 'edit', tache: 'check', mandat: 'key', vendu: 'star', compromis: 'doc', proposition: 'target', avis: 'star' };

function blocLeads(leads) {
  if (!leads.length) return '';
  return html`<section class="card sec">${titreSec('Ce qu’il a demandé sur le site')}
    ${leads.slice(0, 4).map((l) => html`<div class="dem"><div class="dem__h"><span class="lead__kind lead__kind--${l.kind}">${LEAD_LABEL[l.kind]}</span><small>${ilya(l.created_at)}${l.page ? ' · ' + l.page : ''}</small></div>
      ${resumeLead(l) ? html`<p>${resumeLead(l)}</p>` : ''}${l.message ? html`<blockquote class="lead__msg">${l.message}</blockquote>` : ''}</div>`)}
  </section>`;
}

function blocMandatRecherche(a) {
  if (a.mandat_recherche === 'signe') return html`<div class="mr mr--ok">${ic('lock')}<div><b>Mandat de recherche signé</b><span>${a.mandat_recherche_date ? 'le ' + dateCourte(a.mandat_recherche_date) : ''}${a.mandat_recherche_fin ? ' · jusqu’au ' + dateCourte(a.mandat_recherche_fin) : ''}. Vous pouvez lui proposer les biens des confrères.</span></div></div>`;
  if (a.mandat_recherche === 'propose') return html`<div class="mr mr--wait">${ic('clock')}<div><b>Mandat de recherche proposé</b><span>En attente de signature.</span></div><button class="btn btn--dark btn--sm" type="button" data-act="mr-signe" data-id="${a.id}">Marquer signé</button></div>`;
  return html`<div class="mr">${ic('lock')}<div><b>Pas de mandat de recherche</b><span>Sans lui, impossible de proposer les biens des autres agences.</span></div><button class="btn btn--ghost btn--sm" type="button" data-act="mr-proposer" data-id="${a.id}">Le proposer</button></div>`;
}

function blocAcq(a, c) {
  const q = qualite(a);
  const compat = biensPour(a);
  const props = DB.propositions.filter((p) => p.acquereur_id === a.id);
  const statutTxt = { actif: 'Actif', en_pause: 'En pause', a_trouve: 'A trouvé', perdu: 'Abandonné' }[a.statut];
  return html`<section class="card sec" id="projet">
    ${titreSec('Projet d’achat', html`<div class="row">${chip(statutTxt, a.statut === 'actif' ? 'green' : 'grey')}<button class="btn btn--ghost btn--sm" type="button" data-act="acq-edit" data-id="${a.id}">${ic('edit')}<span>Modifier</span></button></div>`)}
    <p class="projet">${resumeProjet(a)}</p>
    <div class="qual"><div class="qual__h"><span>Projet renseigné à <b>${q.score} %</b></span>${barre(q.score, q.score >= 70 ? 'green' : q.score >= 45 ? 'gold' : 'red')}</div>
      ${q.questions.length ? html`<details class="qual__q" ${q.score < 70 ? raw('open') : ''}><summary>À lui demander au prochain appel (${q.questions.length})</summary><ul>${q.questions.map((x) => html`<li>${x}</li>`)}</ul></details>` : ''}</div>
    <dl class="facts">
      <div><dt>Financement</dt><dd>${label(FINANCEMENT, a.financement)}${a.apport ? ' · apport ' + eur(a.apport) : ''}</dd></div>
      <div><dt>Délai</dt><dd>${a.delai || '—'}</dd></div>
      <div><dt>Critères</dt><dd>${(a.criteres || []).join(', ') || '—'}</dd></div>
      ${a.terrain_min ? html`<div><dt>Terrain</dt><dd>${m2(a.terrain_min)} min</dd></div>` : ''}
    </dl>
    ${a.notes ? html`<p class="note">${a.notes}</p>` : ''}
    ${blocMandatRecherche(a)}
    <div class="sub">${titreSec(compat.length ? plur(compat.length, 'bien compatible', 'biens compatibles') : 'Biens compatibles', html`<button class="btn btn--ghost btn--sm" type="button" data-act="point-acq" data-contact="${c.id}" data-acq="${a.id}">${ic('wa')}<span>Faire le point</span></button>`)}
      ${compat.length ? html`<ul class="matchs">${compat.slice(0, 8).map((x) => ligneMatch(x, a))}</ul>` : html`<p class="muted">Aucun bien ne correspond pour l’instant. Il sera signalé dès qu’un bien compatible arrive.</p>`}
    </div>
    ${props.length ? html`<div class="sub">${titreSec('Propositions et visites')}${props.map(lignePropAcq)}</div>` : ''}
  </section>`;
}

function ligneMatch({ b, m, p }, a) {
  const verrou = besoinMandatRecherche(b, a);
  return html`<li class="match">
    <a class="match__img" href="#/bien/${b.id}">${b.photos && b.photos[0] ? html`<img src="${b.photos[0]}" alt="" loading="lazy">` : ic('house')}</a>
    <div class="match__main"><a href="#/bien/${b.id}"><b>${titreBien(b)}</b></a><span>${[b.commune, b.prix && eur(b.prix), specs(b)].filter(Boolean).join(' · ')}</span>
      <div class="match__why">${m.raisons.slice(0, 3).map((r) => html`<span class="ok">${r}</span>`)}${m.alertes.slice(0, 2).map((r) => html`<span class="ko">${r}</span>`)}</div>
      ${b.origine !== 'mandat' ? html`<small class="muted">${b.origine === 'groupe' ? 'Groupe · ' : 'Confrère · '}${b.agence || ''}</small>` : ''}</div>
    <div class="match__side"><span class="score score--${m.score >= 78 ? 'hi' : m.score >= 60 ? 'mid' : 'lo'}">${m.score}%</span>
      ${p ? chip(label(STATUT_PROP, p.statut), 'line') : verrou ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="proposer" data-bien="${b.id}" data-acq="${a.id}" title="Mandat de recherche requis">${ic('lock')}<span>Mandat d’abord</span></button>`
        : html`<button class="btn btn--dark btn--sm" type="button" data-act="proposer" data-bien="${b.id}" data-acq="${a.id}">Proposer</button>`}</div>
  </li>`;
}

function lignePropAcq(p) {
  const b = byId('biens', p.bien_id);
  if (!b) return '';
  return html`<div class="prop"><a href="#/bien/${b.id}"><b>${titreBien(b)}</b></a><span class="muted">${[b.commune, b.prix && eur(b.prix)].filter(Boolean).join(' · ')}${p.proposee_le ? ' · proposé ' + ilya(p.proposee_le) : ''}</span>
    <select data-chg="prop-statut" data-id="${p.id}" aria-label="Où en est cette proposition">${sel(STATUT_PROP, p.statut)}</select></div>`;
}

function blocVente(c, estims, biensV) {
  if (!estims.length && !biensV.length) return '';
  return html`<section class="card sec" id="vente">${titreSec('Vente')}
    ${estims.map((e) => html`<div class="est">
      <div class="est__main"><b>Estimation · ${[e.type, e.commune].filter(Boolean).join(' à ')}</b>
        <span>${[e.surface && m2(e.surface), e.pieces && e.pieces + ' p.', e.terrain && m2(e.terrain) + ' terrain', e.etat].filter(Boolean).join(' · ')}</span>
        <span>${e.prix_bas || e.prix_haut ? 'Fourchette ' + [e.prix_bas && eur(e.prix_bas), e.prix_haut && eur(e.prix_haut)].filter(Boolean).join(' – ') : ''}${e.prix_conseille ? ' · conseillé ' + eur(e.prix_conseille) : ''}</span>
        ${e.date_rdv ? html`<span>${ic('cal', 'ic ic--s')}RDV ${jourRel(e.date_rdv)} à ${new Date(e.date_rdv).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>` : ''}</div>
      <div class="est__side">${chip(label(STATUT_ESTIM, e.statut), e.statut === 'mandat' ? 'green' : e.statut === 'perdue' ? 'mute' : 'gold')}
        <button class="btn btn--ghost btn--sm" type="button" data-act="estim-edit" data-id="${e.id}">Ouvrir</button>
        ${['planifiee', 'faite'].includes(e.statut) ? html`<button class="btn btn--dark btn--sm" type="button" data-act="estim-mandat" data-id="${e.id}">Mandat signé</button>` : ''}</div>
    </div>`)}
    ${biensV.map((b) => html`<a class="bienmini" href="#/bien/${b.id}">${b.photos && b.photos[0] ? html`<img src="${b.photos[0]}" alt="" loading="lazy">` : html`<span class="bienmini__ph">${ic('house')}</span>`}
      <div><b>${titreBien(b)}</b><span>${[b.prix && eur(b.prix), label([['mandat', 'En vente'], ['sous_offre', 'Sous offre'], ['compromis', 'Compromis'], ['vendu', 'Vendu'], ['retire', 'Retiré']], b.statut)].filter(Boolean).join(' · ')}</span></div></a>`)}
  </section>`;
}

function blocHistorique(c, inter) {
  return html`<section class="card sec" id="historique">${titreSec('Historique')}
    <form class="note-form" data-submit="note-ajout" data-contact="${c.id}"><textarea name="note" rows="2" placeholder="Ajouter une note : ce qu’il a dit, ce qui compte pour lui…" aria-label="Nouvelle note"></textarea><button class="btn btn--dark btn--sm" type="submit">Noter</button></form>
    ${inter.length ? html`<ol class="tl">${inter.slice(0, 60).map((i) => html`<li class="tl__i tl__i--${i.kind}"><span class="tl__ic">${ic(KIND_IC[i.kind] || 'edit')}</span>
      <div><p>${i.resume}</p>${i.meta && i.meta.texte ? html`<details><summary>Voir le message</summary><p class="tl__txt">${i.meta.texte}</p></details>` : ''}<small>${ilya(i.created_at)}</small></div></li>`)}</ol>`
      : html`<p class="muted">Pas encore d’historique.</p>`}
  </section>`;
}

export function fiche(id) {
  const c = byId('contacts', id);
  if (!c) return vide('Contact introuvable', 'Il a peut-être été supprimé.', html`<a class="btn btn--ghost" href="#/contacts">Retour aux contacts</a>`);
  const acqs = DB.acquereurs.filter((a) => a.contact_id === id);
  const estims = DB.estimations.filter((e) => e.contact_id === id);
  const biensV = DB.biens.filter((b) => b.vendeur_id === id);
  const ouvertes = DB.taches.filter((t) => t.contact_id === id && !t.fait).sort((a, b) => new Date(a.echeance) - new Date(b.echeance));
  const faites = DB.taches.filter((t) => t.contact_id === id && t.fait).sort((a, b) => String(b.fait_le).localeCompare(String(a.fait_le))).slice(0, 4);
  const inter = DB.interactions.filter((i) => i.contact_id === id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const leads = DB.leads.filter((l) => l.contact_id === id);
  const avis = DB.avis.filter((a) => a.contact_id === id);
  const cleMsg = acqs.length ? 'point_acquereur' : estims.length ? 'suivi_estimation' : 'rappel_absent';

  return html`
  <a class="back" href="#/contacts">${ic('back', 'ic ic--s')}Contacts</a>
  <header class="fiche__h">
    ${avatar(c, 'av--xl')}
    <div class="fiche__id"><h1 class="h1">${nom(c)}</h1>
      <div class="fiche__sub">${chipsRoles(c.roles)}${c.tel ? html`<a href="${hrefTel(c.tel)}" data-log="appel" data-contact="${c.id}">${telAff(c.tel)}</a>` : ''}${c.email ? html`<a href="${hrefMail(c.email, '', '')}">${c.email}</a>` : ''}${c.commune ? html`<span>${c.commune}</span>` : ''}</div>
      <small class="muted">Arrivé ${ilya(c.created_at)}${c.source ? ' · ' + c.source : ''}${c.dernier_contact ? ' · dernier échange ' + ilya(c.dernier_contact) : ''}</small></div>
    <div class="fiche__acts">
      <label class="statut-sel"><span class="sr">Statut</span><select data-chg="contact-statut" data-id="${c.id}">${sel(STATUT_CONTACT, c.statut)}</select></label>
      ${c.tel ? html`<a class="btn btn--dark" href="${hrefTel(c.tel)}" data-log="appel" data-contact="${c.id}">${ic('phone')}<span>Appeler</span></a>` : ''}
      ${c.tel || c.email ? html`<button class="btn btn--ghost" type="button" data-act="msg" data-contact="${c.id}" data-cle="${cleMsg}" data-acq="${acqs[0] ? acqs[0].id : ''}">${ic('wa')}<span>Message</span></button>` : ''}
      <button class="btn btn--ghost" type="button" data-act="relance-contact" data-contact="${c.id}">${ic('bell')}<span>Relance</span></button>
    </div>
  </header>

  <div class="grid grid--fiche">
    <div class="col">
      ${blocLeads(leads)}
      ${acqs.map((a) => blocAcq(a, c))}
      ${blocVente(c, estims, biensV)}
      <div class="addroles">
        ${acqs.length ? '' : html`<button class="btn btn--ghost btn--sm" type="button" data-act="acq-creer" data-contact="${c.id}">${ic('plus')}<span>Projet d’achat</span></button>`}
        <button class="btn btn--ghost btn--sm" type="button" data-act="estim-creer" data-contact="${c.id}">${ic('plus')}<span>Estimation</span></button>
        <button class="btn btn--ghost btn--sm" type="button" data-act="avis-creer" data-contact="${c.id}">${ic('star')}<span>Demander un avis</span></button>
      </div>
      ${blocHistorique(c, inter)}
    </div>
    <aside class="col col--side">
      <section class="card sec">${titreSec('Relances et rendez-vous', html`<button class="icobtn" type="button" data-act="relance-contact" data-contact="${c.id}" aria-label="Nouvelle relance" title="Nouvelle relance">${ic('plus')}</button>`)}
        ${ouvertes.length ? ouvertes.map((t) => ligneTache(t, { sansContact: true })) : html`<p class="muted">Aucune relance prévue. Un contact sans relance est un contact qui s’oublie.</p>`}
        ${faites.length ? html`<details class="faites"><summary>Faites récemment</summary>${faites.map((t) => ligneTache(t, { sansContact: true }))}</details>` : ''}
      </section>
      <section class="card sec">${titreSec('Coordonnées', html`<button class="btn btn--ghost btn--sm" type="button" data-act="contact-edit" data-id="${c.id}">${ic('edit')}<span>Modifier</span></button>`)}
        <dl class="facts facts--col">
          <div><dt>Téléphone</dt><dd>${c.tel ? telAff(c.tel) : '—'}</dd></div>
          <div><dt>E-mail</dt><dd>${c.email || '—'}</dd></div>
          <div><dt>Adresse</dt><dd>${[c.adresse, c.commune].filter(Boolean).join(', ') || '—'}</dd></div>
          ${c.notes ? html`<div><dt>Notes</dt><dd class="pre">${c.notes}</dd></div>` : ''}
        </dl>
      </section>
      ${avis.length ? html`<section class="card sec">${titreSec('Avis Google')}${avis.map((x) => html`<p>${chip({ a_demander: 'À demander', demande: 'Demandé', relance: 'Relancé', recu: 'Avis reçu', refus: 'Ne pas demander' }[x.statut], x.statut === 'recu' ? 'green' : 'gold')} <a href="#/avis">Gérer</a></p>`)}</section>` : ''}
    </aside>
  </div>`;
}

act('contact-edit', (el) => formContact(byId('contacts', el.dataset.id)));
act('contact-statut', async (el) => { await update('contacts', el.dataset.id, { statut: el.value }); refresh(); });
act('acq-edit', (el) => formAcquereur(byId('acquereurs', el.dataset.id)));
act('acq-creer', (el) => formAcquereur(null, el.dataset.contact));
act('estim-creer', (el) => formEstimation(null, el.dataset.contact));
act('estim-edit', (el) => formEstimation(byId('estimations', el.dataset.id)));
act('estim-mandat', (el) => signerMandat(byId('estimations', el.dataset.id)));
act('proposer', (el) => proposer(el.dataset.bien, el.dataset.acq));
act('prop-statut', (el) => suiviProposition(byId('propositions', el.dataset.id), el.value));
act('mr-proposer', (el) => {
  const a = byId('acquereurs', el.dataset.id);
  composer(a.contact_id, 'mandat_recherche', { acqId: a.id, apres: async () => { await update('acquereurs', a.id, { mandat_recherche: 'propose' }); } });
});
act('mr-signe', async (el) => {
  const d = new Date();
  const fin = new Date(d); fin.setDate(fin.getDate() + 90);
  const iso = (x) => x.toISOString().slice(0, 10);
  const a = byId('acquereurs', el.dataset.id);
  await update('acquereurs', a.id, { mandat_recherche: 'signe', mandat_recherche_date: iso(d), mandat_recherche_fin: iso(fin) });
  await noter(a.contact_id, 'mandat', 'Mandat de recherche signé');
  refresh();
});
act('point-acq', (el) => {
  const a = byId('acquereurs', el.dataset.acq);
  composer(el.dataset.contact, 'point_acquereur', { acqId: a.id, vars: { projet: resumeProjet(a).toLowerCase() } });
});
act('note-ajout', async (f) => {
  const t = f.note.value.trim();
  if (!t) return;
  await noter(f.dataset.contact, 'note', t);
  refresh();
});
act('avis-creer', async (el) => {
  const ex = DB.avis.find((a) => a.contact_id === el.dataset.contact && a.statut !== 'refus');
  if (!ex) await insert('avis', { contact_id: el.dataset.contact, statut: 'a_demander' });
  location.hash = '#/avis';
});
export { joursDepuis };
