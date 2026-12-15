// Biens et mandats : vos mandats, ceux du groupe et des confrères, les ventes ; fiche avec acquéreurs compatibles, visites, documents et vendeur
import { html, raw, ic, nom, telAff, hrefTel, ilya, eur, m2, plur, norm, mount, $, sel, dateCourte, today0, joursDepuis } from '../core.js';
import { DB, byId, upsertDocs } from '../store.js';
import {
  STATUT_BIEN, STATUT_PROP, DOCS, label, acquereursPour, besoinMandatRecherche, titreBien, specs, docsDuBien, activiteBien, resumeProjet,
} from '../logic.js';
import { act, refresh, chip, vide, titreSec, ligneTache, composer, planifier } from '../ui.js';
import { formBien, changerStatutBien, proposer, suiviProposition, demanderDocuments, ajouterDocument, DOC_STATUTS } from '../forms.js';

const etat = { q: '', f: 'vente' };
const FILTRES = [['vente', 'Mes mandats'], ['confreres', 'Groupe et confrères'], ['vendus', 'Vendus'], ['tous', 'Tous']];
const TON_BIEN = { mandat: 'green', sous_offre: 'gold', compromis: 'blue', vendu: 'mute', retire: 'mute', disponible: 'line', estimation: 'grey' };

function filtrer() {
  const q = norm(etat.q);
  return DB.biens.filter((b) => {
    if (etat.f === 'vente' && !(b.origine === 'mandat' && ['mandat', 'sous_offre', 'compromis', 'estimation'].includes(b.statut))) return false;
    if (etat.f === 'confreres' && !(b.origine !== 'mandat' && b.statut !== 'vendu' && b.statut !== 'retire')) return false;
    if (etat.f === 'vendus' && b.statut !== 'vendu') return false;
    if (!q) return true;
    return norm([b.titre, b.commune, b.ref, b.type, b.agence].join(' ')).includes(q);
  }).sort((a, b) => (etat.f === 'vendus' ? String(b.date_compromis || '').localeCompare(String(a.date_compromis || '')) : (b.prix || 0) - (a.prix || 0)));
}

function carte(b) {
  const docs = docsDuBien(b.id);
  const recus = docs.filter((d) => d.statut === 'recu' || d.statut === 'non_concerne').length;
  const n = ['mandat', 'disponible', 'sous_offre'].includes(b.statut) ? acquereursPour(b).length : 0;
  return html`<a class="bien" href="#/bien/${b.id}">
    <div class="bien__img">${b.photos && b.photos[0] ? html`<img src="${b.photos[0]}" alt="" loading="lazy">` : html`<span class="bien__ph">${ic('house')}</span>`}
      <span class="bien__st">${chip(label(STATUT_BIEN, b.statut), TON_BIEN[b.statut])}</span></div>
    <div class="bien__body"><b>${titreBien(b)}</b><span class="muted">${[b.commune, b.ref && 'réf. ' + b.ref].filter(Boolean).join(' · ')}</span>
      <div class="bien__prix">${b.statut === 'vendu' ? (b.prix_vente ? 'Vendu ' + eur(b.prix_vente) : 'Vendu') : b.prix ? eur(b.prix) : 'Prix à fixer'}</div>
      <span class="bien__specs">${specs(b)}</span>
      <div class="bien__foot">
        ${b.origine === 'mandat' && docs.length && b.statut !== 'vendu' ? html`<span class="${recus < docs.length ? 'warn' : 'ok'}">${ic('doc', 'ic ic--s')}${recus}/${docs.length} docs</span>` : ''}
        ${b.origine !== 'mandat' ? html`<span>${b.origine === 'groupe' ? 'Groupe' : 'Confrère'} · ${b.agence || ''}</span>` : ''}
        ${n ? html`<span class="gold">${ic('users', 'ic ic--s')}${plur(n, 'acquéreur')}</span>` : ''}
        ${b.statut === 'vendu' && b.jours_vente ? html`<span>${b.jours_vente} jours</span>` : ''}
      </div></div>
  </a>`;
}

function grille() {
  const l = filtrer();
  if (!l.length) return vide('Aucun bien ici', etat.q ? 'Essayez une autre recherche.' : 'Ajoutez vos mandats : la checklist de documents et les acquéreurs compatibles se préparent tout seuls.');
  return html`<div class="biens">${l.map(carte)}</div>`;
}

