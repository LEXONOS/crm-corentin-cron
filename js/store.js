// Données : chargement, écriture, temps réel. Tout passe par la session de l'utilisateur (RLS + code vérifié).
import { CONFIG, toast } from './core.js';

export const sb = window.supabase.createClient(CONFIG.url, CONFIG.key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'cc-crm-auth' },
});

export const TABLES = {
  contacts: 'cc_contacts', acquereurs: 'cc_acquereurs', biens: 'cc_biens', documents: 'cc_documents',
  estimations: 'cc_estimations', taches: 'cc_taches', interactions: 'cc_interactions',
  propositions: 'cc_propositions', avis: 'cc_avis', leads: 'cc_leads', pistes: 'cc_pistes',
};

export const DB = {
  contacts: [], acquereurs: [], biens: [], documents: [], estimations: [], taches: [], interactions: [],
  propositions: [], avis: [], leads: [], pistes: [], reglages: {}, pigeConfig: {}, membres: [], moi: null, charge: false,
};

// Mode démonstration (local uniquement) : données en mémoire, aucune écriture réelle
export const DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('demo');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now());

function erreur(e, quoi) {
  console.error(quoi, e);
  const m = (e && (e.message || e.error_description)) || String(e);
  toast((quoi ? quoi + ' : ' : '') + (/JWT|aal|permission|policy/i.test(m) ? 'session expirée, reconnectez-vous.' : m), 'err', 5200);
}

async function lire(table, q) {
  const { data, error } = await q(sb.from(table).select('*'));
  if (error) throw error;
  return data || [];
}

export async function loadAll() {
  if (DEMO) { DB.charge = true; return; }
  const depuis = new Date(Date.now() - 60 * 864e5).toISOString();
  const [contacts, acquereurs, biens, documents, estimations, taches, interactions, propositions, avis, leads, pistes, pcfg, reg, membres] = await Promise.all([
    lire('cc_contacts', (q) => q.order('created_at', { ascending: false }).limit(3000)),
    lire('cc_acquereurs', (q) => q.order('created_at', { ascending: false })),
    lire('cc_biens', (q) => q.order('created_at', { ascending: false })),
    lire('cc_documents', (q) => q),
    lire('cc_estimations', (q) => q.order('created_at', { ascending: false })),
    lire('cc_taches', (q) => q.or('fait.eq.false,fait_le.gt.' + depuis).order('echeance', { ascending: true }).limit(3000)),
    lire('cc_interactions', (q) => q.order('created_at', { ascending: false }).limit(1500)),
    lire('cc_propositions', (q) => q.order('created_at', { ascending: false })),
    lire('cc_avis', (q) => q.order('created_at', { ascending: false })),
    lire('cc_leads', (q) => q.order('created_at', { ascending: false }).limit(300)),
    lire('cc_pistes', (q) => q.order('score', { ascending: false }).limit(2000)),
    lire('cc_pige_config', (q) => q.eq('id', 1)),
    lire('cc_reglages', (q) => q.eq('id', 1)),
    lire('cc_membres', (q) => q),
  ]);
  Object.assign(DB, { contacts, acquereurs, biens, documents, estimations, taches, interactions, propositions, avis, leads, pistes, membres });
  DB.reglages = (reg[0] && reg[0].data) || {};
  DB.pigeConfig = pcfg[0] || {};
  DB.charge = true;
}

export const byId = (key, id) => DB[key].find((x) => x.id === id) || null;

export async function insert(key, row, { silencieux } = {}) {
  const r = { ...row };
  if (DEMO) {
    const now = new Date().toISOString();
    const x = { id: uid(), created_at: now, updated_at: now, ...r };
    DB[key].unshift(x);
    return x;
  }
  const { data, error } = await sb.from(TABLES[key]).insert(r).select().single();
  if (error) { if (!silencieux) erreur(error, 'Enregistrement impossible'); throw error; }
  DB[key].unshift(data);
  return data;
}

export async function update(key, id, patch, { silencieux } = {}) {
  const i = DB[key].findIndex((x) => x.id === id);
  const avant = i >= 0 ? { ...DB[key][i] } : null;
  if (i >= 0) DB[key][i] = { ...DB[key][i], ...patch };
  if (DEMO) return DB[key][i];
  const { data, error } = await sb.from(TABLES[key]).update(patch).eq('id', id).select().single();
  if (error) {
    if (i >= 0 && avant) DB[key][i] = avant;
    if (!silencieux) erreur(error, 'Modification impossible');
    throw error;
  }
  if (i >= 0) DB[key][i] = data;
  return data;
}

