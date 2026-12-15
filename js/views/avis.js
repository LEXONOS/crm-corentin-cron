// Avis Google : demander au bon moment (après la vente), relancer une fois, suivre ce qui est reçu
import { html, ic, nom, ilya, plur, openModal, closeModal, toast, copier, telAff } from '../core.js';
import { DB, byId, insert, update } from '../store.js';
import { lienAvis, titreBien } from '../logic.js';
import { act, refresh, chip, vide, titreSec, composer } from '../ui.js';

const STATUTS = { a_demander: ['À demander', 'gold'], demande: ['Demandé', 'blue'], relance: ['Relancé', 'blue'], recu: ['Avis reçu', 'green'], refus: ['Ne pas demander', 'mute'] };

function ligne({ a, c, b }) {
  const [lib, ton] = STATUTS[a.statut];
  return html`<div class="av-row">
    <div class="av-row__main"><a href="#/contact/${c.id}"><b>${nom(c)}</b></a><span class="muted">${[b && titreBien(b), c.tel && telAff(c.tel)].filter(Boolean).join(' · ')}</span>
      <small class="muted">${a.statut === 'a_demander' ? 'À demander depuis ' + ilya(a.created_at).replace('il y a ', '') : a.recu_le ? 'Reçu ' + ilya(a.recu_le) : a.relance_le ? 'Relancé ' + ilya(a.relance_le) : a.demande_le ? 'Demandé ' + ilya(a.demande_le) : ''}</small></div>
    <div class="av-row__side">${chip(lib, ton)}
      ${a.statut === 'a_demander' ? html`<button class="btn btn--dark btn--sm" type="button" data-act="avis-envoyer" data-id="${a.id}">${ic('wa')}<span>Demander</span></button>` : ''}
      ${a.statut === 'demande' ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="avis-relancer" data-id="${a.id}">Relancer</button>` : ''}
      ${['a_demander', 'demande', 'relance'].includes(a.statut) ? html`<button class="btn btn--ghost btn--sm" type="button" data-act="avis-recu" data-id="${a.id}">${ic('check')}<span>Reçu</span></button>` : ''}
      ${a.statut === 'a_demander' ? html`<button class="btn btn--link btn--sm" type="button" data-act="avis-refus" data-id="${a.id}">Ne pas demander</button>` : ''}
    </div></div>`;
}

export function render() {
  const lien = lienAvis();
  const rows = DB.avis.map((a) => ({ a, c: byId('contacts', a.contact_id), b: a.bien_id ? byId('biens', a.bien_id) : null })).filter((x) => x.c);
  const g = (st) => rows.filter((x) => st.includes(x.a.statut));
  const recus = g(['recu']), attente = g(['demande', 'relance']), aDemander = g(['a_demander']), refus = g(['refus']);
  return html`<header class="page__h"><div><p class="eyebrow">${plur(recus.length, 'avis reçu', 'avis reçus')} grâce à l’espace pro${attente.length ? ' · ' + attente.length + ' en attente' : ''}</p><h1 class="h1">Avis Google</h1></div>
    <div class="page__acts"><button class="btn btn--dark" type="button" data-act="avis-ajouter">${ic('plus')}<span>Demander à un contact</span></button></div></header>
    <section class="card sec avis-lien">
      ${lien ? html`<div><span class="label">Votre lien d’avis</span><p class="mono">${lien}</p></div>
        <div class="acts"><button class="btn btn--ghost btn--sm" type="button" data-act="avis-copier">Copier</button><a class="btn btn--ghost btn--sm" href="${lien}" target="_blank" rel="noopener">${ic('ext')}<span>Tester</span></a></div>`
        : html`<p>Renseignez votre fiche Google dans <a href="#/reglages">Réglages</a> pour générer votre lien.</p>`}
      <p class="muted small">Le bon moment : dans les deux jours qui suivent la vente. La demande se prépare toute seule quand un bien passe en « Vendu » avec son vendeur. Google interdit de trier les clients : demandez à tous, sans contrepartie.</p>
    </section>
    ${!rows.length ? vide('Aucune demande pour l’instant', 'Elles apparaissent après chaque vente conclue, ou quand vous demandez un avis depuis une fiche contact.') : ''}
    ${aDemander.length ? html`<section class="card sec">${titreSec('À demander', html`<span class="pill pill--gold">${aDemander.length}</span>`)}${aDemander.map(ligne)}</section>` : ''}
    ${attente.length ? html`<section class="card sec">${titreSec('En attente de l’avis')}${attente.map(ligne)}</section>` : ''}
    ${recus.length ? html`<section class="card sec">${titreSec('Reçus')}${recus.map(ligne)}</section>` : ''}
    ${refus.length ? html`<details class="card sec faites"><summary>Non demandés (${refus.length})</summary>${refus.map(ligne)}</details>` : ''}`;
}

async function fermerTacheAvis(a) {
  const t = DB.taches.find((x) => !x.fait && x.type === 'avis' && (x.cle === 'avis:' + a.bien_id || (x.contact_id === a.contact_id && x.auto)));
  if (t) await update('taches', t.id, { fait: true, fait_le: new Date().toISOString() }, { silencieux: true }).catch(() => {});
}
act('avis-copier', () => copier(lienAvis()));
act('avis-envoyer', (el) => {
  const a = byId('avis', el.dataset.id);
  if (!lienAvis()) { toast('Renseignez d’abord votre fiche Google dans Réglages', 'err'); return; }
  composer(a.contact_id, 'avis', { bienId: a.bien_id, apres: async () => { await update('avis', a.id, { statut: 'demande', demande_le: new Date().toISOString() }); await fermerTacheAvis(a); } });
});
act('avis-relancer', (el) => {
  const a = byId('avis', el.dataset.id);
  composer(a.contact_id, 'avis', { bienId: a.bien_id, sansRelance: true, apres: async () => { await update('avis', a.id, { statut: 'relance', relance_le: new Date().toISOString() }); } });
});
act('avis-recu', async (el) => { const a = byId('avis', el.dataset.id); await update('avis', a.id, { statut: 'recu', recu_le: new Date().toISOString() }); await fermerTacheAvis(a); toast('Merci Google ! Avis noté'); refresh(); });
act('avis-refus', async (el) => { const a = byId('avis', el.dataset.id); await update('avis', a.id, { statut: 'refus' }); await fermerTacheAvis(a); refresh(); });
act('avis-ajouter', () => {
  const m = new Map(DB.contacts.map((c) => [nom(c) + (c.tel ? ' · ' + telAff(c.tel) : ''), c.id]));
  const w = openModal('Demander un avis', html`<form class="form" novalidate><div class="f"><label for="av-c">Contact</label><input id="av-c" name="c" list="dl-av-c" autocomplete="off" placeholder="Nom ou téléphone"><datalist id="dl-av-c">${[...m.keys()].map((k) => html`<option value="${k}">`)}</datalist></div>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Ajouter</button></div></form>`);
  w.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const id = m.get(ev.target.c.value);
    if (!id) { toast('Choisissez un contact dans la liste', 'err'); return; }
    closeModal();
    if (!DB.avis.find((a) => a.contact_id === id && a.statut !== 'refus')) await insert('avis', { contact_id: id, statut: 'a_demander' });
    refresh();
  });
});