export function liste() {
  const enVente = DB.biens.filter((b) => b.origine === 'mandat' && ['mandat', 'sous_offre'].includes(b.statut));
  const total = enVente.reduce((s, b) => s + (b.prix || 0), 0);
  return html`<header class="page__h"><div><p class="eyebrow">${plur(enVente.length, 'mandat en vente', 'mandats en vente')}${total ? ' · ' + eur(total) + ' de biens' : ''}</p><h1 class="h1">Biens et mandats</h1></div>
    <div class="page__acts"><button class="btn btn--dark" type="button" data-act="bien-nouveau">${ic('plus')}<span>Ajouter un bien</span></button></div></header>
    <div class="toolbar"><label class="search">${ic('search')}<input type="search" placeholder="Titre, commune, référence…" value="${etat.q}" data-inp="biens-q" aria-label="Rechercher un bien"></label>
      <div class="seg" role="group" aria-label="Filtrer">${FILTRES.map(([k, l]) => html`<button type="button" class="${etat.f === k ? 'is-on' : ''}" data-act="biens-f" data-f="${k}">${l}</button>`)}</div></div>
    <div id="liste">${grille()}</div>`;
}
act('biens-q', (el) => { etat.q = el.value; mount($('#liste'), grille()); });
act('biens-f', (el) => { etat.f = el.dataset.f; refresh(); });
act('bien-nouveau', () => formBien());

