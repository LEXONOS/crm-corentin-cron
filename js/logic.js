// Intelligence métier : rapprochement biens/acquéreurs, qualité des projets, suggestions du jour, messages types
import { DB, byId } from './store.js';
import { norm, eur, m2, nom, joursDepuis, telNorm, plur, today0, addDays } from './core.js';

export const STATUT_CONTACT = [['nouveau', 'Nouveau'], ['a_rappeler', 'À rappeler'], ['en_cours', 'En cours'], ['chaud', 'Chaud'], ['froid', 'Froid'], ['client', 'Client'], ['perdu', 'Perdu']];
export const ROLES = [['acquereur', 'Acquéreur'], ['vendeur', 'Vendeur'], ['prospect', 'Prospect'], ['partenaire', 'Partenaire']];
export const STATUT_BIEN = [['estimation', 'Estimation'], ['mandat', 'En vente'], ['sous_offre', 'Sous offre'], ['compromis', 'Compromis'], ['vendu', 'Vendu'], ['retire', 'Retiré'], ['disponible', 'Disponible']];
export const ORIGINE = [['mandat', 'Mon mandat'], ['groupe', 'Groupe Laforêt'], ['autre_agence', 'Autre agence']];
export const TYPES_BIEN = ['Maison', 'Appartement', 'Terrain', 'Immeuble', 'Local'];
export const CRITERES = ['Jardin', 'Garage', 'Plain-pied', 'Terrasse', 'Piscine', 'Dépendance', 'Cave', 'Cheminée', 'Sans travaux', 'À rénover', 'Vue dégagée', 'Proche commerces', 'Proche écoles', 'Calme'];
export const FINANCEMENT = [['inconnu', 'Pas encore demandé'], ['cash', 'Achat comptant'], ['accord', 'Accord de prêt obtenu'], ['en_cours', 'Prêt en cours de montage'], ['a_voir', 'Pas encore vu sa banque']];
export const MANDAT_RECH = [['non', 'Pas de mandat de recherche'], ['propose', 'Mandat proposé, en attente'], ['signe', 'Mandat de recherche signé']];
export const STATUT_ESTIM = [['a_planifier', 'À planifier'], ['planifiee', 'RDV fixé'], ['faite', 'Faite, en réflexion'], ['mandat', 'Mandat signé'], ['perdue', 'Perdue']];
export const STATUT_PROP = [['proposee', 'Proposé'], ['interesse', 'Intéressé'], ['visite', 'Visite faite'], ['offre', 'Offre'], ['refus', 'Pas intéressé'], ['sans_suite', 'Sans suite']];
export const TYPE_TACHE = [['appel', 'Appel'], ['relance', 'Relance'], ['document', 'Documents'], ['offre', 'Offre'], ['visite', 'Visite'], ['rdv', 'Rendez-vous'], ['estimation', 'Estimation'], ['avis', 'Avis Google'], ['mandat', 'Mandat'], ['autre', 'Autre']];
export const SECTEUR_SAUMUR = ['Saumur', 'Bagneux', 'Brézé', 'Chacé', 'Dampierre-sur-Loire', 'Saint-Hilaire-Saint-Florent', 'Saint-Lambert-des-Levées', 'Allonnes', 'Artannes-sur-Thouet', 'Distré', 'Rou-Marson', 'Souzay-Champigny', 'Turquant', 'Varrains', 'Villebernier', 'Vivy', 'Les Ulmes', 'Montreuil-Bellay', 'Doué-en-Anjou', 'Fontevraud-l’Abbaye', 'Bellevigne-les-Châteaux'];
export const SECTEUR_NORD79 = ['Bressuire', 'Thouars', 'Saint-Varent', 'Argentonnay', 'La Chapelle-Gaudin', 'Coulonges-Thouarsais', 'Faye-l’Abbesse', 'Luché-Thouarsais', 'Moutiers-sous-Argenton', 'Airvault', 'Nueil-les-Aubiers', 'Mauléon', 'Noirterre', 'Nord Deux-Sèvres'];
export const COMMUNES = [...SECTEUR_SAUMUR, ...SECTEUR_NORD79];

