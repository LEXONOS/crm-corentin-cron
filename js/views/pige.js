// Prospection (pige) : pistes de vendeurs détectées (DPE récents, saisie manuelle),
// notées, avec suivi du consentement et des relances. Données ouvertes, premier contact par courrier.
import { html, ic, eur, m2, nb, dateCourte, jourRel, openModal, closeModal, confirmer, toast, formData, sel, numOrNull, intOrNull, nullIfEmpty, copier } from '../core.js';
import { sb, DB, insert, update, remove, rafraichir } from '../store.js';
import { act, refresh, vide, titreSec, chip } from '../ui.js';

const STATUTS = [
  ['nouveau', 'Nouvelle'], ['a_contacter', 'À contacter'], ['contacte', 'Contactée'],
  ['relance1', 'Relance 1'], ['relance2', 'Relance 2'], ['ok_appel', 'OK pour appel'],
  ['rdv', 'RDV'], ['mandat', 'Mandat'], ['archive', 'Archivée'], ['ecarte', 'Écartée'],
];
const LBL = Object.fromEntries(STATUTS);
const SOURCES = { manuel: 'Saisie', dpe: 'DPE récent', dvf: 'Vente proche', particulier: 'Annonce particulier', baisse: 'Baisse de prix', mandat_expire: 'Mandat expiré' };
const cfg = () => DB.pigeConfig || {};
const seuilCourrier = () => cfg().seuil_courrier ?? 50;
const seuilVisite = () => cfg().seuil_visite ?? 70;
const tonScore = (s) => (s >= seuilVisite() ? 'red' : s >= seuilCourrier() ? 'gold' : 'grey');

let filtre = 'a_traiter';
const GROUPES = {
  a_traiter: (p) => ['nouveau', 'a_contacter'].includes(p.statut),
  contactees: (p) => ['contacte', 'relance1', 'relance2'].includes(p.statut),
  ok: (p) => ['ok_appel', 'rdv', 'mandat'].includes(p.statut),
  ecartees: (p) => ['archive', 'ecarte'].includes(p.statut),
  toutes: () => true,
};

export function render() {
  const pistes = (DB.pistes || []).slice().sort((a, b) => (b.score - a.score) || (new Date(b.created_at) - new Date(a.created_at)));
  const n = (f) => pistes.filter(GROUPES[f]).length;
  const aTraiter = pistes.filter((p) => GROUPES.a_traiter(p));
  const stat = (k) => pistes.filter(k).length;

  const liste = pistes.filter(GROUPES[filtre]);

  return html`<section class="pige">
    ${titreSec('Prospection', html`<div class="sec__acts">
      <button class="btn btn--ghost btn--sm" type="button" data-act="pige-config">${ic('gear')}<span>Secteur</span></button>
      <button class="btn btn--ghost btn--sm" type="button" data-act="pige-manuel">${ic('plus')}<span>Une piste</span></button>
      <button class="btn btn--dark btn--sm" type="button" data-act="pige-chercher">${ic('spark')}<span>Chercher des pistes</span></button>
    </div>`)}

    <div class="kpis kpis--4">
      <div class="kpi"><b>${nb(aTraiter.length)}</b><span>À traiter</span></div>
      <div class="kpi"><b>${nb(stat((p) => p.consentement_le))}</b><span>Consentements</span></div>
      <div class="kpi"><b>${nb(stat((p) => p.statut === 'rdv'))}</b><span>RDV</span></div>
      <div class="kpi"><b>${nb(stat((p) => p.statut === 'mandat'))}</b><span>Mandats</span></div>
    </div>

    <div class="tabs" role="tablist">
      ${[['a_traiter', 'À traiter'], ['contactees', 'Contactées'], ['ok', 'Avancées'], ['toutes', 'Toutes'], ['ecartees', 'Écartées']]
        .map(([k, l]) => html`<button type="button" class="tab ${filtre === k ? 'is-on' : ''}" data-act="pige-filtre" data-f="${k}">${l}<em>${nb(n(k))}</em></button>`)}
    </div>

    ${liste.length ? html`<div class="pige__list">${liste.map(carte)}</div>`
      : vide('Aucune piste ici', filtre === 'a_traiter'
          ? 'Lancez « Chercher des pistes » pour récupérer les DPE récents de votre secteur, ou ajoutez une annonce repérée.'
          : 'Rien dans cette catégorie pour le moment.',
          filtre === 'a_traiter' ? html`<button class="btn btn--dark" type="button" data-act="pige-chercher">${ic('spark')}<span>Chercher des pistes</span></button>` : '')}

    <p class="pige__legal">Premier contact par courrier ou message, jamais par appel à froid (loi du 11 août 2026). L’appel se fait seulement après accord du propriétaire. Pensez à faire valider la démarche par votre direction Laforêt.</p>
  </section>`;
}

