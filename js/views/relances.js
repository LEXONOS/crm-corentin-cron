// Relances (en retard, aujourd'hui, demain, semaine) et agenda de la semaine
import { html, ic, nom, hhmm, today0, addDays, sameDay, plur, isoDate } from '../core.js';
import { DB, byId } from '../store.js';
import { ouvertes, groupesTaches, contactDeTache, titreBien } from '../logic.js';
import { act, refresh, ligneTache, vide, titreSec } from '../ui.js';

const etat = { type: 'tous', semaine: 0 };
const TYPES = [['tous', 'Tout'], ['appel', 'Appels'], ['relance', 'Relances'], ['document', 'Documents'], ['rdv', 'Visites et RDV'], ['avis', 'Avis']];
const filtreType = (t) => etat.type === 'tous' || t.type === etat.type || (etat.type === 'rdv' && ['rdv', 'visite', 'estimation'].includes(t.type)) || (etat.type === 'relance' && ['relance', 'offre', 'mandat', 'autre'].includes(t.type));

export function relances() {
  const l = ouvertes().filter(filtreType);
  const g = groupesTaches(l);
  const depuis = addDays(today0(), -7);
  const faites = DB.taches.filter((t) => t.fait && t.fait_le && new Date(t.fait_le) > depuis && filtreType(t)).sort((a, b) => String(b.fait_le).localeCompare(String(a.fait_le)));
  const bloc = (titre, liste, cls = '') => (liste.length ? html`<section class="card sec ${cls}">${titreSec(titre, html`<span class="pill ${cls ? 'pill--red' : ''}">${liste.length}</span>`)}${liste.map((t) => ligneTache(t))}</section>` : '');
  return html`<header class="page__h"><div><p class="eyebrow">${plur(l.length, 'relance à venir', 'relances à venir')}${g.retard.length ? ' · ' + g.retard.length + ' en retard' : ''}</p><h1 class="h1">Relances</h1></div>
    <div class="page__acts"><button class="btn btn--ghost" type="button" data-act="rdv-nouveau">${ic('cal')}<span>Rendez-vous</span></button><button class="btn btn--dark" type="button" data-act="relance-nouvelle">${ic('plus')}<span>Relance</span></button></div></header>
    <div class="toolbar"><div class="seg" role="group" aria-label="Type">${TYPES.map(([k, lb]) => html`<button type="button" class="${etat.type === k ? 'is-on' : ''}" data-act="rel-type" data-t="${k}">${lb}</button>`)}</div></div>
    ${l.length ? '' : vide('Aucune relance', 'Les relances se créent toutes seules : demandes du site, estimations faites, propositions envoyées, documents demandés.')}
    ${bloc('En retard', g.retard, 'sec--late')}
    ${bloc('Aujourd’hui', g.jour)}
    ${bloc('Demain', g.demain)}
    ${bloc('Cette semaine', g.semaine)}
    ${bloc('Plus tard', g.plus)}
    ${faites.length ? html`<details class="card sec faites"><summary>Faites ces 7 derniers jours (${faites.length})</summary>${faites.map((t) => ligneTache(t))}</details>` : ''}`;
}
act('rel-type', (el) => { etat.type = el.dataset.t; refresh(); });

// ---------- agenda ----------
export function agenda() {
  const lundi = addDays(today0(), -((today0().getDay() + 6) % 7) + 7 * etat.semaine);
  const jours = Array.from({ length: 7 }, (_, i) => addDays(lundi, i));
  const open = DB.taches.filter((t) => !t.fait || t.heure_fixe);
  const titreSem = etat.semaine === 0 ? 'Cette semaine' : etat.semaine === 1 ? 'Semaine prochaine' : etat.semaine === -1 ? 'Semaine dernière' : 'Semaine du ' + lundi.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return html`<header class="page__h"><div><p class="eyebrow">${titreSem}</p><h1 class="h1">Agenda</h1></div>
    <div class="page__acts"><div class="seg"><button type="button" data-act="sem" data-d="-1" aria-label="Semaine précédente">${ic('back')}</button><button type="button" data-act="sem" data-d="0" class="${etat.semaine === 0 ? 'is-on' : ''}">Aujourd’hui</button><button type="button" data-act="sem" data-d="1" aria-label="Semaine suivante">${ic('arrow')}</button></div>
      <button class="btn btn--dark" type="button" data-act="rdv-nouveau">${ic('plus')}<span>Rendez-vous</span></button></div></header>
    <div class="week">${jours.map((d) => {
      const rdv = open.filter((t) => t.heure_fixe && sameDay(t.echeance, d)).sort((a, b) => new Date(a.echeance) - new Date(b.echeance));
      const rel = open.filter((t) => !t.heure_fixe && !t.fait && sameDay(t.echeance, d));
      const auj = sameDay(d, today0());
      return html`<div class="day ${auj ? 'is-today' : ''} ${d < today0() ? 'is-past' : ''}">
        <div class="day__h"><span>${d.toLocaleDateString('fr-FR', { weekday: 'short' })}</span><b>${d.getDate()}</b><button class="icobtn icobtn--s" type="button" data-act="rdv-jour" data-d="${isoDate(d)}" aria-label="Ajouter un rendez-vous le ${d.toLocaleDateString('fr-FR')}" title="Ajouter">${ic('plus')}</button></div>
        ${rdv.map((t) => { const c = contactDeTache(t); const b = t.bien_id ? byId('biens', t.bien_id) : null; return html`<button class="ev ev--${t.type} ${t.fait ? 'is-done' : ''}" type="button" data-act="tache-edit" data-id="${t.id}"><time>${hhmm(t.echeance)}</time><b>${t.titre}</b>${c || b || t.lieu ? html`<span>${[c && nom(c), b && b.commune, t.lieu].filter(Boolean).join(' · ')}</span>` : ''}</button>`; })}
        ${rel.length ? html`<a class="day__rel" href="#/relances">${plur(rel.length, 'relance')}</a>` : ''}
        ${!rdv.length && !rel.length ? html`<span class="day__vide">Libre</span>` : ''}
      </div>`;
    })}</div>
    <p class="muted small">Astuce : ouvrez un rendez-vous et touchez « Ajouter à mon agenda » pour le retrouver aussi dans l’agenda de votre téléphone, avec un rappel 30 minutes avant.</p>`;
}
act('sem', (el) => { const d = +el.dataset.d; etat.semaine = d === 0 ? 0 : etat.semaine + d; refresh(); });
export { titreBien, titreSec };