export const DOCS = {
  dpe: 'DPE', erp: 'État des risques (ERP)', amiante: 'Amiante', plomb: 'Plomb (CREP)', electricite: 'Électricité', gaz: 'Gaz',
  termites: 'Termites', assainissement: 'Assainissement', taxe_fonciere: 'Taxe foncière', titre_propriete: 'Titre de propriété',
  plans: 'Plans', factures_travaux: 'Factures de travaux', carrez: 'Mesurage Carrez', copro_pv_ag: 'PV des 3 dernières AG',
  copro_reglement: 'Règlement de copropriété', copro_charges: 'Charges de copropriété', bornage: 'Bornage', urbanisme: 'Certificat d’urbanisme',
  bail: 'Bail en cours', audit: 'Audit énergétique', merule: 'Mérule (information)',
};
export const label = (liste, v) => (liste.find((x) => x[0] === v) || [v, v || ''])[1];

// ---------- secteurs ----------
export function secteurDe(commune) {
  const c = norm(commune);
  if (!c) return null;
  if (SECTEUR_SAUMUR.some((s) => c.includes(norm(s)))) return 'saumur';
  if (SECTEUR_NORD79.some((s) => c.includes(norm(s)))) return 'nord79';
  return null;
}
const communeMatch = (bienCommune, listes) => {
  const b = norm(bienCommune);
  return listes.some((c) => { const x = norm(c); return x && (b.includes(x) || x.includes(b)); });
};

// ---------- qualité du projet acquéreur (souvent mal renseigné) ----------
const QUESTIONS = {
  budget: 'Quel budget maximum, frais de notaire compris ?',
  types: 'Plutôt maison, appartement, terrain ?',
  communes: 'Quelles communes ou quel rayon autour de Saumur ?',
  chambres: 'Combien de chambres au minimum ?',
  surface: 'Quelle surface habitable minimum ?',
  financement: 'Avez-vous vu votre banque ? Accord de prêt, apport ?',
  delai: 'Pour quand ? Avez-vous un bien à vendre avant ?',
  mandat: 'Je vous propose un mandat de recherche : je cherche aussi chez les autres agences.',
};
export function qualite(a) {
  const manque = [];
  const pts = [
    [!!a.budget_max, 22, 'budget'], [(a.types || []).length > 0, 12, 'types'], [(a.communes || []).length > 0, 16, 'communes'],
    [!!(a.chambres_min || a.pieces_min), 10, 'chambres'], [!!a.surface_min, 8, 'surface'],
    [a.financement && a.financement !== 'inconnu', 16, 'financement'], [!!a.delai, 8, 'delai'], [a.mandat_recherche === 'signe', 8, 'mandat'],
  ];
  let s = 0;
  pts.forEach(([ok, p, k]) => { if (ok) s += p; else manque.push(k); });
  return { score: s, manque, questions: manque.map((k) => QUESTIONS[k]) };
}

// ---------- rapprochement bien ↔ acquéreur (tolérant) ----------
const VENDABLE = ['mandat', 'disponible', 'sous_offre'];
export const bienProposable = (b) => VENDABLE.includes(b.statut);
const typeOk = (bType, types) => {
  if (!types || !types.length) return true;
  const t = norm(bType);
  return types.some((x) => { const y = norm(x); return y === t || (y.startsWith('local') && t.startsWith('local')) || (y === 'maison' && t === 'immeuble'); });
};
const texteBien = (b) => norm([b.titre, b.description, (b.atouts || []).join(' ')].join(' '));
const CLES = { 'Jardin': ['jardin', 'terrain'], 'Garage': ['garage'], 'Plain-pied': ['plain-pied', 'plain pied', 'de plain'], 'Terrasse': ['terrasse'], 'Piscine': ['piscine'], 'Dépendance': ['dependance', 'grange', 'atelier'], 'Cave': ['cave'], 'Cheminée': ['cheminee', 'insert', 'poele'], 'Sans travaux': ['aucun travaux', 'renove', 'sans travaux'], 'À rénover': ['renover', 'renovation', 'potentiel'], 'Vue dégagée': ['vue'], 'Proche commerces': ['commerces', 'centre'], 'Proche écoles': ['ecole', 'college'], 'Calme': ['calme'] };

