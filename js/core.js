// Outils communs : configuration, rendu HTML sûr, formats, liens d'appel, fenêtres, notifications
export const CONFIG = {
  url: 'https://fbmzlfrwxrzflfkazvmn.supabase.co',
  key: 'sb_publishable_xQPyWknVMumeYNDeG1_osA_D7BpSv9H',
  site: 'https://vendre-maison-saumur.fr',
  nomAppli: 'Espace pro · Corentin Cron',
  domaine: 'vendre-maison-saumur.fr',
};

// Identifiant de connexion : « corentin » suffit (complété en corentin@vendre-maison-saumur.fr), une adresse e-mail marche aussi
export const identifiant = (v) => { const s = String(v || '').trim().toLowerCase().replace(/\s+/g, ''); return s && !s.includes('@') ? s + '@' + CONFIG.domaine : s; };
export const idCourt = (e) => (e && e.endsWith('@' + CONFIG.domaine) ? e.slice(0, -CONFIG.domaine.length - 1) : e || '');
// Un code d'accès ressemble à 3F7A2-91BC0 (10 caractères, tiret facultatif)
export const ressembleCode = (v) => { const c = String(v || '').replace(/[^a-z0-9]/gi, '').toUpperCase(); return c.length === 10 && /^[0-9A-FOIL]+$/.test(c); };
export function forceMdp(v) {
  const s = String(v || '');
  let n = 0;
  if (s.length >= 10) n++;
  if (s.length >= 14) n++;
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) n++;
  if (/\d/.test(s)) n++;
  if (/[^A-Za-z0-9]/.test(s)) n++;
  return s.length < 10 ? { n: 0, txt: s ? 'Trop court (10 caractères minimum)' : '' } : n <= 2 ? { n: 1, txt: 'Correct' } : n <= 3 ? { n: 2, txt: 'Bon' } : { n: 3, txt: 'Solide' };
}

// ---------- rendu HTML échappé ----------
export const raw = (s) => ({ __raw: s == null ? '' : String(s) });
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(val).join('') : v && v.__raw != null ? v.__raw : esc(v));
export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += val(vals[i]) + strings[i + 1];
  return raw(out);
}
export const $ = (s, c = document) => c.querySelector(s);
export const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
export function mount(el, view) { el.innerHTML = view && view.__raw != null ? view.__raw : val(view); }

// ---------- formats ----------
const nbsp = ' ';
export const nb = (n) => (n == null || n === '' || isNaN(n) ? '' : Math.round(Number(n)).toLocaleString('fr-FR').replace(/\s/g, nbsp));
export const eur = (n) => (n == null || n === '' ? '' : nb(n) + nbsp + '€');
export const keur = (n) => (n == null ? '' : n >= 1e6 ? (n / 1e6).toFixed(2).replace('.', ',') + nbsp + 'M€' : Math.round(n / 1000) + nbsp + 'k€');
export const m2 = (n) => (n == null || n === '' ? '' : nb(n) + nbsp + 'm²');
export const plur = (n, s, p) => n + ' ' + (n > 1 ? p || s + 's' : s);
export const nom = (c) => (c ? [c.prenom, c.nom].filter(Boolean).join(' ') || c.tel || 'Sans nom' : '');
export const initiales = (c) => {
  const t = [c && c.prenom, c && c.nom].filter(Boolean).join(' ').trim();
  if (!t) return '#';
  return t.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
};
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
export const telNorm = (t) => {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('0033') && d.length === 13) d = '0' + d.slice(4);
  else if (d.startsWith('33') && d.length === 11) d = '0' + d.slice(2);
  return d;
};
export const telAff = (t) => {
  const d = telNorm(t);
  return d.length === 10 ? d.replace(/(\d{2})(?=\d)/g, '$1 ').trim() : t || '';
};
export const telIntl = (t) => {
  const d = telNorm(t);
  if (d.length === 10 && d[0] === '0') return '33' + d.slice(1);
  return d;
};
export const hrefTel = (t) => 'tel:' + (telNorm(t) || '');
export const hrefWa = (t, msg) => 'https://wa.me/' + telIntl(t) + (msg ? '?text=' + encodeURIComponent(msg) : '');
export const hrefSms = (t, msg) => 'sms:' + telNorm(t) + (msg ? '?&body=' + encodeURIComponent(msg) : '');
export const hrefMail = (e, sujet, msg) => 'mailto:' + (e || '') + '?subject=' + encodeURIComponent(sujet || '') + '&body=' + encodeURIComponent(msg || '');

// ---------- dates ----------
export const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const sameDay = (a, b) => a && b && new Date(a).toDateString() === new Date(b).toDateString();
export const isoDate = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
export const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const dateCourte = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '');
export const dateLongue = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
export const dateMois = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '');
export function jourRel(d) {
  if (!d) return '';
  const j = Math.round((new Date(new Date(d).toDateString()) - today0()) / 864e5);
  if (j === 0) return "aujourd'hui";
  if (j === -1) return 'hier';
  if (j === 1) return 'demain';
  if (j < 0 && j > -7) return 'il y a ' + -j + ' j';
  if (j > 0 && j < 7) return new Date(d).toLocaleDateString('fr-FR', { weekday: 'long' });
  return dateCourte(d);
}
export function ilya(d) {
  if (!d) return '';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return 'il y a ' + Math.floor(s / 60) + ' min';
  if (s < 86400) return 'il y a ' + Math.floor(s / 3600) + ' h';
  const j = Math.floor(s / 86400);
  if (j < 30) return 'il y a ' + j + ' j';
  if (j < 365) return 'il y a ' + Math.floor(j / 30) + ' mois';
  return 'il y a ' + Math.floor(j / 365) + ' an' + (j >= 730 ? 's' : '');
}
export const joursDepuis = (d) => (d ? Math.floor((Date.now() - new Date(d)) / 864e5) : Infinity);

