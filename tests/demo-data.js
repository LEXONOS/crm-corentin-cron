// Données fictives pour tester l'espace pro en local (http://localhost/?demo). Jamais chargées en production.
import { BIENS } from './demo-biens.js';

let n = 0;
const id = (p) => p + '-' + (++n).toString(36).padStart(4, '0');
const H = 3600e3, J = 24 * H;
const t = (ms) => new Date(Date.now() + ms).toISOString();
const jour = (j, h = 9, m = 0) => { const d = new Date(); d.setDate(d.getDate() + j); d.setHours(h, m, 0, 0); return d.toISOString(); };
const tel = (s) => s.replace(/\D/g, '');

export function charger(DB) {
  const biens = BIENS.map((b) => ({ ...b, created_at: t(-40 * J), updated_at: t(-3 * J), vendeur_id: null }));
  const mandats = biens.filter((b) => b.origine === 'mandat' && b.statut === 'mandat');
  mandats.forEach((b, i) => { b.mandat_numero = 'M-' + (2410 + i); b.mandat_type = i % 3 ? 'Simple' : 'Exclusif'; b.mandat_date = jour(-20 - i * 9).slice(0, 10); b.mandat_fin = jour(70 - i * 9).slice(0, 10); });
  const C = (prenom, nom_, t_, extra = {}) => ({ id: id('c'), prenom, nom: nom_, tel: t_, tel_norm: tel(t_), email: null, adresse: null, commune: null, roles: [], statut: 'en_cours', source: null, notes: null, tags: [], dernier_contact: t(-2 * J), created_at: t(-10 * J), updated_at: t(-2 * J), ...extra });
  const contacts = [
    C('Élodie', 'Martin', '06 12 34 56 78', { roles: ['vendeur'], statut: 'nouveau', source: 'site · demande d’estimation', commune: 'Bagneux', created_at: t(-35 * 60e3), dernier_contact: t(-35 * 60e3) }),
    C('Thomas', null, '07 81 22 90 14', { roles: ['acquereur'], statut: 'nouveau', source: 'site · demande de visite', created_at: t(-3 * H), dernier_contact: t(-3 * H) }),
    C(null, null, '06 45 10 77 32', { roles: ['prospect'], statut: 'nouveau', source: 'site · demande de rappel', created_at: t(-26 * H), dernier_contact: t(-26 * H) }),
    C('Julie', 'Bernard', '06 98 76 54 32', { roles: ['acquereur'], statut: 'chaud', email: 'julie.bernard@exemple.fr', commune: 'Saumur', dernier_contact: t(-4 * J) }),
    C('Marc', 'Petit', '07 66 55 44 33', { roles: ['acquereur'], statut: 'en_cours', dernier_contact: t(-26 * J) }),
    C('Sophie', 'Durand', '06 11 22 33 44', { roles: ['vendeur'], statut: 'client', commune: 'Bressuire', email: 'sophie.durand@exemple.fr' }),
    C('Pierre', 'Moreau', '06 22 33 44 55', { roles: ['vendeur'], statut: 'client', commune: 'Thouars' }),
    C('Claire', 'Lefebvre', '07 12 12 12 12', { roles: ['acquereur'], statut: 'en_cours', dernier_contact: t(-8 * J) }),
    C('Nicolas', 'Garnier', '06 70 80 90 10', { roles: ['vendeur'], statut: 'en_cours', commune: 'Distré' }),
    C('Anne', 'Roux', '06 31 41 59 26', { roles: ['vendeur'], statut: 'client', commune: 'Faye-l’Abbesse' }),
  ];
  const [elodie, thomas, inconnu, julie, marc, sophie, pierre, claire, nicolas, anne] = contacts;
  const bressuire = biens.find((b) => b.ref === '38001'); bressuire.vendeur_id = sophie.id;
  const thouars = biens.find((b) => b.ref === '39460'); thouars.vendeur_id = pierre.id;
  const breze = biens.find((b) => b.ref === '36074');
  const vendu = biens.find((b) => b.ref === 'VENTE-01'); vendu.vendeur_id = anne.id;

  const A = (c, extra) => ({ id: id('a'), contact_id: c.id, statut: 'actif', types: [], budget_min: null, budget_max: null, surface_min: null, chambres_min: null, pieces_min: null, terrain_min: null, communes: [], criteres: [], financement: 'inconnu', apport: null, delai: null, mandat_recherche: 'non', mandat_recherche_date: null, mandat_recherche_fin: null, notes: null, source: 'site', created_at: t(-9 * J), updated_at: t(-4 * J), ...extra });
  const acquereurs = [
    A(julie, { types: ['Maison'], budget_max: 240000, communes: ['Bressuire', 'Faye-l’Abbesse', 'Saint-Varent'], chambres_min: 4, surface_min: 140, criteres: ['Jardin', 'Garage'], financement: 'accord', delai: 'Moins de 3 mois', mandat_recherche: 'signe', mandat_recherche_date: jour(-12).slice(0, 10), mandat_recherche_fin: jour(78).slice(0, 10) }),
    A(marc, { types: ['Maison'], budget_max: 200000, communes: ['Saumur', 'Distré', 'Les Ulmes'], chambres_min: 3, financement: 'en_cours' }),
    A(thomas, { types: ['Maison'], budget_max: 254969, communes: ['Brézé'], notes: 'Projet déduit de la demande de visite : à compléter au téléphone.' }),
    A(claire, { types: ['Maison', 'Appartement'], budget_max: 130000, communes: ['Thouars'], chambres_min: 2, financement: 'cash', delai: 'Dès que possible' }),
  ];
  const [aJulie, aMarc, aThomas] = acquereurs;

  const L = (kind, c, data, extra = {}) => ({ id: id('l'), kind, tel: c.tel, tel_norm: c.tel_norm, prenom: c.prenom, email: null, message: null, data, page: '/', statut: 'traite', contact_id: c.id, created_at: c.created_at, ...extra });
  const leads = [
    L('estimation', elodie, { type: 'Maison', commune: 'Bagneux', surface: '120', terrain: '650', pieces: '5', chambres: '3', etat: 'Bon état', atouts: ['Jardin', 'Garage'], delai: 'Dans les 3 mois' }, { message: 'Nous déménageons pour le travail en mars.', page: '/estimation/' }),
    L('visite', thomas, { ref: '36074', titre: breze.titre, commune: 'Brézé' }, { page: '/biens/maison-breze-190-m2-52335111/' }),
    L('rappel', inconnu, { quand: 'En fin de journée' }, { page: '/vendre/' }),
  ];
  const T = (titre, extra) => ({ id: id('t'), titre, type: 'relance', echeance: jour(0, 9), heure_fixe: false, duree_min: null, fait: false, fait_le: null, contact_id: null, bien_id: null, acquereur_id: null, estimation_id: null, lieu: null, notes: null, auto: false, cle: null, priorite: 2, created_at: t(-2 * J), updated_at: t(-2 * J), ...extra });
  const taches = [
    T('Rappeler Élodie · demande d’estimation', { type: 'appel', echeance: t(-35 * 60e3), contact_id: elodie.id, auto: true, cle: 'lead:' + leads[0].id, priorite: 1, notes: 'Estimation demandée : Maison, Bagneux, 120 m², Dans les 3 mois' }),
    T('Rappeler Thomas · demande de visite', { type: 'appel', echeance: t(-3 * H), contact_id: thomas.id, acquereur_id: aThomas.id, bien_id: breze.id, auto: true, cle: 'lead:' + leads[1].id, priorite: 1 }),
    T('Rappeler 06 45 10 77 32 · demande de rappel', { type: 'appel', echeance: t(-26 * H), contact_id: inconnu.id, auto: true, cle: 'lead:' + leads[2].id, priorite: 1 }),
    T('Relancer Marc · proposer un bien', { echeance: jour(-2, 9), contact_id: marc.id, acquereur_id: aMarc.id }),
    T('Relancer Sophie · documents à envoyer', { type: 'document', echeance: jour(0, 9), contact_id: sophie.id, bien_id: bressuire.id }),
    T('Visite · Maison de ville proche de la place Lavaul · Claire', { type: 'visite', echeance: jour(0, 17, 30), heure_fixe: true, duree_min: 45, contact_id: claire.id, bien_id: thouars.id, lieu: 'Thouars' }),
    T('Estimation · Nicolas Garnier · Distré', { type: 'estimation', echeance: jour(1, 10), heure_fixe: true, duree_min: 60, contact_id: nicolas.id, lieu: 'Distré', auto: true }),
    T('Préparer la signature de l’acte · Bressuire', { type: 'rdv', echeance: jour(3, 9), bien_id: bressuire.id, contact_id: sophie.id, auto: true }),
    T('Point marché · Nicolas Garnier', { echeance: jour(12, 10), contact_id: nicolas.id, auto: true }),
    T('Envoyer le compte rendu de visite', { fait: true, fait_le: t(-1 * J), contact_id: pierre.id, bien_id: thouars.id }),
  ];
  const estimations = [
    { id: id('e'), contact_id: elodie.id, bien_id: null, statut: 'a_planifier', date_rdv: null, adresse: null, commune: 'Bagneux', type: 'Maison', surface: 120, terrain: 650, pieces: 5, chambres: 3, etat: 'Bon état', atouts: ['Jardin', 'Garage'], prix_bas: null, prix_haut: null, prix_conseille: null, motivation: 'Mutation', delai: 'Moins de 3 mois', concurrence: null, notes: 'Nous déménageons pour le travail en mars.', source: 'site', ia: null, created_at: t(-35 * 60e3), updated_at: t(-35 * 60e3) },
    { id: id('e'), contact_id: nicolas.id, bien_id: null, statut: 'planifiee', date_rdv: jour(1, 10), adresse: '12 rue des Vignes', commune: 'Distré', type: 'Maison', surface: 135, terrain: 900, pieces: 6, chambres: 4, etat: 'Rafraîchissement', atouts: ['Jardin'], motivation: 'Achat d’un autre bien', delai: '3 à 6 mois', source: 'Saisie', created_at: t(-5 * J), updated_at: t(-2 * J) },
    { id: id('e'), contact_id: anne.id, bien_id: null, statut: 'faite', date_rdv: jour(-18, 14), commune: 'Faye-l’Abbesse', type: 'Maison', surface: 110, pieces: 5, chambres: 3, prix_bas: 105000, prix_haut: 118000, prix_conseille: 112000, motivation: 'Retraite', delai: 'Pas pressé', source: 'Saisie', created_at: t(-25 * J), updated_at: t(-18 * J) },
  ];
  const propositions = [
    { id: id('p'), bien_id: breze.id, acquereur_id: aThomas.id, statut: 'interesse', score: 74, canal: 'site', proposee_le: null, retour: 'A demandé une visite depuis le site', created_at: t(-3 * H), updated_at: t(-3 * H) },
    { id: id('p'), bien_id: bressuire.id, acquereur_id: aJulie.id, statut: 'visite', score: 92, canal: 'wa', proposee_le: t(-6 * J), retour: null, created_at: t(-6 * J), updated_at: t(-2 * J) },
  ];
  const documents = [];
  mandats.forEach((b) => {
    const kinds = b.type === 'Terrain' ? ['erp', 'bornage', 'urbanisme', 'taxe_fonciere', 'titre_propriete', 'plans'] : b.type === 'Local' ? ['dpe', 'erp', 'amiante', 'electricite', 'taxe_fonciere', 'titre_propriete', 'bail', 'plans'] : ['dpe', 'erp', 'amiante', 'plomb', 'electricite', 'gaz', 'termites', 'assainissement', 'taxe_fonciere', 'titre_propriete', 'plans', 'factures_travaux'];
    kinds.forEach((k, i) => documents.push({ id: id('d'), bien_id: b.id, kind: k, statut: b === bressuire ? (i < 7 ? 'recu' : i < 9 ? 'demande' : 'a_demander') : 'recu', demande_le: b === bressuire && i >= 7 ? t(-6 * J) : null, recu_le: null }));
  });
  const avis = [{ id: id('v'), contact_id: anne.id, bien_id: vendu.id, statut: 'a_demander', demande_le: null, relance_le: null, recu_le: null, created_at: t(-2 * J), updated_at: t(-2 * J) }];
  const interactions = [
    { id: id('i'), contact_id: elodie.id, bien_id: null, kind: 'lead', resume: 'Estimation demandée : Maison, Bagneux, 120 m², Dans les 3 mois', meta: {}, created_at: t(-35 * 60e3) },
    { id: id('i'), contact_id: julie.id, bien_id: bressuire.id, kind: 'message', resume: 'WhatsApp · Proposer un bien', meta: { canal: 'wa', cle: 'proposition', texte: 'Bonjour Julie, un bien qui correspond à votre recherche…' }, created_at: t(-6 * J) },
    { id: id('i'), contact_id: julie.id, bien_id: null, kind: 'appel', resume: 'Appel · joint · accord de prêt reçu, veut visiter vite', meta: {}, created_at: t(-4 * J) },
  ];
  Object.assign(DB, {
    contacts, acquereurs, biens, documents, estimations, taches, interactions, propositions, avis, leads,
    reglages: { google_place_id: 'ChIJ-ecJjBucB0gRMk3BF-VQrRQ', site_url: 'https://vendre-maison-saumur.fr' },
    membres: [], moi: { nom: 'Corentin Cron', role: 'admin', email: 'demo@local', user_id: 'demo' }, charge: true,
  });
}