export function score(b, a) {
  if (!bienProposable(b) || a.statut !== 'actif') return null;
  if (!typeOk(b.type, a.types)) return null;
  const raisons = [], alertes = [];
  let s = 0, max = 0;
  // budget
  max += 30;
  if (a.budget_max && b.prix) {
    const r = b.prix / a.budget_max;
    if (r <= 1) { s += 30; raisons.push('dans le budget'); }
    else if (r <= 1.1) { s += 18; alertes.push(Math.round((r - 1) * 100) + ' % au-dessus du budget'); }
    else if (r <= 1.2) { s += 6; alertes.push(Math.round((r - 1) * 100) + ' % au-dessus du budget'); }
    else return null;
    if (a.budget_min && b.prix < a.budget_min * 0.7) { s -= 8; alertes.push('bien en dessous de sa gamme'); }
  } else { s += 14; alertes.push('budget à préciser'); }
  // localisation
  max += 26;
  if ((a.communes || []).length) {
    if (communeMatch(b.commune, a.communes)) { s += 26; raisons.push(b.commune); }
    else {
      const sb = secteurDe(b.commune);
      const sa = a.communes.map(secteurDe).filter(Boolean);
      if (sb && sa.includes(sb)) { s += 11; alertes.push('autre commune du secteur'); }
      else if (sb && sa.length) return null;
      else { s += 6; alertes.push('secteur à vérifier'); }
    }
  } else { s += 12; alertes.push('secteur à préciser'); }
  // chambres / pièces
  max += 14;
  if (a.chambres_min) {
    if (b.chambres == null) s += 7;
    else if (b.chambres >= a.chambres_min) { s += 14; raisons.push(plur(b.chambres, 'chambre')); }
    else if (b.chambres === a.chambres_min - 1) { s += 5; alertes.push('une chambre de moins'); }
  } else if (a.pieces_min) {
    if (b.pieces == null) s += 7; else if (b.pieces >= a.pieces_min) { s += 14; raisons.push(plur(b.pieces, 'pièce')); }
  } else s += 8;
  // surface
  max += 12;
  if (a.surface_min) {
    if (b.surface == null) s += 6;
    else if (b.surface >= a.surface_min) { s += 12; raisons.push(m2(b.surface)); }
    else if (b.surface >= a.surface_min * 0.9) { s += 6; alertes.push('surface un peu juste'); }
  } else s += 7;
  // terrain
  max += 8;
  if (a.terrain_min) {
    if (b.terrain >= a.terrain_min) { s += 8; raisons.push(m2(b.terrain) + ' de terrain'); }
    else if (b.terrain) alertes.push('terrain plus petit');
  } else s += 5;
  // critères
  max += 10;
  if ((a.criteres || []).length) {
    const t = texteBien(b);
    const ok = a.criteres.filter((c) => (CLES[c] || [norm(c)]).some((k) => t.includes(k)));
    s += Math.round((10 * ok.length) / a.criteres.length);
    ok.slice(0, 3).forEach((c) => raisons.push(c.toLowerCase()));
  } else s += 6;
  const pct = Math.max(0, Math.min(100, Math.round((100 * s) / max)));
  if (pct < 45) return null;
  return { score: pct, raisons, alertes, niveau: pct >= 78 ? 'Très compatible' : pct >= 60 ? 'Compatible' : 'À tenter' };
}

export function acquereursPour(bien) {
  return DB.acquereurs
    .map((a) => ({ a, c: byId('contacts', a.contact_id), m: score(bien, a), p: DB.propositions.find((p) => p.bien_id === bien.id && p.acquereur_id === a.id) }))
    .filter((x) => x.m && x.c)
    .sort((x, y) => y.m.score - x.m.score);
}
export function biensPour(a) {
  return DB.biens
    .map((b) => ({ b, m: score(b, a), p: DB.propositions.find((p) => p.bien_id === b.id && p.acquereur_id === a.id) }))
    .filter((x) => x.m)
    .sort((x, y) => (x.b.origine === 'mandat' ? -1 : 0) - (y.b.origine === 'mandat' ? -1 : 0) || y.m.score - x.m.score);
}
export const besoinMandatRecherche = (b, a) => b.origine === 'autre_agence' && a.mandat_recherche !== 'signe';

