// Estimations : du premier appel au mandat signé, avec des repères de prix tirés de vos ventes
import { html, ic, nom, telAff, ilya, jourRel, hhmm, eur, m2, plur, openModal, closeModal, toast, isoDate, addDays, today0 } from '../core.js';
import { DB, byId, update, noter, rafraichir } from '../store.js';
import { act, refresh, chip, vide, blocReperes } from '../ui.js';
import { formEstimation, signerMandat, rdvEstimation, champs, lire } from '../forms.js';
import { dateHeure } from '../ui.js';

const COLS = [['a_planifier', 'À planifier'], ['planifiee', 'Rendez-vous fixé'], ['faite', 'Faite · en réflexion'], ['mandat', 'Mandat signé'], ['perdue', 'Perdue']];

function carte(e) {
  const c = byId('contacts', e.contact_id);
  return html`<article class="ec">
    <button class="ec__main" type="button" data-act="estim-edit" data-id="${e.id}">
      <b>${c ? nom(c) : 'Propriétaire'}</b>
      <span>${[e.type, e.commune].filter(Boolean).join(' · ') || 'Bien à décrire'}</span>
      <span class="muted">${[e.surface && m2(e.surface), e.pieces && e.pieces + ' p.', e.terrain && m2(e.terrain) + ' terrain'].filter(Boolean).join(' · ')}</span>
      ${e.prix_conseille || e.prix_haut ? html`<span class="ec__prix">${e.prix_conseille ? eur(e.prix_conseille) : [e.prix_bas && eur(e.prix_bas), e.prix_haut && eur(e.prix_haut)].filter(Boolean).join(' – ')}</span>` : ''}
      ${e.date_rdv && ['a_planifier', 'planifiee'].includes(e.statut) ? html`<span class="ec__rdv">${ic('cal', 'ic ic--s')}${jourRel(e.date_rdv)} · ${hhmm(e.date_rdv)}</span>` : ''}
      <span class="ec__tags">${e.motivation ? chip(e.motivation, 'line') : ''}${e.delai ? chip(e.delai, 'line') : ''}</span>
      <small class="muted">${e.source === 'site' ? 'Demande du site · ' : ''}${ilya(e.created_at)}</small>
    </button>
    <div class="ec__acts">
      ${c && c.tel ? html`<a class="icobtn" href="tel:${c.tel_norm || c.tel}" data-log="appel" data-contact="${c.id}" aria-label="Appeler" title="Appeler ${telAff(c.tel)}">${ic('phone')}</a>` : ''}
      ${e.statut === 'a_planifier' ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="estim-rdv" data-id="${e.id}">Fixer le RDV</button>` : ''}
      ${e.statut === 'planifiee' ? html`<button class="btn btn--dark btn--sm" type="button" data-act="estim-faite" data-id="${e.id}">Estimation faite</button>` : ''}
      ${e.statut === 'faite' ? html`<button class="btn btn--dark btn--sm" type="button" data-act="estim-mandat" data-id="${e.id}">Mandat signé</button><button class="btn btn--link btn--sm" type="button" data-act="estim-perdue" data-id="${e.id}">Perdue</button>` : ''}
      ${e.statut === 'mandat' && e.bien_id ? html`<a class="btn btn--ghost btn--sm" href="#/bien/${e.bien_id}">Voir le bien</a>` : ''}
    </div>
  </article>`;
}

export function render() {
  const enCours = DB.estimations.filter((e) => ['a_planifier', 'planifiee', 'faite'].includes(e.statut));
  const gagnees = DB.estimations.filter((e) => e.statut === 'mandat').length;
  const perdues = DB.estimations.filter((e) => e.statut === 'perdue').length;
  const taux = gagnees + perdues ? Math.round((100 * gagnees) / (gagnees + perdues)) : null;
  return html`<header class="page__h"><div><p class="eyebrow">${plur(enCours.length, 'estimation en cours', 'estimations en cours')}${taux != null ? ' · ' + taux + ' % transformées en mandat' : ''}</p><h1 class="h1">Estimations</h1></div>
    <div class="page__acts"><button class="btn btn--dark" type="button" data-act="estim-nouvelle">${ic('plus')}<span>Nouvelle estimation</span></button></div></header>
    ${DB.estimations.length ? html`<div class="board">${COLS.map(([k, l]) => {
      const liste = DB.estimations.filter((e) => e.statut === k).sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
      const vis = k === 'mandat' || k === 'perdue' ? liste.slice(0, 8) : liste;
      return html`<section class="col-b col-b--${k}"><div class="col-b__h"><b>${l}</b><span class="pill">${liste.length}</span></div>${vis.map(carte)}${!liste.length ? html`<p class="muted small">Rien ici.</p>` : ''}</section>`;
    })}</div>` : vide('Pas encore d’estimation', 'Les demandes d’estimation du site arrivent ici, prêtes à être planifiées.', html`<button class="btn btn--dark btn--sm" type="button" data-act="estim-nouvelle">${ic('plus')}<span>Nouvelle estimation</span></button>`)}`;
}

act('estim-nouvelle', () => formEstimation());
act('estim-rdv', (el) => {
  const e = byId('estimations', el.dataset.id);
  const defs = [{ n: 'date', l: 'Date', t: 'date', w: 'half' }, { n: 'heure', l: 'Heure', t: 'time', w: 'half' }, { n: 'adresse', l: 'Adresse du bien' }];
  const w = openModal('Fixer le rendez-vous', html`<form class="form" novalidate>${champs(defs, { date: isoDate(addDays(today0(), 2)), heure: '10:00', adresse: [e.adresse, e.commune].filter(Boolean).join(', ') })}
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Valider</button></div></form>`);
  w.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const o = lire(ev.target, defs);
    if (!o.date) return;
    closeModal();
    const r = await update('estimations', e.id, { statut: 'planifiee', date_rdv: dateHeure(o.date, o.heure || '10:00'), adresse: o.adresse || e.adresse });
    await rdvEstimation(r);
    toast('Rendez-vous ajouté à l’agenda');
    refresh();
  });
});
act('estim-faite', (el) => {
  const e = byId('estimations', el.dataset.id);
  const defs = [{ n: 'prix_bas', l: 'Fourchette basse', t: 'eur', w: 'third', suffixe: '€' }, { n: 'prix_haut', l: 'Fourchette haute', t: 'eur', w: 'third', suffixe: '€' }, { n: 'prix_conseille', l: 'Prix conseillé', t: 'eur', w: 'third', suffixe: '€' }, { n: 'notes', l: 'Ce qu’il faut retenir', t: 'textarea', rows: 3, ph: 'Réaction du vendeur, concurrence, points forts et faibles…' }];
  const w = openModal('Estimation faite', html`<form class="form" novalidate>${blocReperes(e)}${champs(defs, e)}
    <p class="info">Trois relances se programment : J+3, J+10 et un point marché à J+30.</p>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Valider</button></div></form>`);
  w.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const o = lire(ev.target, defs);
    closeModal();
    await update('estimations', e.id, { ...o, statut: 'faite' });
    if (e.contact_id) await noter(e.contact_id, 'estimation', 'Estimation faite' + (o.prix_conseille ? ' · prix conseillé ' + eur(o.prix_conseille) : ''));
    await rafraichir(['taches']);
    toast('Relances programmées');
    refresh();
  });
});
act('estim-perdue', (el) => {
  const e = byId('estimations', el.dataset.id);
  const defs = [{ n: 'raison', l: 'Pourquoi ? (facultatif)', t: 'select', o: ['Signé avec une autre agence', 'Vente abandonnée', 'Vend seul', 'Prix jugé trop bas', 'Injoignable', 'Autre'], vide: '—' }, { n: 'detail', l: 'Précision', ph: 'Quelle agence, quel prix…' }];
  const w = openModal('Estimation perdue', html`<form class="form" novalidate>${champs(defs, {})}
    <p class="info">Les relances automatiques de cette estimation s’arrêtent.</p>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Valider</button></div></form>`);
  w.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const o = lire(ev.target, defs);
    const raison = [o.raison, o.detail].filter(Boolean).join(' · ');
    closeModal();
    await update('estimations', e.id, { statut: 'perdue', notes: [e.notes, raison && 'Perdue : ' + raison].filter(Boolean).join('\n') });
    await rafraichir(['taches']);
    refresh();
  });
});
export { signerMandat };