function carte(p) {
  const marche = p.prix_m2_marche ? html`<span class="muted">marché ${nb(p.prix_m2_marche)} €/m²</span>` : '';
  const ecart = p.prix_m2 && p.prix_m2_marche ? Math.round((p.prix_m2 / p.prix_m2_marche - 1) * 100) : null;
  return html`<article class="pcard" data-id="${p.id}">
    <div class="pcard__score score--${tonScore(p.score)}" title="Note de la piste">${p.score}</div>
    <div class="pcard__main">
      <div class="pcard__top">
        <b>${p.type}${p.commune ? ' · ' + p.commune : ''}${p.cp ? ' (' + p.cp + ')' : ''}</b>
        ${chip(SOURCES[p.source] || p.source, 'line')}
        ${p.dpe ? chip('DPE ' + p.dpe, 'grey') : ''}
        ${p.consentement_le ? chip('Consentement ✓', 'green') : ''}
      </div>
      ${p.adresse ? html`<p class="pcard__adr">${ic('pin', 'ic ic--s')}${p.adresse}</p>` : ''}
      ${p.resume ? html`<p class="pcard__res">${p.resume}</p>` : ''}
      <div class="pcard__facts">
        ${p.prix ? html`<span>${eur(p.prix)}</span>` : ''}
        ${p.surface ? html`<span>${m2(p.surface)}</span>` : ''}
        ${p.prix_m2 ? html`<span>${nb(p.prix_m2)} €/m² ${ecart != null ? html`<em class="${ecart > 0 ? 'ec-haut' : 'ec-bas'}">${ecart > 0 ? '+' : ''}${ecart}%</em>` : ''}</span>` : ''}
        ${marche}
        ${p.jours_en_ligne ? html`<span>${p.jours_en_ligne} j en ligne</span>` : ''}
        ${p.baisses ? html`<span>${p.baisses} baisse${p.baisses > 1 ? 's' : ''}</span>` : ''}
      </div>
      ${Array.isArray(p.score_detail) && p.score_detail.length ? html`<div class="pcard__why">${p.score_detail.map((d) => html`<span class="why"><i>+${d.pts}</i>${d.label}</span>`)}</div>` : ''}
      ${p.note ? html`<p class="pcard__note">${p.note}</p>` : ''}
      <div class="pcard__acts">
        <label class="sel-mini">${ic('target', 'ic ic--s')}<select data-chg="pige-statut" data-id="${p.id}">${sel(STATUTS, p.statut)}</select></label>
        <button class="btn btn--ghost btn--sm" type="button" data-act="pige-prix" data-id="${p.id}">${ic('euro')}<span>Prix du marché</span></button>
        <button class="btn btn--ghost btn--sm" type="button" data-act="pige-courrier" data-id="${p.id}">${ic('mail')}<span>Courrier</span></button>
        ${p.consentement_le ? '' : html`<button class="btn btn--ghost btn--sm" type="button" data-act="pige-consent" data-id="${p.id}">${ic('check')}<span>Consentement</span></button>`}
        ${['ok_appel', 'rdv', 'mandat'].includes(p.statut) ? html`<button class="btn btn--gold btn--sm" type="button" data-act="pige-contact" data-id="${p.id}">${ic('user')}<span>Créer le contact</span></button>` : ''}
        <button class="btn btn--link btn--sm" type="button" data-act="pige-suppr" data-id="${p.id}">${ic('trash')}</button>
      </div>
    </div>
  </article>`;
}

const getP = (id) => (DB.pistes || []).find((x) => x.id === id);