// ---------- résumés ----------
export function specs(b) {
  if (!b) return '';
  if (b.type === 'Terrain') return b.terrain ? m2(b.terrain) + ' de terrain' : 'Terrain';
  return [b.surface && m2(b.surface), b.pieces && b.pieces + ' p.', b.chambres && b.chambres + ' ch.', b.terrain && m2(b.terrain) + ' terrain'].filter(Boolean).join(' · ');
}
export function titreBien(b) { return b ? b.titre || [b.type, b.commune && 'à ' + b.commune].filter(Boolean).join(' ') : ''; }
export function resumeProjet(a) {
  if (!a) return '';
  const t = (a.types || []).join(' / ') || 'Bien';
  const parts = [t];
  if (a.budget_max) parts.push((a.budget_min ? eur(a.budget_min) + ' à ' : 'jusqu’à ') + eur(a.budget_max));
  if ((a.communes || []).length) parts.push(a.communes.slice(0, 3).join(', ') + (a.communes.length > 3 ? '…' : ''));
  if (a.chambres_min) parts.push(a.chambres_min + ' ch. min');
  if (a.surface_min) parts.push(m2(a.surface_min) + ' min');
  return parts.join(' · ');
}
export const docsDuBien = (id) => DB.documents.filter((d) => d.bien_id === id);
export function docsManquants(id) { return docsDuBien(id).filter((d) => d.statut === 'a_demander' || d.statut === 'demande'); }

// ---------- messages types (modifiables dans les réglages) ----------
export const MODELES_DEFAUT = {
  rappel_absent: 'Bonjour {prenom}, Corentin Cron, conseiller Laforêt. J’ai essayé de vous joindre suite à votre demande sur mon site. Quand puis-je vous rappeler ?',
  proposition: 'Bonjour {prenom}, un bien qui correspond à votre recherche : {bien}, {specs}, {prix}. {lien}\nJe vous le fais visiter quand vous voulez. Corentin, Laforêt',
  mandat_recherche: 'Bonjour {prenom}, pour multiplier vos chances, je peux aussi vous présenter les biens des autres agences du secteur. Il suffit de signer un mandat de recherche : gratuit, et il ne vous engage pas à acheter. Je vous l’envoie ?',
  point_acquereur: 'Bonjour {prenom}, je fais le point sur votre recherche : toujours sur {projet} ? Votre budget ou vos critères ont-ils évolué ? Corentin, Laforêt',
  documents: 'Bonjour {prenom}, pour avancer sur la vente de votre bien à {commune}, il me manque encore : {documents}. Vous pouvez me les envoyer en photo ici. Merci ! Corentin',
  suivi_estimation: 'Bonjour {prenom}, je reviens vers vous suite à l’estimation de votre bien à {commune}. Avez-vous avancé dans votre réflexion ? Je reste disponible pour en parler. Corentin, Laforêt',
  demande_offre: 'Bonjour {prenom}, suite à votre visite de {bien}, qu’en avez-vous pensé ? Si vous souhaitez faire une offre, je vous prépare le document. Corentin',
  avis: 'Bonjour {prenom}, encore merci pour votre confiance pour la vente de votre bien. Si vous avez une minute, votre avis m’aide beaucoup : {lien_avis}\nCorentin, Laforêt',
  confirmation_rdv: 'Bonjour {prenom}, je vous confirme notre rendez-vous {date}. À bientôt, Corentin Cron, Laforêt',
  point_vendeur: 'Bonjour {prenom}, petit point sur la vente de votre bien à {commune} : {activite}. Je vous appelle cette semaine pour en parler ensemble ? Corentin, Laforêt',
};
export const MODELES_NOMS = {
  rappel_absent: 'Rappel sans réponse', proposition: 'Proposer un bien', mandat_recherche: 'Mandat de recherche', point_acquereur: 'Point acquéreur',
  documents: 'Documents à envoyer', suivi_estimation: 'Suivi d’estimation', demande_offre: 'Après une visite', avis: 'Demande d’avis Google', confirmation_rdv: 'Confirmation de RDV',
  point_vendeur: 'Point au vendeur',
};
export function activiteBien(id) {
  const props = DB.propositions.filter((p) => p.bien_id === id);
  const n = (st) => props.filter((p) => st.includes(p.statut)).length;
  const proposes = props.length, visites = n(['visite', 'offre']), offres = n(['offre']), interesses = n(['interesse', 'visite', 'offre']);
  const morceaux = [];
  if (proposes) morceaux.push(plur(proposes, 'acquéreur') + ' ' + (proposes > 1 ? 'ont' : 'a') + ' reçu le bien');
  if (visites) morceaux.push(plur(visites, 'visite'));
  if (offres) morceaux.push(plur(offres, 'offre'));
  const phrase = morceaux.length ? morceaux.join(', ') : 'je continue de le présenter à mes acquéreurs';
  return { proposes, visites, offres, interesses, phrase };
}
export function lienAvis() {
  const id = (DB.reglages && DB.reglages.google_place_id) || '';
  return id ? 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(id) : '';
}
export function message(cle, ctx = {}) {
  const modeles = { ...MODELES_DEFAUT, ...((DB.reglages && DB.reglages.modeles) || {}) };
  const c = ctx.contact || {};
  const b = ctx.bien || null;
  const vars = {
    prenom: c.prenom || '',
    bien: b ? titreBien(b) : '',
    specs: b ? specs(b) : '',
    prix: b && b.prix ? eur(b.prix) : '',
    lien: b && b.url ? b.url : '',
    commune: (b && b.commune) || ctx.commune || c.commune || '',
    documents: ctx.documents || '',
    projet: ctx.projet || '',
    date: ctx.date || '',
    activite: ctx.activite || (b ? activiteBien(b.id).phrase : ''),
    lien_avis: lienAvis(),
  };
  return (modeles[cle] || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] || '').replace(/Bonjour ,/, 'Bonjour,').replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').trim();
}