// ---------- icônes ----------
const P = {
  home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2A5 5 0 0 1 21.5 19"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 20 3M16.5 6.5l2.5 2.5M14 9l2 2"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  star: '<path d="M12 2.6l2.85 5.9 6.5.9-4.7 4.55 1.13 6.45L12 17.3l-5.78 3.1 1.13-6.45L2.65 9.4l6.5-.9z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  wa: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
  sms: '<path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8l-4 4V5a1 1 0 0 1 1-1z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  arrow: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h5"/>',
  spark: '<path d="M12 2.5c.6 4.6 2.6 6.6 7.5 7.5-4.9.9-6.9 2.9-7.5 7.5-.6-4.6-2.6-6.6-7.5-7.5 4.9-.9 6.9-2.9 7.5-7.5z"/><path d="M19 15.5c.25 1.6.9 2.25 2.5 2.5-1.6.25-2.25.9-2.5 2.5-.25-1.6-.9-2.25-2.5-2.5 1.6-.25 2.25-.9 2.5-2.5z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  snooze: '<path d="M12 21a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z"/><path d="M9.5 9.5h5l-5 5h5"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  euro: '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10h10M4 14h10"/>',
  house: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
};
export const ic = (n, cls = 'ic') => raw(`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`);

// ---------- notifications à l'écran ----------
export function toast(msg, type = 'ok', ms = 3200) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast toast--' + type;
  t.textContent = msg;
  box.appendChild(t);
  requestAnimationFrame(() => t.classList.add('is-in'));
  setTimeout(() => { t.classList.remove('is-in'); setTimeout(() => t.remove(), 400); }, ms);
}

// ---------- fenêtre (modale sur ordinateur, feuille sur téléphone) ----------
let modalClose = null;
export function openModal(titre, body, opts = {}) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'mo' + (opts.large ? ' mo--large' : '');
  wrap.innerHTML = `<div class="mo__bg" data-mo-close></div><div class="mo__box" role="dialog" aria-modal="true" aria-label="${esc(titre)}">
    <div class="mo__head"><h2 class="mo__t">${esc(titre)}</h2><button class="icobtn" type="button" data-mo-close aria-label="Fermer">${ic('x').__raw}</button></div>
    <div class="mo__body"></div></div>`;
  mount(wrap.querySelector('.mo__body'), body);
  document.body.appendChild(wrap);
  document.body.classList.add('has-mo');
  requestAnimationFrame(() => wrap.classList.add('is-open'));
  const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-mo-close]')) closeModal(); });
  modalClose = () => { document.removeEventListener('keydown', onKey); wrap.classList.remove('is-open'); document.body.classList.remove('has-mo'); setTimeout(() => wrap.remove(), 250); modalClose = null; if (opts.onClose) opts.onClose(); };
  const f = wrap.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select');
  if (f && !opts.noFocus && window.matchMedia('(min-width: 900px)').matches) setTimeout(() => f.focus(), 60);
  return wrap;
}
export function closeModal() { if (modalClose) modalClose(); }

export function confirmer(question, oui = 'Confirmer', danger = false) {
  return new Promise((res) => {
    const w = openModal('Confirmation', html`<p class="mo__q">${question}</p><div class="row row--end"><button class="btn btn--ghost" type="button" data-mo-close>Annuler</button><button class="btn ${danger ? 'btn--danger' : 'btn--dark'}" type="button" data-oui>${oui}</button></div>`, { onClose: () => res(false), noFocus: true });
    w.querySelector('[data-oui]').addEventListener('click', () => { res(true); closeModal(); });
  });
}

// ---------- formulaires ----------
export function formData(form) {
  const o = {};
  new FormData(form).forEach((v, k) => {
    if (k.endsWith('[]')) { const kk = k.slice(0, -2); (o[kk] = o[kk] || []).push(v); }
    else o[k] = typeof v === 'string' ? v.trim() : v;
  });
  $$('input[type=checkbox][data-bool]', form).forEach((c) => { o[c.name] = c.checked; });
  return o;
}
export const intOrNull = (v) => { const n = parseInt(String(v == null ? '' : v).replace(/[^\d-]/g, ''), 10); return isNaN(n) ? null : n; };
export const numOrNull = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.').replace(/[^\d.-]/g, '')); return isNaN(n) ? null : n; };
export const nullIfEmpty = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
export const sel = (opts, cur) => opts.map(([v, l]) => html`<option value="${v}" ${String(v) === String(cur == null ? '' : cur) ? raw('selected') : ''}>${l}</option>`);
export const chipsCheck = (name, opts, cur = []) => opts.map((o) => html`<label class="chk"><input type="checkbox" name="${name}[]" value="${o}" ${cur.includes(o) ? raw('checked') : ''}><span>${o}</span></label>`);

export function copier(texte) {
  if (navigator.clipboard) return navigator.clipboard.writeText(texte).then(() => toast('Copié'), () => toast('Copie impossible', 'err'));
  const t = document.createElement('textarea'); t.value = texte; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); toast('Copié');
}
export function bip() {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    const o = a.createOscillator(); const g = a.createGain();
    o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.0001;
    o.connect(g); g.connect(a.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.12, a.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5);
    o.frequency.setValueAtTime(1175, a.currentTime + 0.18);
    o.stop(a.currentTime + 0.55);
  } catch (e) { /* silencieux */ }
}