// ---------- fiche ----------
function blocAcquereurs(b) {
  const l = acquereursPour(b);
  const vendable = ['mandat', 'disponible', 'sous_offre'].includes(b.statut);
  return html`<section class="card sec" id="acquereurs">${titreSec(l.length ? plur(l.length, 'acquéreur compatible', 'acquéreurs compatibles') : 'Acquéreurs compatibles')}
    ${!vendable ? html`<p class="muted">Le bien n’est plus proposé à la vente.</p>`
      : l.length ? html`<ul class="matchs">${l.map(({ a, c, m, p }) => {
        const verrou = besoinMandatRecherche(b, a);
        return html`<li class="match">
          <a class="match__img match__img--av" href="#/contact/${c.id}/projet">${nom(c).slice(0, 1)}</a>
          <div class="match__main"><a href="#/contact/${c.id}/projet"><b>${nom(c)}</b></a><span>${resumeProjet(a)}</span>
            <div class="match__why">${m.raisons.slice(0, 3).map((r) => html`<span class="ok">${r}</span>`)}${m.alertes.slice(0, 2).map((r) => html`<span class="ko">${r}</span>`)}</div></div>
          <div class="match__side"><span class="score score--${m.score >= 78 ? 'hi' : m.score >= 60 ? 'mid' : 'lo'}">${m.score}%</span>
            ${p ? chip(label(STATUT_PROP, p.statut), 'line') : verrou ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="proposer" data-bien="${b.id}" data-acq="${a.id}">${ic('lock')}<span>Mandat d’abord</span></button>`
              : html`<button class="btn btn--dark btn--sm" type="button" data-act="proposer" data-bien="${b.id}" data-acq="${a.id}">Proposer</button>`}</div>
        </li>`;
      })}</ul>` : html`<p class="muted">Aucun acquéreur de votre fichier ne correspond encore. Les prochaines recherches confiées sur le site seront comparées à ce bien.</p>`}
    ${b.origine === 'autre_agence' ? html`<p class="info">${ic('lock', 'ic ic--s')}Bien d’une autre agence : proposez-le seulement aux acquéreurs qui ont signé un mandat de recherche.</p>` : ''}
  </section>`;
}

function blocSuivi(b) {
  const props = DB.propositions.filter((p) => p.bien_id === b.id);
  if (!props.length) return '';
  const act_ = activiteBien(b.id);
  return html`<section class="card sec" id="suivi">${titreSec('Propositions et visites', html`<span class="muted">${act_.visites} visite${act_.visites > 1 ? 's' : ''} · ${act_.offres} offre${act_.offres > 1 ? 's' : ''}</span>`)}
    ${props.map((p) => {
      const a = byId('acquereurs', p.acquereur_id);
      const c = a && byId('contacts', a.contact_id);
      if (!c) return '';
      return html`<div class="prop"><a href="#/contact/${c.id}"><b>${nom(c)}</b></a><span class="muted">${telAff(c.tel)}${p.proposee_le ? ' · proposé ' + ilya(p.proposee_le) : ''}${p.retour ? ' · ' + p.retour : ''}</span>
        <select data-chg="prop-statut" data-id="${p.id}" aria-label="Où en est cette proposition">${sel(STATUT_PROP, p.statut)}</select></div>`;
    })}
  </section>`;
}

function blocDocuments(b) {
  if (b.origine !== 'mandat') return '';
  const docs = docsDuBien(b.id).sort((x, y) => ['a_demander', 'demande', 'recu', 'non_concerne'].indexOf(x.statut) - ['a_demander', 'demande', 'recu', 'non_concerne'].indexOf(y.statut));
  const manquants = docs.filter((d) => d.statut === 'a_demander' || d.statut === 'demande').length;
  return html`<section class="card sec" id="documents">${titreSec('Documents du vendeur', html`<div class="row">
      ${manquants ? html`<button class="btn btn--dark btn--sm" type="button" data-act="docs-demander" data-id="${b.id}">${ic('wa')}<span>Demander les ${manquants} manquants</span></button>` : chip('Dossier complet', 'green')}
      <button class="icobtn" type="button" data-act="doc-ajouter" data-id="${b.id}" title="Ajouter un document" aria-label="Ajouter un document">${ic('plus')}</button></div>`)}
    ${docs.length ? html`<ul class="docs">${docs.map((d) => html`<li class="doc doc--${d.statut}"><span>${DOCS[d.kind] || d.kind}${d.demande_le && d.statut === 'demande' ? html`<small>demandé ${ilya(d.demande_le)}</small>` : ''}</span>
      <select data-chg="doc-statut" data-bien="${b.id}" data-kind="${d.kind}" aria-label="Statut : ${DOCS[d.kind] || d.kind}">${sel(DOC_STATUTS, d.statut)}</select></li>`)}</ul>`
      : html`<p class="muted">La liste se crée quand le bien passe en mandat.</p>`}
  </section>`;
}

function blocVendeur(b) {
  const v = b.vendeur_id ? byId('contacts', b.vendeur_id) : null;
  const a = activiteBien(b.id);
  const dernierPoint = DB.interactions.filter((i) => i.bien_id === b.id && i.meta && i.meta.cle === 'point_vendeur').sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0];
  return html`<section class="card sec" id="vendeur">${titreSec('Vendeur')}
    ${v ? html`<a class="who" href="#/contact/${v.id}"><b>${nom(v)}</b><span>${telAff(v.tel)}</span></a>
      ${b.origine === 'mandat' && ['mandat', 'sous_offre', 'compromis'].includes(b.statut) ? html`<p class="muted">Activité : ${a.phrase}.${dernierPoint ? ' Dernier point envoyé ' + ilya(dernierPoint.created_at) + '.' : ''}</p>
      <div class="acts">${v.tel ? html`<a class="btn btn--ghost btn--sm" href="${hrefTel(v.tel)}" data-log="appel" data-contact="${v.id}">${ic('phone')}<span>Appeler</span></a>` : ''}
        <button class="btn btn--dark btn--sm" type="button" data-act="point-vendeur" data-id="${b.id}">${ic('wa')}<span>Faire le point</span></button></div>` : ''}`
      : html`<p class="muted">${b.origine === 'mandat' ? 'Associez le vendeur pour lui demander les documents, lui envoyer les points de suivi et l’avis Google après la vente.' : b.agence || 'Bien d’une autre agence.'}</p>
        ${b.origine === 'mandat' ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="bien-edit" data-id="${b.id}">Associer le vendeur</button>` : ''}`}
  </section>`;
}

function blocMandat(b) {
  if (b.origine !== 'mandat') return '';
  const fin = b.mandat_fin ? Math.round((new Date(b.mandat_fin) - today0()) / 864e5) : null;
  const enVente = b.mandat_date && ['mandat', 'sous_offre'].includes(b.statut) ? joursDepuis(b.mandat_date) : null;
  return html`<section class="card sec">${titreSec('Mandat')}
    <dl class="facts facts--col">
      <div><dt>Numéro</dt><dd>${b.mandat_numero || '—'}${b.mandat_type ? ' · ' + b.mandat_type : ''}</dd></div>
      <div><dt>Signé le</dt><dd>${b.mandat_date ? dateCourte(b.mandat_date) : '—'}${enVente != null ? ' · en vente depuis ' + plur(enVente, 'jour') : ''}</dd></div>
      <div><dt>Fin</dt><dd class="${fin != null && fin <= 30 ? 'warn' : ''}">${b.mandat_fin ? dateCourte(b.mandat_fin) + (fin != null ? (fin < 0 ? ' · expiré' : ' · dans ' + plur(fin, 'jour')) : '') : '—'}</dd></div>
      ${b.prix_estime_bas || b.prix_estime_haut ? html`<div><dt>Estimation</dt><dd>${[b.prix_estime_bas && eur(b.prix_estime_bas), b.prix_estime_haut && eur(b.prix_estime_haut)].filter(Boolean).join(' – ')}</dd></div>` : ''}
      ${b.date_compromis ? html`<div><dt>Compromis</dt><dd>${dateCourte(b.date_compromis)}${b.date_acte ? ' · acte ' + dateCourte(b.date_acte) : ''}</dd></div>` : ''}
      ${b.prix_vente ? html`<div><dt>Prix de vente</dt><dd>${eur(b.prix_vente)}${b.jours_vente ? ' · ' + b.jours_vente + ' jours' : ''}</dd></div>` : ''}
    </dl>
    ${!b.mandat_numero || !b.mandat_date ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="bien-edit" data-id="${b.id}">Compléter le mandat</button>` : ''}
  </section>`;
}

export function fiche(id) {
  const b = byId('biens', id);
  if (!b) return vide('Bien introuvable', 'Il a peut-être été supprimé.', html`<a class="btn btn--ghost" href="#/biens">Retour aux biens</a>`);
  const taches = DB.taches.filter((t) => t.bien_id === id && !t.fait).sort((x, y) => new Date(x.echeance) - new Date(y.echeance));
  const photos = (b.photos || []).slice(0, 5);
  return html`
  <a class="back" href="#/biens">${ic('back', 'ic ic--s')}Biens</a>
  <header class="bf__h">
    ${photos.length ? html`<div class="bf__photos bf__photos--${Math.min(photos.length, 3)}">${photos.slice(0, 3).map((p, i) => html`<img src="${p}" alt="${i ? '' : titreBien(b)}" loading="${i ? 'lazy' : 'eager'}">`)}</div>` : ''}
    <div class="bf__id">
      <p class="eyebrow">${[b.type, b.ref && 'réf. ' + b.ref, b.origine === 'mandat' ? 'Mon mandat' : (b.origine === 'groupe' ? 'Groupe · ' : 'Confrère · ') + (b.agence || '')].filter(Boolean).join(' · ')}</p>
      <h1 class="h1">${titreBien(b)}</h1>
      <p class="bf__loc">${[b.adresse, b.commune].filter(Boolean).join(', ')}</p>
      <div class="bf__prix">${b.statut === 'vendu' && b.prix_vente ? 'Vendu ' + eur(b.prix_vente) : b.prix ? eur(b.prix) : 'Prix à fixer'}</div>
      <p class="bf__specs">${specs(b)}${b.dpe ? ' · DPE ' + b.dpe : ''}</p>
      <div class="bf__acts">
        <label class="statut-sel"><span class="sr">Statut</span><select data-chg="bien-statut" data-id="${b.id}">${sel(STATUT_BIEN, b.statut)}</select></label>
        ${b.url ? html`<a class="btn btn--ghost" href="${b.url}" target="_blank" rel="noopener">${ic('ext')}<span>Annonce</span></a>` : ''}
        <button class="btn btn--ghost" type="button" data-act="bien-edit" data-id="${b.id}">${ic('edit')}<span>Modifier</span></button>
      </div>
    </div>
  </header>
  <div class="grid grid--fiche">
    <div class="col">
      ${blocAcquereurs(b)}
      ${blocSuivi(b)}
      ${blocDocuments(b)}
      ${b.description ? html`<section class="card sec">${titreSec('Description')}<details class="desc"><summary>Lire la description</summary><p class="pre">${b.description}</p></details>${(b.atouts || []).length ? html`<p class="muted">${b.atouts.join(' · ')}</p>` : ''}</section>` : ''}
    </div>
    <aside class="col col--side">
      ${blocVendeur(b)}
      ${blocMandat(b)}
      <section class="card sec">${titreSec('Relances', html`<button class="icobtn" type="button" data-act="relance-bien" data-id="${b.id}" aria-label="Nouvelle relance" title="Nouvelle relance">${ic('plus')}</button>`)}
        ${taches.length ? taches.map((t) => ligneTache(t)) : html`<p class="muted">Aucune relance liée à ce bien.</p>`}</section>
    </aside>
  </div>`;
}

act('bien-edit', (el) => formBien(byId('biens', el.dataset.id)));
act('bien-statut', (el) => changerStatutBien(byId('biens', el.dataset.id), el.value));
act('docs-demander', (el) => demanderDocuments(byId('biens', el.dataset.id)));
act('doc-ajouter', (el) => ajouterDocument(byId('biens', el.dataset.id)));
act('doc-statut', async (el) => {
  const now = new Date().toISOString();
  const row = { bien_id: el.dataset.bien, kind: el.dataset.kind, statut: el.value };
  if (el.value === 'recu') row.recu_le = now;
  if (el.value === 'demande') row.demande_le = now;
  await upsertDocs([row]);
  refresh();
});
act('point-vendeur', (el) => {
  const b = byId('biens', el.dataset.id);
  composer(b.vendeur_id, 'point_vendeur', { bienId: b.id });
});
act('relance-bien', (el) => planifier({ bienId: el.dataset.id, contactId: (byId('biens', el.dataset.id) || {}).vendeur_id || null }));
export { raw, m2, suiviProposition, proposer };