// ---------- assistant : ce qu'il faut faire maintenant ----------
export function suggestions() {
  const out = [];
  const actifs = DB.acquereurs.filter((a) => a.statut === 'actif');
  // 1. Acquéreurs pour les biens disponibles
  DB.biens.filter((b) => bienProposable(b) && b.origine !== 'autre_agence').forEach((b) => {
    const l = acquereursPour(b).filter((x) => !x.p && x.m.score >= 60);
    if (l.length) out.push({ k: 'match:' + b.id, prio: b.origine === 'mandat' ? 1 : 2, ic: 'target', titre: plur(l.length, 'acquéreur') + ' pour ' + titreBien(b), texte: l.slice(0, 3).map((x) => nom(x.c) + ' (' + x.m.score + ' %)').join(', '), action: { label: 'Proposer', href: '#/bien/' + b.id + '/acquereurs' } });
  });
  // 2. Mandat de recherche à faire signer (biens d'autres agences qui collent)
  actifs.forEach((a) => {
    if (a.mandat_recherche === 'signe') return;
    const autres = DB.biens.filter((b) => b.origine === 'autre_agence' && bienProposable(b) && score(b, a));
    if (autres.length) {
      const c = byId('contacts', a.contact_id);
      if (c) out.push({ k: 'mr:' + a.id, prio: 2, ic: 'lock', titre: 'Mandat de recherche pour ' + nom(c), texte: plur(autres.length, 'bien') + ' d’autres agences lui correspondent. Faites signer le mandat avant de les proposer.', action: { label: 'Voir le projet', href: '#/contact/' + c.id } });
    }
  });
  // 3. Projets mal renseignés
  actifs.forEach((a) => {
    const q = qualite(a);
    if (q.score < 55) {
      const c = byId('contacts', a.contact_id);
      if (c) out.push({ k: 'q:' + a.id, prio: 3, ic: 'edit', titre: 'Compléter le projet de ' + nom(c), texte: 'Projet renseigné à ' + q.score + ' %. À demander : ' + q.manque.slice(0, 3).map((k) => ({ budget: 'budget', types: 'type de bien', communes: 'secteur', chambres: 'chambres', surface: 'surface', financement: 'financement', delai: 'délai', mandat: 'mandat de recherche' }[k])).join(', ') + '.', action: { label: 'Compléter', href: '#/contact/' + c.id } });
    }
  });
  // 4. Acquéreurs sans nouvelles
  actifs.forEach((a) => {
    const c = byId('contacts', a.contact_id);
    if (!c) return;
    const der = c.dernier_contact || a.updated_at || a.created_at;
    if (joursDepuis(der) >= 21) out.push({ k: 'pt:' + a.id, prio: 4, ic: 'phone', titre: 'Prendre des nouvelles de ' + nom(c), texte: 'Sans contact depuis ' + joursDepuis(der) + ' jours. Son projet a peut-être bougé.', action: { label: 'Ouvrir', href: '#/contact/' + c.id } });
  });
  // 5. Documents vendeur manquants
  DB.biens.filter((b) => b.origine === 'mandat' && ['mandat', 'sous_offre', 'compromis'].includes(b.statut)).forEach((b) => {
    const m = docsManquants(b.id);
    if (m.length) out.push({ k: 'doc:' + b.id, prio: b.statut === 'mandat' ? 3 : 1, ic: 'doc', titre: plur(m.length, 'document') + ' à réunir · ' + titreBien(b), texte: m.slice(0, 4).map((d) => DOCS[d.kind] || d.kind).join(', ') + (m.length > 4 ? '…' : ''), action: { label: 'Demander', href: '#/bien/' + b.id + '/documents' } });
  });
  // 6. Échéance de mandat
  DB.biens.filter((b) => b.origine === 'mandat' && b.statut === 'mandat' && b.mandat_fin).forEach((b) => {
    const j = Math.round((new Date(b.mandat_fin) - today0()) / 864e5);
    if (j <= 30) out.push({ k: 'fin:' + b.id, prio: j < 0 ? 1 : 2, ic: 'clock', titre: (j < 0 ? 'Mandat expiré · ' : 'Mandat à renouveler · ') + titreBien(b), texte: j < 0 ? 'Expiré depuis ' + -j + ' jours.' : 'Fin dans ' + j + ' jours. Proposez le renouvellement, avec un point sur les visites.', action: { label: 'Ouvrir', href: '#/bien/' + b.id } });
  });
  // 7. Mandats sans visite depuis 30 jours
  DB.biens.filter((b) => b.origine === 'mandat' && b.statut === 'mandat').forEach((b) => {
    const props = DB.propositions.filter((p) => p.bien_id === b.id && ['visite', 'offre', 'interesse'].includes(p.statut));
    const der = props.reduce((m, p) => (p.updated_at > m ? p.updated_at : m), b.mandat_date || b.created_at);
    if (joursDepuis(der) >= 30 && joursDepuis(b.created_at) >= 30) out.push({ k: 'calme:' + b.id, prio: 4, ic: 'spark', titre: 'Pas de visite depuis 30 jours · ' + titreBien(b), texte: 'Faites le point avec le vendeur : prix, photos, annonce. ' + (acquereursPour(b).length ? 'Vous avez des acquéreurs à relancer dessus.' : 'Aucun acquéreur compatible dans le fichier.'), action: { label: 'Ouvrir', href: '#/bien/' + b.id } });
  });
  // 7 bis. Point régulier au vendeur (toutes les 2 semaines)
  DB.biens.filter((b) => b.origine === 'mandat' && ['mandat', 'sous_offre'].includes(b.statut) && b.vendeur_id).forEach((b) => {
    const dernier = DB.interactions.filter((i) => i.bien_id === b.id && i.meta && i.meta.cle === 'point_vendeur').reduce((m, i) => (i.created_at > m ? i.created_at : m), '');
    const depuis = joursDepuis(dernier || b.mandat_date || b.created_at);
    const v = byId('contacts', b.vendeur_id);
    if (v && depuis >= 14) out.push({ k: 'pv:' + b.id, prio: 3, ic: 'phone', titre: 'Point au vendeur · ' + titreBien(b), texte: (dernier ? 'Dernier point il y a ' + depuis + ' jours. ' : 'Aucun point envoyé depuis le mandat. ') + 'Un vendeur informé reste un vendeur fidèle : ' + activiteBien(b.id).phrase + '.', action: { label: 'Envoyer le point', href: '#/bien/' + b.id + '/vendeur' } });
  });
  // 8. Avis Google
  DB.avis.filter((a) => a.statut === 'a_demander').forEach((a) => {
    const c = byId('contacts', a.contact_id);
    if (c) out.push({ k: 'avis:' + a.id, prio: 2, ic: 'star', titre: 'Demander un avis Google à ' + nom(c), texte: 'La vente est faite : c’est le meilleur moment pour demander.', action: { label: 'Demander', href: '#/avis' } });
  });
  // 9. Estimations faites sans suite
  DB.estimations.filter((e) => e.statut === 'faite').forEach((e) => {
    if (joursDepuis(e.updated_at) >= 14) {
      const c = byId('contacts', e.contact_id);
      out.push({ k: 'est:' + e.id, prio: 3, ic: 'house', titre: 'Estimation sans suite · ' + (c ? nom(c) : e.commune || ''), texte: 'Faite il y a ' + joursDepuis(e.updated_at) + ' jours. Un point marché peut relancer la discussion.', action: { label: 'Ouvrir', href: c ? '#/contact/' + c.id : '#/estimations' } });
    }
  });
  const vues = (DB.reglages && DB.reglages.suggestions_vues) || {};
  return out.filter((s) => !vues[s.k] || joursDepuis(vues[s.k]) >= 7).sort((a, b) => a.prio - b.prio);
}