// ---------- chercher des pistes (DPE récents) ----------
act('pige-chercher', async (el) => {
  if (!(cfg().communes || []).length) { toast('Renseignez d’abord votre secteur (bouton Secteur)', 'err', 5000); return ouvrirConfig(); }
  el.disabled = true; el.classList.add('is-busy');
  toast('Recherche des DPE récents du secteur…', 'gold', 4000);
  try {
    const { data, error } = await sb.functions.invoke('pige-dpe', { body: { jours: 45 } });
    if (error || (data && data.erreur)) throw new Error((data && data.erreur) || error.message);
    await rafraichir(['pistes']);
    toast(data.ajoutees ? data.ajoutees + ' nouvelle(s) piste(s) sur ' + data.scannes + ' DPE' : 'Aucune nouvelle piste (déjà à jour)', 'ok', 5000);
    refresh();
  } catch (e) {
    toast('Recherche impossible : ' + e.message, 'err', 6000);
  } finally { el.disabled = false; el.classList.remove('is-busy'); }
});

act('pige-filtre', (el) => { filtre = el.dataset.f; refresh(); });

act('pige-statut', async (el) => {
  const p = getP(el.dataset.id); if (!p) return;
  const statut = el.value;
  const patch = { statut };
  if (['contacte', 'relance1', 'relance2'].includes(statut) && !p.premier_contact_le) patch.premier_contact_le = new Date().toISOString();
  await update('pistes', p.id, patch);
  refresh();
});

// ---------- prix du marché (DVF) ----------
act('pige-prix', async (el) => {
  const p = getP(el.dataset.id); if (!p) return;
  el.disabled = true;
  const w = openModal('Prix du marché · ' + (p.commune || ''), html`<div class="chargement"><span class="spin"></span>Lecture des ventes réelles du secteur…</div>`, { noFocus: true });
  try {
    const { data, error } = await sb.functions.invoke('pige-dvf', { body: { cp: p.cp, commune: p.commune, insee: p.insee, type: p.type } });
    if (error || (data && data.erreur)) throw new Error((data && data.erreur) || error.message);
    if (data.median_m2 && p.prix_m2 == null && p.prix && p.surface) { /* laissé au calcul manuel */ }
    if (data.median_m2) await update('pistes', p.id, { prix_m2_marche: data.median_m2 });
    const body = w.querySelector('.mo__body');
    body.innerHTML = '';
    const { mount } = await import('../core.js');
    mount(body, html`
      <div class="dvf">
        ${data.n ? html`<div class="dvf__kpis">
          <div><b>${nb(data.median_m2)} €/m²</b><span>médiane (${data.type.toLowerCase()})</span></div>
          <div><b>${nb(data.p25)} – ${nb(data.p75)}</b><span>fourchette €/m²</span></div>
          <div><b>${data.prix_median ? eur(data.prix_median) : '—'}</b><span>prix médian</span></div>
          <div><b>${data.n}</b><span>ventes analysées</span></div>
        </div>
        <p class="muted">Médiane appliquée à la piste pour le scoring. Ventes récentes :</p>
        <ul class="dvf__ventes">${data.ventes.map((v) => html`<li><span>${dateCourte(v.date)}</span><b>${v.voie || p.commune}</b><span>${eur(v.prix)} · ${m2(v.surface)} · ${nb(v.m2)} €/m²</span></li>`)}</ul>`
        : html`<p class="muted">Pas assez de ventes publiées sur cette commune pour un repère fiable. Essayez une commune voisine ou le type Appartement.</p>`}
        <div class="row row--end"><button class="btn btn--dark" type="button" data-mo-close>Fermer</button></div>
      </div>`);
    refresh();
  } catch (e) {
    const body = w.querySelector('.mo__body');
    if (body) body.innerHTML = '<p class="muted">Lecture impossible : ' + e.message + '</p>';
  } finally { el.disabled = false; }
});

// ---------- consentement ----------
act('pige-consent', (el) => {
  const p = getP(el.dataset.id); if (!p) return;
  const w = openModal('Accord pour être rappelé', html`<form id="f-cons" class="form">
    <p class="mo__q">Le propriétaire a donné son accord pour un appel. On enregistre la preuve (obligatoire).</p>
    <div class="f"><label>Comment</label><select name="canal">${sel([['formulaire', 'Formulaire / QR code'], ['message', 'Réponse à un message'], ['courrier', 'Coupon-réponse'], ['oral', 'À l’oral (noté)']], 'formulaire')}</select></div>
    <div class="f"><label>Preuve / référence</label><input name="preuve" placeholder="n° du formulaire, date du message, etc."></div>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Enregistrer l’accord</button></div>
  </form>`);
  w.querySelector('#f-cons').addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = formData(e.target);
    await update('pistes', p.id, { consentement_le: new Date().toISOString(), consentement_canal: o.canal, consentement_preuve: nullIfEmpty(o.preuve), statut: 'ok_appel' });
    closeModal(); toast('Accord enregistré, vous pouvez appeler'); refresh();
  });
});

