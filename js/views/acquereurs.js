// Acquéreurs : tous les projets d'achat, leur qualité, leur financement et les biens qui leur correspondent
import { html, ic, nom, telAff, ilya, norm, plur, mount, $, eur } from '../core.js';
import { DB, byId } from '../store.js';
import { FINANCEMENT, label, qualite, biensPour, resumeProjet } from '../logic.js';
import { act, refresh, avatar, chip, vide, barre } from '../ui.js';
import { formAcquereur } from '../forms.js';

const etat = { q: '', f: 'actifs' };
const FILTRES = [['actifs', 'Actifs'], ['finances', 'Finançables'], ['mandat', 'Mandat de recherche'], ['completer', 'À compléter'], ['pause', 'En pause'], ['tous', 'Tous']];

function filtrer() {
  const q = norm(etat.q);
  return DB.acquereurs.map((a) => ({ a, c: byId('contacts', a.contact_id) })).filter(({ a, c }) => {
    if (!c) return false;
    if (etat.f === 'actifs' && a.statut !== 'actif') return false;
    if (etat.f === 'finances' && !(a.statut === 'actif' && ['cash', 'accord'].includes(a.financement))) return false;
    if (etat.f === 'mandat' && a.mandat_recherche !== 'signe') return false;
    if (etat.f === 'completer' && !(a.statut === 'actif' && qualite(a).score < 55)) return false;
    if (etat.f === 'pause' && a.statut !== 'en_pause') return false;
    if (!q) return true;
    return norm([c.prenom, c.nom, c.tel, (a.communes || []).join(' '), (a.types || []).join(' '), a.notes].join(' ')).includes(q);
  });
}

function cartes() {
  const l = filtrer().map((x) => ({ ...x, q: qualite(x.a), n: biensPour(x.a).filter((m) => !m.p).length }));
  if (!l.length) return vide('Aucun acquéreur ici', etat.q ? 'Essayez une autre recherche.' : 'Les recherches confiées sur votre site arrivent ici avec leurs critères.', html`<button class="btn btn--dark btn--sm" type="button" data-act="acq-nouveau">${ic('plus')}<span>Nouvel acquéreur</span></button>`);
  const chaleur = (x) => (['cash', 'accord'].includes(x.a.financement) ? 2 : x.a.financement === 'en_cours' ? 1 : 0) + (x.a.mandat_recherche === 'signe' ? 1 : 0);
  l.sort((x, y) => chaleur(y) - chaleur(x) || y.n - x.n || String(y.a.created_at).localeCompare(String(x.a.created_at)));
  return html`<div class="cards">${l.map(({ a, c, q, n }) => html`<a class="acq" href="#/contact/${c.id}/projet">
    <div class="acq__h">${avatar(c)}<div><b>${nom(c)}</b><span>${telAff(c.tel)}</span></div>
      ${n ? html`<span class="pill pill--gold" title="Biens compatibles pas encore proposés">${n} à proposer</span>` : ''}</div>
    <p class="acq__projet">${resumeProjet(a)}</p>
    <div class="acq__tags">${chip(label(FINANCEMENT, a.financement), ['cash', 'accord'].includes(a.financement) ? 'green' : a.financement === 'inconnu' ? 'grey' : 'gold')}
      ${a.mandat_recherche === 'signe' ? chip('Mandat de recherche', 'green') : a.mandat_recherche === 'propose' ? chip('Mandat proposé', 'gold') : ''}
      ${a.statut !== 'actif' ? chip({ en_pause: 'En pause', a_trouve: 'A trouvé', perdu: 'Abandonné' }[a.statut], 'mute') : ''}</div>
    <div class="acq__q"><span>Projet renseigné à ${q.score} %</span>${barre(q.score, q.score >= 70 ? 'green' : q.score >= 45 ? 'gold' : 'red')}</div>
    <small class="muted">Dernier échange ${ilya(c.dernier_contact || a.created_at)}</small>
  </a>`)}</div>`;
}

export function render() {
  const actifs = DB.acquereurs.filter((a) => a.statut === 'actif');
  const budgetMoyen = actifs.filter((a) => a.budget_max).reduce((s, a, _, t) => s + a.budget_max / t.length, 0);
  return html`<header class="page__h"><div><p class="eyebrow">${plur(actifs.length, 'projet actif', 'projets actifs')}${budgetMoyen ? ' · budget moyen ' + eur(Math.round(budgetMoyen / 1000) * 1000) : ''}</p><h1 class="h1">Acquéreurs</h1></div>
    <div class="page__acts"><button class="btn btn--dark" type="button" data-act="acq-nouveau">${ic('plus')}<span>Nouvel acquéreur</span></button></div></header>
    <div class="toolbar"><label class="search">${ic('search')}<input type="search" placeholder="Nom, commune, type de bien…" value="${etat.q}" data-inp="acq-q" aria-label="Rechercher un acquéreur"></label>
      <div class="seg" role="group" aria-label="Filtrer">${FILTRES.map(([k, l]) => html`<button type="button" class="${etat.f === k ? 'is-on' : ''}" data-act="acq-f" data-f="${k}">${l}</button>`)}</div></div>
    <div id="liste">${cartes()}</div>`;
}
act('acq-q', (el) => { etat.q = el.value; mount($('#liste'), cartes()); });
act('acq-f', (el) => { etat.f = el.dataset.f; refresh(); });
act('acq-nouveau', () => formAcquereur());