// Repères de prix à partir de vos propres ventes et des biens en vente du même secteur
const mediane = (t) => (t.length ? t[Math.floor(t.length / 2)] : null);
export function reperes({ commune, type, surface }) {
  const sect = secteurDe(commune);
  const memeType = (b) => !type || norm(b.type) === norm(type);
  const ventes = DB.biens.filter((b) => b.statut === 'vendu' && b.prix_vente && b.surface && memeType(b));
  const locales = ventes.filter((b) => sect && secteurDe(b.commune) === sect);
  const base = locales.length >= 2 ? locales : ventes;
  const pm2 = base.map((b) => b.prix_vente / b.surface).sort((a, b) => a - b);
  const marche = DB.biens.filter((b) => ['mandat', 'disponible', 'sous_offre'].includes(b.statut) && b.prix && b.surface && memeType(b) && sect && secteurDe(b.commune) === sect);
  const pm2m = marche.map((b) => b.prix / b.surface).sort((a, b) => a - b);
  const med = mediane(pm2);
  return {
    secteur: sect === 'saumur' ? 'Saumurois' : sect === 'nord79' ? 'Nord Deux-Sèvres' : null, local: locales.length >= 2, n: base.length,
    mediane: med, min: pm2[0], max: pm2[pm2.length - 1], valeur: surface && med ? Math.round((med * surface) / 1000) * 1000 : null,
    marche: marche.length, medMarche: mediane(pm2m),
  };
}

