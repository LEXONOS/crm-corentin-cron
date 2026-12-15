// Aujourd'hui : les demandes du site à rappeler, les relances du jour, l'agenda et les conseils de l'assistant
import { html, ic, nom, telAff, hrefTel, ilya, hhmm, today0, addDays, plur, sameDay } from '../core.js';
import { DB, byId, saveReglages } from '../store.js';
import { ouvertes, suggestions, contactDeTache } from '../logic.js';
import { act, refresh, avatar, ligneTache, resumeLead, LEAD_LABEL, vide, dateTitre, titreSec } from '../ui.js';

let toutesSuggestions = false;

function leadDeTache(t) {
  const id = t.cle && t.cle.startsWith('lead:') ? t.cle.slice(5) : null;
  return id ? DB.leads.find((l) => l.id === id) : null;
}

function carteLead(t) {
  const c = contactDeTache(t);
  const l = leadDeTache(t);
  const kind = l ? l.kind : 'rappel';
  const res = l ? resumeLead(l) : t.notes;
  return html`<article class="lead">
    <div class="lead__top">${avatar(c || {})}<div class="lead__who"><a href="${c ? '#/contact/' + c.id : '#/'}"><b>${c ? nom(c) : 'Contact'}</b></a>${c && c.tel && (c.prenom || c.nom) ? html`<span>${telAff(c.tel)}</span>` : html`<span>Nom non renseigné</span>`}</div>
      <span class="lead__kind lead__kind--${kind}">${LEAD_LABEL[kind]}</span></div>
    ${res ? html`<p class="lead__res">${res}</p>` : ''}
    ${l && l.message ? html`<blockquote class="lead__msg">${l.message}</blockquote>` : ''}
    <div class="lead__foot"><span class="lead__age">${ic('clock', 'ic ic--s')}${ilya(l ? l.created_at : t.created_at)}${l && l.page ? ' · depuis ' + l.page : ''}</span>
      <div class="acts">
        ${c && c.tel ? html`<a class="btn btn--gold btn--sm" href="${hrefTel(c.tel)}" data-log="appel" data-contact="${c.id}" data-tache="${t.id}">${ic('phone')}<span>Appeler</span></a>` : ''}
        ${c ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="msg-tache" data-id="${t.id}">${ic('wa')}<span>Message</span></button>` : ''}
        <button class="icobtn" type="button" data-act="tache-fait" data-id="${t.id}" title="Noter l’appel" aria-label="Noter l’appel">${ic('check')}</button>
      </div></div>
  </article>`;
}

function carteSuggestion(s) {
  return html`<li class="sug">
    <span class="sug__ic">${ic(s.ic)}</span>
    <div class="sug__main"><b>${s.titre}</b><p>${s.texte}</p>
      <div class="sug__acts"><a class="btn btn--ghost btn--sm" href="${s.action.href}">${s.action.label}${ic('arrow', 'ic ic--s')}</a>
      <button class="btn btn--link btn--sm" type="button" data-act="sug-plus-tard" data-k="${s.k}">Plus tard</button></div></div>
  </li>`;
}

export function render() {
  const t0 = today0(), t1 = addDays(t0, 1), t2 = addDays(t0, 2);
  const open = ouvertes();
  const leads = open.filter((t) => t.cle && t.cle.startsWith('lead:'));
  const autres = open.filter((t) => !(t.cle && t.cle.startsWith('lead:')));
  const retard = autres.filter((t) => new Date(t.echeance) < t0);
  const jour = autres.filter((t) => { const d = new Date(t.echeance); return d >= t0 && d < t1 && !t.heure_fixe; });
  const rdvJour = open.filter((t) => t.heure_fixe && sameDay(t.echeance, t0)).sort((a, b) => new Date(a.echeance) - new Date(b.echeance));
  const rdvDemain = open.filter((t) => t.heure_fixe && new Date(t.echeance) >= t1 && new Date(t.echeance) < t2).sort((a, b) => new Date(a.echeance) - new Date(b.echeance));
  const sugg = suggestions();
  const actifs = DB.acquereurs.filter((a) => a.statut === 'actif').length;
  const mandats = DB.biens.filter((b) => b.origine === 'mandat' && ['mandat', 'sous_offre'].includes(b.statut)).length;
  const compromis = DB.biens.filter((b) => b.statut === 'compromis').length;
  const moi = DB.moi && DB.moi.nom ? DB.moi.nom.split(' ')[0] : '';
  const h = new Date().getHours();
  const notifOk = !('Notification' in window) || Notification.permission !== 'default';

  return html`
  <header class="page__h">
    <div><p class="eyebrow">${dateTitre()}</p><h1 class="h1">${h < 18 ? 'Bonjour' : 'Bonsoir'}${moi ? ' ' + moi : ''}</h1></div>
    <div class="page__acts">
      ${notifOk ? '' : html`<button class="btn btn--ghost btn--sm" type="button" data-act="notifs">${ic('bell')}<span>Être alerté des demandes</span></button>`}
      <button class="btn btn--dark" type="button" data-act="ajout">${ic('plus')}<span>Nouveau</span></button>
    </div>
  </header>

  <div class="kpis">
    <a class="kpi ${leads.length ? 'kpi--gold' : ''}" href="#/"><b>${leads.length}</b><span>${leads.length > 1 ? 'demandes du site à rappeler' : 'demande du site à rappeler'}</span></a>
    <a class="kpi ${retard.length ? 'kpi--red' : ''}" href="#/relances"><b>${retard.length}</b><span>relance${retard.length > 1 ? 's' : ''} en retard</span></a>
    <a class="kpi" href="#/relances"><b>${jour.length + rdvJour.length}</b><span>à faire aujourd’hui</span></a>
    <a class="kpi" href="#/acquereurs"><b>${actifs}</b><span>acquéreur${actifs > 1 ? 's' : ''} actif${actifs > 1 ? 's' : ''}</span></a>
    <a class="kpi" href="#/biens"><b>${mandats}</b><span>mandat${mandats > 1 ? 's' : ''} en vente${compromis ? ' · ' + plur(compromis, 'compromis', 'compromis') : ''}</span></a>
  </div>

  <div class="grid grid--jour">
    <div class="col">
      ${leads.length ? html`<section class="sec">${titreSec('Demandes du site à rappeler', html`<span class="pill pill--gold">${leads.length}</span>`)}
        <p class="sec__lead">Un contact rappelé dans l’heure signe beaucoup plus souvent. Commencez par là.</p>
        <div class="leads">${leads.map(carteLead)}</div></section>` : ''}

      <section class="card sec">${titreSec('À faire aujourd’hui', html`<button class="btn btn--ghost btn--sm" type="button" data-act="relance-nouvelle">${ic('plus')}<span>Relance</span></button>`)}
        ${retard.length ? html`<div class="grp grp--late"><div class="grp__t">En retard · ${retard.length}</div>${retard.map((t) => ligneTache(t))}</div>` : ''}
        ${jour.length ? html`<div class="grp">${jour.map((t) => ligneTache(t))}</div>` : ''}
        ${!retard.length && !jour.length ? vide('Rien d’urgent', leads.length ? 'Toutes vos relances sont à jour. Il reste les demandes du site ci-dessus.' : 'Toutes vos relances sont à jour.', '') : ''}
      </section>
    </div>

    <div class="col">
      <section class="card sec">${titreSec('Agenda', html`<a class="btn btn--ghost btn--sm" href="#/agenda">Semaine${ic('arrow', 'ic ic--s')}</a>`)}
        ${rdvJour.length ? html`<ol class="ag-list">${rdvJour.map(ligneRdv)}</ol>` : html`<p class="muted">Aucun rendez-vous aujourd’hui.</p>`}
        ${rdvDemain.length ? html`<div class="ag-next"><span class="label">Demain</span><ol class="ag-list ag-list--small">${rdvDemain.map(ligneRdv)}</ol></div>` : ''}
        <button class="btn btn--ghost btn--sm btn--full" type="button" data-act="rdv-nouveau">${ic('plus')}<span>Ajouter un rendez-vous</span></button>
      </section>

      <section class="card sec sec--assist">${titreSec('L’assistant vous suggère', sugg.length ? html`<span class="pill">${sugg.length}</span>` : '')}
        ${sugg.length ? html`<ul class="sugs">${(toutesSuggestions ? sugg : sugg.slice(0, 5)).map(carteSuggestion)}</ul>
          ${sugg.length > 5 ? html`<button class="btn btn--link btn--sm" type="button" data-act="sug-toutes">${toutesSuggestions ? 'Voir moins' : 'Voir les ' + sugg.length + ' suggestions'}</button>` : ''}`
          : html`<p class="muted">Tout est à jour : projets complets, documents reçus, acquéreurs relancés.</p>`}
      </section>
    </div>
  </div>`;
}

function ligneRdv(t) {
  const c = contactDeTache(t);
  const b = t.bien_id ? byId('biens', t.bien_id) : null;
  return html`<li class="ag-item"><time>${hhmm(t.echeance)}</time><div><button class="tk__t" type="button" data-act="tache-edit" data-id="${t.id}">${t.titre}</button>
    <span class="muted">${[c && nom(c), b && b.commune, t.lieu].filter(Boolean).join(' · ')}</span></div></li>`;
}

act('sug-toutes', () => { toutesSuggestions = !toutesSuggestions; refresh(); });
act('sug-plus-tard', async (el) => {
  const vues = { ...((DB.reglages && DB.reglages.suggestions_vues) || {}) };
  vues[el.dataset.k] = new Date().toISOString();
  Object.keys(vues).forEach((k) => { if (Date.now() - new Date(vues[k]) > 30 * 864e5) delete vues[k]; });
  await saveReglages({ suggestions_vues: vues });
  refresh();
});