// ---------- courrier (premier contact conforme) ----------
act('pige-courrier', async (el) => {
  const p = getP(el.dataset.id); if (!p) return;
  let dvf = null;
  try { const r = await sb.functions.invoke('pige-dvf', { body: { cp: p.cp, commune: p.commune, insee: p.insee, type: p.type } }); dvf = r.data && !r.data.erreur ? r.data : null; } catch (e) { /* le courrier marche sans DVF */ }
  const nomC = (DB.reglages && DB.reglages.nom) || 'Corentin Cron';
  const ventes = dvf && dvf.ventes ? dvf.ventes.slice(0, 3).map((v) => `- ${v.voie || p.commune} : ${eur(v.prix).replace(/ /g, ' ')} (${v.surface} m², ${v.m2} €/m²)`).join('\n') : '';
  const texte = `Bonjour,

Je suis ${nomC}, conseiller immobilier Laforêt sur le secteur de ${p.commune || 'votre commune'}.
${p.adresse ? `Votre bien situé ${p.adresse} a retenu mon attention.` : ''}

Si vous envisagez de vendre, je vous propose une estimation gratuite et sans engagement, appuyée sur les ventes réelles de votre quartier.${ventes ? `\n\nQuelques ventes récentes près de chez vous :\n${ventes}` : ''}

Pour être recontacté, il vous suffit de scanner le QR code ci-dessous ou de renvoyer le coupon joint : vous choisissez le moment qui vous convient.

Bien à vous,
${nomC}
Laforêt · ${p.commune || ''}

Vos données ne servent qu'à cette prise de contact. Désinscription sur simple demande.`;
  const w = openModal('Courrier de premier contact', html`<div class="courrier">
    <p class="muted">À imprimer et envoyer (ou via Merci Facteur plus tard). Le QR code mène à votre formulaire d’accord.</p>
    <textarea class="courrier__txt" rows="16">${texte}</textarea>
    <div class="row row--end">
      <button class="btn btn--ghost" type="button" data-copier>${ic('doc')}<span>Copier</span></button>
      <button class="btn btn--dark" type="button" data-marque>Marquer « courrier envoyé »</button>
    </div></div>`, { large: true });
  w.querySelector('[data-copier]').addEventListener('click', () => copier(w.querySelector('.courrier__txt').value));
  w.querySelector('[data-marque]').addEventListener('click', async () => {
    await update('pistes', p.id, { statut: p.statut === 'nouveau' || p.statut === 'a_contacter' ? 'contacte' : p.statut, canal_contact: 'courrier', premier_contact_le: p.premier_contact_le || new Date().toISOString() });
    closeModal(); toast('Piste marquée contactée'); refresh();
  });
});

// ---------- créer le contact à partir d'une piste ----------
act('pige-contact', async (el) => {
  const p = getP(el.dataset.id); if (!p) return;
  if (!(await confirmer('Créer une fiche contact pour cette piste et la relier ?'))) return;
  try {
    const c = await insert('contacts', {
      commune: p.commune,
      adresse: [p.adresse, p.cp].filter(Boolean).join(' '),
      source: 'Prospection (' + (SOURCES[p.source] || p.source) + ')',
      statut: 'a_rappeler',
      notes: [p.type, p.prix ? eur(p.prix).replace(/ /g, ' ') : '', p.resume, p.note].filter(Boolean).join(' · '),
    });
    await update('pistes', p.id, { contact_id: c.id });
    toast('Contact créé'); location.hash = '#/contact/' + c.id;
  } catch (e) { /* message déjà affiché */ }
});

// ---------- supprimer / écarter ----------
act('pige-suppr', async (el) => {
  const p = getP(el.dataset.id); if (!p) return;
  if (!(await confirmer('Supprimer définitivement cette piste ?', 'Supprimer', true))) return;
  await remove('pistes', p.id); toast('Piste supprimée'); refresh();
});