// Relances : regroupement par échéance
export function groupesTaches(liste) {
  const t0 = today0(), t1 = addDays(t0, 1), t2 = addDays(t0, 2), t7 = addDays(t0, 7);
  const g = { retard: [], jour: [], demain: [], semaine: [], plus: [] };
  liste.forEach((t) => {
    const d = new Date(t.echeance);
    if (d < t0) g.retard.push(t);
    else if (d < t1) g.jour.push(t);
    else if (d < t2) g.demain.push(t);
    else if (d < t7) g.semaine.push(t);
    else g.plus.push(t);
  });
  return g;
}
export const ouvertes = () => DB.taches.filter((t) => !t.fait).sort((a, b) => new Date(a.echeance) - new Date(b.echeance) || a.priorite - b.priorite);
export const dues = () => { const fin = addDays(today0(), 1); return ouvertes().filter((t) => new Date(t.echeance) < fin); };
export function contactDeTache(t) { return t.contact_id ? byId('contacts', t.contact_id) : t.acquereur_id ? byId('contacts', (byId('acquereurs', t.acquereur_id) || {}).contact_id) : null; }
export function modeleDeTache(t) {
  const x = norm(t.titre);
  if (t.type === 'avis') return 'avis';
  if (t.type === 'document' || x.includes('document')) return 'documents';
  if (x.includes('estimation') || x.includes('point marche')) return 'suivi_estimation';
  if (t.type === 'offre' || x.includes('offre')) return 'demande_offre';
  if (t.type === 'rdv' || t.type === 'visite') return 'confirmation_rdv';
  if (t.acquereur_id) return 'point_acquereur';
  return 'rappel_absent';
}
export const doublon = (tel) => { const n = telNorm(tel); return n ? DB.contacts.find((c) => c.tel_norm === n || telNorm(c.tel) === n) : null; };