export async function remove(key, id) {
  const i = DB[key].findIndex((x) => x.id === id);
  const avant = i >= 0 ? DB[key][i] : null;
  if (i >= 0) DB[key].splice(i, 1);
  if (DEMO) return;
  const { error } = await sb.from(TABLES[key]).delete().eq('id', id);
  if (error) { if (avant) DB[key].splice(i, 0, avant); erreur(error, 'Suppression impossible'); throw error; }
}

// Suppression de toutes les lignes liées (ex. demandes du site d'un contact supprimé : droit à l'effacement)
export async function removeWhere(key, col, val) {
  DB[key] = DB[key].filter((x) => x[col] !== val);
  if (DEMO) return;
  const { error } = await sb.from(TABLES[key]).delete().eq(col, val);
  if (error) { erreur(error, 'Suppression impossible'); throw error; }
}

export async function upsertDocs(rows) {
  if (DEMO) {
    rows.forEach((r) => {
      const x = DB.documents.find((d) => d.bien_id === r.bien_id && d.kind === r.kind);
      if (x) Object.assign(x, r); else DB.documents.push({ id: uid(), ...r });
    });
    return;
  }
  const { data, error } = await sb.from('cc_documents').upsert(rows, { onConflict: 'bien_id,kind' }).select();
  if (error) { erreur(error, 'Documents'); throw error; }
  (data || []).forEach((d) => {
    const i = DB.documents.findIndex((x) => x.id === d.id || (x.bien_id === d.bien_id && x.kind === d.kind));
    if (i >= 0) DB.documents[i] = d; else DB.documents.push(d);
  });
}

export async function saveReglages(patch) {
  DB.reglages = { ...DB.reglages, ...patch };
  if (DEMO) return;
  const { error } = await sb.from('cc_reglages').upsert({ id: 1, data: DB.reglages });
  if (error) { erreur(error, 'Réglages'); throw error; }
}

export async function rafraichir(keys) {
  if (DEMO) return;
  const depuis = new Date(Date.now() - 60 * 864e5).toISOString();
  const q = {
    contacts: () => lire('cc_contacts', (x) => x.order('created_at', { ascending: false }).limit(3000)),
    acquereurs: () => lire('cc_acquereurs', (x) => x.order('created_at', { ascending: false })),
    biens: () => lire('cc_biens', (x) => x.order('created_at', { ascending: false })),
    documents: () => lire('cc_documents', (x) => x),
    estimations: () => lire('cc_estimations', (x) => x.order('created_at', { ascending: false })),
    taches: () => lire('cc_taches', (x) => x.or('fait.eq.false,fait_le.gt.' + depuis).order('echeance', { ascending: true }).limit(3000)),
    interactions: () => lire('cc_interactions', (x) => x.order('created_at', { ascending: false }).limit(1500)),
    propositions: () => lire('cc_propositions', (x) => x.order('created_at', { ascending: false })),
    avis: () => lire('cc_avis', (x) => x.order('created_at', { ascending: false })),
    leads: () => lire('cc_leads', (x) => x.order('created_at', { ascending: false }).limit(300)),
    pistes: () => lire('cc_pistes', (x) => x.order('score', { ascending: false }).limit(2000)),
  };
  const res = await Promise.all(keys.map((k) => q[k]().catch(() => null)));
  keys.forEach((k, i) => { if (res[i]) DB[k] = res[i]; });
}

// Temps réel : une demande arrive du site, une relance change sur un autre appareil
let canal = null, minuterie = null;
export function ecouter(onNouveauContact, onChangement) {
  if (DEMO || canal) return;
  canal = sb.channel('cc-crm')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cc_leads' }, (p) => {
      clearTimeout(minuterie);
      minuterie = setTimeout(async () => {
        await rafraichir(['leads', 'contacts', 'taches', 'acquereurs', 'estimations', 'propositions', 'interactions']);
        onNouveauContact && onNouveauContact(p.new);
      }, 900);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cc_taches' }, () => {
      clearTimeout(minuterie);
      minuterie = setTimeout(async () => { await rafraichir(['taches']); onChangement && onChangement(); }, 1200);
    })
    .subscribe();
}
export function arreterEcoute() { if (canal) { sb.removeChannel(canal); canal = null; } }

// Journal (historique d'un contact)
export async function noter(contact_id, kind, resume, meta = {}, bien_id = null) {
  try {
    await insert('interactions', { contact_id, kind, resume, meta, bien_id }, { silencieux: true });
    if (contact_id) await update('contacts', contact_id, { dernier_contact: new Date().toISOString() }, { silencieux: true });
  } catch (e) { /* le journal ne bloque jamais l'action principale */ }
}