// ---------- saisie manuelle ----------
act('pige-manuel', () => ouvrirManuel());
function ouvrirManuel() {
  const w = openModal('Ajouter une piste', html`<form id="f-piste" class="form form--2">
    <div class="f"><label>Type</label><select name="type">${sel([['Maison', 'Maison'], ['Appartement', 'Appartement'], ['Immeuble', 'Immeuble'], ['Terrain', 'Terrain']], 'Maison')}</select></div>
    <div class="f"><label>Source</label><select name="source">${sel([['particulier', 'Annonce de particulier'], ['baisse', 'Baisse de prix'], ['mandat_expire', 'Mandat d’agence expiré'], ['manuel', 'Autre']], 'particulier')}</select></div>
    <div class="f f--full"><label>Adresse ou secteur</label><input name="adresse" placeholder="rue, lieu-dit, quartier…"></div>
    <div class="f"><label>Commune</label><input name="commune" value="${(cfg().communes && cfg().communes[0] && cfg().communes[0].nom) || ''}"></div>
    <div class="f"><label>Code postal</label><input name="cp" inputmode="numeric" value="${(cfg().communes && cfg().communes[0] && cfg().communes[0].cp) || ''}"></div>
    <div class="f"><label>Prix affiché (€)</label><input name="prix" inputmode="numeric"></div>
    <div class="f"><label>Surface (m²)</label><input name="surface" inputmode="numeric"></div>
    <div class="f"><label>Jours en ligne</label><input name="jours" inputmode="numeric" placeholder="ex. 75"></div>
    <div class="f"><label>Nombre de baisses</label><input name="baisses" inputmode="numeric" placeholder="0"></div>
    <div class="f f--full"><label>Lien de l’annonce</label><input name="lien" placeholder="https://…"></div>
    <div class="f f--full"><label>Note</label><input name="note" placeholder="ce que vous savez du bien"></div>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Ajouter</button></div>
  </form>`, { large: true });
  w.querySelector('#f-piste').addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = formData(e.target);
    const prix = intOrNull(o.prix), surface = numOrNull(o.surface);
    const row = {
      source: o.source, type: o.type, adresse: nullIfEmpty(o.adresse), commune: nullIfEmpty(o.commune), cp: nullIfEmpty(o.cp),
      prix, surface, prix_m2: prix && surface ? Math.round(prix / surface) : null,
      jours_en_ligne: intOrNull(o.jours), baisses: intOrNull(o.baisses) || 0,
      lien: nullIfEmpty(o.lien), note: nullIfEmpty(o.note), statut: 'a_contacter',
    };
    try { await insert('pistes', row); closeModal(); toast('Piste ajoutée'); filtre = 'a_traiter'; refresh(); } catch (x) { /* message affiché */ }
  });
}

// ---------- secteur / réglages ----------
act('pige-config', () => ouvrirConfig());
function ouvrirConfig() {
  const c = cfg();
  const lignes = (c.communes || []).map((x) => `${x.nom} ; ${x.cp}`).join('\n');
  const w = openModal('Mon secteur de prospection', html`<form id="f-cfg" class="form">
    <div class="f"><label>Communes (une par ligne : Nom ; CodePostal)</label>
      <textarea name="communes" rows="8" placeholder="Saumur ; 49400">${lignes}</textarea>
      <small>Ces communes servent à chercher les DPE récents et à noter les pistes de votre cœur de secteur.</small></div>
    <div class="form--2">
      <div class="f"><label>Note mini pour un courrier</label><input name="seuil_courrier" inputmode="numeric" value="${c.seuil_courrier ?? 50}"></div>
      <div class="f"><label>Note mini pour une visite</label><input name="seuil_visite" inputmode="numeric" value="${c.seuil_visite ?? 70}"></div>
    </div>
    <div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn btn--dark" type="submit">Enregistrer</button></div>
  </form>`, { large: true });
  w.querySelector('#f-cfg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = formData(e.target);
    const communes = String(o.communes || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [nom, cp] = l.split(/[;,]/).map((s) => (s || '').trim());
      return { nom, cp: (cp || '').replace(/\D/g, '').slice(0, 5) };
    }).filter((x) => x.nom && x.cp);
    const patch = { communes, seuil_courrier: intOrNull(o.seuil_courrier) ?? 50, seuil_visite: intOrNull(o.seuil_visite) ?? 70, updated_at: new Date().toISOString() };
    const { error } = await sb.from('cc_pige_config').update(patch).eq('id', 1);
    if (error) { toast('Enregistrement impossible : ' + error.message, 'err', 5000); return; }
    DB.pigeConfig = { ...c, ...patch };
    closeModal(); toast('Secteur enregistré'); refresh();
  });
}
