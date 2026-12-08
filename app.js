/* Omnisoft Gym v2 — vanilla JS + Supabase, mobile-first */
(() => {
'use strict';

const CFG = window.APP_CONFIG || {};
const app = document.getElementById('app');
const NOT_CONFIGURED = !CFG.key || CFG.key.includes('ΒΑΛΤΕ');
// Σύνδεσμος «Ξέχασα τον κωδικό»: το διαβάζουμε πριν το καταναλώσει το Supabase
try { if (/type=recovery/.test(location.hash + location.search)) sessionStorage.setItem('pw_recovery', '1'); } catch {}
const sb = NOT_CONFIGURED ? null : window.supabase.createClient(CFG.url, CFG.key);
const st = { user: null, memberships: [], cur: null, isAdmin: false, charts: [], timers: [], cleanup: [] };

// =====================================================================
// Βοηθητικά
// =====================================================================
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const num = v => (v === '' || v == null || isNaN(+String(v).replace(',', '.'))) ? null : +String(v).replace(',', '.');
const fmtNum = v => v == null || v === '' ? '' : (+v % 1 === 0 ? String(+v) : (+v).toFixed(1).replace('.', ','));
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };
// Όλες οι ημερομηνίες σε μορφή ηη/μμ/εεεε
const addMonths = (iso, n) => { const d = new Date(iso + 'T12:00:00'); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return isoOf(d); };
const fmtDate = v => { if (!v) return '–'; const s = String(v).slice(0, 10).split('-'); return `${s[2]}/${s[1]}/${s[0]}`; };
const DAYS = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
const MONTHS = ['Ιανουάριος','Φεβρουάριος','Μάρτιος','Απρίλιος','Μάιος','Ιούνιος','Ιούλιος','Αύγουστος','Σεπτέμβριος','Οκτώβριος','Νοέμβριος','Δεκέμβριος'];
const fmtDateDay = v => v ? `${DAYS[new Date(v + 'T12:00:00').getDay()]} ${fmtDate(v)}` : '';
const relDays = d => d == null ? 'ποτέ' : d === 0 ? 'σήμερα' : d === 1 ? 'χθες' : `πριν ${d} ημ.`;
const fmtTime = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
// Διάρκεια σε λεπτά/δευτερόλεπτα: 45″, 1′30″, 10′
const dur = s => { s = Math.round(+s || 0); const m = Math.floor(s / 60), r = s % 60; return m ? `${m}′${r ? r + '″' : ''}` : `${r}″`; };
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } },
                set(k, v) { try { localStorage.setItem(k, v); } catch {} },
                del(k) { try { localStorage.removeItem(k); } catch {} } };
// Εγγραφή με QR γυμναστηρίου: ?join=<κωδικός> → κρατιέται μέχρι να ολοκληρωθεί η εγγραφή
(() => { const j = new URLSearchParams(location.search).get('join');
  if (j && /^[a-f0-9]{6,32}$/i.test(j)) { store.set('join_code', j); history.replaceState(null, '', location.pathname + location.hash); } })();
// Πρόσκληση νέας σχολής από άλλη σχολή: ?ref=<κωδικός σύστασης> → κρατιέται μέχρι την εγγραφή της σχολής
(() => { const r = new URLSearchParams(location.search).get('ref');
  if (r && /^[a-z0-9]{6,16}$/i.test(r)) { store.set('ref_code', r.toUpperCase()); history.replaceState(null, '', location.pathname + location.hash); } })();
// Από email «Νέο μήνυμα»: ?open=messages → μετά τη σύνδεση ανοίγουν τα Μηνύματα
(() => { if (new URLSearchParams(location.search).get('open') === 'messages') { try { sessionStorage.setItem('open_after', 'messages'); } catch {} } })();
const isStaff = m => !!(m && (m.is_owner || m.is_coach) && m.gym_status === 'active');
// Πακέτα εφαρμογής και δυνατότητες: ο ιδιοκτήτης ενεργοποιεί/απενεργοποιεί από τις Ρυθμίσεις όσα περιλαμβάνει το πακέτο του
const TIERS = { small: 'Μικρό', medium: 'Μεσαίο', pro: 'Pro' };
const TIER_RANK = { small: 1, medium: 2, pro: 3 };
const FEATURES = [
  { k: 'classes', t: 'small', l: 'Τμήματα & ραντεβού', d: 'Ωράρια, κρατήσεις αθλητών, ακυρώσεις.' },
  { k: 'messages', t: 'small', l: 'Μηνύματα', d: 'Συνομιλίες με αθλητές και ανακοινώσεις.' },
  { k: 'training', t: 'medium', l: 'Ασκήσεις & προγράμματα', d: 'Βιβλιοθήκη, προγράμματα αθλητών και μαθήματος, καταγραφή προπόνησης.' },
  { k: 'story', t: 'medium', l: 'Story για social', d: 'Ο αθλητής μοιράζεται την προπόνησή του με το λογότυπο της σχολής.' },
  { k: 'shop', t: 'pro', l: 'Βιτρίνα προϊόντων', d: 'Οι αθλητές βλέπουν προϊόντα και τιμές (χωρίς αγορά μέσα από την εφαρμογή).' }
];
const tierOf = m => (m && m.tier) || 'pro';
const inTier = (k, m = st.cur) => { const f = FEATURES.find(x => x.k === k); return !f || TIER_RANK[tierOf(m)] >= TIER_RANK[f.t]; };
const has = (k, m = st.cur) => inTier(k, m) && !(m && m.features && m.features[k] === false);
const e1rm = (w, r) => (w && r) ? w * (1 + r / 30) : 0;

function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), err ? 5000 : 2400);
}
async function q(promise) {
  const { data, error } = await promise;
  if (error) { console.error(error); toast(friendly(error.message), true); throw error; }
  return data;
}
function friendly(m) {
  if (/Invalid login/i.test(m)) return 'Λάθος email ή κωδικός';
  if (/Email not confirmed/i.test(m)) return 'Το email δεν έχει επιβεβαιωθεί';
  if (/row-level security/i.test(m)) return 'Δεν έχετε δικαίωμα για αυτή την ενέργεια';
  if (/duplicate key/i.test(m)) return 'Υπάρχει ήδη εγγραφή με αυτά τα στοιχεία';
  return m;
}
function clearTimers() {
  st.timers.forEach(t => clearInterval(t)); st.timers = [];
  (st.cleanup || []).forEach(f => { try { f(); } catch {} }); st.cleanup = [];
}
// Κλητική μικρού ονόματος: «Νίκος» → «Νίκο», «Γιάννης» → «Γιάννη», «Nikos» → «Niko» (μόνο το τελικό ς/s)
const voc = name => (String(name || '').trim().split(/\s+/)[0] || '').replace(/(?<=\p{L}{2})[ςσΣsS]$/u, '');
const money = v => (+v || 0).toLocaleString('el-GR', { style: 'currency', currency: 'EUR' });
const SUB = { active: ['b-ok', 'Ενεργή'], expiring: ['b-warn', 'Λήγει σύντομα'], expired: ['b-bad', 'Ληγμένη'],
              none: ['b-muted', 'Χωρίς συνδρομή'], frozen: ['b-info', 'Σε πάγωμα'] };
const METHOD = { cash: 'Μετρητά', card: 'Κάρτα', iris: 'IRIS', bank: 'Κατάθεση', other: 'Άλλο' };
function subLine(s) {
  if (!s || s.status === 'none') return 'Χωρίς συνδρομή';
  const parts = [s.plan_name || s.plan];
  if (s.visits_left != null) parts.push(`${s.visits_left} επισκέψεις`);
  if (s.end_date) parts.push(`έως ${fmtDate(s.end_date)}`);
  return parts.filter(Boolean).join(' · ');
}
let audioCtx;
function beep(ok) { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  const o = audioCtx.createOscillator(), gn = audioCtx.createGain();
  o.frequency.value = ok ? 880 : 300; gn.gain.value = .15; o.connect(gn); gn.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + (ok ? .15 : .4)); } catch {} }
function destroyCharts() { st.charts.forEach(c => c.destroy()); st.charts = []; }

// Εικονίδια (SVG γραμμής)
const IC = {
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkSq: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>',
  clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h6"/>',
  dumbbell: '<path d="M6.5 6.5 17.5 17.5M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  minus: '<path d="M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  play: '<circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  filter: '<path d="M3 5h18M6 12h12M10 19h4"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15zM20 17v5H6.5A2.5 2.5 0 0 1 4 19.5"/>',
  timer: '<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h3v-3"/>',
  nfc: '<path d="M6 8.32a7.43 7.43 0 0 1 0 7.36M9.46 6.21a11.76 11.76 0 0 1 0 11.58M12.91 4.1a15.91 15.91 0 0 1 .01 15.8M16.37 2a20.16 20.16 0 0 1 0 20"/>',
  flip: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  euro: '<path d="M4 10h12M4 14h9M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;

function avatar(name, cls = '', id = null) {
  const ph = id && st.photos?.[id];
  if (ph) return `<img class="avatar ${cls}" src="${esc(ph)}" alt="" loading="lazy">`;
  let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  const ini = String(name).trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return `<div class="avatar ${cls}" style="background:hsl(${h} 55% 45%)">${esc(ini)}</div>`;
}
function applyTheme(m) {
  const r = document.documentElement.style;
  r.setProperty('--brand', (m && m.primary_color) || '#d71920');   // τα χρώματα τα ορίζει μόνο η διαχείριση· φωτεινό/σκούρο από τη συσκευή
  if (m && m.secondary_color) r.setProperty('--bar', m.secondary_color); else r.removeProperty('--bar');
}

// Πεδίο ημερομηνίας που δείχνει πάντα ηη/μμ/εεεε (με το native ημερολόγιο από κάτω)
function dateField(id, value) {
  return `<label class="date-field" for="${id}">${icon('checkSq', 'sm')}<span data-show="${id}">${fmtDate(value)}</span>
    <input type="date" id="${id}" value="${value || ''}"></label>`;
}
function bindDate(id, onChange) {
  const el = document.getElementById(id); if (!el) return;
  el.addEventListener('click', () => { try { el.showPicker(); } catch {} });
  el.onchange = () => { $(`[data-show="${id}"]`).textContent = fmtDate(el.value); onChange && onChange(el.value); };
}

// Bottom sheet (αντί για alert/prompt/confirm)
function sheet(title, html, onMount) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="grip"></div>
    <div class="row between nowrap"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Κλείσιμο">${icon('x')}</button></div>${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg);
  onMount && onMount($('.sheet', bg), close);
  return close;
}
function confirmSheet(title, text, okLabel, onOk, danger) {
  sheet(title, `<p>${esc(text)}</p><div class="row"><button class="btn ${danger ? 'danger' : ''} grow" data-ok>${esc(okLabel)}</button>
    <button class="btn secondary grow" data-close>Άκυρο</button></div>`, (el, close) => {
    $('[data-ok]', el).onclick = async () => { close(); await onOk(); };
  });
}
// Κουμπί «Φίλτρα» + φύλλο επιλογών. defs: [{ k, l, opts: [[τιμή, ετικέτα], …] }] · F: τρέχουσες τιμές ('' = όλα)
const filterBtn = (id, F) => { const n = Object.values(F).filter(v => v !== '' && v != null).length;
  return `<button class="btn ${n ? '' : 'secondary'} small" id="${id}">${icon('filter', 'sm')}Φίλτρα${n ? ` <span class="badge b-muted fbadge">${n}</span>` : ''}</button>`; };
function filterSheet(defs, F, onApply) {
  const T = { ...F };
  sheet('Φίλτρα', `${defs.filter(d => d.opts.length).map(d => `<div class="field"><label>${esc(d.l)}</label><div class="chips wrap" data-fk="${d.k}">
      <button type="button" class="chip" data-fv="">Όλα</button>${d.opts.map(([v, l]) => `<button type="button" class="chip" data-fv="${esc(String(v))}">${esc(l)}</button>`).join('')}</div></div>`).join('')}
    <div class="row" style="margin-top:6px"><button class="btn grow" id="fOk">Εφαρμογή</button><button class="btn secondary grow" id="fClr">Καθαρισμός</button></div>`, (el, close) => {
    const paint = () => $$('[data-fk]', el).forEach(g => $$('[data-fv]', g).forEach(c => c.classList.toggle('active', c.dataset.fv === String(T[g.dataset.fk] ?? ''))));
    $$('[data-fk]', el).forEach(g => $$('[data-fv]', g).forEach(c => c.onclick = () => { T[g.dataset.fk] = c.dataset.fv; paint(); }));
    paint();
    $('#fOk', el).onclick = () => { close(); onApply(T); };
    $('#fClr', el).onclick = () => { close(); onApply(Object.fromEntries(Object.keys(T).map(k => [k, '']))); };
  });
}
function showExercise(name, code, sub) {
  const m = Stickman.muscles(code);
  sheet(name, `<div class="center">${Stickman.svg(code, true)}</div>
    ${m ? `<div class="mus-chips">${m.p.split(', ').map(x => `<span class="p">${esc(x)}</span>`).join('')}${m.s ? m.s.split(', ').map(x => `<span class="s">${esc(x)}</span>`).join('') : ''}</div>` : ''}
    <p class="muted center">${esc(sub || '')}</p>`);
}

const metricLabel = { reps_weight: 'Επαναλήψεις & κιλά', reps: 'Επαναλήψεις', time: 'Χρόνος', distance: 'Απόσταση' };
const statusInfo = {
  increase: ['b-ok', 'Αύξηση'], hold: ['b-muted', 'Ίδια κιλά'], deload: ['b-warn', 'Επιστροφή'],
  decrease: ['b-bad', 'Μείωση'], stall: ['b-warn', 'Στασιμότητα'], new: ['b-info', 'Νέα'], pain: ['b-bad', 'Πόνος']
};
// Αξιολόγηση προπόνησης από τον αθλητή
const FEEL = [[1, '😌', 'Πολύ εύκολη'], [2, '🙂', 'Εύκολη'], [3, '😐', 'Κανονική'], [4, '😤', 'Δύσκολη'], [5, '🥵', 'Πολύ δύσκολη']];
const FTAGS = [['pain', '🤕', 'Πόνος / ενόχληση'], ['tired', '😴', 'Κούραση'], ['energy', '💪', 'Γεμάτος ενέργεια']];
const PAIN_AREAS = ['Ώμος', 'Αγκώνας', 'Καρπός', 'Αυχένας', 'Μέση', 'Ισχίο', 'Γόνατο', 'Αστράγαλος', 'Άλλο'];
const EXFB = { easy: ['👍', 'Εύκολη'], hard: ['😤', 'Δύσκολη'], pain: ['🤕', 'Πόνος'] };
function feedbackLine(s) {   // σύντομη γραμμή για ιστορικό / προπονητή
  const f = FEEL.find(x => x[0] === s.feel), parts = [];
  if (f) parts.push(f[1] + ' ' + f[2]);
  (s.tags || []).forEach(t => { const x = FTAGS.find(y => y[0] === t); if (x) parts.push(x[1] + ' ' + x[2] + (t === 'pain' && s.pain_areas?.length ? ': ' + s.pain_areas.join(', ') : '')); });
  return parts.join(' · ');
}
function targetText(pe) {
  if (pe.target_seconds) return pe.sets > 1 ? `${pe.sets} × ${dur(pe.target_seconds)}` : dur(pe.target_seconds);
  const r = pe.reps_min && pe.reps_max && pe.reps_min !== pe.reps_max ? `${pe.reps_min}–${pe.reps_max}` : (pe.reps_max || pe.reps_min || '');
  return `${pe.sets} × ${r}${pe.target_weight ? ` · ${fmtNum(pe.target_weight)} κ.` : ''}`;
}

// =====================================================================
// Είσοδος / εγγραφή
// =====================================================================
function renderConfigMissing() {
  app.innerHTML = `<div class="auth-wrap"><div class="auth-card"><h1>Ρύθμιση</h1>
    <p>Λείπει το publishable key στο <code>config.js</code>.</p></div></div>`;
}
function authLogo() {
  return `<div class="row nowrap"><div class="logo">${icon('dumbbell')}</div><div><b>Omnisoft Gym</b>
    <div class="muted small">Προγράμματα · πρόοδος · παρουσίες</div></div></div>`;
}
function renderAuth(mode) {
  applyTheme(null);
  const join = store.get('join_code'), ref = !join && store.get('ref_code');
  if (!mode) mode = join || ref ? 'signup' : 'login';
  const titles = { login: 'Σύνδεση', signup: 'Νέος λογαριασμός', reset: 'Επαναφορά κωδικού' };
  app.innerHTML = `<div class="auth-wrap"><form class="auth-card" id="authForm">${authLogo()}
    ${join ? `<div class="join-banner" id="joinBanner">Εγγραφή στη σχολή…</div>` : ''}
    ${ref ? `<div class="join-banner" id="refBanner">${icon('gift', 'sm')} Πρόσκληση για εγγραφή σχολής</div>` : ''}
    <h1>${titles[mode]}</h1>
    ${mode === 'signup' && join ? `<div class="field"><label>Ονοματεπώνυμο</label><input name="full_name" required autocomplete="name"></div>
      <div class="field"><label>Τηλέφωνο (προαιρετικά)</label><input name="phone" type="tel" autocomplete="tel"></div>` : ''}
    <div class="field"><label>${mode === 'login' ? 'Email ή κινητό' : 'Email'}</label><input type="${mode === 'login' ? 'text' : 'email'}" name="email" required
      autocomplete="${mode === 'login' ? 'username' : 'email'}" inputmode="email" autocapitalize="off" spellcheck="false"></div>
    ${mode !== 'reset' ? `<div class="field"><label>Κωδικός</label><input type="password" name="password" required minlength="6"
        autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}"></div>` : ''}
    <button class="btn block">${titles[mode]}</button>
    <div class="row between small" style="margin-top:16px">
      ${mode !== 'login' ? `<button type="button" class="link-btn" data-mode="login">Έχω λογαριασμό</button>` :
        `<button type="button" class="link-btn" data-mode="signup">Νέος λογαριασμός</button>
         <button type="button" class="link-btn" data-mode="reset">Ξέχασα τον κωδικό</button>`}
    </div>
    ${mode === 'signup' && ref ? `<p class="muted small">Φτιάξε λογαριασμό με το email σου. Μετά την επιβεβαίωση διαλέγεις πακέτο και δηλώνεις τη σχολή σου.</p>` : ''}
    ${mode === 'signup' && !join && !ref ? `<p class="muted small">Αθλητές και προπονητές: χρησιμοποιήστε το email που έχει δηλώσει η σχολή σας.
       Ιδιοκτήτες: μετά την εγγραφή δηλώνετε τη σχολή σας.</p>` : ''}
    ${mode === 'signup' && join ? `<p class="muted small">Θα σου έρθει email επιβεβαίωσης. Πάτησέ το και θα μπεις κατευθείαν στη σχολή.</p>` : ''}
    ${join ? `<p class="tiny center" style="margin-top:10px"><button type="button" class="link-btn" id="noJoin">Δεν θέλω εγγραφή σε σχολή</button></p>` : ''}
    ${ref ? `<p class="tiny center" style="margin-top:10px"><button type="button" class="link-btn" id="noRef">Δεν θέλω εγγραφή σχολής</button></p>` : ''}
    <p class="tiny muted center" style="margin-top:14px"><a href="privacy.html" target="_blank" rel="noopener">Πολιτική απορρήτου</a></p>
  </form></div>`;
  $$('[data-mode]').forEach(b => b.onclick = () => renderAuth(b.dataset.mode));
  if (ref) {
    $('#noRef').onclick = () => { store.del('ref_code'); renderAuth('login'); };
    sb.rpc('gym_ref_info', { p_code: ref }).then(({ data }) => { const b = $('#refBanner'); const g = data && data[0];
      if (b && g) b.innerHTML = `${icon('gift', 'sm')} Πρόσκληση από <b>${esc(g.gym_name)}</b> για εγγραφή σχολής`; });
  }
  if (join) {
    $('#noJoin').onclick = () => { store.del('join_code'); renderAuth('login'); };
    sb.rpc('gym_join_info', { p_code: join }).then(({ data }) => { const b = $('#joinBanner'); if (!b) return;
      const g = data && data[0];
      if (g) { b.innerHTML = `Εγγραφή στο <b>${esc(g.gym_name)}</b>`; if (g.primary_color) b.style.borderColor = g.primary_color; }
      else { b.textContent = 'Ο σύνδεσμος εγγραφής δεν ισχύει. Ζητήστε νέο QR από τη σχολή.'; b.classList.add('bad'); store.del('join_code'); } });
  }
  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), email = f.get('email').trim(), password = f.get('password');
    const btn = $('button.btn', e.target); btn.disabled = true;
    const redirectTo = location.origin + location.pathname + (join ? '?join=' + encodeURIComponent(join) : '');
    try {
      if (mode === 'login' && !email.includes('@')) await phoneLogin(email, password);
      else if (mode === 'login') await q(sb.auth.signInWithPassword({ email, password }));
      else if (mode === 'signup') {
        const meta = join ? { full_name: (f.get('full_name') || '').trim(), phone: (f.get('phone') || '').trim() } : {};
        const d = await q(sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo, data: meta } }));
        // Το Supabase δεν λέει ότι το email υπάρχει ήδη: επιστρέφει χρήστη χωρίς identities και δεν στέλνει email
        if (d.user && Array.isArray(d.user.identities) && !d.user.identities.length) return renderAccountExists(email);
        if (!d.session) return renderCheckEmail(email, 'signup', redirectTo);
      } else { await q(sb.auth.resetPasswordForEmail(email, { redirectTo })); return renderCheckEmail(email, 'reset', redirectTo); }
    } catch {} finally { btn.disabled = false; }
  };
}

// Σύνδεση με κινητό: η Edge Function βρίσκει τον λογαριασμό και επιστρέφει session
async function phoneLogin(phone, password) {
  const r = await fetch(window.APP_CONFIG.url + '/functions/v1/account', { method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: window.APP_CONFIG.key }, body: JSON.stringify({ action: 'phone_login', phone, password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const M = { not_found: 'Δεν βρέθηκε λογαριασμός με αυτό το κινητό. Δοκιμάστε με το email σας.',
      multiple: 'Το κινητό ανήκει σε περισσότερους από έναν λογαριασμούς. Συνδεθείτε με το email σας.',
      not_confirmed: 'Το email δεν έχει επιβεβαιωθεί', invalid: 'Λάθος κινητό ή κωδικός', bad_request: 'Γράψτε κινητό με 10 ψηφία' };
    toast(M[j.error] || 'Η σύνδεση δεν έγινε', true); throw new Error(j.error); }
  await q(sb.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token }));
}
// Μετά την εγγραφή / «Ξέχασα τον κωδικό»: ολόκληρη οθόνη, να μη χάνεται το μήνυμα
function renderCheckEmail(email, kind, redirectTo) {
  applyTheme(null);
  app.innerHTML = `<div class="auth-wrap"><div class="auth-card center">${authLogo()}
    <div class="big-ico">${icon('send')}</div><h1>Έλεγξε το email σου</h1>
    <p>Στείλαμε ${kind === 'reset' ? 'σύνδεσμο για νέο κωδικό' : 'σύνδεσμο επιβεβαίωσης'} στο<br><b>${esc(email)}</b></p>
    <p class="small muted">Άνοιξέ τον από αυτό το κινητό. Αν δεν τον βλέπεις σε λίγα λεπτά, κοίτα στα <b>Ανεπιθύμητα (Spam)</b> ή στις <b>Προωθήσεις</b>.</p>
    <button class="btn secondary block" id="ceAgain">Ξαναστείλε το email</button>
    <p class="small" style="margin-top:14px"><button class="link-btn" id="ceWrong">Λάθος email;</button> · <button class="link-btn" id="ceLogin">Σύνδεση</button></p></div></div>`;
  $('#ceWrong').onclick = () => renderAuth(kind === 'reset' ? 'reset' : 'signup');
  $('#ceLogin').onclick = () => renderAuth('login');
  let last = Date.now();
  $('#ceAgain').onclick = async () => {
    if (Date.now() - last < 60000) return toast('Περιμένετε ένα λεπτό πριν το ξαναστείλετε', true);
    try { if (kind === 'reset') await q(sb.auth.resetPasswordForEmail(email, { redirectTo }));
          else await q(sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } }));
          last = Date.now(); toast('Στάλθηκε ξανά'); } catch {}
  };
}
function renderAccountExists(email) {
  applyTheme(null);
  app.innerHTML = `<div class="auth-wrap"><div class="auth-card center">${authLogo()}
    <div class="big-ico">${icon('user')}</div><h1>Έχεις ήδη λογαριασμό</h1>
    <p>Με το <b>${esc(email)}</b> υπάρχει ήδη λογαριασμός. Συνδέσου με τον κωδικό σου.</p>
    <button class="btn block" id="aeLogin">Σύνδεση</button>
    <button class="btn secondary block" id="aeReset" style="margin-top:8px">Ξέχασα τον κωδικό</button></div></div>`;
  $('#aeLogin').onclick = () => renderAuth('login');
  $('#aeReset').onclick = () => renderAuth('reset');
}
// Λογαριασμός χωρίς σχολή: πρώτα ρωτάμε αν είναι αθλητής ή ιδιοκτήτης (για να μη βρεθεί ο αθλητής στην «Εγγραφή σχολής»)
function renderNoGym() {
  applyTheme(null);
  app.innerHTML = `<div class="auth-wrap"><div class="auth-card">${authLogo()}
    <h1>Καλώς ήρθες!</h1><p class="muted small">Ο λογαριασμός <b>${esc(st.user.email)}</b> δεν είναι ακόμα σε κάποια σχολή. Τι από τα δύο ισχύει;</p>
    <button class="choice" id="ngAth">${icon('dumbbell')}<span><b>Προπονούμαι σε σχολή</b><span class="small muted">Αθλητής ή προπονητής</span></span></button>
    <div id="ngAthTxt" hidden class="card small" style="margin:0 0 10px">
      <p style="margin-top:0"><b>1.</b> Σκάναρε με την κάμερα το <b>QR εγγραφής</b> της σχολής σου (το έχει ο προπονητής ή είναι στη ρεσεψιόν).</p>
      <p><b>2.</b> Ή δώσε στη σχολή το email σου <b>${esc(st.user.email)}</b> για να σε καταχωρήσει, και πάτησε «Έλεγχος ξανά».</p>
      <button class="btn block" id="ngRe">Έλεγχος ξανά</button></div>
    <button class="choice" id="ngOwn">${icon('flame')}<span><b>Έχω σχολή</b><span class="small muted">Γυμναστήριο, σχολή χορού, μαχητικών, pilates…</span></span></button>
    <p class="small center" style="margin-top:14px"><button class="link-btn" id="logout">Αποσύνδεση</button></p></div></div>`;
  $('#ngAth').onclick = () => { $('#ngAthTxt').hidden = false; };
  $('#ngRe').onclick = () => start();
  $('#ngOwn').onclick = () => renderRegisterGym(true);
  $('#logout').onclick = () => sb.auth.signOut();
}

// Καλωσόρισμα αθλητή την πρώτη φορά: εγκατάσταση → ειδοποιήσεις → προφίλ. Κάθε βήμα παραλείπεται.
async function renderWelcome() {
  applyTheme(st.cur);
  const id = st.cur.member_id, first = voc(st.cur.full_name);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), android = /android/i.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const steps = [];
  if (!standalone && (ios || android)) steps.push('install');
  if ((await pushState().catch(() => 'unsupported')) === 'off' || (ios && !standalone)) steps.push('push');
  steps.push('profile');
  let i = 0;
  const finish = async () => {
    store.set('onb_' + st.user.id, '1');
    try { const r = await sb.auth.updateUser({ data: { onboarded: true } }); if (r.data?.user) st.user = r.data.user; } catch {}
    shell(); route();
  };
  const frame = (body, next = 'Επόμενο') => `<div class="auth-wrap"><div class="auth-card welcome">
    <div class="row between nowrap"><div class="dots">${steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'done' : ''}"></i>`).join('')}</div>
      <button class="link-btn small" id="wSkipAll">Αργότερα</button></div>
    ${body}
    <button class="btn block" id="wNext" style="margin-top:16px">${next}</button>
    <p class="center small" style="margin:10px 0 0"><button class="link-btn" id="wSkip">Παράλειψη</button></p></div></div>`;
  const go = () => { i++; i < steps.length ? draw() : finish(); };
  const draw = async () => {
    const k = steps[i];
    if (k === 'install') {
      app.innerHTML = frame(`<div class="big-ico">${icon('dumbbell')}</div><h1>Γεια σου${first ? ' ' + esc(first) : ''}!</h1>
        <p>Βάλε την εφαρμογή του <b>${esc(st.cur.gym_name)}</b> στην αρχική οθόνη του κινητού. Θα ανοίγει με ένα πάτημα, σαν κανονική εφαρμογή.</p>
        ${ios ? `<ol class="steps-ol"><li>Πάτα το <b>Κοινοποίηση</b> ⬆︎ κάτω στον Safari</li><li>Διάλεξε <b>Προσθήκη στην οθόνη Αφετηρίας</b></li><li>Πάτα <b>Προσθήκη</b></li></ol>`
          : installEvt ? '' : `<ol class="steps-ol"><li>Πάτα τις <b>⋮</b> πάνω δεξιά στον Chrome</li><li>Διάλεξε <b>Εγκατάσταση εφαρμογής</b> ή <b>Προσθήκη στην αρχική οθόνη</b></li></ol>`}`,
        !ios && installEvt ? 'Εγκατάσταση' : 'Έγινε');
      $('#wNext').onclick = async () => { if (!ios && installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; } go(); };
    } else if (k === 'push') {
      const can = !(ios && !standalone) && pushSupported();
      app.innerHTML = frame(`<div class="big-ico">${icon('bell')}</div><h1>Ειδοποιήσεις</h1>
        <p>Μάθε αμέσως για μηνύματα από τη σχολή, αλλαγές στα τμήματα και πότε λήγει η συνδρομή σου.</p>
        ${can ? '<p class="small muted">Στο επόμενο παράθυρο πάτα «Να επιτρέπεται».</p>'
          : '<p class="small muted">Στο iPhone οι ειδοποιήσεις ανοίγουν αφού βάλεις την εφαρμογή στην αρχική οθόνη. Άνοιξέ την από εκεί και θα σου το ξαναζητήσει.</p>'}`,
        can ? 'Ενεργοποίηση' : 'Εντάξει');
      $('#wNext').onclick = async () => { if (can) { $('#wNext').disabled = true; await enablePush(); } go(); };
    } else {
      const me = await q(sb.from('gym_members').select('full_name, phone, birth_date, birth_year, height_cm, goal, athlete_notes').eq('id', id).single()).catch(() => ({}));
      app.innerHTML = frame(`<h1 style="margin-top:6px">Το προφίλ σου</h1><p class="small muted" style="margin-top:0">Βοηθά τον προπονητή να σε γνωρίσει. Όλα αλλάζουν αργότερα από το Προφίλ.</p>
        <div class="center" style="margin:6px 0 10px"><button class="avatar-btn" id="wPhoto" aria-label="Φωτογραφία">${avatar(me.full_name || st.cur.full_name, 'lg', id)}<span class="cam">${icon('camera', 'sm')}</span></button></div>
        <form id="wF"><div class="field"><label>Ονοματεπώνυμο</label><input name="n" value="${esc(me.full_name || '')}" required></div>
        <div class="field"><label>Κινητό</label><input name="p" type="tel" value="${esc(me.phone || '')}" placeholder="για σύνδεση και επικοινωνία"></div>
        <div class="form-grid"><div class="field"><label>Ημερομηνία γέννησης</label>${dateField('wBd', me.birth_date || '')}</div>
          <div class="field"><label>Ύψος (εκ.)</label><input name="h" type="number" inputmode="numeric" min="100" max="230" value="${me.height_cm || ''}"></div></div>
        <div class="field"><label>Στόχος</label><input name="g" value="${esc(me.goal || '')}" placeholder="π.χ. δύναμη, απώλεια βάρους"></div></form>`, 'Τέλος');
      bindDate('wBd');
      $('#wPhoto').onclick = () => pickPhoto(id, () => { const b = $('#wPhoto'); if (b) b.innerHTML = `${avatar(me.full_name, 'lg', id)}<span class="cam">${icon('camera', 'sm')}</span>`; });
      $('#wNext').onclick = async () => {
        const f = $('#wF'); if (!f.reportValidity()) return;
        const bd = $('#wBd').value || null, h = num(f.h.value);
        $('#wNext').disabled = true;
        try { await q(sb.rpc('update_my_profile', { p_member: id, p_full_name: f.n.value, p_phone: f.p.value, p_birth_year: bd ? +bd.slice(0, 4) : (me.birth_year || null),
            p_height_cm: h, p_goal: f.g.value, p_athlete_notes: me.athlete_notes || '', p_birth_date: bd }));
          st.cur.full_name = f.n.value.trim() || st.cur.full_name; finish(); } catch { $('#wNext').disabled = false; }
      };
    }
    $('#wSkip').onclick = go;
    $('#wSkipAll').onclick = finish;
  };
  draw();
}

async function loadMe() {
  const [ms, adm, lib] = await Promise.all([
    q(sb.rpc('my_memberships')),
    q(sb.from('platform_admins').select('user_id').eq('user_id', st.user.id)),
    q(sb.from('exercise_library').select('code, motion'))
  ]);
  st.memberships = ms; st.isAdmin = adm.length > 0;
  Stickman.setMap(Object.fromEntries(lib.map(l => [l.code, l.motion])));
  const saved = store.get('gym_member');
  st.cur = ms.find(m => m.member_id === saved) || ms.find(m => m.gym_status === 'active') || ms[0] || null;
  await loadPhotos();
}
// Φωτογραφίες μελών του τρέχοντος γυμναστηρίου (όσες επιτρέπει η RLS)
async function loadPhotos() {
  st.photos = {};
  if (!st.cur) return;
  try { (await q(sb.from('gym_members').select('id, photo_url').eq('gym_id', st.cur.gym_id).not('photo_url', 'is', null).limit(5000)))
    .forEach(m => st.photos[m.id] = m.photo_url); } catch {}
}
// Επιλογή, σμίκρυνση (τετράγωνο 512px JPEG) και ανέβασμα φωτογραφίας μέλους
function pickPhoto(memberId, done) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    try {
      toast('Ανέβασμα φωτογραφίας…');
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
      const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, S, S);
      URL.revokeObjectURL(img.src);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
      const old = st.photos[memberId];
      const path = `${st.cur.gym_id}/${memberId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      const url = sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
      await q(sb.rpc('set_member_photo', { p_member: memberId, p_url: url }));
      if (old) { const i = old.indexOf('/photos/'); if (i > 0) sb.storage.from('photos').remove([old.slice(i + 8)]).catch(() => {}); }
      st.photos[memberId] = url; toast('Η φωτογραφία αποθηκεύτηκε'); done && done();
    } catch (e) { toast('Δεν ανέβηκε η φωτογραφία' + (e?.message ? ': ' + e.message : ''), true); }
  };
  inp.click();
}
async function removePhoto(memberId, done) {
  const old = st.photos[memberId]; if (!old) return;
  try { await q(sb.rpc('set_member_photo', { p_member: memberId, p_url: null }));
    const i = old.indexOf('/photos/'); if (i > 0) sb.storage.from('photos').remove([old.slice(i + 8)]).catch(() => {});
    delete st.photos[memberId]; toast('Η φωτογραφία αφαιρέθηκε'); done && done(); } catch {}
}
function photoSheet(memberId, done) {
  const has = !!st.photos[memberId];
  sheet('Φωτογραφία', `${has ? `<div style="display:flex;justify-content:center;margin-bottom:14px"><img class="avatar xl" src="${esc(st.photos[memberId])}" alt=""></div>` : ''}
    <button class="btn block" id="phNew">${icon('camera', 'sm')}${has ? 'Αλλαγή φωτογραφίας' : 'Προσθήκη φωτογραφίας'}</button>
    ${has ? `<button class="btn secondary block danger-t" id="phDel" style="margin-top:8px">${icon('x', 'sm')}Αφαίρεση φωτογραφίας</button>` : ''}`, (el, close) => {
    $('#phNew', el).onclick = () => { close(); pickPhoto(memberId, done); };
    if (has) $('#phDel', el).onclick = () => { close(); removePhoto(memberId, done); };
  });
}

const TIER_INFO = {
  small: ['Για τον one man show: ένας λογαριασμός, χωρίς προπονητές', 'Μέλη, τμήματα & ραντεβού, πακέτα, ταμείο, μηνύματα'],
  medium: ['Για σχολή με προπονητές (έως 5)', 'Ό,τι το Μικρό + προπονητές, ασκήσεις & προγράμματα, story για social'],
  pro: ['Για τον επιχειρηματία με μία ή περισσότερες σχολές', 'Ό,τι το Μεσαίο + απεριόριστοι προπονητές, βιτρίνα προϊόντων και εργαλεία ανάπτυξης']
};
async function renderRegisterGym(fromChoice) {
  applyTheme(null);
  const ref = store.get('ref_code') || (st.user.user_metadata || {}).ref_code || null;
  let P = null, inviter = null;
  try { P = (await sb.rpc('app_prices')).data; } catch {}
  if (ref) try { inviter = ((await sb.rpc('gym_ref_info', { p_code: ref })).data || [])[0]; } catch {}
  const pa = P ? `+ ${money(P.per_athlete)} ανά ενεργό αθλητή (από τον ${P.tier1_upto + 1}ο: ${money(P.per_athlete_2)}) · τιμές χωρίς ΦΠΑ` : '';
  const hasOther = st.memberships.length > 0;
  const md = st.user.user_metadata || {}, needPw = !!md.ref_school && !md.pw_set;   // ήρθε από email πρόσκλησης, χωρίς κωδικό ακόμα
  app.innerHTML = `<div class="auth-wrap"><form class="auth-card" id="regForm">${authLogo()}
    ${inviter ? `<div class="join-banner">${icon('gift', 'sm')} Πρόσκληση από <b>${esc(inviter.gym_name)}</b></div>` : ''}
    <h1>Εγγραφή σχολής</h1>

    ${needPw ? `<div class="field"><label>Κωδικός για τον λογαριασμό σου</label><input name="pw" type="password" minlength="6" required autocomplete="new-password"></div>` : ''}
    <div class="field"><label>Όνομα σχολής</label><input name="gym" required></div>
    <div class="field"><label>Ονοματεπώνυμο ιδιοκτήτη</label><input name="owner" required></div>
    <div class="form-grid"><div class="field"><label>Πόλη</label><input name="city"></div>
      <div class="field"><label>Τηλέφωνο</label><input name="phone" type="tel"></div></div>
    <h3 style="margin:6px 0 8px">Πακέτο</h3>
    <div class="tier-pick">${['small', 'medium', 'pro'].map(k => `<label class="tier-opt"><input type="radio" name="tier" value="${k}" ${k === 'medium' ? 'checked' : ''}>
      <span><b>${TIERS[k]}</b>${P ? ` <b class="tier-price">${money(P[k])}/μήνα</b>` : ''}<span class="small muted">${TIER_INFO[k][0]}</span><span class="tiny">${TIER_INFO[k][1]}</span></span></label>`).join('')}</div>
    ${pa ? `<p class="tiny muted" style="margin:6px 0 12px">${pa}</p>` : ''}
    <h3 style="margin:6px 0 8px">Δώρο εγγραφής</h3>
    <div class="tier-pick"><label class="tier-opt"><input type="radio" name="welcome" value="month" checked><span><b>1 μήνας δωρεάν</b><span class="small muted">Δοκιμάζεις την εφαρμογή χωρίς χρέωση${P ? ` για ${P.trial_days} ημέρες` : ''}.</span></span></label>
      <label class="tier-opt"><input type="radio" name="welcome" value="import"><span><b>Δωρεάν εισαγωγή δεδομένων</b><span class="small muted">Περνάμε εμείς τα μέλη, τα πακέτα και τις συνδρομές σου. Η χρέωση ξεκινά από την ενεργοποίηση.</span></span></label></div>
    <button class="btn block" style="margin-top:14px">Αποστολή αίτησης</button>
    <p class="small center" style="margin-top:14px">${hasOther ? `<button type="button" class="link-btn" id="notNow">Όχι τώρα</button> · ` : ''}${fromChoice ? `<button type="button" class="link-btn" id="regBack">Πίσω</button> · ` : ''}<button type="button" class="link-btn" id="logout">Αποσύνδεση</button></p>
  </form></div>`;
  $('#logout').onclick = () => sb.auth.signOut();
  if (hasOther) $('#notNow').onclick = () => { store.del('ref_code'); start(); };
  if (fromChoice) $('#regBack').onclick = renderNoGym;
  $('#regForm').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), btn = $('button.btn', e.target); btn.disabled = true;
    try { if (needPw) await q(sb.auth.updateUser({ password: f.get('pw'), data: { pw_set: true } }));
          await q(sb.rpc('register_gym', { p_gym_name: f.get('gym'), p_owner_name: f.get('owner'),
            p_city: f.get('city') || null, p_phone: f.get('phone') || null, p_tier: f.get('tier'), p_welcome: f.get('welcome'), p_ref: ref || null }));
          store.del('ref_code'); toast('Η αίτηση στάλθηκε'); await start(); } catch { btn.disabled = false; }
  };
}
function renderPending() {
  app.innerHTML = `<div class="auth-wrap"><div class="auth-card">${authLogo()}<h1>${esc(st.cur.gym_name)}</h1>
    <p><span class="badge ${st.cur.gym_status === 'pending' ? 'b-warn' : 'b-bad'}">${st.cur.gym_status === 'pending' ? 'Σε αναμονή έγκρισης' : 'Σε αναστολή'}</span></p>
    ${st.cur.gym_status === 'pending' ? `<p>Ευχαριστούμε! Ελέγχουμε την αίτηση, συνήθως <b>μέσα σε μία εργάσιμη ημέρα</b>.</p>
      <p class="muted small">Μόλις ενεργοποιηθεί η σχολή θα σου έρθει email στο <b>${esc(st.user.email)}</b>. Δεν χρειάζεται να κάνεις τίποτα άλλο.</p>`
      : '<p class="muted">Η σχολή είναι σε αναστολή. Για πληροφορίες επικοινωνήστε με την Omnisoft.</p>'}
    <button class="btn block" id="pendRe">Έλεγχος ξανά</button>
    <button class="btn secondary block" id="logout" style="margin-top:8px">Αποσύνδεση</button></div></div>`;
  $('#pendRe').onclick = () => start();
  $('#logout').onclick = () => sb.auth.signOut();
}

// ---------- Βοήθεια «?» για νέους χρήστες ----------
const HELP = {
  home: ['Αρχική', `<p>Η αρχική σελίδα. Ό,τι χρειάζεστε για τη σημερινή μέρα. Με το ⚙ πάνω δεξιά κρύβετε ή εμφανίζετε κάρτες· όσες δεν έχουν τίποτα να δείξουν κρύβονται μόνες τους.</p><ul>
    <li><b>Αριθμοί ημέρας:</b> πόσοι ήρθαν σήμερα, ενεργοί αθλητές και (για τον ιδιοκτήτη) εισπράξεις του μήνα και οφειλές. Πατήστε για λεπτομέρειες.</li>
    <li><b>Γρήγορες ενέργειες:</b> νέο μέλος, πληρωμή, ανακοίνωση, QR εγγραφής.</li>
    <li><b>Επόμενα τμήματα ανά δραστηριότητα:</b> το επόμενο τμήμα κάθε δραστηριότητας με όσους έκλεισαν θέση· με τα βελάκια ‹ › βλέπετε τα επόμενα της εβδομάδας. Πράσινο = ήρθε, κόκκινο = δεν ήρθε, 📋 = θέλει σύντομα νέο πρόγραμμα. Λίγο πριν την ώρα εμφανίζεται κουμπί «Παρουσίες».</li>
    <li><b>Αξιολογήσεις & πόνος:</b> όσοι δήλωσαν πόνο, κούραση ή πολύ δύσκολη προπόνηση τις τελευταίες 7 ημέρες.</li>
    <li><b>Συνδρομές που λήγουν · Οφειλές:</b> με το € ανοίγει κατευθείαν το ταμείο του αθλητή.</li>
    <li><b>Χάνονται:</b> όσοι λείπουν πάνω από τις ημέρες που ορίσατε στις Ρυθμίσεις. Με το 💬 τους στέλνετε μήνυμα.</li>
    <li><b>Γενέθλια:</b> σήμερα και τις επόμενες 7 ημέρες, με έτοιμη ευχή. Χρειάζεται ημερομηνία γέννησης στην καρτέλα του μέλους.</li>
    <li><b>Εορτολόγιο:</b> ποιοι γιορτάζουν σήμερα (ελληνικό εορτολόγιο, και οι κινητές γιορτές του Πάσχα) και ποια μέλη γιορτάζουν τις επόμενες 7 ημέρες, με κουμπί για ευχές.</li>
    <li><b>Νέο πρόγραμμα:</b> όσοι τελείωσαν, δεν έχουν ή έχουν το ίδιο πρόγραμμα πολλές εβδομάδες, και από κάτω όσοι <b>τελειώνουν σύντομα</b> (το όριο αλλάζει στις Ρυθμίσεις), με το πότε έρχονται.</li>
    <li><b>Πληρότητα τμημάτων:</b> πόσο γεμάτη είναι κάθε δραστηριότητα τις επόμενες 7 ημέρες.</li></ul>`],
  athletes: ['Αθλητές · πώς διαβάζεται η σελίδα', `
    <p>Η αρχική σελίδα του προπονητή. Με μια ματιά βλέπετε ποιος προπονείται, ποιος λείπει και ποιος χρειάζεται τη βοήθειά σας.</p>
    <h4>Η κάρτα κάθε αθλητή</h4><ul>
    <li><b>Ένδειξη πάνω δεξιά:</b> πότε προπονήθηκε τελευταία φορά. <span class="badge b-ok">σήμερα</span> πράσινο,
      <span class="badge b-muted">πριν 3 ημ.</span> γκρι, <span class="badge b-warn">πριν 12 ημ.</span> πορτοκαλί για πάνω από 10 ημέρες,
      <span class="badge b-bad">πριν 25 ημ.</span> κόκκινο για πάνω από 21 ημέρες, «ποτέ» αν δεν έχει καταγράψει ακόμα.</li>
    <li><b>Μπάρα:</b> πόσες προπονήσεις έχει κάνει από τα ενεργά του προγράμματα, π.χ. 3/8. Αν έχει δύο προγράμματα σε εναλλαγή, γράφει «2 πρόγρ.». Οι χαμένες μέρες δεν μετράνε.</li></ul>
    <h4>Τα σημάδια (ετικέτες)</h4><ul>
    <li><span class="badge b-ok">Έτοιμος για αύξηση</span> έβγαλε όλα τα σετ και τις επαναλήψεις σε κάποια άσκηση. Την επόμενη φορά η εφαρμογή του προτείνει λίγο περισσότερα κιλά.</li>
    <li><span class="badge b-bad">Δυσκολεύεται</span> δύο φορές στη σειρά δεν έπιασε τις ελάχιστες επαναλήψεις. Η εφαρμογή προτείνει λιγότερα κιλά. Ίσως αξίζει μια κουβέντα.</li>
    <li><span class="badge b-info">Τέλος προγράμματος</span> ολοκλήρωσε όλες τις προπονήσεις. Ώρα για νέο πρόγραμμα.</li>
    <li><span class="badge b-warn">Λήγει σύντομα</span> <span class="badge b-bad">Ληγμένη</span> <span class="badge b-muted">Χωρίς συνδρομή</span> η κατάσταση της συνδρομής. <span class="badge b-bad">Οφειλή</span> το βλέπει μόνο ο ιδιοκτήτης.</li></ul>
    <h4>Φίλτρα</h4><ul><li><b>Αθλητές:</b> όλοι οι ενεργοί αθλητές. Όσοι δεν έχουν πρόγραμμα (π.χ. μόνο kick box) δείχνουν πόσες φορές ήρθαν ανά δραστηριότητα τις τελευταίες 4 εβδομάδες.</li>
    <li><b>Προπονητές:</b> ιδιοκτήτες και προπονητές.</li>
    <li><b>Χωρίς λογαριασμό:</b> δεν έχουν συνδεθεί στην εφαρμογή, οπότε τους τυπώνετε το πρόγραμμα.</li>
    <li><b>Ανενεργοί:</b> όσοι σταμάτησαν. Πατήστε για να τους ξαναενεργοποιήσετε.</li></ul>
    <p>Ποιος θέλει νέο πρόγραμμα, ποιος λείπει και ποιου λήγει η συνδρομή φαίνονται στην <b>Αρχική</b>.</p>
    <h4>Νέα προγράμματα σε πολλούς</h4><p>Με το κουμπί «Νέα προγράμματα» επιλέγετε πολλούς αθλητές μαζί, π.χ. όσους τελείωσαν, και τους δίνετε νέο πρόγραμμα με ένα πάτημα.
      Η πηγή είναι είτε «Όσα τελείωσαν» (κάθε πρόγραμμα που ολοκλήρωσε ο αθλητής ξαναφτιάχνεται, με τα κιλά της τελευταίας προπόνησης), είτε ένα πρότυπο.</p>
    <h4>Τι κάνω από εδώ</h4><ul>
    <li>Πατήστε έναν αθλητή για να δείτε τι θα κάνει την επόμενη φορά (κιλά ανά άσκηση), την πρόοδο και το ιστορικό του.</li>
    <li>Από τη σελίδα του αθλητή γράφετε προπόνηση για λογαριασμό του, π.χ. όταν δεν έχει κινητό, ανοίγετε το πρόγραμμά του ή φτιάχνετε νέο
      με «Νέο πρόγραμμα → Αντιγραφή από»: <b>Προηγούμενο</b> (ίδιες ασκήσεις, κιλά από την τελευταία προπόνηση), <b>Άλλον αθλητή</b> ή <b>Πρότυπο</b>.</li>
    <li>Με το <b>«+ Νέος»</b> προσθέτετε αθλητή με όνομα και email.</li></ul>`],
  rotation: ['Προγράμματα σε εναλλαγή', `<p>Ένας αθλητής μπορεί να έχει πολλά ενεργά προγράμματα, π.χ. <b>Πρόγραμμα 1 · Πόδια</b> και <b>Πρόγραμμα 2 · Στήθος</b>.
      Η εφαρμογή του τα βγάζει <b>εναλλάξ</b>: μία φορά το ένα, την επόμενη το άλλο, όποια μέρα κι αν έρθει.</p>
    <ul><li><span class="badge b-brand">σειρά του</span> δείχνει ποιο πρόγραμμα θα ανοίξει την επόμενη φορά. Στην καταγραφή μπορείτε να διαλέξετε άλλο.</li>
    <li>Κάθε πρόγραμμα έχει τις δικές του προπονήσεις, προεπιλογή 4. Όταν φτάσει τις 4, <b>κλείνει μόνο του</b> και ο αθλητής συνεχίζει με όσα έμειναν.</li>
    <li>Νέο πρόγραμμα <b>μπαίνει πάντα στην εναλλαγή</b>. Αν θέλετε να βγει ένα παλιό, ανοίξτε το και πατήστε «Κλείσιμο προγράμματος».</li>
    <li>Ένα κλειστό πρόγραμμα ξαναμπαίνει με «Ξανά σε εναλλαγή», δίνοντας πόσες ακόμα προπονήσεις θα κάνει.</li>
    <li>Όταν κλείσει ένα πρόγραμμα, ο αθλητής εμφανίζεται στην «Αρχική → Νέο πρόγραμμα».</li></ul>`],
  programs: ['Πρότυπα προγράμματα', `<p>Εδώ βρίσκονται μόνο τα <b>πρότυπα</b>: έτοιμα προγράμματα, π.χ. «Αρχάριοι · Δύναμη», που τα αντιγράφετε σε αθλητές.</p>
    <ul><li>Τα προγράμματα κάθε αθλητή είναι στη σελίδα του (Αθλητές → αθλητής → «Προγράμματα»).</li>
    <li>Πρότυπο φτιάχνετε με «+ Πρότυπο» ή από ένα πρόγραμμα αθλητή με «Ως πρότυπο».</li>
    <li>Αλλαγή σε πρότυπο δεν επηρεάζει τα προγράμματα που έχουν ήδη αντιγραφεί.</li>
    <li>Πρότυπο που δεν χρησιμοποιείτε πια: ανοίξτε το → <b>Απενεργοποίηση</b>. Κρύβεται από τη λίστα και την αντιγραφή, και φαίνεται στο φίλτρο «Ανενεργά». Ή <b>Διαγραφή</b> οριστικά.</li></ul>`],
  program: ['Επεξεργασία προγράμματος', `<h4>Γενικά</h4><ul><li><b>Σύνολο προπονήσεων:</b> πόσες φορές θα γίνει το πρόγραμμα. Αν ο αθλητής χάσει μέρες, συνεχίζει από εκεί που έμεινε.
      Στη σελίδα των αθλητών φαίνεται π.χ. 12/24.</li>
    <li><b>Αρίθμηση:</b> κάθε αθλητής έχει Πρόγραμμα 1, 2, 3… Κάθε πρόγραμμα είναι μία λίστα ασκήσεων. Πολλά ενεργά προγράμματα γίνονται εναλλάξ.</li>
    <li><b>Κλείσιμο προγράμματος</b> (κάτω κάτω): το βγάζει από την εναλλαγή. Όταν φτάσει τις προπονήσεις του κλείνει και μόνο του.</li>
    <li>Οι αλλαγές αποθηκεύονται αμέσως, δεν υπάρχει κουμπί «Αποθήκευση».</li></ul>
    <h4>Ανά άσκηση</h4><ul><li><b>Σετ × επαναλήψεις:</b> πατήστε μια έτοιμη επιλογή, π.χ. 3×8–12 σημαίνει 3 σετ των 8 έως 12. Το «Άλλο…» ανοίγει ελεύθερα πεδία.</li>
    <li><b>Διάρκεια:</b> σε ασκήσεις χρόνου δίνετε λεπτά και δευτερόλεπτα, π.χ. διάδρομος 20′, plank 3×45″.</li>
    <li><b>Κιλά έναρξης:</b> με τι κιλά ξεκινά την πρώτη φορά.</li>
    <li><b>Αύξηση κιλών «Αυτόματα»:</b> όταν βγάλει όλα τα σετ στις μέγιστες επαναλήψεις, την επόμενη φορά του προτείνει λίγο περισσότερα κιλά.
      Αν δυσκολευτεί δύο φορές, προτείνει λιγότερα. Μετά από απουσία κρατά τα ίδια ή κατεβάζει λίγο.</li>
    <li><b>«Σταθερά»:</b> προτείνει πάντα τα κιλά που βάλατε. Χρήσιμο για τεχνική, αποκατάσταση ή μηχανήματα με λίγα βάρη.</li>
    <li>Πατήστε το σκίτσο για να δείτε την κίνηση. Με ↑ ↓ αλλάζετε τη σειρά, με ✕ αφαιρείτε την άσκηση.</li></ul>
    <h4>Διαγραφή</h4><p>Κάτω κάτω στη σελίδα. Πρόγραμμα αθλητή διαγράφεται μόνο αν δεν έχει γίνει καμία προπόνηση, π.χ. αν φτιάχτηκε κατά λάθος. Τότε ενεργό γίνεται ξανά το προηγούμενο.</p>
    <h4>Εκτύπωση</h4><p>Οι γραμμές του φύλλου ακολουθούν την άσκηση: σετ × επαναλήψεις και κιλά, μόνο επαναλήψεις, ή χρόνος. Φύλλο A4, με κουτιά για σετ × επαναλήψεις και κιλά. Για αθλητές που θέλουν το πρόγραμμα σε χαρτί.</p>`],
  workout: ['Καταγραφή προπόνησης', `<h4>Βήμα βήμα</h4><ol>
    <li>Η εφαρμογή ανοίγει το πρόγραμμα που είναι σειρά του. Αν ο αθλητής έχει πολλά σε εναλλαγή, αλλάζετε από τα κουμπιά πάνω.</li>
    <li>Σε κάθε άσκηση ρυθμίστε κιλά και επαναλήψεις με τα <b>− / +</b>. Τα κιλά είναι ήδη συμπληρωμένα με την πρόταση της εφαρμογής.</li>
    <li>Για άλλη τιμή, πατήστε τον αριθμό και γυρίστε τη ροδέλα. Πατήστε ξανά τον αριθμό για να τον γράψετε, π.χ. 17,5.</li>
    <li>Πατήστε <b>«Σετ 1 έγινε»</b> μετά από κάθε σετ. Τα επόμενα σετ παίρνουν τα ίδια κιλά.</li>
    <li>Στο τέλος πατήστε <b>«Ολοκλήρωση προπόνησης»</b>. Αποθηκεύονται μόνο τα σετ που σημειώθηκαν.</li></ol>
    <h4>Χρήσιμα</h4><ul><li>Σε ασκήσεις με χρόνο (π.χ. plank) πατήστε <b>«Έναρξη»</b> για αντίστροφη μέτρηση με ήχο στο τέλος.</li>
    <li>Πατήστε ένα σετ που έγινε για να το διορθώσετε. Με «+ σετ» και «− σετ» αλλάζετε πόσα σετ θα κάνετε.</li>
    <li><b>«Προηγ.»</b>: τι κάνατε την προηγούμενη φορά στην ίδια άσκηση.</li>
    <li>Αν κλείσει η εφαρμογή στη μέση, τα σετ της ημέρας δεν χάνονται.</li></ul>`],
  attendance: ['Παρουσίες', `<h4>Τμήμα</h4><ul><li>Διαλέγετε το τμήμα της ώρας (π.χ. 18:00 Kickboxing) και βλέπετε όσους έκλεισαν θέση.</li>
    <li>Πατάτε ✓ σε όσους ήρθαν. Ξαναπατώντας το ✓ το αναιρείτε.</li>
    <li>Για όποιον ήρθε χωρίς να κλείσει θέση, πατήστε <b>«Ήρθε χωρίς κράτηση»</b>: μπαίνει στο τμήμα και σημειώνεται παρών.</li></ul>
    <h4>Όλοι</h4><ul><li>Όλοι οι αθλητές της σχολής, για όσους έρχονται χωρίς τμήμα (π.χ. ελεύθερη προπόνηση στα όργανα).</li>
    <li>Πατάτε το όνομα για παρών. Ξαναπατώντας ρωτάει αν θέλετε αναίρεση.</li>
    <li>Με τα βελάκια ή την ημερομηνία πηγαίνετε σε προηγούμενες ημέρες για διορθώσεις.</li></ul>
    <h4>Καλό να ξέρετε</h4><ul><li>Όταν ο αθλητής καταγράφει προπόνηση στο κινητό του, σημειώνεται παρών αυτόματα.</li>
    <li>Αν η συνδρομή έχει λήξει, η ειδοποίηση γίνεται κόκκινη, ώστε να του το πείτε επιτόπου.</li>
    <li>Στα πακέτα επισκέψεων, κάθε παρουσία αφαιρεί μία επίσκεψη. Αν αναιρέσετε την παρουσία, η επίσκεψη επιστρέφει.</li></ul>
    <h4>Μεμονωμένη προπόνηση</h4><ul><li>Αν σημειώσετε κάποιον χωρίς ενεργή συνδρομή, ανοίγει αυτόματα η «Μεμονωμένη προπόνηση» με την τιμή του τμήματος.</li>
    <li>Πατήστε πώς πλήρωσε (μετρητά, κάρτα, IRIS) ή «Θα πληρώσει» για να μείνει οφειλή. Η πληρωμή καταγράφεται και τη βλέπει ο ιδιοκτήτης στις Συνδρομές.</li>
    <li>Για άγνωστο επισκέπτη: «Ήρθε χωρίς κράτηση» → «Νέος επισκέπτης», με όνομα και τηλέφωνο, χωρίς email.</li>
    <li>Η τιμή μεμονωμένης ορίζεται ανά τμήμα στο Τμήματα → Πρόγραμμα → Επεξεργασία.</li></ul>`],
  classes: ['Τμήματα', `<ul><li>Το πρόγραμμα της εβδομάδας. Με τα βελάκια αλλάζετε εβδομάδα, και ο αριθμός κάτω από κάθε μέρα δείχνει πόσες κρατήσεις έχει.</li>
    <li>Με τα κουμπάκια (Gym, Kick box…) βλέπετε μόνο μία δραστηριότητα.</li>
    <li>Σε κάθε τμήμα βλέπετε πόσες θέσεις έχουν κλειστεί, π.χ. 8/12. Πατήστε το για να δείτε ποιοι έκλεισαν, να προσθέσετε ή να αφαιρέσετε αθλητή, ή να ακυρώσετε μόνο αυτή την ώρα.</li>
    <li><b>Ακύρωση όλης της ημέρας:</b> για αργίες. Ακυρώνει όλες τις ώρες της μέρας που διαλέξατε· με «Επαναφορά ημέρας» ξαναμπαίνουν.</li>
    <li>Τις δραστηριότητες και τις ώρες τις αλλάζετε από το κουμπί «Ωράρια».</li></ul>`],
  classSetup: ['Ωράρια', `<p><b>Ανά δραστηριότητα:</b> η εβδομάδα σε πλέγμα, μία στήλη ανά ημέρα με τις ώρες της. Πατήστε μια ώρα για να αλλάξετε ημέρες ή ώρα μαζί, ή το «+» κάτω από μια ημέρα για νέα ώρα. <b>Ανά ημέρα:</b> όλες οι ώρες μιας ημέρας, με «Αντιγραφή ημέρας σε…» για να στήσετε γρήγορα την εβδομάδα.</p><p>Κάθε δραστηριότητα της σχολής (Kick box, Pilates, Gym, Calisthenics, Personal, Mini group) στήνεται μία φορά εδώ.</p>
    <h4>Είδη</h4><ul><li><b>Με ώρες & θέσεις:</b> σταθερή ώρα με συγκεκριμένες θέσεις, π.χ. Kickboxing Δευ/Τετ/Παρ 18:00 με 12 θέσεις. Το ίδιο και για το gym, αν θέλετε οι αθλητές να κλείνουν ώρα.</li>
    <li><b>Personal 1-1:</b> δίνετε το διάστημα που είστε διαθέσιμοι, π.χ. 10:00–13:00, και χωρίζεται αυτόματα σε ραντεβού.</li></ul>
    <h4>Με πρόγραμμα ασκήσεων</h4><ul><li><b>Ναι</b> (Gym, Calisthenics, Personal): κάθε αθλητής έχει δικό του πρόγραμμα σε αυτή τη δραστηριότητα και καταγράφει σετ και κιλά.</li>
    <li><b>Όχι</b> (Kick box, Pilates): ο αθλητής δεν καταγράφει τίποτα. Η παρουσία ή η κράτηση που τσεκάρετε μετράει ως προπόνηση.</li></ul>
    <h4>Πώς το στήνω</h4><ol><li>Πατήστε «+ Δραστηριότητα»: όνομα, είδος, θέσεις, διάρκεια, προπονητής, αν έχει πρόγραμμα.</li>
    <li>Πατήστε «+ Ώρα», διαλέξτε ημέρες και ώρα. Χωρίς ώρες, ο προπονητής απλώς σημειώνει παρουσία.</li>
    <li>Στην «Επεξεργασία» βάζετε και <b>τιμή μεμονωμένης</b>: τι πληρώνει όποιος έρχεται χωρίς συνδρομή.</li>
    <li>Στο Ταμείο → Πακέτα ορίζετε ποιες δραστηριότητες καλύπτει κάθε πακέτο.</li></ol>
    <p>Με ✕ αφαιρείτε μια ώρα από τις επόμενες εβδομάδες. Οι κανόνες κράτησης (ακύρωση, συνδρομή) είναι στις Ρυθμίσεις.</p>`],
  book: ['Κρατήσεις', `<ul><li>Διαλέξτε ημέρα από τη λωρίδα πάνω. Ο αριθμός κάτω από κάθε μέρα δείχνει πόσα τμήματα έχει.</li>
    <li>Πατήστε <b>«Κράτηση»</b> στο τμήμα που θέλετε. Στα personal διαλέγετε μια ελεύθερη ώρα.</li>
    <li>Αν δεν μπορείτε να έρθετε, πατήστε <b>«Ακύρωση»</b> για να πάρει τη θέση άλλος. Το όριο ακύρωσης φαίνεται κάτω στη σελίδα.</li>
    <li>Τα ραντεβού σας εμφανίζονται πάνω πάνω, στο «Τα ραντεβού μου».</li></ul>`],
  subs: ['Συνδρομές · πώς δουλεύουν', `
    <p>Εδώ ο ιδιοκτήτης βλέπει ποιος έχει πληρώσει και μέχρι πότε. Η λογική είναι απλή: <b>πουλάτε ένα πακέτο</b> στον αθλητή (συνδρομή)
      και <b>καταγράφετε τι πλήρωσε</b> (πληρωμή). Η διαφορά τους είναι η οφειλή.</p>
    <h4>1. Πακέτα (κάντε τα πρώτα)</h4><ul>
    <li>Ο τιμοκατάλογός σας: π.χ. «Μηνιαίο · 50 €» (συνδρομή) ή «10 επισκέψεις · 70 €».</li>
    <li><b>Ισχύει για:</b> διαλέγετε τις δραστηριότητες που καλύπτει, π.χ. μόνο Kick box ή Kick box + Pilates. Καμία επιλογή = όλες. Με <b>Φορές/εβδομάδα</b> βάζετε όριο, π.χ. 3. Ο αθλητής δεν μπορεί να κλείσει θέση σε δραστηριότητα που δεν καλύπτει ή πάνω από το όριο.</li>
    <li>Τα στήνετε μία φορά. Με το 🖨 <b>Εκτύπωση</b> βγαίνει σελίδα A4 με τα πακέτα και τα στοιχεία της σχολής, για να τη δίνετε σε αθλητές.</li></ul>
    <h4>2. Κατάσταση</h4><ul>
    <li>Μία γραμμή ανά αθλητή με την ένδειξη: <span class="badge b-ok">Ενεργή</span> <span class="badge b-warn">Λήγει</span>
      <span class="badge b-bad">Ληγμένη</span> <span class="badge b-muted">Χωρίς</span> <span class="badge b-info">Πάγωμα</span>, και κόκκινο «οφειλή» αν χρωστάει.</li>
    <li>Τα κουτιά πάνω: εισπράξεις του μήνα, συνολικές οφειλές, πόσοι έχουν ενεργή και πόσοι όχι. Τα φίλτρα δείχνουν μόνο μία ομάδα, π.χ. «Λήγουν».</li>
    <li><b>+ Ανανέωση</b> εμφανίζεται όταν η συνδρομή λήγει ή έληξε. <b>€</b> εμφανίζεται όταν υπάρχει οφειλή.</li>
    <li>Πατήστε τον αθλητή για όλο το ιστορικό του: συνδρομές, πληρωμές, πάγωμα και ακύρωση.</li></ul>
    <h4>Συχνές περιπτώσεις</h4><ul>
    <li><b>Ήρθε να ανανεώσει:</b> + Ανανέωση → διαλέγετε πακέτο → «Πληρώθηκαν τώρα» το ποσό → Καταχώρηση. Αν ανανεώσει πριν τη λήξη, η νέα ξεκινά όταν τελειώσει η τρέχουσα.</li>
    <li><b>Πλήρωσε τα μισά:</b> στο «Πληρώθηκαν τώρα» γράψτε όσα έδωσε. Τα υπόλοιπα μένουν οφειλή και τα εξοφλεί αργότερα με €.</li>
    <li><b>Θα πληρώσει αργότερα:</b> «Πληρώθηκαν τώρα» 0. Η συνδρομή ισχύει, αλλά φαίνεται οφειλή.</li>
    <li><b>Έκπτωση:</b> αλλάξτε την «Τιμή» στη νέα συνδρομή και γράψτε σημείωση, π.χ. «φοιτητής».</li>
    <li><b>Τραυματισμός ή διακοπές:</b> πατήστε τον αθλητή → Πάγωμα. Όταν επιστρέψει, Ξεπάγωμα: η λήξη μετατίθεται όσες μέρες έλειψε.</li>
    <li><b>Μεμονωμένη προπόνηση:</b> καταγράφεται από τις Παρουσίες και εμφανίζεται εδώ ως συνδρομή 1 επίσκεψης.</li></ul>
    <h4>3. Πληρωμές</h4><ul><li>Όλες οι εισπράξεις ανά μήνα και ανά τρόπο (μετρητά, κάρτα, IRIS…). Με τα βελάκια αλλάζετε μήνα.</li>
    <li>Η εφαρμογή καταγράφει μόνο. Η απόδειξη εκδίδεται από το σύστημα τιμολόγησης της σχολής.</li></ul>
    <p class="small muted">Οι προπονητές δεν βλέπουν αυτή την ενότητα. Βλέπουν μόνο αν η συνδρομή είναι ενεργή ή ληγμένη.</p>`],
  mysub: ['Η συνδρομή μου', `<ul><li>Μέχρι πότε ισχύει η συνδρομή σας ή πόσες επισκέψεις σας απομένουν.</li>
    <li>Αν υπάρχει υπόλοιπο προς εξόφληση, εμφανίζεται με κόκκινο.</li>
    <li>Στα πακέτα της σχολής, «Το θέλω» ή «Ανανέωση» στέλνει έτοιμο μήνυμα στη σχολή (μπορείτε να το αλλάξετε πριν την αποστολή). Για πάγωμα επικοινωνήστε με τη σχολή.</li></ul>`],
  members: ['Μέλη', `<h4>Καρτέλες</h4><ul><li><b>Ενεργά:</b> όλοι, αθλητές και προσωπικό.</li><li><b>Αθλητές / Προπονητές:</b> μόνο αυτή η ομάδα.</li>
    <li><b>Χωρίς λογαριασμό:</b> όσοι δεν έχουν μπει ακόμα στην εφαρμογή. Δεν βλέπουν το πρόγραμμά τους στο κινητό, γι' αυτό από εδώ το τυπώνετε σε χαρτί με το 🖨.</li>
    <li><b>Ανενεργά:</b> μέλη που σταμάτησαν. Δεν χρεώνονται και δεν χάνεται το ιστορικό τους.</li></ul>
    <h4>Νέο μέλος</h4><p>Γράψτε όνομα και email. Το μέλος φτιάχνει λογαριασμό στην αρχική σελίδα της εφαρμογής με <b>το ίδιο email</b> και συνδέεται αυτόματα με τη σχολή.</p>
    <h4>Σημειώσεις για τον προπονητή</h4><p>Ό,τι πρέπει να ξέρει όποιος τον προπονεί: εμπειρία, τραυματισμοί, περιορισμοί, ώρες που μπορεί. Φαίνονται στη λίστα μελών και με πορτοκαλί πλαίσιο στη σελίδα του αθλητή.
      Ο αθλητής δεν τα βλέπει στην εφαρμογή.</p>`],
  exercises: ['Ασκήσεις', `<ul><li><b>Δικά μου:</b> οι ασκήσεις που μπαίνουν στα προγράμματα. Εμφανίζονται μόνο οι ενεργές· οι υπόλοιπες στο φίλτρο «Ανενεργές».</li>
    <li>Με το <b>⋯</b> δίπλα σε μια άσκηση: <b>Απενεργοποίηση</b> (κρύβεται, το ιστορικό μένει) ή <b>Διαγραφή</b>. Η διαγραφή γίνεται μόνο αν η άσκηση δεν υπάρχει σε κανένα πρόγραμμα ή προπόνηση.</li>
    <li><b>Όλα:</b> έτοιμες ασκήσεις με κινούμενο σκίτσο. Πατήστε + για να μπει στη σχολή.</li>
    <li><b>Νέα:</b> δική σας άσκηση, π.χ. για ένα ειδικό μηχάνημα.</li>
    <li>Πατήστε το σκίτσο για να δείτε την κίνηση.</li>
    <li>Το κουμπί κάμερας θα φτιάχνει ασκήσεις από φωτογραφία μηχανήματος (σύντομα).</li></ul>`],
  settings: ['Ρυθμίσεις', `<ul><li><b>Χρέωση εφαρμογής:</b> πόσο κοστίζει ο μήνας: πάγιο του πακέτου σας + χρέωση ανά ενεργό αθλητή. Μετρούν μόνο οι αθλητές που ήρθαν ή προπονήθηκαν έστω μία φορά μέσα στην περίοδο.</li>
    <li><b>Δυνατότητες:</b> κλείστε ό,τι δεν χρησιμοποιείτε (π.χ. Βιτρίνα) και κρύβεται από τα μενού. Με 🔒 είναι όσες ανήκουν σε μεγαλύτερο πακέτο.</li>
    <li><b>Οι φίλοι μου:</b> γράψτε το email μιας άλλης σχολής και στείλτε της την πρόσκληση. Όταν ενεργοποιηθεί και πληρώσει τον πρώτο μήνα, κερδίζετε 1 μήνα πάγιο δωρεάν.</li>
    <li><b>Συνδρομές:</b> αν ένας αθλητής με ληγμένη συνδρομή απλώς σημειώνεται ή δεν μπορεί να καταγράψει προπόνηση, και πόσες μέρες πριν τη λήξη εμφανίζεται «Λήγει σύντομα».</li>
    <li><b>Κρατήσεις:</b> μέχρι πόσες ώρες πριν ακυρώνει ο αθλητής, πόσες μέρες μπροστά κλείνει θέση, και αν χρειάζεται ενεργή συνδρομή.</li>
    <li><b>Στοιχεία σχολής:</b> διεύθυνση, τηλέφωνο, email και ιστοσελίδα εμφανίζονται στις εκτυπώσεις, π.χ. στα πακέτα συνδρομών.</li>
    <li>Το χρώμα της εφαρμογής το ορίζει η Omnisoft. Φωτεινή ή σκοτεινή εμφάνιση ακολουθεί τη ρύθμιση της συσκευής.</li></ul>`]
};
const help = k => `<button type="button" class="help" data-help="${k}" aria-label="Βοήθεια" title="Βοήθεια">?</button>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-help]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); const [t, h] = HELP[b.dataset.help] || ['Βοήθεια', ''];
  sheet(t, `<div class="help-body">${h}</div><button class="btn block" data-close>Εντάξει</button>`); }, true);

// =====================================================================
// Κέλυφος & πλοήγηση
// =====================================================================
function tabsFor(m) {
  const t = [], active = m && m.gym_status === 'active';
  if (isStaff(m)) {
    // Καθημερινά πρώτα, μετά όσα στήνονται μία φορά. Ο απλός προπονητής βλέπει 4.
    t.push(['home', 'Αρχική', 'home'], ['athletes', 'Μέλη', 'users']);
    if (has('classes', m)) t.push(['classes', 'Τμήματα', 'cal']);
    if (m.is_owner) t.push(['subs', 'Ταμείο', 'wallet'], ['plans', 'Πακέτα', 'tag']);
    if (has('training', m)) t.push(['library', 'Βιβλιοθήκη', 'dumbbell']);
    if (has('messages', m)) t.push(['messages', 'Μηνύματα', 'chat']);
  }
  if (m && m.is_athlete && active && !isStaff(m)) {
    t.push(['me', 'Αρχική', 'home']);
    if (has('classes', m)) t.push(['book', 'Ραντεβού', 'cal']);
    t.push(['card', 'Συνδρομή', 'wallet']);
    if (has('shop', m)) t.push(['shop', 'Βιτρίνα', 'bag']);
    t.push(['progress', 'Ιστορικό', 'clock']);
    if (has('messages', m)) t.push(['messages', 'Μηνύματα', 'chat']);
    t.push(['profile', 'Προφίλ', 'user']);
  }
  if (m && m.is_owner && active) t.push(['settings', 'Ρυθμίσεις', 'cog']);
  if (st.isAdmin) t.push(['admin', 'Διαχείριση', 'shield']);
  return t;
}
function shell() {
  const m = st.cur; applyTheme(m);
  const role = m ? [m.is_owner && 'Ιδιοκτήτης', m.is_coach && 'Προπονητής', m.is_athlete && 'Αθλητής'].filter(Boolean).join(' · ') : 'Διαχειριστής';
  const name = m ? m.gym_name : 'Omnisoft Gym';
  const ini = name.split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
  const tabs = tabsFor(m);
  app.innerHTML = `
    <header class="topbar"><div class="logo">${m && m.logo_url ? `<img src="${esc(m.logo_url)}" alt="">` : esc(ini)}</div>
      <div class="title grow">${esc(name)}<small>${esc(m ? m.full_name : st.user.email)} · ${esc(role)}</small></div>
      ${st.memberships.length > 1 && st.memberships.some(isStaff) ? `<select id="gymSel" aria-label="Σχολή">${st.memberships.map(x =>
        `<option value="${x.member_id}" ${x.member_id === m?.member_id ? 'selected' : ''}>${esc(x.gym_name)}</option>`).join('')}</select>` : ''}
      ${isStaff(m) && m.is_athlete && m.gym_status === 'active' ? `<button class="icon-btn" id="meBtn" title="Η προπόνησή μου" aria-label="Η προπόνησή μου">${icon('user')}</button>` : ''}
      <button class="icon-btn" id="logout" title="Αποσύνδεση" aria-label="Αποσύνδεση">${icon('logout')}</button></header>
    <nav class="tabs">${tabs.map(([k, l, i]) => `<a href="#/${k}" data-k="${k}">${icon(i, 'sm')}${l}${k === 'messages' || k === 'admin' ? `<b class="nbadge" data-badge="${k}" hidden></b>` : ''}</a>`).join('')}</nav>
    <main id="view"></main>
    <nav class="bottomnav ${tabs.length > 5 ? 'scroll' : ''}">${tabs.map(([k, l, i]) => `<a href="#/${k}" data-k="${k}">${icon(i)}<span>${l}</span>${k === 'messages' || k === 'admin' ? `<b class="nbadge" data-badge="${k}" hidden></b>` : ''}</a>`).join('')}</nav>`;
  $('#logout').onclick = () => confirmSheet('Αποσύνδεση', 'Θέλετε να αποσυνδεθείτε;', 'Αποσύνδεση', () => sb.auth.signOut());
  const gs = $('#gymSel');
  if (gs) gs.onchange = () => { store.set('gym_member', gs.value); st.cur = st.memberships.find(x => x.member_id === gs.value); shell(); route(); };
  const mb = $('#meBtn');
  if (mb) mb.onclick = () => sheet('Εγώ ως αθλητής', [has('training') && ['today', 'Η προπόνησή μου', 'play'], ['card', 'Η συνδρομή μου', 'wallet']].filter(Boolean).map(([k, l, i]) =>
    `<a class="card tap list-item" style="text-decoration:none;color:inherit" href="#/${k}" data-close>${icon(i)}<b>${l}</b></a>`).join(''));
  installHint(); startUnread();
}

// ---------- «Βάλε την εφαρμογή στην αρχική οθόνη» (PWA) ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installHint(); });
function installHint() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), mobile = ios || /android/i.test(navigator.userAgent);
  if (standalone || !mobile || store.get('install_hint') === 'no' || !$('header.topbar') || $('#instH')) return;
  if (!ios && !installEvt) return;   // Android: περιμένουμε το beforeinstallprompt
  $('header.topbar').insertAdjacentHTML('afterend', `<div class="install-hint" id="instH">${icon('dumbbell', 'sm')}
    <span class="grow">${ios ? 'Βάλτε την εφαρμογή στην αρχική οθόνη: <b>Κοινοποίηση</b> ⬆︎ → <b>Προσθήκη στην οθόνη Αφετηρίας</b>' : 'Βάλτε την εφαρμογή στην αρχική οθόνη για να ανοίγει με ένα πάτημα'}</span>
    ${ios ? '' : '<button class="btn small" id="instGo">Εγκατάσταση</button>'}<button class="icon-btn" id="instX" aria-label="Κλείσιμο">${icon('x', 'sm')}</button></div>`);
  $('#instX').onclick = () => { store.set('install_hint', 'no'); $('#instH').remove(); };
  const go = $('#instGo');
  if (go) go.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#instH')?.remove(); };
}

const routes = {};
const PARENT = { athlete: 'athletes', program: 'library', cplan: 'classes', cplans: 'library', log: 'athletes', checkin: 'home', programs: 'library', exercises: 'library', members: 'athletes', team: 'athletes', today: 'home', card: 'home', shop: 'plans' };
async function route() {
  destroyCharts(); clearTimers(); $$('.sheet-bg').forEach(x => x.remove());
  const tabs = tabsFor(st.cur);
  let [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const staffOnly = PARENT[name] && isStaff(st.cur);
  const athleteExtra = (['history', 'progress', 'card'].includes(name) || (name === 'today' && has('training')) || (name === 'book' && has('classes'))) && st.cur?.is_athlete;
  if (!routes[name] || (!tabs.find(t => t[0] === name) && !staffOnly && !athleteExtra)) {
    name = tabs[0] ? tabs[0][0] : 'admin';
    if (location.hash !== '#/' + name) history.replaceState(null, '', '#/' + name);
  }
  const key = !isStaff(st.cur) && st.cur?.is_athlete ? ({ today: 'me', history: 'progress' }[name] || name) : (PARENT[name] || name);
  $$('.tabs a, .bottomnav a').forEach(a => a.classList.toggle('active', a.dataset.k === key));
  const an = $(`.bottomnav a[data-k="${key}"]`); if (an) an.scrollIntoView({ block: 'nearest', inline: 'center' });
  const view = $('#view'); view.innerHTML = '<p class="muted">Φόρτωση…</p>';
  window.scrollTo(0, 0);
  try { await routes[name](view, arg); } catch (e) { console.error(e); view.innerHTML = `<div class="card">Σφάλμα: ${esc(e.message || e)}</div>`; }
}
window.addEventListener('hashchange', () => { if (st.user && $('#view')) route(); });

// =====================================================================
// Κοινά δεδομένα
// =====================================================================
async function loadProgram(programId) {
  const p = await q(sb.from('programs').select(`id, name, seq, goal, athlete_id, is_template, total_sessions, active, completed_at, notes, class_type_id, class_types(name),
    program_days(id, day_no, name, program_exercises(id, sort_order, sets, reps_min, reps_max, target_weight, target_seconds,
      auto_progress, notes, metric, exercise_id, exercises(name, animation_code, metric_type, muscle_group, increment_kg)))`).eq('id', programId).single());
  p.program_days.sort((a, b) => a.day_no - b.day_no);
  // Τύπος μέτρησης: του προγράμματος (αν τον άλλαξε ο προπονητής) αλλιώς της άσκησης
  p.program_days.forEach(d => d.program_exercises.forEach(pe => {
    pe.exercises = { ...pe.exercises, base_metric: pe.exercises.metric_type, metric_type: pe.metric || pe.exercises.metric_type }; }));
  p.program_days.forEach(d => d.program_exercises.sort((a, b) => a.sort_order - b.sort_order));
  // Κάθε πρόγραμμα είναι μία λίστα ασκήσεων: χρησιμοποιούμε την πρώτη (μοναδική) «ημέρα» και τη φτιάχνουμε αν λείπει
  if (!p.program_days.length) {
    const d = await q(sb.from('program_days').insert({ gym_id: st.cur.gym_id, program_id: p.id, day_no: 1, name: 'Προπόνηση' }).select('id').single());
    p.program_days = [{ id: d.id, day_no: 1, name: 'Προπόνηση', program_exercises: [] }];
  }
  p.day = p.program_days[0];
  p.exercisesAll = p.program_days.flatMap(d => d.program_exercises);
  return p;
}
const progTitle = p => p.is_template ? p.name : (p.seq ? 'Πρόγραμμα ' + p.seq : p.name);
async function activeProgramId(athleteId) {
  const r = await q(sb.from('programs').select('id').eq('athlete_id', athleteId).eq('active', true).order('start_date', { ascending: false }).limit(1));
  return r[0]?.id || null;
}
async function gymExercises(all) {
  let x = sb.from('exercises').select('id, name, muscle_group, metric_type, animation_code, active, increment_kg').eq('gym_id', st.cur.gym_id)
    .order('muscle_group').order('name');
  if (!all) x = x.eq('active', true);
  return q(x);
}
async function programActivities() {
  return q(sb.from('class_types').select('id, name, color').eq('gym_id', st.cur.gym_id).eq('has_program', true).eq('active', true).order('name'));
}
function groupBy(arr, fn) { const m = new Map(); arr.forEach(x => { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; }

// =====================================================================
// Προπονητής: Σήμερα (αρχική)
// =====================================================================
routes.home = async view => {
  const g = st.cur.gym_id, owner = st.cur.is_owner, cls = has('classes'), trn = has('training'), msg = has('messages');
  // Προεπιλογή (όσοι δεν έχουν αλλάξει τίποτα στο ⚙): κρυφή η «Πληρότητα τμημάτων» για πιο απλή Αρχική
  const hidden = new Set(st.user.user_metadata?.home_hidden || JSON.parse(store.get('home_hidden') || 'null') || ['week']);
  const on = k => !hidden.has(k);
  const HOME_CARDS = [owner && ['setup', 'Οδηγός πρώτων βημάτων'], ['kpi', 'Αριθμοί ημέρας'], ['att', 'Κουμπί «Παρουσίες»'], ['quick', 'Γρήγορες ενέργειες'],
    cls && ['next', 'Επόμενα τμήματα ανά δραστηριότητα'], cls && ['today', 'Τμήματα σήμερα'], ['pain', 'Αξιολογήσεις & πόνος'],
    ['sub', 'Συνδρομές που λήγουν'], owner && ['debt', 'Οφειλές'], ['away', 'Αθλητές που χάνονται'], ['bday', 'Γενέθλια'], ['names', 'Εορτολόγιο'],
    trn && ['prog', 'Νέο πρόγραμμα'], cls && ['week', 'Πληρότητα τμημάτων (7 ημέρες)']].filter(Boolean);
  const QA = [['newm', 'Μέλος', 'plus'], owner && ['pay', 'Πληρωμή', 'euro'], msg && ['ann', 'Ανακοίνωση', 'send'], ['qr', 'QR', 'qr']].filter(Boolean);
  const nk = owner ? 4 : 3, sk = '<div class="skel-card"><i></i><i></i><i></i></div>';
  // Σειρά καρτών: όπως την όρισε ο χρήστης (⚙), οι νέες/άγνωστες στη θέση τους από την προεπιλογή
  const keys = HOME_CARDS.map(c => c[0]), saved = (st.user.user_metadata?.home_order || JSON.parse(store.get('home_order') || '[]')).filter(k => keys.includes(k));
  const ORDER = [...saved]; keys.forEach((k, i) => { if (!ORDER.includes(k)) { const prev = keys.slice(0, i).reverse().find(x => ORDER.includes(x));
    ORDER.splice(prev ? ORDER.indexOf(prev) + 1 : 0, 0, k); } });
  const LBL = Object.fromEntries(HOME_CARDS);
  const slot0 = k => k === 'kpi' ? `<div class="kpis kpis4 kpi-btns home-kpi" id="hKpi">${'<div class="kpi skel"><b>&nbsp;</b><span>&nbsp;</span></div>'.repeat(nk)}</div>`
    : k === 'att' ? `<a class="btn block big-btn" href="#/checkin" style="margin-bottom:12px">${icon('checkSq', 'sm')}Παρουσίες</a>`
    : k === 'quick' ? `<div class="qa" style="grid-template-columns:repeat(${QA.length},1fr)">${QA.map(([q2, l, i]) => `<button class="qa-b" data-qa="${q2}">${icon(i)}<span>${l}</span></button>`).join('')}</div>` : '';
  view.innerHTML = `
    <div class="head-row"><h1>Αρχική ${help('home')}</h1><div class="row nowrap" style="gap:6px"><span class="muted small">${DAYS[new Date().getDay()]} ${fmtDate(todayISO())}</span>
      <button class="icon-btn" id="homeCfg" title="Προσαρμογή αρχικής" aria-label="Προσαρμογή αρχικής">${icon('cog', 'sm')}</button></div></div>
    ${ORDER.filter(on).map(k => `<div id="hc-${k}">${slot0(k)}</div>`).join('')}
    <div id="todo">${sk}${sk}</div>`;
  $('#homeCfg').onclick = () => sheet('Τι θα βλέπω στην Αρχική', `<p class="small muted" style="margin-top:0">Ενεργοποιήστε ή κρύψτε κάρτες και αλλάξτε τη σειρά τους με τα βελάκια.
      Κάθε προπονητής έχει τη δική του επιλογή. Οι κάρτες χωρίς τίποτα να δείξουν κρύβονται μόνες τους.</p>
    <div id="hcList">${ORDER.map(k => `<div class="hc-row" data-k="${k}"><label class="check grow" style="margin:0"><input type="checkbox" data-hc="${k}" ${hidden.has(k) ? '' : 'checked'}>${esc(LBL[k])}</label>
      <button type="button" class="icon-btn" data-mv="-1" aria-label="Πάνω">${icon('up', 'sm')}</button><button type="button" class="icon-btn" data-mv="1" aria-label="Κάτω">${icon('down', 'sm')}</button></div>`).join('')}</div>
    <p class="tiny" style="text-align:right;margin:6px 0 0"><button type="button" class="link-btn" id="hcReset">Προεπιλεγμένη σειρά</button></p>
    ${owner ? `<p class="small muted">Τα όρια (πότε «χάνεται» ένας αθλητής, πότε ένα πρόγραμμα είναι παλιό) αλλάζουν στις <a href="#/settings" data-close>Ρυθμίσεις</a>.</p>` : ''}
    <button class="btn block" id="hcSave" style="margin-top:12px">Αποθήκευση</button>`, (el, close) => {
    const L = $('#hcList', el);
    L.onclick = e => { const b = e.target.closest('[data-mv]'); if (!b) return; const row = b.closest('.hc-row');
      if (b.dataset.mv === '-1' && row.previousElementSibling) L.insertBefore(row, row.previousElementSibling);
      else if (b.dataset.mv === '1' && row.nextElementSibling) L.insertBefore(row.nextElementSibling, row);
      row.classList.add('moved'); setTimeout(() => row.classList.remove('moved'), 400); };
    $('#hcReset', el).onclick = () => keys.forEach(k => L.appendChild($(`.hc-row[data-k="${k}"]`, L)));
    $('#hcSave', el).onclick = async () => {
      const hid = $$('[data-hc]', el).filter(c => !c.checked).map(c => c.dataset.hc), ord = $$('.hc-row', el).map(r => r.dataset.k);
      close(); await saveHomeHidden(hid, ord); route(); };
  });
  $$('[data-qa]', view).forEach(b => b.onclick = () => ({
    newm: () => memberSheet(null, () => route()),
    pay: () => pickMembers('Πληρωμή · επιλογή αθλητή', false, async ([id]) => { const D = await SUBS.load(); if (D.members.some(m => m.id === id)) SUBS.memberSheet(id, D); else toast('Το μέλος δεν είναι ενεργός αθλητής', true); }),
    ann: () => announceSheet(),
    qr: () => joinQrSheet() }[b.dataset.qa])());

  const todo = $('#todo', view);
  let H; try { H = await q(sb.rpc('coach_home', { p_gym: g })); } catch { todo.innerHTML = ''; return; }
  if (!todo.isConnected) return;   // άλλαξε σελίδα στο μεταξύ
  const S = H.settings, rows = H.rows, RM = Object.fromEntries(rows.map(r => [r.athlete_id, r]));
  const SS = Object.fromEntries(H.subs.map(x => [x.member_id, x])), DB = Object.fromEntries((H.debts || []).map(x => [x.member_id, +x.amount]));
  const needsProg = new Set(H.prog_att), OLD = Object.fromEntries(H.old_prog.map(x => [x.athlete_id, x.since]));
  const weeksAgo = d => Math.floor((Date.now() - new Date(d + 'T12:00:00')) / (7 * 864e5));
  const live = H.today.filter(x => new Date(x.ends_at).getTime() > Date.now());

  // ---------- Οδηγός πρώτων βημάτων (ιδιοκτήτης) ----------
  if (owner && H.setup && on('setup')) {
    const steps = setupSteps(H.setup), done = steps.filter(s => s[1]).length;
    if (done < steps.length) {
      $('#hc-setup').innerHTML = `<div class="card setup-card">${setupHtml(steps)}
        <p class="tiny" style="margin:8px 0 0;text-align:right"><button class="link-btn" id="setupHide">Απόκρυψη οδηγού</button></p></div>`;
      setupBind($('#hc-setup'), () => route());
      $('#setupHide').onclick = async () => { hidden.add('setup'); $('#hc-setup').innerHTML = ''; await saveHomeHidden([...hidden]);
        toast('Ο οδηγός κρύφτηκε. Τον βρίσκετε πάντα στις Ρυθμίσεις → Αρχικές ρυθμίσεις.'); };
    }
  }

  // ---------- Αριθμοί ημέρας ----------
  const nExp = rows.filter(r => ['expiring', 'expired'].includes(SS[r.athlete_id]?.status)).length;
  const debtSum = Object.values(DB).reduce((a, v) => a + v, 0);
  if (on('kpi')) $('#hKpi').innerHTML = [
    ['#/checkin/all', H.came, 'ήρθαν σήμερα ›', 'accent'],
    ['#/athletes', rows.length, 'ενεργοί αθλητές'],
    owner ? ['#/subs/payments', money(H.income), 'εισπράξεις ' + MONTHS[new Date().getMonth()].toLowerCase()] : ['#/subs', nExp, 'συνδρομές λήγουν'],
    owner && ['#/subs', money(debtSum), 'οφειλές', debtSum ? 'bad' : '']].filter(Boolean).map(([h, v, l, c]) =>
    `<a class="kpi ${c === 'accent' ? 'accent' : ''}" href="${h}"><b ${c === 'bad' ? 'style="color:var(--bad)"' : ''}>${v}</b><span>${l}</span></a>`).join('');
  if (!owner && on('kpi')) $('#hKpi a[href="#/subs"]')?.removeAttribute('href');

  // ---------- Επόμενα τμήματα ανά δραστηριότητα (βελάκια ‹ › για τα επόμενα 7 ημερών) ----------
  // Πόσες προπονήσεις μένουν στα ενεργά προγράμματα του αθλητή για αυτή τη δραστηριότητα (null = δεν έχει πρόγραμμα)
  const progLeft = (r, ct) => { const ps = (r?.programs || []).filter(p => p.total != null && (!ct || !p.ct || p.ct === ct));
    return ps.length ? ps.reduce((a, p) => a + Math.max(0, p.total - (p.done || 0)), 0) : null; };
  const firstBook = {};   // πρώτη επόμενη κράτηση ανά αθλητή
  H.next.forEach(({ ses: s, people }) => people.forEach(p => { if (p.status === 'booked' && (!firstBook[p.member_id] || s.starts_at < firstBook[p.member_id].starts_at)) firstBook[p.member_id] = s; }));
  const whenS = t => { const d = athDay(t), diff = Math.round((new Date(d + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 864e5);
    return diff === 0 ? 'Σήμερα' : diff === 1 ? 'Αύριο' : DAYS[new Date(d + 'T12:00:00').getDay()].slice(0, 3) + ' ' + fmtDate(d).slice(0, 5); };
  if (cls && on('next') && H.next.length) {
    const PST = { attended: 'ok', no_show: 'bad', booked: '' };
    const byCt = [...groupBy(H.next, n => n.ses.class_type_id).values()], pos = byCt.map(() => 0);
    const soon = s => athDay(s.starts_at) === todayISO() && new Date(s.starts_at).getTime() - Date.now() < 60 * 6e4;
    const flag = (p, s) => { if (!trn || !s.has_program || p.status !== 'booked') return '';
      const r = RM[p.member_id], left = progLeft(r, s.class_type_id);
      return r && (left === null || left <= S.program_soon) ? ` np" title="${left === null ? 'Χωρίς πρόγραμμα' : left ? `Μένουν ${left} προπονήσεις` : 'Τελείωσε το πρόγραμμα'}` : ''; };
    const drawNext = () => {
      $('#hc-next').innerHTML = `<div class="card" style="padding:4px 14px"><div class="row between nowrap" style="padding:10px 0">${icon('cal', 'sm')}<b class="grow">Επόμενα τμήματα ανά δραστηριότητα</b></div>
      ${byCt.map((L, i) => { const { ses: s, people } = L[pos[i]];
        return `<div class="nx" style="border-top:1px solid var(--line)"><div class="row nowrap" style="gap:4px">
          <button class="icon-btn nx-a" data-nv="${i}|-1" ${pos[i] ? '' : 'disabled'} aria-label="Προηγούμενο">${icon('left', 'sm')}</button>
          <button class="ses-row grow" data-nx="${i}"><span class="ses-time">${hhmm(s.starts_at)}<small>${whenS(s.starts_at)}</small></span>
            <span class="ses-dot" style="background:${esc(s.color)}"></span>
            <span class="grow" style="min-width:0"><b>${esc(s.name)}</b><span class="small muted"> ${s.coach_name ? esc(s.coach_name) : ''}</span></span>
            <span class="nowrap small">${s.kind === 'personal' ? '<span class="badge b-info">ραντεβού</span>' : `${fillBar(s)} ${s.booked}/${s.capacity}`}</span></button>
          <button class="icon-btn nx-a" data-nv="${i}|1" ${pos[i] < L.length - 1 ? '' : 'disabled'} aria-label="Επόμενο">${icon('right', 'sm')}</button></div>
        <div class="pchips">${people.map(p => `<a class="pchip ${PST[p.status] || ''}${flag(p, s)}" href="#/athlete/${p.member_id}">${avatar(p.name, 'xs', p.member_id)}<span>${esc(p.name.split(/\s+/)[0])}</span></a>`).join('')
          || '<span class="tiny muted">Καμία κράτηση ακόμα</span>'}
          ${soon(s) ? `<a class="btn small" href="#/checkin/class" style="margin-left:auto">${icon('checkSq', 'sm')}Παρουσίες</a>` : ''}</div></div>`; }).join('')}
        ${trn && H.next.some(n => n.ses.has_program) ? `<p class="tiny muted" style="margin:6px 0 10px"><span class="pchip np demo">📋</span> θέλει νέο πρόγραμμα (μένουν ≤ ${S.program_soon} προπονήσεις ή δεν έχει)</p>` : ''}</div>`;
      $$('[data-nx]').forEach(b => b.onclick = () => { const i = +b.dataset.nx; sessionSheet(byCt[i][pos[i]].ses, () => route()); });
      $$('[data-nv]').forEach(b => b.onclick = () => { const [i, d] = b.dataset.nv.split('|').map(Number); pos[i] = Math.max(0, Math.min(byCt[i].length - 1, pos[i] + d)); drawNext(); });
    };
    drawNext();
  }

  // ---------- Λίστες εκκρεμοτήτων ----------
  const progNow = rows.filter(r => r.to_renew > 0 || (!r.active_programs && needsProg.has(r.athlete_id)) || OLD[r.athlete_id]), pnSet = new Set(progNow);
  const fbT = r => firstBook[r.athlete_id]?.starts_at || '9999';
  const progSoon = rows.filter(r => !pnSet.has(r) && r.active_programs > 0 && (x => x !== null && x > 0 && x <= S.program_soon)(progLeft(r)))
    .sort((a, b) => fbT(a).localeCompare(fbT(b)) || progLeft(a) - progLeft(b));
  const G0 = [
    cls && ['today', 'Τμήματα σήμερα', 'cal', live.map(x => [{ ses: x }, ''])],
    ['pain', 'Αξιολογήσεις & πόνος (7 ημέρες)', 'alert', H.feedback.filter(x => RM[x.athlete_id]).map(x => [RM[x.athlete_id],
      [fmtDate(x.performed_on), feedbackLine(x), x.notes].filter(Boolean).join(' · '), (x.tags || []).includes('pain')])],
    ['sub', 'Συνδρομές που λήγουν', 'wallet', rows.filter(r => ['expiring', 'expired'].includes(SS[r.athlete_id]?.status))
      .sort((a, b) => (SS[a.athlete_id].end_date || '').localeCompare(SS[b.athlete_id].end_date || ''))
      .map(r => { const x = SS[r.athlete_id]; return [r, [SUB[x.status][1], subLine(x)].join(' · ')]; })],
    owner && ['debt', 'Οφειλές', 'euro', Object.keys(DB).filter(id => RM[id]).sort((a, b) => DB[b] - DB[a]).map(id => [RM[id], 'Χρωστάει ' + money(DB[id])])],
    ['away', `Χάνονται · λείπουν πάνω από ${S.away_days} ημέρες`, 'clock', rows.filter(r => r.days_absent > S.away_days).sort((a, b) => b.days_absent - a.days_absent)
      .map(r => [r, 'Τελευταία φορά ' + relDays(r.days_absent)])],
    ['bday', 'Γενέθλια', 'gift', H.birthdays.map(b => [{ athlete_id: b.member_id, full_name: b.name, bday: b },
      `${b.in_days === 0 ? '🎉 Σήμερα' : b.in_days === 1 ? 'Αύριο' : DAYS[new Date(addDays(todayISO(), b.in_days) + 'T12:00:00').getDay()]} · ${b.age} ετών`])],
    trn && ['prog', 'Νέο πρόγραμμα', 'clip', [...progNow.map(r => [r,
      !r.active_programs && r.to_renew ? 'Τελείωσε το πρόγραμμα' : !r.active_programs ? 'Δεν έχει πρόγραμμα'
        : OLD[r.athlete_id] && !r.to_renew ? `Ίδιο πρόγραμμα ${weeksAgo(OLD[r.athlete_id])} εβδομάδες (από ${fmtDate(OLD[r.athlete_id])})`
        : 'Ενεργά: ' + (r.programs || []).map(p => p.name).join(', ')]),
      ...progSoon.map(r => { const left = progLeft(r), fb = firstBook[r.athlete_id];
        return [r, `Τελειώνει σύντομα · μένουν ${left} ${left === 1 ? 'προπόνηση' : 'προπονήσεις'}${fb ? ` · έρχεται ${whenS(fb.starts_at)} ${hhmm(fb.starts_at)}` : ''}`]; })]],
  ].filter(Boolean);
  const open = new Set();
  const right = (k, r, extra) => k === 'prog' ? `<button class="btn small" data-np="${r.athlete_id}">${icon('plus', 'sm')}Πρόγραμμα</button>`
    : k === 'debt' || k === 'sub' && owner ? `<button class="btn secondary small" data-pay="${r.athlete_id}" title="Ταμείο">${icon('euro', 'sm')}</button>`
    : (k === 'away' || k === 'bday') && msg ? `<button class="icon-btn" data-msg="${r.athlete_id}" title="Μήνυμα" aria-label="Μήνυμα">${icon('chat', 'sm')}</button>`
    : `<a href="#/athlete/${r.athlete_id}" class="muted">${icon('right', 'sm')}</a>`;
  const draw = () => {
    if (!todo.isConnected) return;
    const G = G0.filter(x => x[3] && x[3].length && on(x[0]));
    G0.forEach(([k]) => { const sl = $('#hc-' + k, view); if (sl) sl.innerHTML = ''; });
    G.forEach(([k, l, i, xs]) => { const sl = $('#hc-' + k, view); if (sl) sl.innerHTML = `<div class="card" style="padding:4px 14px">
      <div class="row between nowrap" style="padding:10px 0">${icon(i, 'sm')}<b class="grow">${l}</b><span class="badge b-muted">${xs.length}</span></div>
      ${(open.has(k) ? xs : xs.slice(0, 4)).map(([r, why, warn]) => r.ses ? `<button class="ses-row" data-ses="${r.ses.session_id}" style="border-top:1px solid var(--line)">
          <span class="ses-time">${hhmm(r.ses.starts_at)}</span><span class="ses-dot" style="background:${esc(r.ses.color)}"></span>
          <span class="grow"><b>${esc(r.ses.name)}</b><span class="small muted"> ${r.ses.coach_name ? esc(r.ses.coach_name) : ''}</span></span>
          <span class="nowrap small">${r.ses.kind === 'personal' ? '<span class="badge b-info">κλεισμένο</span>' : `${fillBar(r.ses)} ${r.ses.booked}/${r.ses.capacity}`}</span></button>`
        : `<div class="row nowrap" style="padding:8px 0;border-top:1px solid var(--line)">
        <a class="row nowrap grow" href="#/athlete/${r.athlete_id}" style="text-decoration:none;color:inherit;min-width:0">
        ${avatar(r.full_name, '', r.athlete_id)}<div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(r.full_name)}</b><div class="tiny ${warn ? '' : 'muted'}" ${warn ? 'style="color:var(--bad)"' : ''}>${esc(why)}</div></div></a>
        ${right(k, r)}</div>`).join('')}
      ${xs.length > 4 && !open.has(k) ? `<button class="btn ghost small block" data-more="${k}" style="margin:4px 0 8px">Όλοι (${xs.length})</button>` : ''}</div>`; });
    todo.innerHTML = G.length || (on('next') && H.next.length) ? '' : `<div class="card empty">${icon('check')}<p>Όλα εντάξει, τίποτα εκκρεμές.</p></div>`;
    const R = view;
    $$('[data-more]', R).forEach(b => b.onclick = () => { open.add(b.dataset.more); draw(); });
    $$('[data-np]', R).forEach(b => b.onclick = () => createProgramFor(b.dataset.np));
    $$('[data-ses]', R).forEach(b => b.onclick = () => sessionSheet(live.find(x => x.session_id === b.dataset.ses), () => route()));
    $$('[data-pay]', R).forEach(b => b.onclick = async () => { const D = await SUBS.load(); SUBS.memberSheet(b.dataset.pay, D); });
    $$('[data-msg]', R).forEach(b => b.onclick = () => { const id = b.dataset.msg, bd = H.birthdays.find(x => x.member_id === id && x.in_days === 0);
      const first = voc(RM[id]?.full_name || bd?.name);
      quickMsg(id, RM[id]?.full_name || bd?.name || '', bd ? `Χρόνια πολλά ${first}! 🎉 Να είσαι πάντα υγιής και δυνατός/ή. Σε περιμένουμε!`
        : `Γεια σου ${first}! Σε χάσαμε τελευταία, όλα καλά; Σε περιμένουμε στη σχολή 💪`); });
  };
  draw();

  // ---------- Γιορτές: ποιοι γιορτάζουν σήμερα και ποια μέλη γιορτάζουν τις επόμενες 7 ημέρες ----------
  if (on('names') && window.NameDays) {
    const names0 = NameDays.on(todayISO());
    const cel = []; for (let k = 0; k < 7; k++) { const d = addDays(todayISO(), k);
      rows.forEach(r => { const n = NameDays.celebrates(r.full_name, d); if (n) cel.push({ r, n, k }); }); }
    const whenK = k => k === 0 ? '🎉 Σήμερα' : k === 1 ? 'Αύριο' : DAYS[new Date(addDays(todayISO(), k) + 'T12:00:00').getDay()] + ' ' + fmtDate(addDays(todayISO(), k)).slice(0, 5);
    let allN = false;
    const drawN = () => { $('#hc-names').innerHTML = `<div class="card" style="padding:4px 14px"><div class="row between nowrap" style="padding:10px 0">${icon('gift', 'sm')}<b class="grow">Εορτολόγιο</b>${cel.length ? `<span class="badge b-muted">${cel.length}</span>` : ''}</div>
      <div class="small" style="padding:0 0 10px"><span class="muted">Σήμερα γιορτάζουν:</span> ${names0.length ? esc(names0.slice(0, allN ? 99 : 8).join(', ')) + (names0.length > 8 && !allN ? ` <button class="linkbtn small" id="ndAll">+${names0.length - 8}</button>` : '') : '<span class="muted">καμία γνωστή γιορτή</span>'}</div>
      ${cel.map(({ r, n, k }) => `<div class="row nowrap" style="padding:8px 0;border-top:1px solid var(--line)">
        <a class="row nowrap grow" href="#/athlete/${r.athlete_id}" style="text-decoration:none;color:inherit;min-width:0">${avatar(r.full_name, '', r.athlete_id)}
        <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(r.full_name)}</b><div class="tiny muted">${whenK(k)} · ${esc(n)}</div></div></a>
        ${msg && k === 0 ? `<button class="icon-btn" data-ndm="${r.athlete_id}" title="Ευχές" aria-label="Ευχές">${icon('chat', 'sm')}</button>` : ''}</div>`).join('')}</div>`;
      if ($('#ndAll')) $('#ndAll').onclick = () => { allN = true; drawN(); };
      $$('[data-ndm]').forEach(b => b.onclick = () => { const r = RM[b.dataset.ndm], first = voc(r.full_name);
        quickMsg(r.athlete_id, r.full_name, `Χρόνια πολλά ${first}! 🎉 Να χαίρεσαι το όνομά σου, πάντα υγεία και δύναμη! 💪`); });
    };
    drawN();
  }

  // ---------- Πληρότητα τμημάτων 7 ημερών ----------
  if (cls && on('week') && H.week.length) {
    $('#hc-week').innerHTML = `<div class="card"><div class="row between nowrap" style="margin-bottom:6px">${icon('trend', 'sm')}<b class="grow">Πληρότητα τμημάτων · 7 ημέρες</b></div>
      ${H.week.map(w => { const pct = w.capacity ? Math.round(100 * w.booked / w.capacity) : 0;
        return `<div class="wk-row"><span class="ses-dot" style="background:${esc(w.color)}"></span><b class="grow ellipsis">${esc(w.name)}</b>
          <div class="meter" style="width:90px"><i style="width:${Math.min(100, pct)}%;background:${pct >= 90 ? 'var(--bad)' : pct >= 60 ? 'var(--warn)' : 'var(--ok)'}"></i></div><b class="small" style="width:40px;text-align:right">${pct}%</b></div>
          <div class="tiny muted" style="margin:0 0 8px 18px">${w.n} τμήματα · ${w.booked}/${w.capacity} θέσεις${w.full_n ? ` · <b style="color:var(--bad)">${w.full_n} γεμάτα</b>` : ''}${w.empty_n ? ` · ${w.empty_n} χωρίς κράτηση` : ''}</div>`; }).join('')}
      <p class="tiny muted" style="margin:4px 0 0">Γεμάτα τμήματα: ίσως αξίζει δεύτερη ώρα. Άδεια: ίσως αλλαγή ώρας ή ανακοίνωση.</p></div>`;
  }

};
// Οδηγός πρώτων βημάτων: τα βήματα (κοινά για την κάρτα στην Αρχική και τις Ρυθμίσεις → Αρχικές ρυθμίσεις)
function setupSteps(U) {
  const cls = has('classes');
  return [
    ['info', U.info, 'Στοιχεία σχολής', 'Τηλέφωνο, διεύθυνση, λογότυπο. Φαίνονται στις εκτυπώσεις.', '#/settings/info'],
    cls && ['activities', U.activities, 'Δραστηριότητες', 'π.χ. Kick box, Pilates, Gym, Personal', '#/classes/setup'],
    cls && ['slots', U.slots, 'Ωράρια τμημάτων', 'Ημέρες, ώρες και θέσεις κάθε τμήματος', '#/classes/setup'],
    ['plans', U.plans, 'Πακέτα συνδρομών', 'Ο τιμοκατάλογός σου, π.χ. «Μηνιαίο 50 €»', '#/plans'],
    ['athletes', U.athletes > 0, 'Πρώτοι αθλητές', 'Πρόσθεσε μέλη με όνομα και email', 'newm'],
    ['linked', U.linked > 0, 'Αθλητές στην εφαρμογή', 'Δείξε το QR: σκανάρουν και μπαίνουν μόνοι τους', 'qr'],
    ['first_att', U.first_att, 'Πρώτη παρουσία', 'Σημείωσε ποιος ήρθε σήμερα', '#/checkin']].filter(Boolean);
}
function setupHtml(steps, all) {
  const done = steps.filter(s => s[1]).length;
  return `<div class="row between nowrap"><b>${icon('flame', 'sm')} ${done === steps.length ? 'Όλα έτοιμα!' : `Ξεκίνα σε ${steps.length} βήματα`}</b>
      <span class="badge b-brand">${done}/${steps.length}</span></div>
    <div class="meter" style="margin:10px 0 4px"><i style="width:${Math.round(100 * done / steps.length)}%"></i></div>
    ${steps.map(([k, ok, t, d, go], i) => `<div class="setup-step ${ok ? 'ok' : ''}"><span class="ss-n">${ok ? icon('check', 'sm') : i + 1}</span>
      <div class="grow" style="min-width:0"><b>${t}</b><div class="tiny muted">${d}</div></div>
      ${ok && !all ? '' : go.startsWith('#') ? `<a class="btn small ${ok ? 'secondary' : ''}" href="${go}" data-close>${ok ? 'Άνοιγμα' : 'Πάμε'}</a>`
        : `<button class="btn small ${ok ? 'secondary' : ''}" data-qa2="${go}">${ok ? 'Άνοιγμα' : 'Πάμε'}</button>`}</div>`).join('')}`;
}
function setupBind(el, after) {
  $$('[data-qa2]', el).forEach(b => b.onclick = () => b.dataset.qa2 === 'qr' ? joinQrSheet() : memberSheet(null, after));
}
// Ρυθμίσεις → Αρχικές ρυθμίσεις: ο οδηγός πάντα διαθέσιμος, και όταν έχει ολοκληρωθεί ή κρυφτεί
async function setupSheet() {
  let H; try { H = await q(sb.rpc('coach_home', { p_gym: st.cur.gym_id })); } catch { return; }
  const hid = st.user.user_metadata?.home_hidden || JSON.parse(store.get('home_hidden') || '[]');
  sheet('Αρχικές ρυθμίσεις', `<p class="small muted" style="margin-top:0">Τα βασικά βήματα για να ξεκινήσει η σχολή. Μπορείτε να ανοίξετε ξανά οποιοδήποτε βήμα.</p>
    ${setupHtml(setupSteps(H.setup || {}), true)}
    ${hid.includes('setup') ? `<button class="btn secondary block" id="ssShow" style="margin-top:14px">Εμφάνιση οδηγού στην Αρχική</button>` : ''}`, (el, close) => {
    setupBind(el, () => { close(); route(); });
    $$('[data-qa2]', el).forEach(b => b.addEventListener('click', close));
    if ($('#ssShow', el)) $('#ssShow', el).onclick = async () => { await saveHomeHidden(hid.filter(k => k !== 'setup')); close(); toast('Ο οδηγός θα φαίνεται στην Αρχική μέχρι να ολοκληρωθεί'); };
  });
}
async function saveHomeHidden(hid, order) {
  store.set('home_hidden', JSON.stringify(hid)); if (order) store.set('home_order', JSON.stringify(order));
  try { const r = await sb.auth.updateUser({ data: order ? { home_hidden: hid, home_order: order } : { home_hidden: hid } }); if (r.data?.user) st.user = r.data.user; } catch {}
}
// Γρήγορο μήνυμα σε αθλητή (γενέθλια, «σε χάσαμε»), στη συνομιλία του με τη σχολή
function quickMsg(memberId, name, text) {
  sheet('Μήνυμα σε ' + name, `<textarea id="qmT" rows="4" style="width:100%">${esc(text)}</textarea>
    <button class="btn block" id="qmS" style="margin-top:10px">${icon('send', 'sm')}Αποστολή</button>`, (el, close) => {
    $('#qmS', el).onclick = async () => { const body = $('#qmT', el).value.trim(); if (!body) return;
      try { const r = await q(sb.rpc('send_thread_message', { p_gym: st.cur.gym_id, p_body: body, p_member: memberId }));
        pushNotify({ message_id: r.message_id }); close(); toast('Στάλθηκε'); } catch {} };
  });
}

// Viber: άνοιγμα συνομιλίας με τον αθλητή με έτοιμο κείμενο (draft). Το κείμενο αντιγράφεται και στο πρόχειρο,
// γιατί κάποιες εκδόσεις του Viber αγνοούν το draft — τότε απλά το επικολλά.
function viberNum(phone) {
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (!d.startsWith('+')) d = (d.length === 10 ? '+30' : '+') + d;
  return d;
}
function viberMsg(name, phone, text) {
  sheet('Viber · ' + name, `<textarea id="vbT" rows="4" style="width:100%">${esc(text)}</textarea>
    <button class="btn block" id="vbS" style="margin-top:10px;background:#7360f2;border-color:#7360f2">${icon('send', 'sm')}Άνοιγμα στο Viber</button>
    <p class="tiny muted center" style="margin:6px 0 0">Ανοίγει το Viber στη συνομιλία με ${esc(phone)}. Αν δεν εμφανιστεί το κείμενο, κάντε επικόλληση (έχει αντιγραφεί).</p>`, (el, close) => {
    $('#vbS', el).onclick = async () => { const body = $('#vbT', el).value.trim();
      try { await navigator.clipboard.writeText(body); } catch {}
      close(); location.href = `viber://chat?number=${encodeURIComponent(viberNum(phone))}&draft=${encodeURIComponent(body)}`; };
  });
}
// Κουμπιά επικοινωνίας με αθλητή: Κλήση · Μήνυμα (μέσα στην εφαρμογή) · Viber
function contactBtns(m) {
  return `<div class="contact-btns">${m.phone ? `<a class="btn secondary small" href="tel:${esc(m.phone)}">${icon('phone', 'sm')}Κλήση</a>` : ''}
    ${has('messages') ? `<button class="btn secondary small" data-ct="msg">${icon('chat', 'sm')}Μήνυμα</button>` : ''}
    ${m.phone ? `<button class="btn secondary small" data-ct="viber">${icon('send', 'sm')}Viber</button>` : ''}</div>`;
}
function contactBind(el, m, text, close) {
  const b1 = $('[data-ct="msg"]', el), b2 = $('[data-ct="viber"]', el);
  if (b1) b1.onclick = () => { close(); quickMsg(m.id, m.full_name, text); };
  if (b2) b2.onclick = () => { close(); viberMsg(m.full_name, m.phone, text); };
}

// Βιβλιοθήκη: ασκήσεις + πρότυπα προγράμματα
routes.library = async (view, sub) => {
  sub = ['programs', 'cplans'].includes(sub) ? sub : 'exercises';
  view.innerHTML = `<div class="seg" style="margin-bottom:12px">${[['exercises', 'Ασκήσεις'], ['programs', 'Προγράμματα'], ['cplans', 'Μαθήματα']].map(([k, l]) =>
    `<button data-lib="${k}" class="${k === sub ? 'active' : ''}">${l}</button>`).join('')}</div><div id="libc"></div>`;
  $$('[data-lib]', view).forEach(b => b.onclick = () => location.hash = '#/library/' + b.dataset.lib);
  await routes[sub]($('#libc'));
};

// =====================================================================
// Προπονητής: αθλητές
// =====================================================================
routes.athletes = async view => {
  const g = st.cur.gym_id;
  // 1) Γρήγορα: μόνο τα μέλη → η λίστα εμφανίζεται αμέσως
  const mems = await q(sb.from('gym_members').select('*').eq('gym_id', g).order('full_name'));
  if (!view.isConnected) return;   // άλλαξε σελίδα στο μεταξύ
  const rows = mems.filter(m => m.status === 'active' && m.is_athlete).map(m => ({ athlete_id: m.id, full_name: m.full_name, f: {}, loading: true }));
  const RM = Object.fromEntries(rows.map(r => [r.athlete_id, r]));
  let F = {}, SS = {}, AC = {};
  const isDone = r => !r.active_programs && r.to_renew > 0;
  const acLine = id => Object.entries(AC[id] || {}).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join(' · ');
  const MM = Object.fromEntries(mems.map(m => [m.id, m])), inactive = mems.filter(m => m.status !== 'active'),
    staff = mems.filter(m => m.status === 'active' && (m.is_coach || m.is_owner));
  const noLog = r => MM[r.athlete_id] && !MM[r.athlete_id].user_id;
  let filter = 'all', search = '', compact = store.get('mem_view') === 'list';
  let FX = { act: '', sub: '', plan: '', debt: '', prog: '', away: '' };
  const passFX = r => { const s = SS[r.athlete_id] || { status: 'none' };
    if (FX.act && !(AC[r.athlete_id] || {})[FX.act]) return false;
    if (FX.sub && (FX.sub === 'act' ? !['active', 'expiring'].includes(s.status) : FX.sub === 'gone' ? !['expired', 'none'].includes(s.status) : s.status !== FX.sub)) return false;
    if (FX.plan && s.plan_name !== FX.plan) return false;
    if (FX.debt && !s.has_debt) return false;
    if (FX.prog === 'none' && r.active_programs > 0) return false;
    if (FX.prog === 'done' && !isDone(r)) return false;
    if (FX.away && !(r.days_absent == null || r.days_absent > +FX.away)) return false;
    return true; };
  view.innerHTML = `
    <div class="head-row"><h1>Μέλη ${help('athletes')}</h1><div class="row nowrap" style="gap:6px">
      <div class="seg mini view-tg" id="vt"><button data-v="list" class="${compact ? 'active' : ''}" title="Λίστα" aria-label="Λίστα">${icon('list', 'sm')}</button><button data-v="cards" class="${compact ? '' : 'active'}" title="Κάρτες" aria-label="Κάρτες">${icon('grid', 'sm')}</button></div>
      <button class="btn secondary small" id="bulk" title="Νέα προγράμματα σε πολλούς αθλητές">${icon('clip', 'sm')}<span class="hide-sm">Νέα προγράμματα</span></button>
      <button class="btn small" id="addA">${icon('plus', 'sm')}Νέος</button></div></div>
    <div class="row nowrap" style="gap:8px;margin-bottom:10px"><div class="search grow" style="margin:0">${icon('search', 'sm')}<input id="q" placeholder="Αναζήτηση αθλητή"></div><span id="fxB"></span></div>
    <div class="chips" id="flt">
      <button class="chip active" data-f="all">Αθλητές <span class="badge b-muted">${rows.length}</span></button>
      <button class="chip" data-f="staff">Προπονητές <span class="badge b-muted">${staff.length}</span></button>
      <button class="chip" data-f="nolog">Χωρίς λογαριασμό <span class="badge b-muted">${rows.filter(noLog).length}</span></button>
      <button class="chip" data-f="off">Ανενεργοί <span class="badge b-muted">${inactive.length}</span></button>
    </div>
    <div class="grid cols-2" id="list"></div>`;
  const listEl = $('#list', view), alive = () => listEl.isConnected;
  const draw = () => {
    if (!alive()) return;
    $('#fxB', view).innerHTML = filter === 'off' || filter === 'staff' ? '' : filterBtn('fxBtn', FX); if ($('#fxBtn', view)) $('#fxBtn', view).onclick = openFX;
    if (filter === 'off' || filter === 'staff') {
      listEl.innerHTML = (filter === 'staff' ? staff : inactive).filter(m => m.full_name.toLowerCase().includes(search)).map(m =>
        `<div class="card tap" data-off="${m.id}"><div class="list-item">${avatar(m.full_name, '', m.id)}<div class="grow"><b class="ellipsis">${esc(m.full_name)}</b>
          <div class="tiny muted">${m.is_owner ? 'Ιδιοκτήτης · ' : m.is_coach ? 'Προπονητής · ' : ''}${esc(m.email || m.phone || '')}</div></div>${icon('right', 'sm')}</div></div>`).join('') || '<div class="card empty">Κανένα μέλος</div>';
      $$('[data-off]').forEach(c => c.onclick = () => memberSheet(MM[c.dataset.off], () => route()));
      return;
    }
    const fxOn = Object.values(FX).some(v => v);
    const list = rows.filter(r => (filter === 'all' || (filter === 'nolog' && noLog(r))) && r.full_name.toLowerCase().includes(search) && (!fxOn || (!r.loading && passFX(r))));
    if (fxOn && rows.some(r => r.loading)) { listEl.innerHTML = '<div class="card empty">Φόρτωση στοιχείων για τα φίλτρα…</div>'; return; }
    listEl.classList.toggle('compact-list', compact);
    if (compact) {   // Μόνο ονόματα: χωράνε πολλοί αθλητές στην οθόνη
      listEl.innerHTML = list.length ? `<div class="card" style="padding:2px 12px">${list.map((r, i) => `<a class="row nowrap crow" href="#/athlete/${r.athlete_id}" style="${i ? 'border-top:1px solid var(--line)' : ''}">
        ${avatar(r.full_name, 'xs', r.athlete_id)}<span class="grow ellipsis">${esc(r.full_name)}</span>${icon('right', 'sm')}</a>`).join('')}</div>` : '<div class="card empty">Κανένας αθλητής</div>';
      return;
    }
    listEl.innerHTML = list.map(r => {
      if (r.loading) return `<a class="card tap" href="#/athlete/${r.athlete_id}" style="text-decoration:none;color:inherit">
        <div class="list-item">${avatar(r.full_name, '', r.athlete_id)}<div class="grow"><b class="ellipsis">${esc(r.full_name)}</b><span class="stat-skel"></span></div></div></a>`;
      const d = r.days_absent, cls = d == null ? 'b-muted' : d > 21 ? 'b-bad' : d > 10 ? 'b-warn' : d === 0 ? 'b-ok' : 'b-muted';
      const tags = [];
      if (r.f.n_stall) tags.push(`<span class="badge b-warn">${icon('alert', 'sm')}Στασιμότητα</span>`);
      if (r.f.n_decrease) tags.push(`<span class="badge b-bad">Δυσκολεύεται</span>`);
      if (r.f.n_increase) tags.push(`<span class="badge b-ok">${icon('trend', 'sm')}Έτοιμος για αύξηση</span>`);
      if (isDone(r)) tags.push(`<span class="badge b-info">${icon('clip', 'sm')}Τέλος προγράμματος</span>`);
      return `<a class="card tap" href="#/athlete/${r.athlete_id}" style="text-decoration:none;color:inherit">
        <div class="list-item">${avatar(r.full_name, '', r.athlete_id)}<div class="grow"><div class="row between nowrap"><b class="ellipsis">${esc(r.full_name)}</b>
          <span class="badge ${cls}">${relDays(d)}</span></div>
          ${(r.programs || []).length ? `<div class="act-progs">${r.programs.map(p => `<div class="ap"><span class="ellipsis">${esc(p.name)}${p.next && r.programs.length > 1 ? ' <span class="badge b-brand">σειρά του</span>' : ''}</span>
              <div class="meter"><i style="width:${Math.min(100, Math.round(100 * p.done / p.total))}%"></i></div><span class="tiny muted">${p.done}/${p.total}</span></div>`).join('')}</div>`
            : `<div class="small muted" style="margin-top:6px">${acLine(r.athlete_id) ? esc(acLine(r.athlete_id)) + ' (4 εβδ.)' : 'χωρίς παρουσίες τον μήνα'}</div>`}
          ${tags.length ? `<div class="row" style="margin-top:8px;gap:6px">${tags.join('')}</div>` : ''}</div></div></a>`;
    }).join('') || '<div class="card empty">Κανένας αθλητής</div>';
  };
  function openFX() {
    const acts = [...new Set(Object.values(AC).flatMap(o => Object.keys(o)))].sort();
    const plans = [...new Set(Object.values(SS).map(x => x.plan_name).filter(Boolean))].sort();
    filterSheet([
      { k: 'act', l: 'Δραστηριότητα (παρουσίες 4 εβδομάδων)', opts: acts.map(a => [a, a]) },
      { k: 'sub', l: 'Συνδρομή', opts: [['act', 'Ενεργή'], ['expiring', 'Λήγει σύντομα'], ['expired', 'Ληγμένη'], ['none', 'Χωρίς'], ['frozen', 'Σε πάγωμα']] },
      { k: 'plan', l: 'Πακέτο', opts: plans.map(p => [p, p]) },
      { k: 'debt', l: 'Οφειλή', opts: [['1', 'Χρωστάνε']] },
      has('training') ? { k: 'prog', l: 'Πρόγραμμα', opts: [['none', 'Χωρίς ενεργό πρόγραμμα'], ['done', 'Τελείωσε']] } : { k: 'prog', opts: [] },
      { k: 'away', l: 'Λείπουν πάνω από', opts: [['7', '7 ημέρες'], ['14', '14 ημέρες'], ['30', '30 ημέρες']] }], FX, T => {
      FX = T; if (Object.values(FX).some(v => v) && filter !== 'all' && filter !== 'nolog') { filter = 'all'; $$('#flt .chip').forEach(x => x.classList.toggle('active', x.dataset.f === 'all')); }
      draw(); });
  }
  $('#q').oninput = e => { search = e.target.value.toLowerCase(); draw(); };
  $$('#flt .chip').forEach(c => c.onclick = () => { filter = c.dataset.f; $$('#flt .chip').forEach(x => x.classList.toggle('active', x === c)); draw(); });
  $$('#vt button').forEach(b => b.onclick = () => { compact = b.dataset.v === 'list'; store.set('mem_view', b.dataset.v);
    $$('#vt button').forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $('#addA').onclick = () => memberSheet(null, async () => route());
  $('#bulk').onclick = () => rows.some(r => r.loading) ? toast('Μια στιγμή, φορτώνουν τα στοιχεία…') : bulkPrograms(rows);
  draw();
  // 2) Στατιστικά σταδιακά: κατάσταση/προγράμματα και παρουσίες, μετά οι ετικέτες προόδου (το πιο αργό)
  const since = new Date(Date.now() - 28 * 864e5).toISOString();
  const [stat, subs, att] = await Promise.all([
    q(sb.from('v_athlete_status').select('*').eq('gym_id', g)),
    q(sb.rpc('sub_status', { p_gym: g })),
    q(sb.from('attendance').select('member_id, class_types(name)').eq('gym_id', g).gte('checked_in_at', since).not('class_type_id', 'is', null))]);
  if (!alive()) return;
  SS = Object.fromEntries(subs.map(x => [x.member_id, x]));
  att.forEach(a => { const n = a.class_types?.name; if (!n) return; (AC[a.member_id] ||= {})[n] = (AC[a.member_id][n] || 0) + 1; });
  stat.forEach(x => { const r = RM[x.athlete_id]; if (!r) return; Object.assign(r, x, { loading: false });
    r.pct = r.program_total ? Math.min(100, Math.round(100 * r.program_done / r.program_total)) : 0; });
  rows.forEach(r => { r.loading = false; r.attention = r.days_absent == null || r.days_absent > 10; });
  draw();
  const flags = await q(sb.rpc('athlete_flags', { p_gym: g })).catch(() => []);
  if (!alive()) return;
  F = Object.fromEntries(flags.map(f => [f.athlete_id, f]));
  rows.forEach(r => { r.f = F[r.athlete_id] || {}; r.attention = r.attention || r.f.n_stall > 0 || r.f.n_decrease > 0; });
  draw();
};

// Νέα προγράμματα σε πολλούς αθλητές μαζί (π.χ. όσους τελείωσαν το πρόγραμμά τους)
async function bulkPrograms(rows) {
  const g = st.cur.gym_id;
  const [templates, closed] = await Promise.all([
    q(sb.from('programs').select('id, name').eq('gym_id', g).eq('is_template', true).eq('active', true).order('name')),
    q(sb.from('programs').select('id, athlete_id, seq, completed_at, source_program_id').eq('gym_id', g).not('athlete_id', 'is', null))]);
  const renewed = new Set(closed.map(p => p.source_program_id).filter(Boolean)), since = Date.now() - 60 * 864e5;
  const toRenew = groupBy(closed.filter(p => p.completed_at && Date.parse(p.completed_at) > since && !renewed.has(p.id)), p => p.athlete_id);
  const pick = new Set(rows.filter(r => r.to_renew > 0 || !r.active_programs).map(r => r.athlete_id));
  let src = 'prev';
  sheet('Νέα προγράμματα σε πολλούς', `
    <label class="tiny">Αντιγραφή από</label>
    <div class="seg" id="bs"><button data-s="prev" class="active">Όσα τελείωσαν</button><button data-s="tpl">Πρότυπο</button></div>
    <p class="tiny muted" id="bh">Κάθε πρόγραμμα που ολοκλήρωσε ο αθλητής ξαναφτιάχνεται ως νέο, με κιλά από την τελευταία προπόνηση.</p>
    <div id="bt" style="display:none" class="field"><select id="tplSel">${templates.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('') || '<option value="">Δεν υπάρχουν πρότυπα</option>'}</select></div>
    <div class="row between"><label class="tiny">Αθλητές</label><span class="tiny muted">προεπιλογή: όσοι τελείωσαν ή δεν έχουν πρόγραμμα</span></div>
    <div class="card rows" id="bl">${rows.map(r => { const n = (toRenew.get(r.athlete_id) || []).length;
      return `<label class="mrow"><input type="checkbox" data-a="${r.athlete_id}" ${pick.has(r.athlete_id) ? 'checked' : ''}>
      <b class="grow">${esc(r.full_name)}</b><span class="tiny muted">${n ? `τελείωσαν ${n}` : r.active_programs ? `${r.active_programs} ενεργά` : 'χωρίς πρόγραμμα'}</span></label>`; }).join('')}</div>
    <button class="btn block" id="bgo"></button>`, (el, close) => {
    const upd = () => { const n = $$('[data-a]:checked', el).length; $('#bgo', el).textContent = `Δημιουργία για ${n} αθλητές`; $('#bgo', el).disabled = !n; };
    $$('#bs button', el).forEach(b => b.onclick = () => { src = b.dataset.s; $$('#bs button', el).forEach(x => x.classList.toggle('active', x === b));
      $('#bt', el).style.display = src === 'tpl' ? '' : 'none'; $('#bh', el).style.display = src === 'prev' ? '' : 'none'; });
    $$('[data-a]', el).forEach(c => c.onchange = upd); upd();
    $('#bgo', el).onclick = async () => {
      const ids = $$('[data-a]:checked', el).map(c => c.dataset.a), tpl = $('#tplSel', el).value;
      if (src === 'tpl' && !tpl) return toast('Δεν υπάρχει πρότυπο', true);
      $('#bgo', el).disabled = true; let ok = 0, skipped = 0, k = 0;
      for (const a of ids) {
        $('#bgo', el).textContent = `Δημιουργία… ${++k}/${ids.length}`;
        try {
          if (src === 'tpl') { await copyProgram(tpl, a); ok++; continue; }
          const list = (toRenew.get(a) || []).sort((x, y) => x.seq - y.seq);
          if (!list.length) { skipped++; continue; }
          for (const p of list) { await copyProgram(p.id, a, { weights: await lastWeights(p.id) }); ok++; }
        } catch { skipped++; }
      }
      close(); toast(`Δημιουργήθηκαν ${ok} προγράμματα${skipped ? ` · ${skipped} αθλητές χωρίς πρόγραμμα που τελείωσε` : ''}`); route();
    };
  });
}
// Κιλά της τελευταίας προπόνησης ανά άσκηση ενός προγράμματος (για «Αντιγραφή από προηγούμενο»)
async function lastWeights(programId) {
  const src = await loadProgram(programId), ids = src.exercisesAll.map(pe => pe.id);
  if (!ids.length) return {};
  const sets = await q(sb.from('workout_sets').select('program_exercise_id, weight, session_id, created_at').in('program_exercise_id', ids)
    .order('created_at', { ascending: false }).limit(500));
  const W = {}, sess = {};
  for (const x of sets) { if (x.weight == null) continue;
    if (!sess[x.program_exercise_id]) sess[x.program_exercise_id] = x.session_id;
    if (sess[x.program_exercise_id] === x.session_id) W[x.program_exercise_id] = Math.max(W[x.program_exercise_id] || 0, +x.weight); }
  return W;
}

routes.athlete = async (view, id) => {
  const owner = st.cur.is_owner;
  const [m, sugg, stat, subs, ac] = await Promise.all([
    q(sb.from('gym_members').select('*').eq('id', id).single()),
    q(sb.rpc('suggest_progression', { p_athlete: id })),
    q(sb.from('v_athlete_status').select('*').eq('athlete_id', id)),
    q(sb.rpc('sub_status', { p_gym: st.cur.gym_id })),
    q(sb.rpc('activity_counts', { p_member: id, p_days: 28 }))
  ]);
  const s0 = stat[0] || {}, PL = s0.programs || [], sub = subs.find(x => x.member_id === id) || { status: 'none' };
  let bal = 0;
  if (owner) { const [ms, ps] = await Promise.all([q(sb.from('memberships').select('price, status').eq('member_id', id)), q(sb.from('payments').select('amount').eq('member_id', id))]);
    bal = ms.filter(x => x.status !== 'cancelled').reduce((a, x) => a + +x.price, 0) - ps.reduce((a, x) => a + +x.amount, 0); }
  const lastBw = ((await sb.from('body_weights').select('weight_kg, measured_on').eq('member_id', id).order('measured_on', { ascending: false }).limit(1)).data || [])[0];
  const flagged = sugg.filter(s => ['deload', 'decrease', 'stall'].includes(s.status));
  let tab = 'hist';
  view.innerHTML = `
    <p class="small"><a href="#/athletes" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}Αθλητές</a></p>
    <div class="card"><div class="list-item"><button class="avatar-btn" id="mPhoto" aria-label="Φωτογραφία">${avatar(m.full_name, 'lg', m.id)}<span class="cam">${icon('camera', 'sm')}</span></button><div class="grow" style="min-width:0">
      <h1 class="ath-name">${esc(m.full_name)}</h1><div class="muted small">${esc(m.goal || 'Χωρίς στόχο')} · τελευταία φορά ${relDays(s0.days_absent)}</div></div>
</div>
      ${m.notes ? `<div class="note-box">${icon('alert', 'sm')}<span>${esc(m.notes)}</span></div>` : ''}
      ${m.athlete_notes ? `<div class="small" style="margin-top:8px"><b>Σχόλια αθλητή:</b> ${esc(m.athlete_notes)}</div>` : ''}
      ${m.height_cm || lastBw ? `<div class="small muted" style="margin-top:4px">${[m.height_cm ? m.height_cm + ' εκ.' : '', lastBw ? fmtNum(lastBw.weight_kg) + ' κ. (' + fmtDate(lastBw.measured_on) + ')' : ''].filter(Boolean).join(' · ')}</div>` : ''}
      <div class="ath-acts"><a class="btn" href="#/log/${id}">${icon('play', 'sm')}Καταγραφή</a>
        <button class="btn secondary" id="editM">${icon('edit', 'sm')}Επεξεργασία</button></div></div>

    <div class="row between nowrap" style="margin:4px 0 8px"><h2 style="margin:0">Προγράμματα ${help('rotation')}</h2>
      <button class="btn secondary small" id="newProg">${icon('plus', 'sm')}Νέο πρόγραμμα</button></div>
    ${(() => { const grp = groupBy(PL, x => x.activity || 'Χωρίς δραστηριότητα'), multi = grp.size > 1;
      return [...grp].map(([act, xs]) => `${multi ? `<div class="cat" style="margin:6px 0 4px">${esc(act)}</div>` : ''}<div class="card rows">${xs.map(x => { const pct = Math.min(100, Math.round(100 * x.done / x.total));
      return `<a class="mrow" href="#/program/${x.id}" style="text-decoration:none;color:inherit">
        <div class="logo" style="background:var(--brand-soft);color:var(--brand);width:34px;height:34px">${icon('clip', 'sm')}</div>
        <div class="grow" style="min-width:0"><div class="row nowrap" style="gap:6px"><b>${esc(x.name)}</b>${!multi && x.activity ? `<span class="tiny muted">${esc(x.activity)}</span>` : ''}${x.next && xs.length > 1 ? '<span class="badge b-brand">σειρά του</span>' : ''}</div>
          <div class="row nowrap tiny muted" style="gap:8px;margin-top:4px"><div class="meter grow"><i style="width:${pct}%"></i></div><span>${x.done}/${x.total} προπονήσεις</span></div></div>
        ${icon('right', 'sm')}</a>`; }).join('')}</div>`).join('') ||
      `<div class="card rows"><div class="empty">${s0.to_renew ? 'Ολοκλήρωσε τα προγράμματά του. Φτιάξτε νέο με «Νέο πρόγραμμα → Προηγούμενο».' : 'Κανένα ενεργό πρόγραμμα'}</div></div>`; })()}
    ${ac.length ? `<div class="card"><div class="small muted" style="margin-bottom:6px">Παρουσίες τις τελευταίες 4 εβδομάδες</div><div class="chips">${ac.map(a =>
      `<span class="chip"><span class="ses-dot" style="background:${esc(a.color)}"></span>${esc(a.name)} <b>${a.n}</b></span>`).join('')}</div></div>` : ''}
    ${PL.length > 1 ? '<p class="tiny muted" style="margin:-6px 0 12px">Τα προγράμματα κάθε δραστηριότητας εναλλάσσονται με τη σειρά, όποια μέρα κι αν έρθει.</p>' : ''}

    <h2 style="margin:4px 0 8px">Συνδρομή</h2>
    <div class="card ${owner && bal > 0.009 ? 'sub-debt' : ''}"><div class="row between nowrap"><div class="grow" style="min-width:0">
      <span class="badge ${SUB[sub.status][0]}">${SUB[sub.status][1]}</span>
      <div class="small muted" style="margin-top:4px">${esc(subLine(sub))}</div></div>
      ${owner ? `<div style="text-align:right"><b style="font-size:20px;color:${bal > 0.009 ? 'var(--bad)' : 'var(--ok)'}">${bal > 0.009 ? money(bal) : bal < -0.009 ? '+' + money(-bal) : '✓'}</b>
        <div class="tiny muted">${bal > 0.009 ? 'οφειλή' : bal < -0.009 ? 'προπληρωμή' : 'εξοφλημένος'}</div></div>` : ''}</div>
      ${owner ? `<button class="btn block" style="margin-top:12px" id="subC">${icon('wallet', 'sm')}Συνδρομή & πληρωμές</button>` : ''}</div>

    ${flagged.length ? `<div class="card" style="border-color:var(--warn-line);background:var(--warn-soft)"><div class="row nowrap">${icon('alert')}<b>Χρειάζεται προσοχή</b></div>
      <div class="small" style="margin-top:6px">${[...new Map(flagged.map(f => [f.status, f])).values()].map(f =>
        `<div>• ${esc(f.reason)} <span class="muted">(${flagged.filter(x => x.status === f.status).length} ασκήσεις)</span></div>`).join('')}</div></div>` : ''}
    <div class="seg" id="seg"><button data-t="hist" class="active">Ιστορικό</button><button data-t="progs">Όλα τα προγράμματα</button></div>
    <div id="tabc"></div>`;
  $('#mPhoto').onclick = () => photoSheet(m.id, () => route());
  $('#newProg').onclick = () => createProgramFor(id);
  $('#editM').onclick = () => memberSheet(m, () => route());
  if ($('#subC')) $('#subC').onclick = async () => { const D = await SUBS.load();
    if (!D.members.some(x => x.id === id)) D.members.push({ id, full_name: m.full_name, email: m.email, phone: m.phone });
    SUBS.memberSheet(id, D); };
  const draw = async () => {
    destroyCharts(); const el = $('#tabc');
    if (tab === 'hist') await athleteHistory(el, id, false);
    if (tab === 'progs') {
      const ps = await q(sb.from('programs').select('id, seq, name, total_sessions, active, completed_at, start_date, end_date, program_days(workout_sessions(id))')
        .eq('athlete_id', id).order('seq', { ascending: false }));
      el.innerHTML = `<div class="card rows">${ps.map(x => { const done = (x.program_days || []).reduce((a, d) => a + (d.workout_sessions || []).length, 0);
        return `<a class="mrow" href="#/program/${x.id}" style="text-decoration:none;color:inherit"><div class="grow"><b>${esc(x.name)}</b>
          ${progBadge(x)}<div class="tiny muted">${fmtDate(x.start_date)}${x.end_date ? ' – ' + fmtDate(x.end_date) : ''} · ${done}/${x.total_sessions} προπονήσεις</div></div>
          ${icon('right', 'sm')}</a>`; }).join('') || '<div class="empty">Κανένα πρόγραμμα ακόμα</div>'}</div>`;
    }
  };
  $$('#seg button').forEach(b => b.onclick = () => { tab = b.dataset.t; $$('#seg button').forEach(x => x.classList.toggle('active', x === b)); draw(); });
  draw();
};
const progBadge = x => x.is_template ? '<span class="badge b-info">Πρότυπο</span>' : x.active ? '<span class="badge b-ok">ενεργό</span>'
  : x.completed_at ? '<span class="badge b-muted">ολοκληρώθηκε</span>' : '<span class="badge b-muted">κλειστό</span>';

function suggList(sugg) {
  if (!sugg.length) return '<div class="card empty">Δεν υπάρχει ενεργό πρόγραμμα</div>';
  return [...groupBy(sugg, s => s.program_day)].map(([day, xs]) => `<h2>${esc(day)}</h2>
    <div class="card" style="padding:4px 14px">${xs.map((s, i) => { const [c, l] = statusInfo[s.status] || ['b-muted', s.status];
      return `<div class="row nowrap" style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><div class="grow">
        <b>${esc(s.exercise_name)}</b><div class="small muted">${s.last_weight != null ? `Τελευταία: ${fmtNum(s.last_weight)} κ. × ${esc(s.last_reps)}` :
          s.last_reps ? `Τελευταία: ${esc(s.last_reps)}` : 'Δεν έχει γίνει ακόμα'}</div>
        <div class="small" style="margin-top:2px">${esc(s.reason)}</div></div>
        <div style="text-align:right">${s.suggested_weight != null ? `<b style="font-size:18px">${fmtNum(s.suggested_weight)}</b><span class="small"> κ.</span><br>` : ''}
          <span class="badge ${c}">${l}</span></div></div>`; }).join('')}</div>`).join('');
}

// =====================================================================
// Προγράμματα
// =====================================================================
// Νέο πρόγραμμα αθλητή: «Αντιγραφή από» προηγούμενο / άλλον αθλητή / πρότυπο, ή κενό
async function createProgramFor(athleteId) {
  const g = st.cur.gym_id;
  const [templates, curAll, others, acts] = await Promise.all([
    q(sb.from('programs').select('id, name, total_sessions, class_type_id').eq('gym_id', g).eq('is_template', true).eq('active', true).order('name')),
    q(sb.from('programs').select('id, seq, name, active, completed_at, total_sessions, class_type_id').eq('athlete_id', athleteId).order('seq', { ascending: false }).limit(12)),
    q(sb.from('programs').select('id, seq, athlete_id, total_sessions, class_type_id').eq('gym_id', g).eq('active', true)), programActivities()]);
  let ct = curAll[0]?.class_type_id && acts.some(a => a.id === curAll[0].class_type_id) ? curAll[0].class_type_id : acts[0]?.id || null;
  const inAct = x => !ct || !x.class_type_id || x.class_type_id === ct;
  const mem = await q(sb.from('gym_members').select('id, full_name').eq('gym_id', g).eq('is_athlete', true).eq('status', 'active').order('full_name'));
  const names = Object.fromEntries(mem.map(m => [m.id, m.full_name]));
  let cur = curAll.filter(inAct), prev = cur[0];
  const othAll = others.filter(p => p.athlete_id && p.athlete_id !== athleteId && names[p.athlete_id]);
  let total = 4;
  const nAct = curAll.filter(p => p.active && inAct(p)).length;
  sheet('Νέο πρόγραμμα', `${nAct ? `<p class="small muted" style="margin-top:0">Μπαίνει στην εναλλαγή μαζί με τα ${nAct} ενεργά προγράμματα. Τα παλιά κλείνουν μόνα τους όταν ολοκληρωθούν, ή χειροκίνητα από τη σελίδα τους.</p>` : ''}
    ${acts.length > 1 ? `<label class="tiny">Δραστηριότητα</label><div class="chips" id="pact" style="margin-bottom:10px">${acts.map(a =>
      `<button class="chip ${a.id === ct ? 'active' : ''}" data-ct="${a.id}">${esc(a.name)}</button>`).join('')}</div>` : ''}
    <label class="tiny">Αντιγραφή από</label>
    <div class="seg" id="src"><button data-s="prev" ${prev ? '' : 'disabled'} class="${prev ? 'active' : ''}">Προηγούμενο</button>
      <button data-s="ath">Άλλον αθλητή</button><button data-s="tpl" class="${prev ? '' : 'active'}">Πρότυπο</button></div>
    <div id="opts"></div>
    <button class="btn ghost block" id="blank" style="margin-top:8px">${icon('plus', 'sm')}Πρόγραμμα χωρίς πρότυπο</button>
    <p class="tiny muted center" style="margin:4px 0 0">Ο αριθμός προπονήσεων έρχεται από το πρόγραμμα που αντιγράφετε (χωρίς πρότυπο: 4). Αλλάζει μέσα στο πρόγραμμα του αθλητή.</p>`, (el, close) => {
    const go = async (srcId, weights) => {
      close();
      // Ο αριθμός προπονήσεων είναι αυτός της πηγής· χωρίς πρότυπο: 4
      const id = srcId ? await copyProgram(srcId, athleteId, { weights, ct })
        : (await q(sb.from('programs').insert({ gym_id: g, athlete_id: athleteId, coach_id: st.cur.member_id, name: null, total_sessions: total, class_type_id: ct }).select('id').single())).id;
      location.hash = '#/program/' + id;
    };
    const draw = k => {
      $$('#src button', el).forEach(b => b.classList.toggle('active', b.dataset.s === k));
      const O = $('#opts', el);
      if (k === 'prev') {
        O.innerHTML = `<p class="tiny muted" style="margin:0 0 6px">Ίδιες ασκήσεις, κιλά έναρξης από την τελευταία προπόνηση.</p>` + cur.map(x =>
          `<button class="card tap list-item" data-pv="${x.id}" style="width:100%;text-align:left;margin-bottom:8px;padding:10px">${icon('clip')}<div class="grow"><b>${esc(progTitle(x))}</b>
          ${progBadge(x)}<div class="tiny muted">${x.total_sessions} προπονήσεις</div></div>${icon('right', 'sm')}</button>`).join('');
        $$('[data-pv]', O).forEach(b => b.onclick = async () => go(b.dataset.pv, await lastWeights(b.dataset.pv)));
      } else if (k === 'ath') {
        O.innerHTML = `<div class="search">${icon('search', 'sm')}<input id="as" placeholder="Όνομα αθλητή" autocomplete="off"></div><div id="al"></div>`;
        const oth = othAll.filter(inAct);
        const list = t => { $('#al', O).innerHTML = oth.filter(p => names[p.athlete_id].toLowerCase().includes(t)).slice(0, 10).map(p =>
          `<button class="card tap list-item" data-p="${p.id}" style="width:100%;text-align:left;margin:8px 0 0;padding:8px">${avatar(names[p.athlete_id], 'sm', p.athlete_id)}
            <b class="grow">${esc(names[p.athlete_id])}</b><span class="small muted">Πρόγραμμα ${p.seq}</span></button>`).join('') || '<p class="small muted">Κανένας αθλητής με πρόγραμμα</p>';
          $$('[data-p]', O).forEach(b => b.onclick = () => go(b.dataset.p)); };
        $('#as', O).oninput = e => list(e.target.value.toLowerCase()); list('');
      } else {
        O.innerHTML = templates.filter(inAct).map(t => `<button class="card tap list-item" data-t="${t.id}" style="width:100%;text-align:left;margin-bottom:8px">${icon('clip')}
          <div class="grow"><b>${esc(t.name)}</b><div class="tiny muted">${t.total_sessions} προπονήσεις</div></div>${icon('right', 'sm')}</button>`).join('') || '<p class="small muted">Δεν υπάρχουν πρότυπα. Φτιάξτε από τη Βιβλιοθήκη → Πρότυπα προγράμματα.</p>';
        $$('[data-t]', O).forEach(b => b.onclick = () => go(b.dataset.t));
      }
    };
    $$('#src button', el).forEach(b => b.onclick = () => !b.disabled && draw(b.dataset.s));
    $('#blank', el).onclick = () => go(null);
    $$('#pact .chip', el).forEach(c => c.onclick = () => { ct = c.dataset.ct; $$('#pact .chip', el).forEach(x => x.classList.toggle('active', x === c));
      cur = curAll.filter(inAct); prev = cur[0]; const pb = $('#src [data-s="prev"]', el); pb.disabled = !prev; draw(prev ? 'prev' : 'tpl'); });
    draw(prev ? 'prev' : 'tpl');
  });
}
// Αντιγραφή προγράμματος (σε αθλητή ή ως πρότυπο). weights: κιλά έναρξης ανά program_exercise της πηγής
async function copyProgram(srcId, athleteId, opts = {}) {
  const src = await loadProgram(srcId);
  const np = await q(sb.from('programs').insert({ gym_id: st.cur.gym_id, athlete_id: athleteId || null, coach_id: st.cur.member_id,
    is_template: !athleteId, name: athleteId ? null : (opts.name || progTitle(src) + ' (πρότυπο)'),
    goal: src.goal, total_sessions: opts.total || src.total_sessions, class_type_id: opts.ct || src.class_type_id || null,
    source_program_id: athleteId && src.athlete_id === athleteId ? src.id : null }).select('id').single());
  const nd = await q(sb.from('program_days').insert({ gym_id: st.cur.gym_id, program_id: np.id, day_no: 1, name: 'Προπόνηση' }).select('id').single());
  const W = opts.weights || {};
  if (src.exercisesAll.length) await q(sb.from('program_exercises').insert(src.exercisesAll.map((pe, i) => ({
    gym_id: st.cur.gym_id, program_day_id: nd.id, exercise_id: pe.exercise_id, sort_order: i + 1, sets: pe.sets,
    reps_min: pe.reps_min, reps_max: pe.reps_max, target_weight: W[pe.id] ?? pe.target_weight, target_seconds: pe.target_seconds,
    auto_progress: pe.auto_progress, notes: pe.notes, metric: pe.metric || null }))));
  return np.id;
}

// Ενότητα «Προγράμματα»: μόνο τα πρότυπα (τα προγράμματα αθλητών ανοίγουν από τη σελίδα του αθλητή)
routes.programs = async view => {
  const [tpl, acts] = await Promise.all([q(sb.from('programs').select('id, name, total_sessions, active, class_types(name), program_days(program_exercises(id))').eq('gym_id', st.cur.gym_id)
    .eq('is_template', true).order('name')), programActivities()]);
  let act = store.get('tpl_act') !== '0';
  view.innerHTML = `
    <div class="head-row"><h1>Πρότυπα προγράμματα ${help('programs')}</h1><button class="btn small" id="newTpl">${icon('plus', 'sm')}Πρότυπο</button></div>
    <div class="chips" id="act"></div><div class="card rows cols" id="tl"></div>`;
  const draw = () => {
    const on = tpl.filter(p => p.active).length, xs = tpl.filter(p => p.active === act);
    $('#act').innerHTML = `<button class="chip ${act ? 'active' : ''}" data-a="1">Ενεργά <span class="badge b-muted">${on}</span></button>
      <button class="chip ${act ? '' : 'active'}" data-a="0">Ανενεργά <span class="badge b-muted">${tpl.length - on}</span></button>`;
    $$('#act .chip').forEach(c => c.onclick = () => { act = c.dataset.a === '1'; store.set('tpl_act', act ? '1' : '0'); draw(); });
    $('#tl').innerHTML = xs.map(p => { const n = (p.program_days || []).reduce((a, d) => a + (d.program_exercises || []).length, 0);
      return `<a class="mrow" style="text-decoration:none;color:inherit" href="#/program/${p.id}">
      <div class="logo" style="background:var(--brand-soft);color:var(--brand);width:34px;height:34px">${icon('clip', 'sm')}</div><div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(p.name)}</b>
      <div class="muted tiny">${p.class_types ? esc(p.class_types.name) + ' · ' : ''}${n} ασκήσεις · ${p.total_sessions} προπονήσεις</div></div>${icon('right', 'sm')}</a>`; }).join('') ||
      `<div class="empty">${act ? 'Κανένα πρότυπο ακόμα. Φτιάξτε ένα για να το αντιγράφετε γρήγορα σε αθλητές.' : 'Κανένα ανενεργό πρότυπο'}</div>`;
  };
  draw();
  $('#newTpl').onclick = () => sheet('Νέο πρότυπο', `<form id="tf"><div class="field"><label>Όνομα</label><input name="n" required placeholder="π.χ. Αρχάριοι · Δύναμη"></div>
    ${acts.length ? `<div class="field"><label>Δραστηριότητα</label><select name="ct">${acts.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></div>` : ''}
    <div class="field"><label>Προπονήσεις</label><input name="t" type="number" min="1" max="200" value="4"></div>
    <button class="btn block">Δημιουργία</button></form>`, (el, close) => {
    $('#tf', el).onsubmit = async e => { e.preventDefault(); close();
      const p = await q(sb.from('programs').insert({ gym_id: st.cur.gym_id, coach_id: st.cur.member_id, is_template: true,
        name: e.target.n.value.trim(), total_sessions: num(e.target.t.value) || 4, class_type_id: e.target.ct?.value || null }).select('id').single());
      location.hash = '#/program/' + p.id; };
  });
};

// Πολλαπλή επιλογή ασκήσεων: κρατάει τη σειρά που πατήθηκαν (αριθμός στο κουμπί)
function exercisePicker(exs, onPick) {
  const groups = groupBy(exs, e => e.muscle_group || 'Άλλο'), picked = [];
  sheet('Επιλογή ασκήσεων', `<div class="search">${icon('search', 'sm')}<input id="xs" placeholder="Αναζήτηση"></div>
    <div id="xl">${[...groups].map(([g, xs]) => `<div data-g><h2 style="margin-top:8px">${esc(g)}</h2>
      ${xs.map(e => `<button class="card tap list-item pick-ex" style="width:100%;text-align:left;margin-bottom:8px;padding:8px" data-x="${e.id}" data-n="${esc(e.name.toLowerCase())}">
        ${Stickman.svg(e.animation_code).replace('class="stick"', 'class="stick" style="width:48px;height:48px"')}<b class="grow">${esc(e.name)}</b><span class="pick-no">${icon('plus', 'sm')}</span></button>`).join('')}</div>`).join('')}</div>
    <div class="pick-bar"><button class="btn block" id="xadd" disabled>Επιλέξτε ασκήσεις</button></div>`,
    (el, close) => {
      const sync = () => {
        $$('[data-x]', el).forEach(b => { const k = picked.indexOf(b.dataset.x);
          b.classList.toggle('picked', k >= 0); $('.pick-no', b).innerHTML = k >= 0 ? `<span class="pick-n">${k + 1}</span>` : icon('plus', 'sm'); });
        const a = $('#xadd', el); a.disabled = !picked.length;
        a.textContent = picked.length ? `Προσθήκη ${picked.length} ${picked.length === 1 ? 'άσκησης' : 'ασκήσεων'}` : 'Επιλέξτε ασκήσεις';
      };
      $('#xs', el).oninput = ev => { const s = ev.target.value.toLowerCase();
        $$('[data-x]', el).forEach(b => b.style.display = b.dataset.n.includes(s) ? '' : 'none');
        $$('[data-g]', el).forEach(g => g.style.display = $$('[data-x]', g).some(b => b.style.display !== 'none') ? '' : 'none'); };
      $$('[data-x]', el).forEach(b => b.onclick = () => { const k = picked.indexOf(b.dataset.x);
        if (k >= 0) picked.splice(k, 1); else picked.push(b.dataset.x); sync(); });
      $('#xadd', el).onclick = () => { if (!picked.length) return; close(); onPick(picked.map(id => exs.find(e => e.id === id))); };
    });
}

const PRESETS = {
  reps_weight: [[3, 8, 12], [4, 6, 8], [5, 5, 5], [3, 12, 15], [3, 15, 20]],
  reps: [[3, 10, 10], [3, 15, 15], [3, 20, 20], [4, 12, 12]],
  time: [[3, 30], [3, 45], [3, 60], [1, 600], [1, 1200], [1, 1800]],
  distance: [[1, 1, 1], [3, 1, 1]]
};
function presetLabel(m, x) { return m === 'time' ? (x[0] > 1 ? `${x[0]}×${dur(x[1])}` : dur(x[1])) : `${x[0]}×${x[1] === x[2] ? x[1] : x[1] + '–' + x[2]}`; }
function presetMatch(pe, x) {
  return pe.exercises.metric_type === 'time' ? pe.sets === x[0] && pe.target_seconds === x[1]
    : pe.sets === x[0] && pe.reps_min === x[1] && (pe.reps_max ?? pe.reps_min) === x[2];
}
function presetPatch(m, x) { return m === 'time' ? { sets: x[0], target_seconds: x[1], reps_min: null, reps_max: null } : { sets: x[0], reps_min: x[1], reps_max: x[2] }; }

routes.program = async (view, programId) => {
  const [p, exs, acts] = await Promise.all([loadProgram(programId), gymExercises(), programActivities()]);
  const athlete = p.athlete_id ? await q(sb.from('gym_members').select('id, full_name').eq('id', p.athlete_id).single()) : null;
  const back = athlete ? ['#/athlete/' + athlete.id, athlete.full_name] : ['#/library/programs', 'Βιβλιοθήκη'];
  const saved = () => toast('Αποθηκεύτηκε');
  const allPe = () => p.program_days.flatMap(d => d.program_exercises);
  const peBody = pe => {
    const m = pe.exercises.metric_type, ps = PRESETS[m] || PRESETS.reps, hit = ps.some(x => presetMatch(pe, x));
    const f = (k, l, step = 1) => `<div><label class="tiny">${l}</label><input type="number" inputmode="decimal" step="${step}" data-f="${k}" value="${pe[k] ?? ''}"></div>`;
    const MT = [['reps_weight', 'Επαν. + κιλά'], ['reps', 'Επαναλήψεις'], ['time', 'Χρόνος']];
    return `<div class="seg mini" data-metric style="margin:8px 0 0">${MT.map(([k, l]) => `<button class="${m === k ? 'active' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="chips" style="margin:8px 0 0">${ps.map((x, k) => `<button class="chip ${presetMatch(pe, x) ? 'active' : ''}" data-preset="${k}">${presetLabel(m, x)}</button>`).join('')}
        <button class="chip ${hit ? '' : 'active'}" data-other>Άλλο…</button></div>
      <div class="form-grid pe-custom" style="grid-template-columns:repeat(auto-fit,minmax(70px,1fr));margin-top:8px;${hit ? 'display:none' : ''}">
        ${m === 'time' ? f('sets', 'Σετ') + `<div><label class="tiny">Λεπτά</label><input type="number" inputmode="numeric" min="0" data-t="m" value="${pe.target_seconds ? Math.floor(pe.target_seconds / 60) : ''}"></div>
          <div><label class="tiny">Δευτ.</label><input type="number" inputmode="numeric" min="0" max="59" data-t="s" value="${pe.target_seconds ? pe.target_seconds % 60 : ''}"></div>` : f('sets', 'Σετ') + f('reps_min', 'Επαν. από') + f('reps_max', 'έως')}</div>
      ${m === 'reps_weight' ? `<div class="row nowrap" style="margin-top:10px;gap:10px">
        <div style="width:110px"><label class="tiny">Κιλά έναρξης</label><input type="number" inputmode="decimal" step="0.5" data-f="target_weight" value="${pe.target_weight ?? ''}" placeholder="–"></div>
        <div class="grow"><label class="tiny">Αύξηση κιλών</label><div class="seg mini" data-auto>
          <button class="${pe.auto_progress !== false ? 'active' : ''}" data-v="1">Αυτόματα</button><button class="${pe.auto_progress === false ? 'active' : ''}" data-v="0">Σταθερά</button></div></div></div>` : ''}`;
  };
  view.innerHTML = `
    <p class="small"><a href="${back[0]}" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}${esc(back[1])}</a></p>
    <h1 style="margin-bottom:8px">${esc(progTitle(p))} ${progBadge(p)} ${help('program')}</h1>
    <div class="card"><div class="row between"><span class="small muted">${athlete ? esc(athlete.full_name) : 'Αντιγράφεται σε αθλητές από τη σελίδα τους'}</span>
      <div class="row nowrap" style="gap:6px"><button class="btn secondary small" id="printP">${icon('print', 'sm')}Εκτύπωση</button>
      ${!p.is_template ? `<button class="btn ghost small" id="saveTpl">Ως πρότυπο</button>` : ''}</div></div>
      <div class="form-grid" style="margin-top:10px">
        ${p.is_template ? `<div class="field"><label>Όνομα</label><input data-pf="name" value="${esc(p.name)}"></div>` : ''}
        ${acts.length ? `<div class="field"><label>Δραστηριότητα</label><select data-pf="class_type_id">${p.class_type_id ? '' : '<option value="">—</option>'}${acts.map(a =>
          `<option value="${a.id}" ${a.id === p.class_type_id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label>Στόχος</label><input data-pf="goal" value="${esc(p.goal || '')}"></div>
        <div class="field"><label>Προπονήσεις</label><input data-pf="total_sessions" type="number" min="1" max="200" inputmode="numeric" value="${p.total_sessions}"></div>
      </div>
      <p class="tiny muted" style="margin:6px 0 0">Το πρόγραμμα γίνεται όσες φορές ορίσετε. Αν ο αθλητής χάσει μέρες, συνεχίζει από εκεί που έμεινε. Μετά φτιάχνετε το επόμενο πρόγραμμα.</p></div>
    ${[p.day].map(d => `
      <div class="card" data-day="${d.id}">
        <div class="row between nowrap"><b>Ασκήσεις <span class="muted small">${d.program_exercises.length}</span></b></div>
        ${d.program_exercises.map((pe, i) => `<div data-pe="${pe.id}" style="padding:12px 0;border-top:1px solid var(--line);margin-top:${i ? 0 : 10}px">
          <div class="row nowrap"><button class="stick-btn" data-show="${pe.id}">${Stickman.svg(pe.exercises.animation_code).replace('class="stick"', 'class="stick" style="width:48px;height:48px"')}</button>
            <b class="grow">${esc(pe.exercises.name)}</b>
            <button class="icon-btn" data-mv="-1" ${i === 0 ? 'disabled' : ''} title="Πάνω">${icon('up', 'sm')}</button>
            <button class="icon-btn" data-mv="1" ${i === d.program_exercises.length - 1 ? 'disabled' : ''} title="Κάτω">${icon('down', 'sm')}</button>
            <button class="icon-btn" data-delpe style="color:var(--bad)" title="Αφαίρεση">${icon('x', 'sm')}</button></div>
          <div class="pe-body">${peBody(pe)}</div></div>`).join('')}
        <button class="btn ghost block" data-add="${d.id}" style="margin-top:10px">${icon('plus', 'sm')}Προσθήκη ασκήσεων</button>
      </div>`).join('')}
    <div class="row" style="gap:8px;margin-top:4px">
      ${p.is_template ? `<button class="btn secondary small grow" id="tplAct">${p.active ? 'Απενεργοποίηση προτύπου' : 'Ενεργοποίηση προτύπου'}</button>`
        : `<button class="btn secondary small grow" id="progAct">${p.active ? 'Κλείσιμο προγράμματος' : 'Ξανά σε εναλλαγή'}</button>`}
      <button class="btn ghost small grow" id="delProg" style="color:var(--bad)">${icon('x', 'sm')}Διαγραφή ${p.is_template ? 'προτύπου' : 'προγράμματος'}</button></div>`;

  const bindPe = box => {
    const pe = allPe().find(x => x.id === box.dataset.pe), m = pe.exercises.metric_type;
    const upd = async patch => { Object.assign(pe, patch); await q(sb.from('program_exercises').update(patch).eq('id', pe.id)); saved();
      $('.pe-body', box).innerHTML = peBody(pe); bindPe(box); };
    $$('[data-preset]', box).forEach(b => b.onclick = () => upd(presetPatch(m, (PRESETS[m] || PRESETS.reps)[+b.dataset.preset])));
    $('[data-other]', box).onclick = e => { $$('.chip', box).forEach(c => c.classList.toggle('active', c === e.currentTarget)); $('.pe-custom', box).style.display = ''; };
    $$('.pe-body input', box).forEach(i => i.onchange = () => {
      const patch = { [i.dataset.f]: num(i.value) };
      if (i.dataset.f === 'reps_min' && pe.reps_max != null && num(i.value) > pe.reps_max) patch.reps_max = num(i.value);
      Object.assign(pe, patch); q(sb.from('program_exercises').update(patch).eq('id', pe.id)).then(saved);
    });
    $$('[data-auto] button', box).forEach(b => b.onclick = () => upd({ auto_progress: b.dataset.v === '1' }));
    $$('[data-metric] button', box).forEach(b => b.onclick = async () => { const v = b.dataset.v; if (v === pe.exercises.metric_type) return;
      pe.exercises.metric_type = v;
      await upd({ metric: v === pe.exercises.base_metric ? null : v, ...presetPatch(v, (PRESETS[v] || PRESETS.reps)[0]), ...(v === 'reps_weight' ? {} : { target_weight: null }) }); });
    $$('[data-t]', box).forEach(i => i.onchange = () => {
      const mm = num($('[data-t="m"]', box).value) || 0, ss = num($('[data-t="s"]', box).value) || 0, tot = mm * 60 + ss;
      pe.target_seconds = tot || null; q(sb.from('program_exercises').update({ target_seconds: tot || null }).eq('id', pe.id)).then(saved); });
  };
  $$('[data-pe]', view).forEach(bindPe);
  $$('[data-pf]', view).forEach(i => i.onchange = () =>
    q(sb.from('programs').update({ [i.dataset.pf]: i.type === 'number' ? num(i.value) : (i.value || null) }).eq('id', p.id)).then(saved));
  $$('[data-show]', view).forEach(b => b.onclick = () => {
    const pe = allPe().find(x => x.id === b.dataset.show);
    showExercise(pe.exercises.name, pe.exercises.animation_code, pe.exercises.muscle_group); });
  $$('[data-delpe]', view).forEach(b => b.onclick = async () => {
    const box = b.closest('[data-pe]'); await q(sb.from('program_exercises').delete().eq('id', box.dataset.pe)); route(); });
  $$('[data-mv]', view).forEach(b => b.onclick = async () => {
    const d = p.program_days.find(x => x.id === b.closest('[data-day]').dataset.day), list = d.program_exercises;
    const i = list.findIndex(x => x.id === b.closest('[data-pe]').dataset.pe), j = i + +b.dataset.mv;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((x, k) => q(sb.from('program_exercises').update({ sort_order: k + 1 }).eq('id', x.id))));
    route();
  });
  $$('[data-add]', view).forEach(b => b.onclick = () => exercisePicker(exs, async list => {
    const d = p.program_days.find(x => x.id === b.dataset.add), n0 = d.program_exercises.length;
    await q(sb.from('program_exercises').insert(list.map((ex, k) => ({ gym_id: st.cur.gym_id, program_day_id: d.id, exercise_id: ex.id,
      sort_order: n0 + k + 1, ...presetPatch(ex.metric_type, (PRESETS[ex.metric_type] || PRESETS.reps)[0]) }))));
    toast(list.length === 1 ? 'Προστέθηκε 1 άσκηση' : `Προστέθηκαν ${list.length} ασκήσεις`); route();
  }));
  $('#printP').onclick = () => printProgram(p, athlete);
  const pa = $('#progAct');
  if (pa) pa.onclick = () => p.active
    ? confirmSheet('Κλείσιμο προγράμματος', 'Βγαίνει από την εναλλαγή. Ο αθλητής συνεχίζει με τα υπόλοιπα ενεργά προγράμματα. Μπορείτε να το ξανανοίξετε.', 'Κλείσιμο', async () => {
        await q(sb.from('programs').update({ active: false }).eq('id', p.id)); toast('Το πρόγραμμα έκλεισε'); route(); })
    : sheet('Ξανά σε εναλλαγή', `<form id="ro"><p class="small muted" style="margin-top:0">…</p>
        <div class="field"><label>Πόσες ακόμα προπονήσεις;</label><input name="n" type="number" min="1" max="100" value="4"></div><button class="btn block">Άνοιγμα</button></form>`, async (el, close) => {
        const done = (await q(sb.rpc('program_done', { p: p.id }))) || 0;
        $('p', el).textContent = `Έχουν γίνει ${done} από ${p.total_sessions} προπονήσεις. Το πρόγραμμα μπαίνει ξανά στην εναλλαγή.`;
        $('#ro', el).onsubmit = async e => { e.preventDefault(); close();
          await q(sb.from('programs').update({ active: true, total_sessions: done + (num(e.target.n.value) || 4) }).eq('id', p.id)); toast('Μπήκε ξανά στην εναλλαγή'); route(); }; });
  const ta = $('#tplAct');
  if (ta) ta.onclick = async () => { await q(sb.from('programs').update({ active: !p.active }).eq('id', p.id));
    toast(p.active ? 'Το πρότυπο απενεργοποιήθηκε: δεν εμφανίζεται στη λίστα και στην αντιγραφή' : 'Το πρότυπο ενεργοποιήθηκε'); route(); };
  $('#delProg').onclick = () => confirmSheet('Οριστική διαγραφή', `«${progTitle(p)}»: διαγράφεται με όλες τις ασκήσεις του. Δεν αναιρείται.`
    + (p.is_template ? '' : ' Γίνεται μόνο αν δεν έχει καταγραφεί καμία προπόνηση.'), 'Διαγραφή', async () => {
    const r = await q(sb.rpc('delete_program', { p_id: p.id }));
    if (r === 'in_use') return inUse('Το πρόγραμμα έχει ήδη καταγεγραμμένες προπονήσεις, οπότε κρατιέται για το ιστορικό του αθλητή.');
    toast('Διαγράφηκε'); location.hash = back[0]; }, true);
  const tb = $('#saveTpl');
  if (tb) tb.onclick = () => sheet('Αποθήκευση ως πρότυπο', `<form id="tn"><div class="field"><label>Όνομα προτύπου</label>
      <input name="n" required placeholder="π.χ. Αρχάριοι · Δύναμη"></div><button class="btn block">Αποθήκευση</button></form>`, (el, close) => {
    $('#tn', el).onsubmit = async e => { e.preventDefault(); close();
      const id = await copyProgram(p.id, null, { name: e.target.n.value.trim() }); toast('Δημιουργήθηκε πρότυπο'); location.hash = '#/program/' + id; }; });
};

// ---------- Εκτύπωση προγράμματος (A4, μία σελίδα ανά ημέρα, κουτιά για χειρόγραφη συμπλήρωση) ----------
function printProgram(p, athlete) {
  const ps = (Array.isArray(p) ? p : [p]).filter(x => x.exercisesAll.length);
  if (!ps.length) return toast('Το πρόγραμμα δεν έχει ασκήσεις', true);
  let sess = Math.min(5, Math.max(1, ps[0].total_sessions || 4));
  sheet('Εκτύπωση · ' + ps.map(progTitle).join(', '), `
    <p class="small muted" style="margin-top:0">Φύλλο A4${ps.length > 1 ? ', μία σελίδα ανά πρόγραμμα,' : ''} με κουτιά για κάθε προπόνηση.</p>
    <label class="tiny">Στήλες προπονήσεων στη σελίδα</label>
    <div class="seg" id="pSess">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" class="${n === sess ? 'active' : ''}">${n}</button>`).join('')}</div>
    <button class="btn block" id="pGo">${icon('print', 'sm')}Εκτύπωση</button>`, (el, close) => {
    $$('#pSess button', el).forEach(b => b.onclick = () => { sess = +b.dataset.n; $$('#pSess button', el).forEach(x => x.classList.toggle('active', x === b)); });
    $('#pGo', el).onclick = () => { close(); doPrint(ps[0], athlete, ps.map(x => ({ name: progTitle(x), goal: x.goal, program_exercises: x.exercisesAll })), sess); };
  });
}
function doPrint(p, athlete, days, S) {
  const m = st.cur, gymName = m.gym_name, coach = m.is_coach || m.is_owner ? m.full_name : '';
  const exW = 13.5, lbW = 4.5, sW = ((100 - exW - lbW) / S).toFixed(2);
  const page = d => {
    const rows = d.program_exercises.length;
    let notes = 45, rowH = (277 - 27 - 24 - notes) / rows;               // ίδιοι υπολογισμοί με το παλιό φύλλο
    if (rowH < 24) { notes = Math.max(12, notes - (24 * rows - (277 - 27 - 24 - notes))); rowH = (277 - 27 - 24 - notes) / rows; }
    rowH = Math.max(12, Math.floor(rowH));
    const cls = (rowH < 23 ? ' compact' : '') + (rowH / 2 < 13.5 ? ' tight' : '');
    const cols = `<colgroup><col style="width:${exW}%"><col style="width:${lbW}%">${`<col style="width:${sW}%">`.repeat(S)}</colgroup>`;
    const head = `<thead><tr><th class="ex" colspan="2">Άσκηση</th>${Array.from({ length: S }, (_, i) =>
      `<th class="date"><span class="pn">Προπόνηση ${i + 1}</span></th>`).join('')}</tr></thead>`;
    const LB = { reps_weight: ['Σετ×Επ<b class="dot">.</b>', 'Κιλά'], reps: ['Σετ×Επαναλ.'], time: ['Σετ×Χρόνος'], distance: ['Απόσταση'] };
    const body = d.program_exercises.map(pe => { const lb = LB[pe.exercises.metric_type] || LB.reps;
      const exCell = `<td class="ex" rowspan="${lb.length}"><div class="exc">${Stickman.svg(pe.exercises.animation_code)}
        <div>${esc(pe.exercises.name)}<small>${esc(targetText(pe))}</small></div></div></td>`;
      return lb.length === 2 ? `
      <tr class="r1">${exCell}<td class="lb"><span>${lb[0]}</span></td>${'<td class="box"></td>'.repeat(S)}</tr>
      <tr class="r2"><td class="lb"><span>${lb[1]}</span></td>${'<td class="box"></td>'.repeat(S)}</tr>`
        : `<tr class="r0">${exCell}<td class="lb"><span>${lb[0]}</span></td>${'<td class="box"></td>'.repeat(S)}</tr>`; }).join('');
    return `<section class="ppage" style="--rowh:${rowH}mm;--notesh:${Math.floor(notes)}mm">
      <div class="phead"><div class="pnames"><div><b>Αθλητής:</b> ${esc(athlete ? athlete.full_name : '')}</div>
        <div><b>Προπονητής:</b> ${esc(coach)}</div><div><b>${esc(d.name)}</b>${d.goal ? ' · ' + esc(d.goal) : ''}</div></div>
        <div class="plogo">${m.logo_url ? `<img src="${esc(m.logo_url)}" alt="">` : ''}<span>${esc(gymName)}</span></div></div>
      <table class="prog${cls}">${cols}${head}<tbody>${body}</tbody></table>
      <div class="notes">Σημειώσεις:</div></section>`;
  };
  $('#printArea')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="printArea">${days.map(page).join('')}</div>`);
  const done = () => { $('#printArea')?.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 120);   // λίγος χρόνος για να σχεδιαστούν τα stickman
}

// =====================================================================
// Ασκήσεις
// =====================================================================
// Ενέργειες σε άσκηση/πρότυπο: απενεργοποίηση ή διαγραφή (η διαγραφή μόνο αν δεν χρησιμοποιείται)
function itemActions(title, active, offText, onToggle, onDelete) {
  sheet(title, `<p class="small muted" style="margin-top:0">${active ? esc(offText) : 'Είναι ανενεργό: δεν εμφανίζεται στις λίστες.'}</p>
    <button class="btn secondary block" id="iaT">${active ? 'Απενεργοποίηση' : 'Ενεργοποίηση'}</button>
    <button class="btn danger block" id="iaD" style="margin-top:8px">${icon('x', 'sm')}Οριστική διαγραφή</button>
    <p class="tiny muted" style="margin-bottom:0">Η διαγραφή γίνεται μόνο αν δεν χρησιμοποιείται πουθενά. Αλλιώς προτείνεται απενεργοποίηση.</p>`, (el, close) => {
    $('#iaT', el).onclick = () => { close(); onToggle(!active); };
    $('#iaD', el).onclick = () => { close(); confirmSheet('Οριστική διαγραφή', `«${title}»: η διαγραφή δεν αναιρείται.`, 'Διαγραφή', onDelete, true); };
  });
}
function inUse(why, deactivate) {
  sheet('Δεν μπορεί να διαγραφεί', `<p>${esc(why)}</p><p class="small muted">Για να μη χαθεί το ιστορικό, μπορείτε να το απενεργοποιήσετε: δεν θα εμφανίζεται, αλλά τα δεδομένα μένουν.</p>
    ${deactivate ? '<button class="btn block" id="iuD">Απενεργοποίηση</button>' : ''}<button class="btn ghost block" data-close style="margin-top:8px">Κλείσιμο</button>`,
    (el, close) => { const b = $('#iuD', el); if (b) b.onclick = () => { close(); deactivate(); }; });
}

routes.exercises = async view => {
  const [exs, lib] = await Promise.all([gymExercises(true), q(sb.from('exercise_library').select('*').order('muscle_group').order('name_el'))]);
  const have = new Set(exs.map(e => e.animation_code)), missing = lib.filter(l => !have.has(l.code));
  let tab = 'mine', search = '', act = true, FX = { grp: '', mus: '', eq: '', met: '' };
  // Εξοπλισμός: από τη βιβλιοθήκη (κωδικός κίνησης), σε λίγες απλές κατηγορίες
  const LIBC = Object.fromEntries(lib.map(l => [l.code, l]));
  const EQ = t => !t ? 'Άλλο' : t === 'barbell' ? 'Μπάρα' : t === 'dumbbell' ? 'Αλτήρες' : t === 'kettlebell' ? 'Kettlebell' : t.startsWith('machine') ? 'Μηχάνημα'
    : t.startsWith('cable') ? 'Τροχαλία' : t === 'bodyweight' ? 'Βάρος σώματος' : ['rower', 'treadmill', 'jump_rope'].includes(t) ? 'Αερόβια όργανα' : 'Άλλος εξοπλισμός';
  const musOf = code => (Stickman.muscles(code)?.p || '').split(', ').filter(Boolean);
  view.innerHTML = `
    <div class="head-row"><h1>Ασκήσεις ${help('exercises')}</h1><div class="row nowrap" style="gap:6px">
      <button class="btn secondary small" id="photo" title="Από φωτογραφία εξοπλισμού (σύντομα)">${icon('camera', 'sm')}</button>
      <button class="btn small" id="custom">${icon('plus', 'sm')}Νέα</button></div></div>
    <div class="seg" id="seg"><button data-t="mine" class="active">Δικά μου (${exs.length})</button><button data-t="lib">Όλα (${missing.length})</button></div>
    <div class="row nowrap" style="gap:8px;margin-bottom:10px"><div class="search grow" style="margin:0">${icon('search', 'sm')}<input id="q" placeholder="Αναζήτηση"></div><span id="fxB" class="fxb"></span></div>
    <div class="chips" id="act"></div><div id="list"></div>`;
  const draw = () => {
    const src = (tab === 'mine' ? exs.map(e => ({ id: e.id, name: e.name, code: e.animation_code, group: e.muscle_group || 'Άλλο', met: e.metric_type, active: e.active }))
      : missing.map(l => ({ id: l.id, name: l.name_el, code: l.code, group: l.muscle_group, met: l.metric_type, lib: true })))
      .map(x => ({ ...x, sub: metricLabel[x.met], eq: EQ(LIBC[x.code]?.equipment_type), mus: musOf(x.code) }));
    const nOn = exs.filter(e => e.active).length;
    $('#act').innerHTML = tab === 'mine' ? `<button class="chip ${act ? 'active' : ''}" data-a="1">Ενεργές <span class="badge b-muted">${nOn}</span></button>
      <button class="chip ${act ? '' : 'active'}" data-a="0">Ανενεργές <span class="badge b-muted">${exs.length - nOn}</span></button>` : '';
    $$('#act .chip').forEach(c => c.onclick = () => { act = c.dataset.a === '1'; draw(); });
    // Φίλτρα: ομάδα, κύριος μυς, εξοπλισμός, μέτρηση (από όσες υπάρχουν στην τρέχουσα καρτέλα)
    const base = src.filter(x => x.lib || x.active === act), uniq = a => [...new Set(a)].sort((x, y) => x.localeCompare(y, 'el'));
    $('#fxB').innerHTML = filterBtn('fxBtn', FX);
    $('#fxBtn').onclick = () => filterSheet([
      { k: 'grp', l: 'Ομάδα', opts: uniq(base.map(x => x.group)).map(g => [g, g]) },
      { k: 'mus', l: 'Κύριος μυς', opts: uniq(base.flatMap(x => x.mus)).map(m => [m, m]) },
      { k: 'eq', l: 'Εξοπλισμός', opts: uniq(base.map(x => x.eq)).map(e => [e, e]) },
      { k: 'met', l: 'Μέτρηση', opts: uniq(base.map(x => x.met)).map(m => [m, metricLabel[m] || m]) }], FX, T => { FX = T; draw(); });
    const list = base.filter(x => x.name.toLowerCase().includes(search) && (!FX.grp || x.group === FX.grp) && (!FX.mus || x.mus.includes(FX.mus))
      && (!FX.eq || x.eq === FX.eq) && (!FX.met || x.met === FX.met));
    $('#list').innerHTML = [...groupBy(list, x => x.group)].map(([g, xs]) => `<h2 class="grp">${esc(g)} <span class="muted">${xs.length}</span></h2><div class="card rows cols">${xs.map(x => `
      <div class="mrow"><button class="stick-btn sm" data-show="${x.id}">${Stickman.svg(x.code)}</button>
        <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(x.name)}</b><div class="muted tiny ellipsis">${esc([x.mus.join(', '), x.eq].filter(Boolean).join(' · ') || x.sub)}</div></div>
        ${x.lib ? `<button class="icon-btn" data-addlib="${x.id}" title="Προσθήκη" aria-label="Προσθήκη">${icon('plus', 'sm')}</button>` :
          `<button class="icon-btn" data-more="${x.id}" title="Ενέργειες" aria-label="Ενέργειες">${icon('more', 'sm')}</button>`}</div>`).join('')}</div>`).join('')
      || `<div class="card empty">${tab === 'mine' && !act ? 'Καμία ανενεργή άσκηση' : 'Δεν βρέθηκαν ασκήσεις'}</div>`;
    $$('[data-show]').forEach(b => b.onclick = () => { const x = src.find(y => y.id === b.dataset.show); showExercise(x.name, x.code, x.group); });
    $$('[data-more]').forEach(b => b.onclick = () => { const e = exs.find(y => y.id === b.dataset.more);
      itemActions(e.name, e.active, 'Η άσκηση δεν θα εμφανίζεται στη λίστα και στην επιλογή ασκήσεων των προγραμμάτων. Το ιστορικό μένει.',
        async on => { await q(sb.from('exercises').update({ active: on }).eq('id', e.id)); e.active = on; toast(on ? 'Ενεργοποιήθηκε' : 'Απενεργοποιήθηκε'); draw(); },
        async () => { const r = await q(sb.rpc('delete_exercise', { p_id: e.id }));
          if (r === 'in_use') return inUse('Η άσκηση υπάρχει σε προγράμματα ή σε καταγεγραμμένες προπονήσεις.', async () => {
            await q(sb.from('exercises').update({ active: false }).eq('id', e.id)); e.active = false; toast('Απενεργοποιήθηκε'); draw(); });
          exs.splice(exs.indexOf(e), 1); toast('Διαγράφηκε'); draw(); }); });
    $$('[data-addlib]').forEach(b => b.onclick = async () => {
      const l = lib.find(x => x.id === b.dataset.addlib);
      await q(sb.from('exercises').insert({ gym_id: st.cur.gym_id, library_id: l.id, name: l.name_el, muscle_group: l.muscle_group,
        metric_type: l.metric_type, animation_code: l.code, increment_kg: l.default_increment_kg }));
      toast('Προστέθηκε: ' + l.name_el); route(); });
  };
  $$('#seg button').forEach(b => b.onclick = () => { tab = b.dataset.t; $$('#seg button').forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $('#q').oninput = e => { search = e.target.value.toLowerCase(); draw(); };
  $('#photo').onclick = () => toast('Η αναγνώριση από φωτογραφία έρχεται στην επόμενη έκδοση');
  $('#custom').onclick = () => sheet('Νέα άσκηση', `<form id="cf">
    <div class="field"><label>Όνομα</label><input name="name" required></div>
    <div class="form-grid"><div class="field"><label>Μυϊκή ομάδα</label><input name="muscle" list="groups">
      <datalist id="groups">${[...new Set(lib.map(l => l.muscle_group))].map(g => `<option>${esc(g)}</option>`).join('')}</datalist></div>
      <div class="field"><label>Μέτρηση</label><select name="metric">${Object.entries(metricLabel).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="field"><label>Βήμα αύξησης (κ.)</label><input name="inc" type="number" step="0.5" value="2.5"></div></div>
    <div class="field"><label>Κίνηση (animation)</label><div class="row nowrap"><select name="anim" class="grow">${lib.map(l => `<option value="${l.code}">${esc(l.name_el)}</option>`).join('')}</select><div id="prev"></div></div></div>
    <button class="btn block">Αποθήκευση</button></form>`, (el, close) => {
    const f = $('#cf', el), prev = () => $('#prev', el).innerHTML = Stickman.svg(f.anim.value);
    f.anim.onchange = prev; prev();
    f.onsubmit = async e => { e.preventDefault();
      await q(sb.from('exercises').insert({ gym_id: st.cur.gym_id, name: f.name.value.trim(), muscle_group: f.muscle.value || null,
        metric_type: f.metric.value, animation_code: f.anim.value, increment_kg: num(f.inc.value) ?? 2.5 }));
      close(); toast('Αποθηκεύτηκε'); route(); };
  });
  draw();
};

// =====================================================================
// Παρουσίες
// =====================================================================
// =====================================================================
// Μέλη
// =====================================================================
async function memberSheet(m, after) {
  const coaches = await q(sb.from('gym_members').select('id, full_name').eq('gym_id', st.cur.gym_id).or('is_coach.eq.true,is_owner.eq.true'));
  const owner = st.cur.is_owner, isNew = !m; m = m || { is_athlete: true, coach_id: st.cur.member_id, status: 'active' };
  sheet(isNew ? 'Νέο μέλος' : m.full_name, `<form id="mf">
    <div class="field"><label>Ονοματεπώνυμο</label><input name="full_name" required value="${esc(m.full_name || '')}"></div>
    <div class="field"><label>Email (για τη σύνδεση)</label><input name="email" type="email" ${isNew ? 'required' : ''} value="${esc(m.email || '')}" ${isNew || !m.email ? '' : 'readonly'} placeholder="${isNew ? '' : 'Επισκέπτης χωρίς email: συμπληρώστε για να φτιάξει λογαριασμό'}"></div>
    <div class="form-grid"><div class="field"><label>Τηλέφωνο</label><input name="phone" type="tel" value="${esc(m.phone || '')}"></div>
      <div class="field"><label>Στόχος</label><input name="goal" value="${esc(m.goal || '')}"></div>
      <div class="field"><label>Ημερομηνία γέννησης</label>${dateField('mfBd', m.birth_date || '')}</div>
      <div class="field"><label>Προπονητής</label><select name="coach_id"><option value="">—</option>${coaches.map(c =>
        `<option value="${c.id}" ${c.id === m.coach_id ? 'selected' : ''}>${esc(c.full_name)}</option>`).join('')}</select></div></div>
    <div class="field"><label>Σημειώσεις για τον προπονητή</label><textarea name="notes" rows="2" placeholder="π.χ. 3 χρόνια boxing · αποφεύγει άλματα λόγω γονάτου · μόνο απογευματινά τμήματα">${esc(m.notes || '')}</textarea></div>
    <div class="row" style="margin-bottom:14px"><label class="check"><input type="checkbox" name="is_athlete" ${m.is_athlete ? 'checked' : ''}>Αθλητής</label>
      ${owner ? `<label class="check"><input type="checkbox" name="is_coach" ${m.is_coach ? 'checked' : ''}>Προπονητής</label>` : ''}
      ${!isNew ? `<label class="check"><input type="checkbox" name="active" ${m.status === 'active' ? 'checked' : ''} ${m.user_id === st.user.id ? 'disabled' : ''}>Ενεργό</label>` : ''}</div>
    ${isNew ? '<label class="check" style="margin-bottom:12px"><input type="checkbox" name="invite" checked>Στείλε του πρόσκληση με email για να μπει στην εφαρμογή</label>' :
      `<div class="row between nowrap" id="mfAcc" style="margin-bottom:12px;gap:8px">${m.user_id ? '<span class="badge b-ok">Έχει λογαριασμό</span>' : '<span class="badge b-muted">Δεν έχει μπει στην εφαρμογή ακόμα</span>'}</div>`}
    <button class="btn block">${isNew ? 'Προσθήκη' : 'Αποθήκευση'}</button></form>`, (el, close) => {
    bindDate('mfBd');
    if (!isNew && m.email) sb.rpc('member_accounts', { p_gym: st.cur.gym_id }).then(({ data }) => {
      const a = (data || []).find(x => x.member_id === m.id), box = $('#mfAcc', el); if (!a || !box) return;
      if (a.state === 'active') { box.innerHTML = '<span class="badge b-ok">Μπαίνει στην εφαρμογή</span>'; return; }
      box.innerHTML = `<span class="small muted grow">${a.state === 'invited' ? 'Πήρε πρόσκληση' + (a.invited_at ? ' στις ' + fmtDate(a.invited_at.slice(0, 10)) : '') + ', δεν έχει μπει ακόμα'
        : a.invited_at ? 'Πρόσκληση στις ' + fmtDate(a.invited_at.slice(0, 10)) : 'Δεν έχει μπει στην εφαρμογή ακόμα'}</span>
        <button type="button" class="btn secondary small nowrap" id="mfInv">${icon('send', 'sm')}${a.invited_at ? 'Ξανά' : 'Πρόσκληση'}</button>`;
      $('#mfInv', el).onclick = () => inviteMembers([m.id]);
    });
    $('#mf', el).onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      const row = { full_name: f.full_name.value.trim(), phone: f.phone.value || null, goal: f.goal.value || null,
        coach_id: f.coach_id.value || null, is_athlete: f.is_athlete.checked, notes: f.notes.value.trim() || null };
      const bd = $('#mfBd', el).value || null;
      if (bd && (bd > todayISO() || bd < '1920-01-01')) { toast('Ελέγξτε την ημερομηνία γέννησης', true); return; }
      row.birth_date = bd; if (bd) row.birth_year = +bd.slice(0, 4);
      if (owner) row.is_coach = f.is_coach.checked;
      try {
        if (!isNew && !m.email && f.email.value.trim()) row.email = f.email.value.trim().toLowerCase();
        if (isNew) { const nm = await q(sb.from('gym_members').insert({ ...row, gym_id: st.cur.gym_id, email: f.email.value.trim() }).select('id').single());
          if (f.invite?.checked) inviteMembers([nm.id]); }
        else { if (f.active && !f.active.disabled) row.status = f.active.checked ? 'active' : 'inactive';
               await q(sb.from('gym_members').update(row).eq('id', m.id)); }
        close(); toast('Αποθηκεύτηκε'); after && after();
      } catch {}
    };
  });
}
// Πρόσκληση μελών με email (Edge Function «account»): ορίζουν κωδικό και μπαίνουν κατευθείαν στη σχολή
async function inviteMembers(ids) {
  try {
    const { data, error } = await sb.functions.invoke('account', { body: { action: 'invite_member', member_ids: ids } });
    if (error) throw error;
    const R = Object.values(data.results || {}), n = k => R.filter(x => x === k).length;
    const sent = n('sent') + n('resent');
    if (ids.length === 1) toast({ sent: 'Στάλθηκε η πρόσκληση', resent: 'Στάλθηκε ξανά σύνδεσμος εισόδου', too_soon: 'Στάλθηκε πριν λίγο, ξαναδοκιμάστε σε 1 ώρα',
      active: 'Μπαίνει ήδη στην εφαρμογή', no_email: 'Χρειάζεται email', inactive: 'Το μέλος είναι ανενεργό' }[R[0]] || 'Δεν στάλθηκε η πρόσκληση', !['sent', 'resent', 'active'].includes(R[0]));
    else toast(`Στάλθηκαν ${sent} προσκλήσεις` + (n('too_soon') ? ` · ${n('too_soon')} είχαν πάρει πριν λίγο` : '') + (n('no_email') ? ` · ${n('no_email')} χωρίς email` : ''));
    return sent;
  } catch { toast('Δεν στάλθηκε η πρόσκληση', true); return 0; }
}
routes.team = view => routes.members(view, 'team');
routes.members = async (view, mode) => {
  const [ms, progs, accs] = await Promise.all([q(sb.from('gym_members').select('*').eq('gym_id', st.cur.gym_id).order('full_name')),
    q(sb.from('programs').select('id, athlete_id').eq('gym_id', st.cur.gym_id).eq('active', true)),
    sb.rpc('member_accounts', { p_gym: st.cur.gym_id }).then(r => r.data || [])]);
  const ACC = Object.fromEntries(accs.map(a => [a.member_id, a]));
  const noApp = m => m.status === 'active' && (ACC[m.id] ? ACC[m.id].state !== 'active' : !m.user_id);
  const progOf = Object.fromEntries(progs.filter(p => p.athlete_id).map(p => [p.athlete_id, p.id]));
  const TABS = [['active', 'Ενεργά', m => m.status === 'active'], ['ath', 'Αθλητές', m => m.status === 'active' && m.is_athlete],
    ['staff', 'Προπονητές', m => m.status === 'active' && (m.is_coach || m.is_owner)], ['nolog', 'Χωρίς λογαριασμό', noApp],
    ['inactive', 'Ανενεργά', m => m.status !== 'active']];
  if (mode === 'team') TABS.splice(0, TABS.length, ['staff', 'Ενεργοί', m => m.status === 'active' && (m.is_coach || m.is_owner)],
    ['inactive', 'Ανενεργοί', m => m.status !== 'active' && (m.is_coach || m.is_owner)]);
  let tab = mode === 'team' ? 'staff' : (store.get('mem_tab') || 'active'), search = '';
  if (!TABS.some(t => t[0] === tab)) tab = 'active';
  view.innerHTML = `
    <div class="head-row"><h1>${mode === 'team' ? 'Προπονητές' : 'Μέλη'} ${help('members')}</h1><div class="row nowrap" style="gap:6px">${mode === 'team' ? '' : `<button class="btn secondary small" id="jqM" aria-label="QR εγγραφής">${icon('qr', 'sm')}QR</button>`}<button class="btn small" id="add">${icon('plus', 'sm')}${mode === 'team' ? 'Νέος' : 'Νέο μέλος'}</button></div></div>
    <div class="seg scroll" id="flt">${TABS.map(([k, l, f]) => `<button data-f="${k}" class="${k === tab ? 'active' : ''}">${l} <span class="cnt">${ms.filter(f).length}</span></button>`).join('')}</div>
    <div class="search">${icon('search', 'sm')}<input id="q" placeholder="Αναζήτηση ονόματος ή email"></div>
    <div id="hint"></div><div class="card rows" id="list"></div>`;
  const draw = () => {
    const f = TABS.find(t => t[0] === tab)[2];
    const invitable = ms.filter(m => noApp(m) && m.email);
    $('#hint').innerHTML = tab === 'nolog' ? `<div class="card row nowrap" style="gap:10px"><div class="grow small">Δεν μπαίνουν ακόμα στην εφαρμογή. Στείλτε τους πρόσκληση με email,
      ή πατήστε ${icon('print', 'sm')} για να τυπώσετε το πρόγραμμα.</div>${invitable.length ? `<button class="btn small nowrap" id="invAll">${icon('send', 'sm')}Πρόσκληση (${invitable.length})</button>` : ''}</div>` : '';
    const ia = $('#invAll'); if (ia) ia.onclick = () => confirmSheet('Πρόσκληση', `Να σταλεί email πρόσκλησης σε ${invitable.length} μέλη; Όσοι πήραν την τελευταία ώρα παραλείπονται.`, 'Αποστολή',
      async () => { ia.disabled = true; await inviteMembers(invitable.map(m => m.id)); route(); });
    const list = ms.filter(m => f(m) && (m.full_name + (m.email || '')).toLowerCase().includes(search));
    $('#list').innerHTML = list.map(m => `<div class="mrow" data-id="${m.id}">${avatar(m.full_name, 'sm', m.id)}
      <div class="grow" style="min-width:0"><div class="row nowrap" style="gap:6px"><b class="ellipsis">${esc(m.full_name)}</b>
        ${m.is_owner ? '<span class="badge b-brand">Ιδιοκτ.</span>' : m.is_coach ? '<span class="badge b-info">Προπ.</span>' : ''}
        ${noApp(m) && tab !== 'nolog' ? '<span class="badge b-warn" title="Δεν μπαίνει στην εφαρμογή">χωρίς λογ.</span>' : ''}
        ${tab === 'nolog' && ACC[m.id]?.invited_at ? `<span class="badge b-info">πρόσκληση ${fmtDate(ACC[m.id].invited_at.slice(0, 10)).slice(0, 5)}</span>` : ''}</div>
        <div class="tiny muted ellipsis">${esc(m.email || m.phone || '')}${m.notes ? ` · <span title="${esc(m.notes)}">📝 ${esc(m.notes)}</span>` : ''}</div></div>
      ${tab === 'nolog' && m.is_athlete ? (progOf[m.id] ? `<button class="icon-btn" data-print="${m.id}" title="Εκτύπωση προγράμματος" aria-label="Εκτύπωση προγράμματος">${icon('print', 'sm')}</button>`
        : '<span class="tiny muted">χωρίς πρόγραμμα</span>') : icon('right', 'sm')}</div>`).join('')
      || '<div class="empty">Κανένα μέλος</div>';
    $$('#list .mrow').forEach(r => r.onclick = e => { if (e.target.closest('[data-print]')) return; memberSheet(ms.find(m => m.id === r.dataset.id), () => route()); });
    $$('[data-print]').forEach(b => b.onclick = async () => { const id = b.dataset.print;
      printProgram(await Promise.all(progs.filter(p => p.athlete_id === id).map(p => loadProgram(p.id))), ms.find(m => m.id === id)); });
  };
  $('#q').oninput = e => { search = e.target.value.toLowerCase(); draw(); };
  $$('#flt button').forEach(c => c.onclick = () => { tab = c.dataset.f; if (mode !== 'team') store.set('mem_tab', tab); $$('#flt button').forEach(x => x.classList.toggle('active', x === c)); draw(); });
  $('#add').onclick = () => memberSheet(null, () => route());
  if ($('#jqM')) $('#jqM').onclick = joinQrSheet;
  draw();
};

// =====================================================================
// Ρυθμίσεις ιδιοκτήτη
// =====================================================================
routes.settings = async (view, arg) => {
  const [g, b1] = await Promise.all([q(sb.from('gyms').select('*').eq('id', st.cur.gym_id).single()),
    q(sb.rpc('billing_period', { p_ref: todayISO(), p_gym: st.cur.gym_id }))]);
  const B = b1[0] || {};
  const b0 = B.period_from && B.period_from < todayISO() ? await q(sb.rpc('billing_period', { p_ref: addDays(B.period_from, -1), p_gym: st.cur.gym_id })) : [];
  const P0 = (b0[0] && b0[0].period_from < B.period_from) ? b0[0] : null;
  if (arg === 'info') SET_OPEN.add('info');
  // Ενότητες που ανοιγοκλείνουν· όσες άνοιξε ο χρήστης μένουν ανοιχτές όσο είναι στην εφαρμογή
  const sec = (k, title, sub, body, cls = '') => `<details class="card set-sec ${cls}" data-sec="${k}" ${SET_OPEN.has(k) ? 'open' : ''}>
    <summary><div class="grow"><b>${title}</b><div class="tiny muted">${sub}</div></div>${icon('down', 'sm')}</summary><div class="set-body">${body}</div></details>`;
  const save = '<button class="btn block" style="margin-top:4px">Αποθήκευση</button>';
  view.innerHTML = `<h1>Ρυθμίσεις ${help('settings')}</h1>
    <div class="card row between nowrap"><div><h3 style="margin:0">${icon('flame', 'sm')} Αρχικές ρυθμίσεις</h3>
      <p class="small muted" style="margin:4px 0 0">Τα βασικά βήματα για να ξεκινήσει η σχολή: στοιχεία, δραστηριότητες, ωράρια, πακέτα, αθλητές.</p></div>
      <button class="btn secondary small" id="setupOpen">Άνοιγμα</button></div>
    <form id="gf">
    ${sec('info', 'Στοιχεία σχολής', 'Όνομα, τηλέφωνο, διεύθυνση, λογότυπο', `
      <div class="logo-row"><div class="logo-prev" id="lgP">${g.logo_url ? `<img src="${esc(g.logo_url)}" alt="Λογότυπο">` : icon('camera')}</div>
        <div class="grow"><b class="small">Λογότυπο</b><div class="tiny muted">Φαίνεται στις εκτυπώσεις και στα story των αθλητών.</div>
          <div class="row" style="gap:6px;margin-top:6px"><button type="button" class="btn secondary small" id="lgU">${icon('camera', 'sm')}${g.logo_url ? 'Αλλαγή' : 'Ανέβασμα'}</button>
          ${g.logo_url ? '<button type="button" class="btn ghost small danger-t" id="lgD">Αφαίρεση</button>' : ''}</div></div></div>
      <input type="hidden" name="logo_url" value="${esc(g.logo_url || '')}">
      <div class="form-grid" style="margin-top:10px">
      <div class="field"><label>Όνομα</label><input name="name" value="${esc(g.name)}"></div>
      <div class="field"><label>Πόλη</label><input name="city" value="${esc(g.city || '')}"></div>
      <div class="field"><label>Τηλέφωνο</label><input name="phone" value="${esc(g.phone || '')}"></div>
      <div class="field"><label>Διεύθυνση</label><input name="address" value="${esc(g.address || '')}" placeholder="οδός, αριθμός"></div>
      <div class="field"><label>Email επικοινωνίας</label><input name="email" type="email" value="${esc(g.email || '')}"></div>
      <div class="field"><label>Ιστοσελίδα / Instagram</label><input name="website" value="${esc(g.website || '')}" placeholder="π.χ. instagram.com/…"></div></div>
      <p class="tiny muted" style="margin:0 0 10px">Εμφανίζονται στις εκτυπώσεις (πακέτα, προγράμματα).</p>${save}`)}
    ${sec('subs', 'Συνδρομές', 'Ληγμένες συνδρομές, ειδοποίηση λήξης', `<div class="form-grid">
        <div class="field"><label>Ληγμένη συνδρομή ή οφειλή</label><select name="expired_policy">
          <option value="warn" ${g.expired_policy !== 'block' ? 'selected' : ''}>Μόνο σήμανση</option>
          <option value="block" ${g.expired_policy === 'block' ? 'selected' : ''}>Ο αθλητής δεν καταγράφει προπόνηση</option></select></div>
        <div class="field"><label>Ειδοποίηση «λήγει» πριν από (ημέρες)</label><input name="expiring_days" type="number" min="1" value="${g.expiring_days ?? 7}"></div></div>
      <p class="tiny muted" style="margin:0 0 10px">Ο αθλητής παίρνει και ειδοποίηση στο κινητό 3 ημέρες πριν λήξει η συνδρομή (ή όταν του μένει 1 επίσκεψη), αν έχει ενεργοποιήσει τις ειδοποιήσεις.</p>${save}`)}
    ${sec('book', 'Κρατήσεις τμημάτων', 'Ακυρώσεις, πόσες ημέρες μπροστά', `<div class="form-grid">
        <div class="field"><label>Ακύρωση από τον αθλητή έως (ώρες πριν)</label><input name="cancel_hours" type="number" min="0" value="${g.cancel_hours ?? 2}"></div>
        <div class="field"><label>Δωρεάν εκπρόθεσμες ακυρώσεις τον μήνα</label><input name="free_late_cancels" type="number" min="0" max="31" value="${g.free_late_cancels ?? 0}"></div>
        <div class="field"><label>Κρατήσεις έως (ημέρες μπροστά)</label><input name="book_ahead_days" type="number" min="1" max="60" value="${g.book_ahead_days ?? 14}"></div></div>
      <p class="tiny muted" style="margin:0 0 10px">Ακύρωση μετά το όριο ωρών: χρεώνεται επίσκεψη, εκτός από τις δωρεάν του μήνα. Ο προπονητής επιλέγει πάντα αν θα χρεώσει. Ο αθλητής παίρνει ειδοποίηση στο κινητό 1 ώρα πριν από κάθε κράτηση.</p>
      <label class="check" style="margin:4px 0 14px"><input type="checkbox" name="booking_requires_sub" ${g.booking_requires_sub !== false ? 'checked' : ''}>Κράτηση μόνο με ενεργή συνδρομή</label>${save}`)}
    ${sec('home', 'Αρχική σελίδα', 'Πότε «χάνεται» ένας αθλητής, πότε θέλει νέο πρόγραμμα', `<div class="form-grid">
        <div class="field"><label>«Χάνεται» όταν λείπει πάνω από (ημέρες)</label><input name="away_days" type="number" min="3" max="90" value="${g.away_days ?? 10}"></div>
        <div class="field"><label>Νέο πρόγραμμα μετά από (εβδομάδες)</label><input name="program_weeks" type="number" min="1" max="26" value="${g.program_weeks ?? 4}"></div>
        <div class="field"><label>«Τελειώνει σύντομα» όταν μένουν (προπονήσεις)</label><input name="program_soon" type="number" min="1" max="10" value="${g.program_soon ?? 2}"></div></div>
      <p class="tiny muted" style="margin:0 0 10px">Όσοι τελειώνουν σύντομα φαίνονται στο «Νέο πρόγραμμα» με το πότε έρχονται, και με 📋 στα επόμενα τμήματα, για να ετοιμάσετε πρόγραμμα από πριν.
        Ποιες κάρτες φαίνονται στην Αρχική το αλλάζετε από το ⚙ πάνω δεξιά στην Αρχική.</p>${save}`)}
    </form>
    ${sec('feat', 'Δυνατότητες', 'Τι εμφανίζεται στα μενού', `
      <p class="small muted" style="margin:0 0 6px">Κλείστε ό,τι δεν χρησιμοποιείτε και θα κρυφτεί από τα μενού, για εσάς και για τους αθλητές.</p>
      <div class="rows">${FEATURES.map(f => { const ok = TIER_RANK[g.tier] >= TIER_RANK[f.t];
        return `<div class="mrow" style="cursor:default"><div class="grow"><b>${esc(f.l)}</b>${ok ? '' : ` <span class="badge b-muted">${icon('lock', 'sm')}${TIERS[f.t]}</span>`}
          <div class="tiny muted">${esc(f.d)}</div>${f.k === 'shop' && ok ? `<a class="small" href="#/shop">Διαχείριση προϊόντων →</a>` : ''}</div>
          <label class="switch"><input type="checkbox" data-feat="${f.k}" ${ok && (g.features || {})[f.k] !== false ? 'checked' : ''} ${ok ? '' : 'disabled'}><i></i></label></div>`; }).join('')}</div>
      ${g.tier !== 'pro' ? `<p class="tiny muted" style="margin:8px 0 0">Για αναβάθμιση πακέτου στείλτε μας μήνυμα από τα Μηνύματα → Υποστήριξη.</p>` : ''}`)}
    <div class="card row between nowrap"><div><h3 style="margin:0">QR εγγραφής αθλητών</h3>
      <p class="small muted" style="margin:4px 0 0">Ο αθλητής σκανάρει, φτιάχνει λογαριασμό και μπαίνει κατευθείαν στη σχολή.</p></div>
      <button class="btn secondary small" id="jqS">${icon('qr', 'sm')}Εμφάνιση</button></div>
    ${sec('friends', `${icon('gift', 'sm')} Οι φίλοι μου`, 'Σύστησε την εφαρμογή, κέρδισε 1 μήνα πάγιο', `
      <p class="small muted" style="margin:0 0 10px">Σύστησε την εφαρμογή σε άλλη σχολή: γράψε το email του ιδιοκτήτη και του στέλνουμε πρόσκληση. Όταν ενεργοποιηθεί και πληρώσει τον πρώτο της μήνα,
        κερδίζεις <b>1 μήνα πάγιο δωρεάν</b> (η χρέωση ανά αθλητή μένει). Ισχύει για νέες σχολές: αν ο φίλος γράφτηκε ήδη, μέχρι 30 ημέρες από την εγγραφή του.</p>
      <form class="row nowrap" id="frF"><input name="email" type="email" required placeholder="email φίλου" class="grow" inputmode="email"><button class="btn">${icon('send', 'sm')}Πρόσκληση</button></form>
      <div id="frL" style="margin-top:10px"></div>
      <p class="tiny" style="margin:8px 0 0"><button type="button" class="link-btn" id="frLink">${icon('qr', 'sm')} Ο σύνδεσμος πρόσκλησής μου</button></p>`)}
    ${sec('bill', 'Χρέωση εφαρμογής', `${money(B.amount || 0)} τρέχουσα περίοδος · ${B.active_athletes ?? 0} ενεργοί αθλητές`, `
      ${g.plan === 'trial' ? `<p class="small"><span class="badge b-info">Δοκιμαστική περίοδος</span> έως ${fmtDate(g.paid_until)} · χωρίς χρέωση</p>` :
        g.plan === 'free' ? '<p class="small"><span class="badge b-ok">Δωρεάν</span></p>' : ''}
      <div class="kpis" style="margin:10px 0"><div class="kpi accent"><b>${money(B.amount || 0)}</b><span>τρέχουσα περίοδος (μέχρι σήμερα)</span></div>
        <div class="kpi"><b>${B.active_athletes ?? 0}</b><span>ενεργοί αθλητές</span></div>
        ${P0 ? `<div class="kpi"><b>${money(P0.amount)}</b><span>προηγούμενη · ${P0.active_athletes} αθλητές</span></div>` : ''}</div>
      ${B.referral_free ? `<p class="small" style="margin:0 0 6px"><span class="badge b-ok">${icon('gift', 'sm')}Δώρο σύστασης</span> Σε αυτή την περίοδο το πάγιο είναι 0 €.</p>` : ''}
      <p class="small muted" style="margin:0">Πακέτο <b>${TIERS[g.tier] || g.tier}</b> · περίοδος ${fmtDate(B.period_from)} – ${fmtDate(addDays(B.period_to || todayISO(), -1))}. ${billRule(B)}
        Ενεργός είναι όποιος έχει έστω μία παρουσία μέσα στην περίοδο. Τιμές χωρίς ΦΠΑ.</p>`)}
    <div class="card small muted">${icon('trend', 'sm')} Οι προτάσεις κιλών ρυθμίζονται ανά άσκηση μέσα στο πρόγραμμα (Αυτόματα / Σταθερά).</div>`;
  $$('details.set-sec', view).forEach(d => d.addEventListener('toggle', () => d.open ? SET_OPEN.add(d.dataset.sec) : SET_OPEN.delete(d.dataset.sec)));
  $('#jqS').onclick = joinQrSheet;
  $('#setupOpen').onclick = setupSheet;
  if (arg === 'info') setTimeout(() => { const f = $('[data-sec="info"]'); if (f) window.scrollTo({ top: f.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' }); $('#gf input[name=phone]')?.focus({ preventScroll: true }); }, 50);
  // Λογότυπο: ανέβασμα από το κινητό (τετράγωνο έως 512px, PNG για να κρατά τη διαφάνεια)
  $('#lgU').onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => { const file = inp.files[0]; if (!file) return;
      try { toast('Ανέβασμα λογότυπου…');
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
        const sc = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        const path = `${g.id}/brand/logo-${Date.now().toString(36)}.png`;
        const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/png', upsert: false });
        if (up.error) throw up.error;
        const url = sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
        await q(sb.from('gyms').update({ logo_url: url }).eq('id', g.id));
        const old = g.logo_url || '', i0 = old.indexOf('/photos/');
        if (i0 > 0 && old.includes(`/${g.id}/brand/`)) sb.storage.from('photos').remove([old.slice(i0 + 8)]).catch(() => {});
        toast('Το λογότυπο αποθηκεύτηκε'); SET_OPEN.add('info'); await loadMe(); shell(); route();
      } catch (e) { toast('Δεν ανέβηκε το λογότυπο' + (e?.message ? ': ' + e.message : ''), true); } };
    inp.click(); };
  if ($('#lgD')) $('#lgD').onclick = () => confirmSheet('Αφαίρεση λογότυπου', 'Το λογότυπο θα φύγει από τις εκτυπώσεις και τα story.', 'Αφαίρεση', async () => {
    await q(sb.from('gyms').update({ logo_url: null }).eq('id', g.id)); SET_OPEN.add('info'); await loadMe(); shell(); route(); }, true);
  $$('[data-feat]', view).forEach(c => c.onchange = async () => {
    const feats = { ...(g.features || {}) }; if (c.checked) delete feats[c.dataset.feat]; else feats[c.dataset.feat] = false;
    try { await q(sb.from('gyms').update({ features: feats }).eq('id', g.id)); g.features = feats; st.cur.features = feats;
      st.memberships.filter(m => m.gym_id === g.id).forEach(m => m.features = feats);
      toast(c.checked ? 'Ενεργοποιήθηκε' : 'Απενεργοποιήθηκε'); const y = window.scrollY; shell(); await route(); window.scrollTo(0, y); }
    catch { c.checked = !c.checked; } });
  friendsCard(g);
  $('#gf').onsubmit = async e => { e.preventDefault(); const f = e.target, upd = {};
    ['name', 'city', 'phone', 'logo_url', 'address', 'email', 'website'].forEach(k => upd[k] = f[k].value.trim() || null);
    upd.expired_policy = f.expired_policy.value; upd.expiring_days = num(f.expiring_days.value) || 7;
    upd.away_days = Math.min(90, Math.max(3, num(f.away_days.value) || 10)); upd.program_weeks = Math.min(26, Math.max(1, num(f.program_weeks.value) || 4)); upd.program_soon = Math.min(10, Math.max(1, num(f.program_soon.value) || 2));
    upd.cancel_hours = num(f.cancel_hours.value) ?? 2; upd.free_late_cancels = num(f.free_late_cancels.value) ?? 0; upd.book_ahead_days = num(f.book_ahead_days.value) || 14; upd.booking_requires_sub = f.booking_requires_sub.checked;
    await q(sb.from('gyms').update(upd).eq('id', g.id)); toast('Αποθηκεύτηκε'); const y = window.scrollY; await loadMe(); shell(); await route(); window.scrollTo(0, y); };
};
const SET_OPEN = new Set();

// =====================================================================
// Καταγραφή προπόνησης (αθλητής ή προπονητής για λογαριασμό του)
// =====================================================================
routes.today = view => renderWorkout(view, st.cur.member_id, 'athlete');
routes.log = (view, athleteId) => renderWorkout(view, athleteId, 'coach');

// Ροδέλα επιλογής αριθμού πάνω από ένα stepper. onPick: αλλαγή τιμής · onType: πάτημα στη μεσαία τιμή → πληκτρολόγιο
function openWheel(anchor, value, step, max, onPick, onType, min = 0) {
  document.querySelector('.wheel-bg')?.remove();
  step = step || 1;
  const vals = []; for (let v = min; v <= max + 1e-9; v = Math.round((v + step) * 100) / 100) vals.push(v);
  if (!vals.some(v => Math.abs(v - value) < 1e-9)) { vals.push(value); vals.sort((a, b) => a - b); }
  const H = 44, r = anchor.getBoundingClientRect();
  const bg = document.createElement('div'); bg.className = 'wheel-bg';
  const top = Math.max(8, Math.min(window.innerHeight - 5 * H - 8, r.top + r.height / 2 - 2.5 * H));
  bg.innerHTML = `<div class="wheel" style="top:${top}px;left:${r.left}px;width:${r.width}px">
    <div class="wheel-sel"></div><div class="wheel-list">${vals.map(v => `<div class="wheel-item" data-v="${v}">${fmtNum(v)}</div>`).join('')}</div></div>`;
  document.body.appendChild(bg);
  const list = bg.querySelector('.wheel-list'), items = [...list.children];
  let idx = vals.findIndex(v => Math.abs(v - value) < 1e-9), t = null;
  const mark = () => items.forEach((it, i) => it.classList.toggle('on', i === idx));
  list.scrollTop = idx * H; mark();
  list.onscroll = () => { const i = Math.max(0, Math.min(items.length - 1, Math.round(list.scrollTop / H)));
    if (i !== idx) { idx = i; mark(); onPick(vals[idx]); if (navigator.vibrate) navigator.vibrate(5); }
    clearTimeout(t); t = setTimeout(() => { list.scrollTo({ top: idx * H, behavior: 'smooth' }); }, 120); };
  const close = () => bg.remove();
  bg.onclick = e => { if (!e.target.closest('.wheel')) close(); };
  items.forEach((it, i) => it.onclick = () => {
    if (i === idx) { close(); onType(); } else list.scrollTo({ top: i * H, behavior: 'smooth' }); });
}

// Πεδίο αριθμού με ροδέλα: 1ο πάτημα ροδέλα, πάτημα στη μεσαία τιμή → πληκτρολόγιο
function wheelInput(inp, min, max, step, def) {
  inp.readOnly = true; inp.classList.add('wheel-in');
  inp.addEventListener('blur', () => { inp.readOnly = true; });
  inp.addEventListener('click', () => { if (!inp.readOnly) return;
    openWheel(inp, num(inp.value) ?? def, step, max, v => { inp.value = fmtNum(v); },
      () => { inp.readOnly = false; inp.focus(); inp.select(); }, min); });
}

async function renderWorkout(view, athleteId, source) {
  const [stat0, actP] = await Promise.all([
    q(sb.from('v_athlete_status').select('next_program_id, programs').eq('athlete_id', athleteId)),
    q(sb.from('programs').select('id').eq('athlete_id', athleteId).eq('active', true).order('seq'))]);
  if (!actP.length) {
    if (source === 'coach') { view.innerHTML = `<h1>Προπόνηση</h1><div class="card empty">${icon('clip')}<p>Δεν υπάρχει ενεργό πρόγραμμα.</p><a class="btn" href="#/athlete/${athleteId}">Νέο πρόγραμμα</a></div>`; return; }
    const ac = await q(sb.rpc('activity_counts', { p_member: athleteId, p_days: 28 }));
    view.innerHTML = `<h1>Προπόνηση</h1><div class="card"><p style="margin-top:0">Οι προπονήσεις σου σε τμήματα (π.χ. kick box, pilates) καταγράφονται με την παρουσία σου. Δεν χρειάζεται να κάνεις κάτι εδώ.</p>
      ${ac.length ? `<div class="small muted" style="margin-bottom:6px">Τις τελευταίες 4 εβδομάδες</div><div class="chips">${ac.map(a =>
        `<span class="chip"><span class="ses-dot" style="background:${esc(a.color)}"></span>${esc(a.name)} <b>${a.n}</b></span>`).join('')}</div>` : ''}
      <a class="btn block" href="#/book" style="margin-top:12px">${icon('cal', 'sm')}Κράτηση θέσης</a></div>`;
    return;
  }
  const [progs, sugg, recent, ath, best] = await Promise.all([
    Promise.all(actP.map(x => loadProgram(x.id))), q(sb.rpc('suggest_progression', { p_athlete: athleteId })),
    q(sb.from('workout_sessions').select('id, program_day_id, performed_on, workout_sets(exercise_id, set_no, reps, weight, seconds)')
      .eq('athlete_id', athleteId).order('performed_on', { ascending: false }).limit(12)),
    q(sb.from('gym_members').select('full_name').eq('id', athleteId).single()),
    q(sb.from('v_exercise_progress').select('exercise_id, est_1rm').eq('athlete_id', athleteId))
  ]);
  // Κάθε ενεργό πρόγραμμα = μία «επιλογή» της εναλλαγής
  const PL = Object.fromEntries(((stat0[0] || {}).programs || []).map(x => [x.id, x]));
  const days = progs.map(p => Object.assign(p.day, { name: progTitle(p), _p: p, _done: PL[p.id]?.done ?? 0, _act: p.class_types?.name || '' }));
  const multiAct = new Set(days.map(d => d._act)).size > 1;
  if (multiAct) days.forEach(d => d.name = (d._act ? d._act + ' · ' : '') + d.name);
  const last = recent[0];
  // Ποιο πρόγραμμα ανοίγει: της δραστηριότητας που έχει κράτηση σήμερα, αλλιώς το επόμενο της εναλλαγής
  let nextId = stat0[0]?.next_program_id;
  if (multiAct) {
    const [f0, t0] = dayRange(todayISO());
    const bk = (await sb.from('bookings').select('status, class_sessions!inner(class_type_id, starts_at)').eq('member_id', athleteId)
      .in('status', ['booked', 'attended']).gte('class_sessions.starts_at', f0).lt('class_sessions.starts_at', t0)).data || [];
    const cts = new Set(bk.map(b => b.class_sessions?.class_type_id));
    const hit = Object.values(PL).find(x => x.next && cts.has(x.ct));
    if (hit) nextId = hit.id;
  }
  const nextIdx = Math.max(0, days.findIndex(d => d._p.id === nextId));
  let dayIdx = nextIdx;
  const sMap = Object.fromEntries(sugg.map(s => [s.program_exercise_id, s]));
  const prev = {};   // τελευταία σετ ανά άσκηση
  for (const s of recent) for (const x of s.workout_sets) {
    if (!prev[x.exercise_id]) prev[x.exercise_id] = { date: s.performed_on, sets: [] };
    if (prev[x.exercise_id].date === s.performed_on) prev[x.exercise_id].sets[x.set_no - 1] = x;
  }
  const bestE1 = {}; best.forEach(b => bestE1[b.exercise_id] = Math.max(bestE1[b.exercise_id] || 0, +b.est_1rm || 0));
  let started = Date.now();
  let state, date = todayISO();
  const draftKey = () => `draft_${athleteId}_${days[dayIdx].id}`;
  const readDraft = i => { try { const d = JSON.parse(store.get(`draft_${athleteId}_${days[i].id}`) || 'null'); return d && d.date === todayISO() ? d : null; } catch { return null; } };

  function initState() {
    const d = readDraft(dayIdx);
    if (d) { if (d.t0) started = d.t0; return d.ex; }
    started = Date.now();
    return days[dayIdx].program_exercises.map(pe => {
      const s = sMap[pe.id], pv = prev[pe.exercise_id], m = pe.exercises.metric_type;
      const w = s?.suggested_weight ?? pe.target_weight;
      return { pe: pe.id, ex: pe.exercise_id, m, sets: Array.from({ length: pe.sets }, (_, i) => {
        const ps = pv?.sets[i] || pv?.sets.filter(Boolean).slice(-1)[0];
        return { w: m === 'reps_weight' ? (w ?? ps?.weight ?? '') : '', r: m === 'time' ? '' : (ps?.reps ?? pe.reps_max ?? pe.reps_min ?? ''),
                 s: m === 'time' ? (ps?.seconds ?? pe.target_seconds ?? '') : '', done: false };
      }) };
    });
  }
  const saveDraft = () => store.set(draftKey(), JSON.stringify({ date: todayISO(), ex: state, t0: started }));

  // Τρέχον σετ ανά άσκηση: το πρώτο που δεν έχει γίνει (ή αυτό που διάλεξε ο χρήστης)
  const cur = {};
  const curOf = ei => { const S = state[ei].sets; if (cur[ei] != null && cur[ei] < S.length) return cur[ei];
    const i = S.findIndex(x => !x.done); return i < 0 ? -1 : i; };
  const stepOf = pe => ({ w: 0.5, r: 1, s: 5, tm: 1, ts: 5 });
  const setTxt = (x, m) => m === 'time' ? dur(x.s) : m === 'reps_weight' ? `${fmtNum(x.w) || 0} × ${fmtNum(x.r) || 0}` : `${fmtNum(x.r) || 0} επ.`;
  const stepper = (k, v, unit) => `<div class="stepper" data-stp="${k}"><button data-step="-1" aria-label="Λιγότερα">${icon('minus')}</button>
    <label><input inputmode="decimal" readonly data-k="${k}" value="${fmtNum(v)}" aria-label="${unit}"><span>${unit}</span></label>
    <button data-step="1" aria-label="Περισσότερα">${icon('plus')}</button></div>`;
  let timer = null;   // { ei, si, left, total }

  function exBody(ei) {
    const d = days[dayIdx], pe = d.program_exercises[ei], m = pe.exercises.metric_type, S = state[ei], ci = curOf(ei), pv = prev[pe.exercise_id];
    const chips = S.sets.map((x, si) => `<button class="setchip ${x.done ? 'done' : ''} ${si === ci ? 'cur' : ''}" data-pick="${si}">
      ${x.done ? icon('check', 'sm') + setTxt(x, m) : 'Σετ ' + (si + 1)}</button>`).join('')
      + `<button class="setchip pm" data-delset ${S.sets.length < 2 ? 'disabled' : ''} aria-label="Ένα σετ λιγότερο">−</button><button class="setchip pm" data-addset aria-label="Ένα σετ ακόμα">+</button>`;
    const prevTxt = pv ? `Προηγ. ${fmtDate(pv.date)}: ${pv.sets.filter(Boolean).map(x => setTxt({ w: x.weight, r: x.reps, s: x.seconds }, m)).join(' · ')}` : '';
    if (ci < 0) return `<div class="setchips">${chips}</div><div class="ex-done">${icon('check', 'sm')}Ολοκληρώθηκε</div>`;
    const x = S.sets[ci], tm = timer && timer.ei === ei;
    let editor;
    if (m === 'time') editor = tm
      ? `<div class="timer-big" id="tmr">${fmtTime(Math.max(0, timer.left))}</div>
         <button class="btn block secondary big-btn" data-tstop>${icon('check')}Σταμάτησα (${dur(timer.total - timer.left)})</button>`
      : `<div class="steppers">${stepper('tm', Math.floor((num(x.s) || 0) / 60), 'λεπτά')}${stepper('ts', (num(x.s) || 0) % 60, 'δευτ.')}</div>
         <div class="row nowrap" style="gap:8px"><button class="btn block big-btn" data-tstart>${icon('timer')}Έναρξη ${dur(x.s)}</button>
           <button class="btn secondary big-btn" data-done style="flex:none" aria-label="Καταχώρηση χωρίς χρονόμετρο">${icon('check')}</button></div>`;
    else editor = `<div class="steppers">${m === 'reps_weight' ? stepper('w', x.w, 'κιλά') : ''}${stepper('r', x.r, 'επαν.')}</div>
         <button class="btn block big-btn" data-done>${icon('check')}Σετ ${ci + 1} έγινε</button>`;
    return `<div class="setchips">${chips}</div><div class="editor">${editor}</div>
      ${prevTxt ? `<div class="small muted ellipsis" style="margin-top:8px">${esc(prevTxt)}</div>` : ''}`;
  }

  function draw() {
    const d = days[dayIdx];
    const total = state.reduce((a, e) => a + e.sets.length, 0), done = state.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
    view.innerHTML = `
      <div class="workout-bar"><div class="prog"><b class="small">${done}/${total} σετ</b>
        <div class="meter" style="margin-top:6px"><i style="width:${total ? 100 * done / total : 0}%"></i></div></div>
        <span class="wk-time" id="elapsed">${fmtTime(Math.floor((Date.now() - started) / 1000))}</span>
        <button class="btn" id="finish" ${done ? '' : 'disabled'}>Τέλος</button></div>
      ${source === 'coach' ? `<p class="small"><a href="#/athlete/${athleteId}" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}${esc(ath.full_name)}</a></p>` : ''}
      <h1 style="margin-bottom:4px">${source === 'coach' ? esc(ath.full_name) : 'Η προπόνησή μου'} ${help('workout')}</h1>
      <div class="muted small" style="margin-bottom:12px"><b>${esc(d.name)}</b> · Προπόνηση ${Math.min(d._done + 1, d._p.total_sessions)} από ${d._p.total_sessions}${last ? ` · τελευταία ${fmtDate(last.performed_on)}` : ''}</div>
      <div class="row" style="margin-bottom:12px"><span class="small muted">Ημερομηνία</span>${dateField('wdate', date)}</div>
      ${d.program_exercises.map((pe, ei) => { const ex = pe.exercises, s = sMap[pe.id], m = ex.metric_type;
        const [c, l] = s ? (statusInfo[s.status] || ['b-muted', '']) : ['b-muted', ''];
        return `<div class="card wk ${curOf(ei) < 0 ? 'is-done' : ''}" data-ei="${ei}">
          <div class="ex-head"><button class="stick-btn" data-show="${ei}">${Stickman.svg(ex.animation_code)}</button>
            <div class="grow"><h3>${esc(ex.name)}</h3><div class="muted small">${targetText(pe)}</div></div>
            <button class="fb-btn ${state[ei].fb ? 'on' : ''}" data-fb="${ei}" title="Πώς πήγε η άσκηση;" aria-label="Πώς πήγε η άσκηση;">${state[ei].fb ? EXFB[state[ei].fb][0] : '☺︎'}</button></div>
          ${s && s.status && !['new', 'hold', 'fixed'].includes(s.status) && m !== 'time' ? `<div class="suggest">${icon('trend', 'sm')}<div>${s.suggested_weight != null && m === 'reps_weight' ? `<b>${fmtNum(s.suggested_weight)} κ.</b> · ` : ''}${esc(s.reason)}
            <span class="badge ${c}">${l}</span></div></div>` : ''}
          <div class="exbody">${exBody(ei)}</div></div>`; }).join('')}
      <button class="btn block" id="finish2" ${done ? '' : 'disabled'}>${icon('check', 'sm')}Ολοκλήρωση προπόνησης</button>
      <button class="btn block ghost" id="cancelW" style="margin-top:8px">Ακύρωση προπόνησης</button>`;

    $('#cancelW').onclick = () => confirmSheet('Ακύρωση προπόνησης', 'Η προπόνηση δεν θα αποθηκευτεί. Μπορείτε να διαλέξετε άλλη.', 'Ακύρωση προπόνησης', () => {
      stopTimer(); store.del(draftKey()); Object.keys(cur).forEach(k => delete cur[k]); pick(); }, true);
    bindDate('wdate', v => { date = v > todayISO() ? todayISO() : v; });
    $$('[data-show]').forEach(b => b.onclick = () => { const pe = d.program_exercises[+b.dataset.show];
      showExercise(pe.exercises.name, pe.exercises.animation_code, pe.exercises.muscle_group); });
    $$('[data-ei]').forEach(bindEx);
    $$('[data-fb]').forEach(b => b.onclick = () => { const ei = +b.dataset.fb;
      sheet('Πώς πήγε η άσκηση;', `<p class="small muted" style="margin-top:0">${esc(d.program_exercises[ei].exercises.name)} · προαιρετικό</p>
        <div class="fb-opts">${Object.entries(EXFB).map(([k, [e, l]]) => `<button class="fb-opt ${state[ei].fb === k ? 'on' : ''}" data-v="${k}"><span>${e}</span>${l}</button>`).join('')}</div>
        ${state[ei].fb ? '<button class="btn ghost block" data-v="" style="margin-top:8px">Καθαρισμός</button>' : ''}`, (el, close) => {
        $$('[data-v]', el).forEach(x => x.onclick = () => { state[ei].fb = x.dataset.v || null; saveDraft(); close();
          b.textContent = state[ei].fb ? EXFB[state[ei].fb][0] : '☺︎'; b.classList.toggle('on', !!state[ei].fb); }); }); });
    $('#finish').onclick = $('#finish2').onclick = finish;
  }

  // Ενημέρωση μόνο μιας κάρτας (χωρίς να χαθεί η θέση στη σελίδα)
  function redrawEx(ei) {
    const card = $(`[data-ei="${ei}"]`); if (!card) return;
    $('.exbody', card).innerHTML = exBody(ei); card.classList.toggle('is-done', curOf(ei) < 0); bindEx(card);
    const total = state.reduce((a, e) => a + e.sets.length, 0), done = state.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
    $('.workout-bar b').textContent = `${done}/${total} σετ`; $('.workout-bar .meter i').style.width = (total ? 100 * done / total : 0) + '%';
    $$('#finish, #finish2').forEach(b => b.disabled = !done);
  }

  function bindEx(card) {
    const ei = +card.dataset.ei, pe = days[dayIdx].program_exercises[ei], m = pe.exercises.metric_type, S = state[ei], step = stepOf(pe);
    const x = () => S.sets[curOf(ei)];
    // λεπτά/δευτ. γράφονται ως σύνολο δευτερολέπτων στο x.s
    const setVal = (k, v) => {
      if (k !== 'tm' && k !== 'ts') { x()[k] = v; return; }
      const mm = num($('[data-k="tm"]', card)?.value) || 0, ss = num($('[data-k="ts"]', card)?.value) || 0;
      x().s = mm * 60 + ss; const st0 = $('[data-tstart]', card); if (st0) st0.innerHTML = `${icon('timer')}Έναρξη ${dur(x().s)}`; };
    $$('[data-pick]', card).forEach(b => b.onclick = () => {
      const si = +b.dataset.pick; if (S.sets[si].done) S.sets[si].done = false;   // πάτημα σε έτοιμο σετ = διόρθωση
      cur[ei] = si; stopTimer(); saveDraft(); redrawEx(ei); });
    $$('.stepper', card).forEach(sp => {
      const k = sp.dataset.stp, inp = $('input', sp);
      $$('[data-step]', sp).forEach(b => b.onclick = () => {
        let v = Math.max(0, Math.round(((num(inp.value) || 0) + (+b.dataset.step) * step[k]) * 100) / 100);
        if (k === 'ts' && v > 55) v = 55;
        inp.value = fmtNum(v); setVal(k, v); saveDraft();

      });
      inp.onfocus = () => { if (!inp.readOnly) inp.select(); };
      inp.oninput = () => { setVal(k, inp.value); saveDraft(); };
      inp.onblur = () => { inp.readOnly = true; };
      // 1ο πάτημα: ροδέλα · πάτημα στον αριθμό της ροδέλας: πληκτρολόγιο
      inp.onclick = () => { if (!inp.readOnly) return;
        openWheel(sp, num(inp.value) || 0, step[k], k === 'ts' ? 55 : k === 'tm' ? 60 : k === 'w' ? 400 : 100,
          v => { inp.value = fmtNum(v); setVal(k, v); saveDraft(); },
          () => { inp.readOnly = false; inp.focus(); inp.select(); }); };
    });
    const doneBtn = $('[data-done]', card);
    if (doneBtn) doneBtn.onclick = () => {
      const y = x(); if ((m === 'time' ? num(y.s) : num(y.r)) == null) { toast(m === 'time' ? 'Βάλτε χρόνο' : 'Βάλτε επαναλήψεις', true); return; }
      completeSet(ei);
    };
    const add = $('[data-addset]', card);
    if (add) add.onclick = () => { const lastSet = S.sets.slice(-1)[0] || { w: '', r: '', s: '' };
      S.sets.push({ ...lastSet, done: false }); cur[ei] = S.sets.length - 1; saveDraft(); redrawEx(ei); };
    const del = $('[data-delset]', card);
    if (del) del.onclick = () => { if (S.sets.length < 2) return; S.sets.pop(); delete cur[ei]; saveDraft(); redrawEx(ei); };
    const ts = $('[data-tstart]', card);
    if (ts) ts.onclick = () => startTimer(ei);
    const tstop = $('[data-tstop]', card);
    if (tstop) tstop.onclick = () => { const used = timer.total - timer.left; stopTimer(); x().s = Math.max(1, used); completeSet(ei); };
  }

  function completeSet(ei) {
    const S = state[ei], ci = curOf(ei), x = S.sets[ci];
    x.done = true; delete cur[ei];
    // τα επόμενα σετ παίρνουν τα κιλά του σετ που έγινε
    const nx = S.sets.findIndex(z => !z.done);
    S.sets.forEach(z => { if (!z.done) { if (x.w !== '' && x.w != null) z.w = x.w; if (z.r === '' || z.r == null) z.r = x.r; if (z.s === '' || z.s == null) z.s = x.s; } });
    saveDraft(); if (navigator.vibrate) navigator.vibrate(30);
    redrawEx(ei);
    const toCard = c => { const bar = $('.workout-bar'), off = bar ? bar.getBoundingClientRect().bottom + 8 : 72;
      window.scrollTo({ top: window.scrollY + c.getBoundingClientRect().top - off, behavior: 'smooth' }); };
    if (nx < 0) { const nextCard = $(`[data-ei="${ei + 1}"]`); if (nextCard) setTimeout(() => toCard(nextCard), 250); }
    else { const c = $(`[data-ei="${ei}"]`), bar = $('.workout-bar');
      if (c && bar && c.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) toCard(c); }
  }

  function startTimer(ei) {
    stopTimer();
    const x = state[ei].sets[curOf(ei)], total = Math.max(1, num(x.s) || 30);
    timer = { ei, left: total, total };
    redrawEx(ei); beep(true);
    timer.id = setInterval(() => {
      timer.left--;
      const el = $('#tmr'); if (el) el.textContent = fmtTime(Math.max(0, timer.left));
      const b = $('[data-tstop]'); if (b) b.innerHTML = `${icon('check')}Σταμάτησα (${dur(timer.total - timer.left)})`;
      if (timer.left <= 3 && timer.left > 0) beep(true);
      if (timer.left <= 0) { const e = timer.ei; stopTimer(); x.s = total; beep(true); setTimeout(() => beep(true), 250);
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]); completeSet(e); }
    }, 1000);
    st.timers.push(timer.id);
  }
  function stopTimer() { if (timer) { clearInterval(timer.id); const e = timer.ei; timer = null; redrawEx(e); } }

  async function finish() {
    const rows = [];
    state.forEach(e => e.sets.forEach((x, i) => { if (!x.done) return;
      rows.push({ program_exercise_id: e.pe, exercise_id: e.ex, set_no: i + 1, reps: num(x.r), weight: e.m === 'reps_weight' ? num(x.w) : null, seconds: num(x.s) }); }));
    if (!rows.length) { toast('Πατήστε ✓ στα σετ που κάνατε', true); return; }
    $$('#finish, #finish2').forEach(b => b.disabled = true);
    try {
      const exfb = Object.fromEntries(state.filter(e => e.fb).map(e => [e.ex, e.fb]));
      const sess = await q(sb.from('workout_sessions').insert({ gym_id: st.cur.gym_id, athlete_id: athleteId, program_day_id: days[dayIdx].id,
        performed_on: date, source, ex_feedback: Object.keys(exfb).length ? exfb : null, tags: Object.values(exfb).includes('pain') ? ['pain'] : null }).select('id').single());
      await q(sb.from('workout_sets').insert(rows.map(r => ({ ...r, gym_id: st.cur.gym_id, session_id: sess.id }))));
      store.del(draftKey()); clearTimers();
      summary(rows, sess.id, Object.values(exfb).includes('pain'));
    } catch { $$('#finish, #finish2').forEach(b => b.disabled = false); }
  }

  function summary(rows, sessId, exPain) {
    const mins = Math.max(1, Math.round((Date.now() - started) / 60000));
    const vol = rows.reduce((a, r) => a + (r.weight || 0) * (r.reps || 0), 0);
    const names = Object.fromEntries(days[dayIdx].program_exercises.map(pe => [pe.exercise_id, pe.exercises.name]));
    const prs = [];
    for (const [ex, xs] of groupBy(rows, r => r.exercise_id)) {
      const top = Math.max(...xs.map(x => e1rm(x.weight, x.reps)));
      if (top > 0 && bestE1[ex] && top > bestE1[ex] + 0.05) {
        const s = xs.reduce((a, x) => e1rm(x.weight, x.reps) > e1rm(a.weight, a.reps) ? x : a);
        prs.push(`<div class="pr">${icon('trophy')}<div class="grow"><b>${esc(names[ex] || '')}</b><div class="small muted">${fmtNum(s.weight)} κ. × ${s.reps} · εκτ. 1RM ${fmtNum(top)} κ.</div></div>
          <span class="badge b-ok">+${fmtNum(top - bestE1[ex])} κ.</span></div>`);
      }
    }
    view.innerHTML = `<div class="card done-hero"><div class="big">${icon('check')}</div><h1>Μπράβο!</h1>
      <p class="muted">${esc(days[dayIdx].name)} · ${fmtDateDay(date)}</p>
      <div class="kpis kpis4" style="margin-top:16px"><div class="kpi"><b>${mins}′</b><span>διάρκεια</span></div>
        <div class="kpi"><b>${rows.length}</b><span>σετ</span></div>
        <div class="kpi"><b>${Math.round(vol).toLocaleString('el-GR')}</b><span>κιλά συνολικά</span></div>
        <div class="kpi"><b>${new Set(rows.map(r => r.exercise_id)).size}</b><span>ασκήσεις</span></div></div></div>
      ${prs.length ? `<div class="card"><div class="row nowrap">${icon('flame')}<b>Νέα ρεκόρ!</b></div>${prs.join('')}</div>` : ''}
      ${source === 'athlete' && has('story') ? `<button class="btn block story-btn" id="story">📸 Μοιράσου το σε story</button>` : ''}
      ${source === 'athlete' ? `<div class="card" id="fbc"><b>Πώς ήταν η προπόνηση;</b>
        <div class="feel-row">${FEEL.map(([v, e, l]) => `<button class="feel" data-feel="${v}"><span>${e}</span>${l}</button>`).join('')}</div>
        <div class="chips" style="margin-top:10px">${FTAGS.map(([k, e, l]) => `<button class="chip ${k === 'pain' && exPain ? 'active' : ''}" data-tag="${k}">${e} ${l}</button>`).join('')}</div>
        <div id="pareas" style="display:${exPain ? '' : 'none'}"><p class="small muted" style="margin:10px 0 6px">Πού;</p>
          <div class="chips">${PAIN_AREAS.map(a => `<button class="chip" data-area="${esc(a)}">${esc(a)}</button>`).join('')}</div></div>
        <div class="field" style="margin-top:10px"><label>Σχόλιο για τον προπονητή (προαιρετικά)</label><textarea id="fbn" rows="2"></textarea></div></div>` : ''}
      <button class="btn block" id="cont">Συνέχεια</button>`;
    const sb2 = $('#story');
    if (sb2) sb2.onclick = () => storySheet({ date, mins, sets: rows.length, vol, prs: prs.length, ex: new Set(rows.map(r => r.exercise_id)).size,
      title: days[dayIdx].name, seed: Math.floor(Math.random() * 100) });
    const nextHref = source === 'coach' ? '#/athlete/' + athleteId : (isStaff(st.cur) ? '#/athletes' : '#/me');
    const fb = { feel: null, tags: new Set(exPain ? ['pain'] : []), areas: new Set() };
    $$('[data-feel]', view).forEach(b => b.onclick = () => { fb.feel = +b.dataset.feel; $$('[data-feel]', view).forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-tag]', view).forEach(b => b.onclick = () => { const k = b.dataset.tag; fb.tags.has(k) ? fb.tags.delete(k) : fb.tags.add(k);
      b.classList.toggle('active', fb.tags.has(k)); if (k === 'pain') $('#pareas').style.display = fb.tags.has('pain') ? '' : 'none'; });
    $$('[data-area]', view).forEach(b => b.onclick = () => { const a = b.dataset.area; fb.areas.has(a) ? fb.areas.delete(a) : fb.areas.add(a); b.classList.toggle('active', fb.areas.has(a)); });
    $('#cont').onclick = async () => {
      const note = $('#fbn')?.value.trim();
      if (source === 'athlete' && (fb.feel || fb.tags.size || note)) {
        try { await q(sb.from('workout_sessions').update({ feel: fb.feel, tags: fb.tags.size ? [...fb.tags] : null,
          pain_areas: fb.tags.has('pain') && fb.areas.size ? [...fb.areas] : null, notes: note || null }).eq('id', sessId)); } catch {}
      }
      location.hash = nextHref;
    };
  }

  // Επιλογή προγράμματος πριν την έναρξη (προεπιλογή: αυτό που είναι σειρά του)
  function pick() {
    window.scrollTo(0, 0);
    view.innerHTML = `
      ${source === 'coach' ? `<p class="small"><a href="#/athlete/${athleteId}" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}${esc(ath.full_name)}</a></p>` : ''}
      <h1 style="margin-bottom:4px">${source === 'coach' ? esc(ath.full_name) : 'Προπόνηση'}</h1>
      <p class="muted small" style="margin-top:0">${days.length > 1 ? 'Διάλεξε πρόγραμμα. Είναι ήδη επιλεγμένο αυτό που είναι σειρά του.' : 'Το πρόγραμμά σου για σήμερα.'}</p>
      ${days.map((d, i) => `<button class="card prog-pick ${i === dayIdx ? 'sel' : ''}" data-pd="${i}">
        <div class="row between nowrap"><b>${esc(d.name)}</b>${i === nextIdx && days.length > 1 ? '<span class="badge b-brand">σειρά του</span>' : ''}</div>
        <div class="small muted">Προπόνηση ${Math.min(d._done + 1, d._p.total_sessions)} από ${d._p.total_sessions} · ${d.program_exercises.length} ασκήσεις</div>
        <div class="tiny muted" style="margin-top:4px">${esc(d.program_exercises.map(pe => pe.exercises.name).join(' · '))}</div></button>`).join('')}
      <button class="btn block big-btn" id="startW" style="margin-top:6px">${icon('play')}Έναρξη</button>`;
    $$('[data-pd]', view).forEach(b => b.onclick = () => { dayIdx = +b.dataset.pd; $$('[data-pd]', view).forEach(x => x.classList.toggle('sel', x === b)); });
    $('#startW').onclick = () => { state = initState(); saveDraft(); draw(); window.scrollTo(0, 0); };
  }
  // Αν υπάρχει προπόνηση σε εξέλιξη σήμερα, συνεχίζει από εκεί
  const live = days.findIndex((_, i) => readDraft(i));
  if (live >= 0) { dayIdx = live; state = initState(); draw(); } else pick();
  const el = setInterval(() => { const e = $('#elapsed'); if (e) e.textContent = fmtTime(Math.floor((Date.now() - started) / 1000)); }, 1000);
  st.timers.push(el);
}

// =====================================================================
// Ιστορικό & πρόοδος
// =====================================================================
async function renderHistory(el, athleteId, limit = 40) {
  const ss = await q(sb.from('workout_sessions').select(`id, performed_on, source, notes, feel, tags, pain_areas, ex_feedback, program_days(name, programs(seq, name)),
    workout_sets(set_no, reps, weight, seconds, exercise_id, exercises(name))`).eq('athlete_id', athleteId)
    .order('performed_on', { ascending: false }).limit(limit));
  const withSets = ss.filter(s => s.workout_sets.length);
  if (!withSets.length) { el.innerHTML = '<div class="card empty">Καμία καταγραφή ακόμα</div>'; return; }
  el.innerHTML = [...groupBy(withSets, s => s.performed_on.slice(0, 7))].map(([ym, xs]) => {
    const [y, mo] = ym.split('-');
    return `<h2>${MONTHS[+mo - 1]} ${y} <span class="muted small">· ${xs.length} προπονήσεις</span></h2>` + xs.map(s => {
      const by = groupBy(s.workout_sets.sort((a, b) => a.set_no - b.set_no), x => x.exercises.name);
      const vol = s.workout_sets.reduce((a, x) => a + (x.weight || 0) * (x.reps || 0), 0);
      return `<details class="card"><summary style="cursor:pointer;list-style:none"><div class="row between nowrap">
        <div><b>${fmtDateDay(s.performed_on)}</b><div class="small muted">${esc(s.program_days?.programs ? progTitle(s.program_days.programs) : (s.program_days?.name || ''))}${s.source === 'coach' ? ' · από προπονητή' : ''}</div></div>
        <div style="text-align:right" class="small"><b>${s.workout_sets.length}</b> σετ<br><span class="muted">${Math.round(vol).toLocaleString('el-GR')} κ.</span></div></div></summary>
        ${feedbackLine(s) || s.notes ? `<div class="small" style="margin-top:6px">${esc(feedbackLine(s))}${s.notes ? `<div class="muted">«${esc(s.notes)}»</div>` : ''}</div>` : ''}
        <div class="divider"></div><div class="small">${[...by].map(([n, ys]) => `<div style="margin-bottom:4px"><b>${esc(n)}</b>${(() => { const f = s.ex_feedback?.[ys[0].exercise_id]; return f && EXFB[f] ? ' ' + EXFB[f][0] : ''; })()}
          <span class="muted">${ys.map(x => x.seconds ? dur(x.seconds) : (x.weight ? fmtNum(x.weight) + '×' : '') + (x.reps ?? '')).join(' · ')}</span></div>`).join('')}</div></details>`;
    }).join('');
  }).join('');
}

async function renderProgress(el, athleteId) {
  const rows = await q(sb.from('v_exercise_progress').select('*').eq('athlete_id', athleteId).order('performed_on'));
  if (!rows.length) { el.innerHTML = '<div class="card empty">Δεν υπάρχουν ακόμα δεδομένα προόδου</div>'; return; }
  const withW = rows.filter(r => r.top_weight != null), dates = [...new Set(rows.map(r => r.performed_on))];
  const d28 = dates.filter(d => d >= addDays(todayISO(), -28)).length;
  // Εβδομάδες στη σειρά με τουλάχιστον μία προπόνηση
  const wk = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoOf(x); };
  const weeks = new Set(dates.map(wk)); let streak = 0, w = wk(todayISO());
  if (!weeks.has(w)) w = addDays(w, -7);
  while (weeks.has(w)) { streak++; w = addDays(w, -7); }
  const exNames = [...new Map(withW.map(r => [r.exercise_id, r.exercise_name])).entries()];
  const recs = exNames.map(([id, n]) => { const xs = withW.filter(r => r.exercise_id === id);
    const b = xs.reduce((a, r) => +r.est_1rm > +a.est_1rm ? r : a); return { n, w: b.top_weight, e: b.est_1rm, d: b.performed_on, first: xs[0].est_1rm }; })
    .sort((a, b) => (b.e - b.first) / b.first - (a.e - a.first) / a.first);
  el.innerHTML = `
    <div class="kpis"><div class="kpi accent"><b>${streak}</b><span>εβδομάδες στη σειρά</span></div>
      <div class="kpi"><b>${d28}</b><span>προπονήσεις 4 εβδ.</span></div><div class="kpi"><b>${dates.length}</b><span>συνολικά</span></div></div>
    ${exNames.length ? `<div class="card"><select id="exSel">${exNames.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')}</select>
      <div id="delta" class="small" style="margin:10px 0"></div><div class="chart-box"><canvas id="ch"></canvas></div></div>
    <h2>${icon('trophy', 'sm')} Ρεκόρ</h2><div class="card" style="padding:4px 14px">${recs.slice(0, 8).map((r, i) => `<div class="row nowrap" style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}">
      <div class="grow"><b>${esc(r.n)}</b><div class="small muted">${fmtNum(r.w)} κ. · ${fmtDate(r.d)}</div></div>
      <div style="text-align:right"><b>${fmtNum(r.e)}</b><span class="small"> κ. 1RM</span><br>
      <span class="badge ${r.e > r.first ? 'b-ok' : 'b-muted'}">${r.e > r.first ? '+' : ''}${Math.round(100 * (r.e - r.first) / r.first)}%</span></div></div>`).join('')}</div>` : ''}`;
  if (!exNames.length) return;
  const ctx = $('#ch', el), brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#d71920';
  const drawChart = id => {
    destroyCharts();
    const xs = withW.filter(r => r.exercise_id === id), a = xs[0], b = xs[xs.length - 1], dd = b.est_1rm - a.est_1rm;
    $('#delta', el).innerHTML = `Εκτίμηση μέγιστου (1RM): <b>${fmtNum(a.est_1rm)} → ${fmtNum(b.est_1rm)} κ.</b>
      <span class="badge ${dd > 0 ? 'b-ok' : dd < 0 ? 'b-bad' : 'b-muted'}">${dd > 0 ? '+' : ''}${Math.round(100 * dd / a.est_1rm)}%</span>`;
    st.charts.push(new Chart(ctx, { type: 'line', data: { labels: xs.map(r => fmtDate(r.performed_on)), datasets: [
      { label: 'Εκτ. 1RM', data: xs.map(r => +r.est_1rm), borderColor: brand, backgroundColor: brand + '22', fill: true, tension: .3, pointRadius: 3 },
      { label: 'Κιλά', data: xs.map(r => +r.top_weight), borderColor: '#9ca3af', backgroundColor: '#9ca3af', borderDash: [5, 4], tension: .3, pointRadius: 0 }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
        scales: { x: { ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { ticks: { maxTicksLimit: 6, callback: v => fmtNum(Math.round(v * 10) / 10) + ' κ.' } } } } }));
  };
  $('#exSel', el).onchange = e => drawChart(e.target.value); drawChart(exNames[0][0]);
}
// =====================================================================
// Αθλητής: αρχική (Προπόνηση · Κράτηση) και απλή πρόοδος
// =====================================================================
routes.me = async view => {
  const id = st.cur.member_id, g = st.cur.gym_id;
  const [stat, ss, ms] = await Promise.all([
    q(sb.from('v_athlete_status').select('next_program_id, programs').eq('athlete_id', id)),
    q(sb.rpc('sessions_for', { p_gym: g, p_from: todayISO(), p_to: addDays(todayISO(), 14) })),
    q(sb.from('memberships').select('*').eq('member_id', id).order('start_date', { ascending: false }))]);
  const pr = (stat[0]?.programs || []).find(x => x.id === stat[0]?.next_program_id);
  const now = Date.now(), up = ss.filter(x => ['booked', 'attended'].includes(x.my_status) && !x.cancelled && new Date(x.ends_at).getTime() > now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const { cur, valid, until } = memState(ms);
  const pays = await q(sb.from('payments').select('amount').eq('member_id', id));
  const bal = ms.filter(m => m.status !== 'cancelled').reduce((a, m) => a + +m.price, 0) - pays.reduce((a, x) => a + +x.amount, 0);
  const debt = bal > 0.009 ? ` <span class="badge b-bad">υπόλοιπο ${money(bal)}</span>` : '';
  const first = voc(st.cur.full_name);
  const sub = !cur ? '' : !valid ? `<a class="card row nowrap tap" href="#/card" style="text-decoration:none;color:inherit"><span class="badge ${SUB.expired[0]}">${cur.status === 'frozen' ? 'Σε πάγωμα' : 'Η συνδρομή έληξε'}</span><span class="grow small muted">Επικοινώνησε με τη σχολή</span>${debt}${icon('right', 'sm')}</a>`
    : `<a class="card row nowrap tap" href="#/card" style="text-decoration:none;color:inherit">${icon('wallet', 'sm')}<span class="grow small">${esc(cur.plan_name)} · ${cur.kind === 'visits' ? `${cur.visits_total - cur.visits_used} επισκέψεις` : until ? 'ενεργή έως ' + fmtDate(until) : ''}</span>${debt}${icon('right', 'sm')}</a>`;
  view.innerHTML = `<h1>Γεια σου${first ? ' ' + esc(first) : ''}!</h1>
    <div class="home-big">${has('training') ? `
      <a class="big-tile primary" href="#/today">${icon('play')}<b>Έναρξη προπόνησης</b><span>${pr ? `${pr.activity ? esc(pr.activity) + ' · ' : ''}Πρόγραμμα ${pr.seq || ''} · ${Math.min((pr.done || 0) + 1, pr.total || 0)} από ${pr.total || ''}` : 'Ξεκίνα την προπόνησή σου'}</span></a>` : ''}${has('classes') ? `
      <a class="big-tile${has('training') ? '' : ' primary'}" href="#/book">${icon('cal')}<b>Κλείσε ραντεβού</b><span>${up.length ? `Επόμενο: ${DAYS[new Date(athDay(up[0].starts_at) + 'T12:00:00').getDay()]} ${hhmm(up[0].starts_at)}` : 'Δες τις ελεύθερες ώρες'}</span></a>` : ''}
    </div>
    ${up.length ? `<h2>Τα ραντεβού μου</h2><div class="card" style="padding:4px 14px">${up.slice(0, 3).map((x, i) => `
      <a class="row nowrap" href="#/book" style="padding:10px 0;text-decoration:none;color:inherit;${i ? 'border-top:1px solid var(--line)' : ''}"><span class="ses-dot" style="background:${esc(x.color)}"></span>
        <div class="grow"><b>${esc(x.name)}</b><div class="small muted">${fmtDateDay(athDay(x.starts_at))} · ${hhmm(x.starts_at)}</div></div></a>`).join('')}</div>` : ''}
    ${sub}`;
};

routes.profile = async view => {
  const id = st.cur.member_id;
  const [me, bw] = await Promise.all([
    q(sb.from('gym_members').select('full_name, email, phone, birth_year, birth_date, height_cm, goal, athlete_notes').eq('id', id).single()),
    q(sb.from('body_weights').select('id, measured_on, weight_kg').eq('member_id', id).order('measured_on', { ascending: false }).limit(60))]);
  const last = bw[0], bmi = last && me.height_cm ? last.weight_kg / ((me.height_cm / 100) ** 2) : null;
  const age = me.birth_date ? Math.floor((new Date(todayISO()) - new Date(me.birth_date)) / (365.2425 * 864e5))
    : me.birth_year ? new Date().getFullYear() - me.birth_year : null;
  const line = (l, v) => `<div class="row between nowrap" style="padding:9px 0;border-top:1px solid var(--line)"><span class="muted small">${l}</span><span>${v ?? '<span class="muted">–</span>'}</span></div>`;
  view.innerHTML = `
    <div class="card list-item"><button class="avatar-btn" id="myPhoto" aria-label="Φωτογραφία">${avatar(me.full_name, 'lg', id)}<span class="cam">${icon('camera', 'sm')}</span></button><div class="grow" style="min-width:0"><h1 style="margin:0">${esc(me.full_name)}</h1>
      <div class="small muted ellipsis">${esc(st.cur.gym_name)}${me.email ? ' · ' + esc(me.email) : ''}</div></div></div>

    <div class="card"><div class="row between nowrap"><b>Βάρος</b><button class="btn small" id="addBw">${icon('plus', 'sm')}Καταγραφή</button></div>
      ${last ? `<div class="row nowrap" style="gap:16px;margin:8px 0"><div class="nowrap"><span style="font-size:30px;font-weight:800">${fmtNum(last.weight_kg)}</span> κ.</div>
        <div class="small muted">${fmtDate(last.measured_on)}${bw[1] ? ` · ${last.weight_kg - bw[1].weight_kg > 0 ? '+' : ''}${fmtNum(Math.round((last.weight_kg - bw[1].weight_kg) * 10) / 10)} κ. από την προηγούμενη` : ''}${bmi ? `<br>ΔΜΣ ${fmtNum(Math.round(bmi * 10) / 10)}` : ''}</div></div>
        ${bw.length > 1 ? '<div class="chart-box" style="height:150px"><canvas id="chBw"></canvas></div>' : ''}
        <details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">Ιστορικό (${bw.length})</summary>${bw.map(x => `<div class="row between nowrap small" style="padding:7px 0;border-top:1px solid var(--line)">
          <span>${fmtDate(x.measured_on)}</span><span><b>${fmtNum(x.weight_kg)}</b> κ. <button class="linkbtn" data-delbw="${x.id}" aria-label="Διαγραφή">${icon('x', 'sm')}</button></span></div>`).join('')}</details>`
        : '<p class="small muted" style="margin:8px 0 0">Γράψε το βάρος σου για να βλέπεις πώς αλλάζει.</p>'}</div>

    <div class="card"><div class="row between nowrap"><b>Τα στοιχεία μου</b><button class="btn secondary small" id="editMe">Αλλαγή</button></div>
      <div style="margin-top:6px">${line('Τηλέφωνο', me.phone ? esc(me.phone) : null)}${line('Ηλικία', age ? age + ' ετών' : null)}
        ${line('Ύψος', me.height_cm ? me.height_cm + ' εκ.' : null)}${line('Στόχος', me.goal ? esc(me.goal) : null)}</div>
      <div style="padding-top:9px;border-top:1px solid var(--line)"><span class="muted small">Σχόλια για τον προπονητή</span>
        <div style="margin-top:4px;white-space:pre-wrap">${me.athlete_notes ? esc(me.athlete_notes) : '<span class="muted small">π.χ. τραυματισμοί, ώρες που μπορώ</span>'}</div></div></div>
    <p class="center small" style="margin:18px 0 6px"><button class="link-btn muted" id="accBtn">${icon('cog', 'sm')} Λογαριασμός</button></p>`;

  if (bw.length > 1) {
    const xs = bw.slice().reverse(), brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#d71920';
    st.charts.push(new Chart($('#chBw'), { type: 'line', data: { labels: xs.map(x => fmtDate(x.measured_on).slice(0, 5)),
      datasets: [{ data: xs.map(x => +x.weight_kg), borderColor: brand, backgroundColor: brand + '22', fill: true, tension: .3, pointRadius: 3 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { x: { ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { ticks: { maxTicksLimit: 6, callback: v => fmtNum(Math.round(v * 10) / 10) + ' κ.' } } } } }));
  }
  $('#myPhoto').onclick = () => photoSheet(id, () => { shell(); route(); });
  $('#accBtn').onclick = accountSheet;
  $('#addBw').onclick = () => sheet('Καταγραφή βάρους', `<form id="bwF">
      <div class="field"><label>Κιλά</label><input name="w" inputmode="decimal" required value="${last ? fmtNum(last.weight_kg) : ''}" style="font-size:24px;font-weight:700"></div>
      <div class="field"><label>Ημερομηνία</label>${dateField('bwD', todayISO())}</div>
      <button class="btn block" style="margin-top:14px">Αποθήκευση</button></form>`, (el, close) => {
    bindDate('bwD'); const f = $('#bwF', el); f.w.focus(); f.w.select();
    f.onsubmit = async e => { e.preventDefault(); const w = num(f.w.value);
      if (!w || w < 20 || w > 400) { toast('Γράψτε τα κιλά, π.χ. 78,5', true); return; }
      const d = $('#bwD', el).value || todayISO();
      try { await q(sb.from('body_weights').insert({ member_id: id, gym_id: st.cur.gym_id, measured_on: d > todayISO() ? todayISO() : d, weight_kg: w }));
        close(); toast('Καταχωρήθηκε'); route(); } catch {} }; });
  $$('[data-delbw]').forEach(b => b.onclick = () => confirmSheet('Διαγραφή μέτρησης', 'Να διαγραφεί αυτή η μέτρηση;', 'Διαγραφή', async () => {
    await q(sb.from('body_weights').delete().eq('id', b.dataset.delbw)); route(); }, true));
  $('#editMe').onclick = () => sheet('Τα στοιχεία μου', `<form id="meF">
      <div class="field"><label>Ονοματεπώνυμο</label><input name="n" value="${esc(me.full_name)}" required></div>
      <div class="field"><label>Τηλέφωνο</label><input name="p" type="tel" value="${esc(me.phone || '')}"></div>
      <div class="row"><div class="field grow"><label>Ημερομηνία γέννησης</label>${dateField('meBd', me.birth_date || '')}</div>
        <div class="field grow"><label>Ύψος (εκ.)</label><input name="h" inputmode="numeric" value="${me.height_cm || ''}" placeholder="πατήστε"></div></div>
      <div class="field"><label>Στόχος</label><input name="g" value="${esc(me.goal || '')}" placeholder="π.χ. δύναμη, απώλεια βάρους"></div>
      <div class="field"><label>Σχόλια για τον προπονητή</label><textarea name="c" rows="3" placeholder="π.χ. τραυματισμοί, ώρες που μπορώ">${esc(me.athlete_notes || '')}</textarea></div>
      <button class="btn block" style="margin-top:14px">Αποθήκευση</button></form>`, (el, close) => {
    const f = $('#meF', el), yr = new Date().getFullYear();
    bindDate('meBd');
    wheelInput(f.h, 120, 220, 1, 170);
    f.onsubmit = async e => { e.preventDefault();
      const bd = $('#meBd', el).value || null, y = bd ? +bd.slice(0, 4) : (me.birth_year || null), h = num(f.h.value);
      if (bd && (y < yr - 100 || y > yr - 5)) { toast('Ελέγξτε την ημερομηνία γέννησης', true); return; }
      if (h != null && (h < 80 || h > 250)) { toast('Ελέγξτε το ύψος', true); return; }
      try { await q(sb.rpc('update_my_profile', { p_member: id, p_full_name: f.n.value, p_phone: f.p.value, p_birth_year: y,
          p_height_cm: h, p_goal: f.g.value, p_athlete_notes: f.c.value, p_birth_date: bd }));
        close(); toast('Αποθηκεύτηκε'); await loadMe(); shell(); route(); } catch {} }; });
};

routes.history = view => { location.replace('#/progress'); };

// Λογαριασμός (από το Προφίλ): κωδικός, σχολές, και πολύ διακριτικά η αποχώρηση από σχολή
function accountSheet() {
  const others = st.memberships.filter(m => m.member_id !== st.cur.member_id && m.gym_status === 'active');
  sheet('Λογαριασμός', `<div class="card" style="margin:0 0 10px"><div class="small muted">Σύνδεση με</div><b>${esc(st.user.email)}</b>
      <div class="tiny muted" style="margin-top:4px">Μπορείς να μπαίνεις και με το κινητό που έχεις στο προφίλ σου.</div></div>
    <button class="btn secondary block" id="acPw">${icon('lock', 'sm')}Αλλαγή κωδικού</button>
    ${others.length ? `<h3 style="margin:16px 0 6px">Οι σχολές μου</h3>
      <div class="card" style="padding:2px 12px;margin:0"><div class="row nowrap" style="padding:9px 0"><b class="grow">${esc(st.cur.gym_name)}</b><span class="badge b-ok">τώρα</span></div>
      ${others.map(m => `<button class="row nowrap hist-row" data-sw="${m.member_id}" style="border-top:1px solid var(--line)"><b class="grow" style="text-align:left">${esc(m.gym_name)}</b>${icon('right', 'sm')}</button>`).join('')}</div>` : ''}
    <button class="btn ghost block" id="acOut" style="margin-top:14px">${icon('logout', 'sm')}Αποσύνδεση</button>
    <p class="center" style="margin:22px 0 0"><button class="link-btn tiny muted" id="acLeave" style="font-weight:400">Αποχώρηση από ${esc(st.cur.gym_name)}</button></p>`, (el, close) => {
    $('#acPw', el).onclick = () => { close(); sheet('Αλλαγή κωδικού', `<form id="pwF"><div class="field"><label>Νέος κωδικός</label><input type="password" name="p1" minlength="6" required autocomplete="new-password"></div>
        <div class="field"><label>Επανάληψη</label><input type="password" name="p2" minlength="6" required autocomplete="new-password"></div>
        <button class="btn block">Αποθήκευση</button></form>`, (el2, close2) => {
      $('#pwF', el2).onsubmit = async e => { e.preventDefault(); const f = e.target;
        if (f.p1.value !== f.p2.value) return toast('Οι κωδικοί δεν ταιριάζουν', true);
        try { await q(sb.auth.updateUser({ password: f.p1.value, data: { pw_set: true } })); close2(); toast('Ο κωδικός άλλαξε'); } catch {} }; }); };
    $$('[data-sw]', el).forEach(b => b.onclick = () => { store.set('gym_member', b.dataset.sw); st.cur = st.memberships.find(x => x.member_id === b.dataset.sw);
      close(); loadPhotos().then(() => { shell(); location.hash = '#/'; route(); }); });
    $('#acOut', el).onclick = () => { close(); sb.auth.signOut(); };
    $('#acLeave', el).onclick = () => { close(); sheet('Αποχώρηση', `<p>Θα φύγεις από <b>${esc(st.cur.gym_name)}</b>: δεν θα βλέπεις τα προγράμματα, τα ραντεβού και τα μηνύματα της σχολής.</p>
        <p class="small muted">Αν θέλεις απλώς να σταματήσεις για λίγο, μίλα με τον προπονητή σου για πάγωμα της συνδρομής. Το ιστορικό σου μένει στη σχολή.</p>
        <div class="field"><label>Θες να μας πεις γιατί; (προαιρετικά)</label><textarea id="lvR" rows="2"></textarea></div>
        ${has('messages') ? `<button class="btn block" id="lvMsg">${icon('chat', 'sm')}Μίλα πρώτα με τη σχολή</button>` : ''}
        <button class="btn ghost block danger-t" id="lvGo" style="margin-top:8px">Αποχώρηση</button>`, (el3, close3) => {
      const m = $('#lvMsg', el3); if (m) m.onclick = () => { close3(); location.hash = '#/messages'; };
      $('#lvGo', el3).onclick = async () => {
        try { const r = await q(sb.rpc('leave_gym', { p_gym: st.cur.gym_id, p_reason: $('#lvR', el3).value }));
          if (r?.message_id) pushNotify({ message_id: r.message_id });
          close3(); store.del('gym_member'); toast('Αποχώρησες από τη σχολή'); await start(); } catch {} };
    }); };
  });
}

// Ιστορικό αθλητή: γραφήματα (εβδομάδα/μήνας, ανά δραστηριότητα, κιλά ανά άσκηση) + λίστα προπονήσεων
routes.progress = async view => {
  if (isStaff(st.cur)) return routes.progressFull(view);
  await athleteHistory(view, st.cur.member_id, true);
};
async function athleteHistory(view, id, withTitle) {
  const since = addDays(todayISO(), -370);
  const [att, ss, rows] = await Promise.all([
    q(sb.from('attendance').select('checked_in_at, class_type_id, class_types(name, color)').eq('member_id', id).gte('checked_in_at', since + 'T00:00:00')),
    q(sb.from('workout_sessions').select('id, performed_on, feel, tags, pain_areas, notes, program_days(programs(seq, name, is_template, class_type_id, class_types(name, color))), workout_sets(id)')
      .eq('athlete_id', id).gte('performed_on', since).order('performed_on', { ascending: false })),
    q(sb.from('v_exercise_progress').select('exercise_id, exercise_name, performed_on, top_weight, est_1rm').eq('athlete_id', id).not('top_weight', 'is', null).order('performed_on'))]);
  const mine = id === st.cur.member_id && has('story');
  // Μία εγγραφή ανά ημέρα και δραστηριότητα (gym το πρωί + kick box το απόγευμα = 2)
  const E = new Map();
  const put = (day, ct, name, color, sess) => { const k = day + '|' + (ct || ''); const e = E.get(k) || { day, ct, name: name || 'Προπόνηση', color: color || '#9ca3af' };
    if (sess) e.sess = sess; E.set(k, e); };
  att.forEach(a => put(athDay(a.checked_in_at), a.class_type_id, a.class_types?.name, a.class_types?.color));
  ss.filter(s => s.workout_sets.length).forEach(s => { const pg = s.program_days?.programs;
    put(s.performed_on, pg?.class_type_id, pg?.class_types?.name, pg?.class_types?.color, { id: s.id, title: pg ? progTitle(pg) : '', fb: feedbackLine(s), note: s.notes }); });
  const ent = [...E.values()].sort((a, b) => b.day.localeCompare(a.day));
  const wk = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoOf(x); };
  const thisW = wk(todayISO()), thisM = todayISO().slice(0, 7);
  const P = {
    w: { keys: Array.from({ length: 12 }, (_, i) => addDays(thisW, -7 * (11 - i))), of: e => wk(e.day), lbl: k => fmtDate(k).slice(0, 5) },
    m: { keys: Array.from({ length: 12 }, (_, i) => { const d = new Date(thisM + '-15T12:00:00'); d.setMonth(d.getMonth() - (11 - i)); return isoOf(d).slice(0, 7); }),
         of: e => e.day.slice(0, 7), lbl: k => MONTHS[+k.slice(5) - 1].slice(0, 3) } };
  const acts = [...new Map(ent.map(e => [e.ct || '', { name: e.name, color: e.color }])).entries()];
  const exNames = [...new Map(rows.map(r => [r.exercise_id, r.exercise_name])).entries()];
  const exInfo = exNames.length ? await q(sb.from('exercises').select('id, muscle_group').in('id', exNames.map(e => e[0]))) : [];
  const MG = Object.fromEntries(exInfo.map(e => [e.id, e.muscle_group || 'Άλλο']));
  const groups = [...new Set(exNames.map(([i]) => MG[i] || 'Άλλο'))].sort((a, b) => a.localeCompare(b, 'el'));
  const seg = id2 => `<div class="seg mini" id="${id2}" style="width:auto"><button data-p="w" class="active">Εβδομάδα</button><button data-p="m">Μήνας</button></div>`;
  view.innerHTML = `${withTitle ? '<h1>Ιστορικό</h1>' : ''}
    <div class="kpis"><div class="kpi accent"><b>${ent.filter(e => e.day.slice(0, 7) === thisM).length}</b><span>προπονήσεις αυτόν τον μήνα</span></div>
      <div class="kpi"><b>${ent.filter(e => wk(e.day) === thisW).length}</b><span>αυτή την εβδομάδα</span></div></div>
    <div class="card"><div class="row between nowrap"><b>Προπονήσεις</b>${seg('pT')}</div><div class="chart-box" style="height:170px;margin-top:10px"><canvas id="chT"></canvas></div></div>
    ${acts.length > 1 ? `<div class="card"><div class="row between nowrap"><b>Ανά δραστηριότητα</b>${seg('pA')}</div><div class="chart-box" style="height:190px;margin-top:10px"><canvas id="chA"></canvas></div></div>` : ''}
    ${exNames.length ? `<div class="card"><b>Κιλά ανά άσκηση</b>
      <div class="chips" id="mgP" style="margin:10px 0 6px">${groups.map((g, k) => `<button class="chip ${k ? '' : 'active'}" data-mg="${esc(g)}">${esc(g)}</button>`).join('')}</div>
      <div class="ex-pills" id="exP"></div>
      <div class="chart-box" style="height:190px"><canvas id="chK"></canvas></div></div>` : ''}
    <h2>Προπονήσεις</h2>
    ${ent.length ? [...groupBy(ent, e => e.day.slice(0, 7))].map(([ym, xs], gi) => {
      const [y, mo] = ym.split('-'), byAct = [...groupBy(xs, e => e.name)];
      return `<details class="card hist-month" style="padding:4px 14px" ${gi ? '' : 'open'}><summary>
        <b class="grow">${MONTHS[+mo - 1]} ${y}</b>
        <span class="hm-acts">${byAct.map(([n, es]) => `<span class="tiny nowrap"><span class="ses-dot" style="background:${esc(es[0].color)};display:inline-block;width:8px;height:8px"></span> ${esc(n)} ${es.length}</span>`).join('')}</span>
        <span class="badge b-muted">${xs.length}</span></summary>
        ${xs.map(e => `<${e.sess ? `button data-sess="${e.sess.id}"` : 'div'} class="row nowrap hist-row" style="border-top:1px solid var(--line)">
        <span class="ses-dot" style="background:${esc(e.color)}"></span><div class="grow" style="min-width:0;text-align:left"><b>${fmtDateDay(e.day)}</b>
        <div class="small muted">${esc(e.name)}${e.sess?.title ? ' · ' + esc(e.sess.title) : ''}</div>
        ${e.sess?.fb || e.sess?.note ? `<div class="tiny">${esc(e.sess.fb || '')}${e.sess.note ? ` <span class="muted">«${esc(e.sess.note)}»</span>` : ''}</div>` : ''}</div>${e.sess ? icon('right', 'sm') : ''}</${e.sess ? 'button' : 'div'}>`).join('')}</details>`; }).join('')
      : '<div class="card empty">Καμία προπόνηση ακόμα</div>'}`;

  const brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#d71920';
  const opts = (stacked, legend) => ({ maintainAspectRatio: false, plugins: { legend: { display: legend, position: 'bottom', labels: { boxWidth: 10 } } },
    scales: { x: { stacked, ticks: { maxTicksLimit: 6, maxRotation: 0 } }, y: { stacked, beginAtZero: true, ticks: { precision: 0 } } } });
  const charts = {};
  const mk = (key, cv, cfg) => { if (charts[key]) charts[key].destroy(); charts[key] = new Chart(cv, cfg); st.charts.push(charts[key]); };
  const drawT = per => { const p = P[per], n = Object.fromEntries(p.keys.map(k => [k, 0])); ent.forEach(e => { const k = p.of(e); if (k in n) n[k]++; });
    mk('T', $('#chT'), { type: 'bar', data: { labels: p.keys.map(p.lbl), datasets: [{ data: p.keys.map(k => n[k]), backgroundColor: brand, borderRadius: 6 }] }, options: opts(false, false) }); };
  const drawA = per => { const p = P[per];
    mk('A', $('#chA'), { type: 'bar', data: { labels: p.keys.map(p.lbl), datasets: acts.map(([ct, a]) => ({ label: a.name, backgroundColor: a.color, borderRadius: 4,
      data: p.keys.map(k => ent.filter(e => (e.ct || '') === ct && p.of(e) === k).length) })) }, options: opts(true, true) }); };
  const bindSeg = (sid, fn) => { const sg = $('#' + sid); if (!sg) return; $$('button', sg).forEach(b => b.onclick = () => {
    $$('button', sg).forEach(x => x.classList.toggle('active', x === b)); fn(b.dataset.p); }); fn('w'); };
  bindSeg('pT', drawT); if (acts.length > 1) bindSeg('pA', drawA);
  if (exNames.length) {
    const drawK = ex => { const xs = rows.filter(r => r.exercise_id === ex);
      mk('K', $('#chK'), { type: 'line', data: { labels: xs.map(r => fmtDate(r.performed_on).slice(0, 5)),
        datasets: [{ data: xs.map(r => +r.top_weight), borderColor: brand, backgroundColor: brand + '22', fill: true, tension: .3, pointRadius: 3 }] },
        options: { maintainAspectRatio: false, plugins: { legend: { display: false } },
          scales: { x: { ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { ticks: { maxTicksLimit: 6, callback: v => fmtNum(Math.round(v * 10) / 10) + ' κ.' } } } } }); };
    // Πρώτα κατηγορία (πόδια, χέρια…), μετά οι ασκήσεις της που έχουν γίνει
    const showGroup = g => {
      const xs = exNames.filter(([i]) => (MG[i] || 'Άλλο') === g);
      $('#exP').innerHTML = xs.map(([i, n], k) => `<button class="${k ? '' : 'active'}" data-ex="${i}">${esc(n)}</button>`).join('');
      $$('#exP button').forEach(b => b.onclick = () => { $$('#exP button').forEach(x => x.classList.toggle('active', x === b)); drawK(b.dataset.ex); });
      if (xs.length) drawK(xs[0][0]);
    };
    $$('#mgP [data-mg]').forEach(b => b.onclick = () => { $$('#mgP [data-mg]').forEach(x => x.classList.toggle('active', x === b)); showGroup(b.dataset.mg); });
    showGroup(groups[0]);
  }
  // Πάτημα σε προπόνηση: ασκήσεις και σετ
  $$('[data-sess]', view).forEach(b => b.onclick = async () => {
    const w = await q(sb.from('workout_sets').select('set_no, reps, weight, seconds, exercise_id, exercises(name)').eq('session_id', b.dataset.sess).order('set_no'));
    const e = ent.find(x => x.sess?.id === b.dataset.sess);
    const by = groupBy(w, x => x.exercises?.name || '');
    const vol = w.reduce((a, x) => a + (x.weight || 0) * (x.reps || 0), 0);
    sheet(fmtDateDay(e.day), `<p class="small muted" style="margin-top:0">${esc(e.name)}${e.sess.title ? ' · ' + esc(e.sess.title) : ''} · ${w.length} σετ${vol ? ' · ' + Math.round(vol).toLocaleString('el-GR') + ' κ. συνολικά' : ''}</p>
      <div class="card" style="padding:4px 14px;margin:0">${[...by].map(([n, ys], i) => `<div style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><b>${esc(n)}</b>
        <div class="set-line">${ys.map(x => `<span>${x.seconds ? dur(x.seconds) : (x.weight ? fmtNum(x.weight) + ' κ. × ' : '') + (x.reps ?? '')}</span>`).join('')}</div></div>`).join('')}</div>
      ${mine ? `<button class="btn block story-btn" id="hStory" style="margin-top:12px">📸 Μοιράσου το σε story</button>` : ''}
      <button class="btn block secondary" data-close style="margin-top:12px">Κλείσιμο</button>`, el => {
      const hb = $('#hStory', el); if (!hb) return;
      // Ρεκόρ εκείνης της ημέρας: εκτ. 1RM μεγαλύτερο από κάθε προηγούμενη φορά
      const prs = [...new Set(w.map(x => x.exercise_id))].filter(ex => { const xs = rows.filter(r => r.exercise_id === ex);
        const today = xs.find(r => r.performed_on === e.day), before = xs.filter(r => r.performed_on < e.day);
        return today && before.length && +today.est_1rm > Math.max(...before.map(r => +r.est_1rm)) + 0.05; }).length;
      const nth = ent.filter(x => x.day.slice(0, 7) === e.day.slice(0, 7) && x.day <= e.day).length;
      hb.onclick = () => storySheet({ date: e.day, mins: null, nth, sets: w.length, vol, prs, ex: by.size,
        title: e.sess.title || e.name, seed: Math.floor(Math.random() * 100) });
    });
  });
}

routes.progressFull = async view => {
  view.innerHTML = '<h1>Η πρόοδός μου</h1><div class="seg" id="seg"><button data-t="p" class="active">Πρόοδος</button><button data-t="s">Επόμενη προπόνηση</button></div><div id="c"></div>';
  const draw = async t => { destroyCharts(); const c = $('#c');
    if (t === 'p') await renderProgress(c, st.cur.member_id);
    else c.innerHTML = suggList(await q(sb.rpc('suggest_progression', { p_athlete: st.cur.member_id }))); };
  $$('#seg button').forEach(b => b.onclick = () => { $$('#seg button').forEach(x => x.classList.toggle('active', x === b)); draw(b.dataset.t); });
  draw('p');
};

// =====================================================================
// Check-in: QR με κάμερα, κάρτα NFC (κινητό/tablet Android), USB RFID, χειροκίνητα
// =====================================================================
const METHOD_LBL = { rfid: 'κάρτα', nfc: 'κάρτα', qr: 'QR', manual: 'χωρίς τμήμα', workout: 'προπόνηση', class: 'τμήμα', auto: 'κράτηση', late_cancel: 'εκπρόθεσμη ακύρωση' };
const hhmm = t => new Date(t).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });
const dayRange = d => { const from = new Date(d + 'T00:00:00'); return [from.toISOString(), new Date(from.getTime() + 864e5).toISOString()]; };

// Παρουσίες: «Τμήμα» (όσοι έκλεισαν θέση) ή «Όλοι» (όλοι οι αθλητές, για όσους έρχονται χωρίς κράτηση)
routes.checkin = async (view, arg) => {
  const g = st.cur.gym_id, MODES = [['class', 'Τμήμα', 'cal'], ['all', 'Όλοι', 'users']];
  const [members, subs, ctypes] = await Promise.all([
    q(sb.from('gym_members').select('id, full_name, is_athlete').eq('gym_id', g).eq('status', 'active').order('full_name')),
    q(sb.rpc('sub_status', { p_gym: g })),
    q(sb.from('class_types').select('id, name, dropin_price, has_program, color').eq('gym_id', g).eq('active', true).order('name'))]);
  const CT = Object.fromEntries(ctypes.map(t => [t.id, t.name]));
  let act = ctypes.some(t => t.id === store.get('att_act')) ? store.get('att_act') : (ctypes.find(t => t.has_program) || ctypes[0])?.id || null;
  const priced = ctypes.filter(t => t.dropin_price != null);
  const names = Object.fromEntries(members.map(m => [m.id, m.full_name])), SS = Object.fromEntries(subs.map(x => [x.member_id, x]));
  const subBadge = id => { const x = SS[id]; return x && x.status !== 'active' ? `<span class="badge ${SUB[x.status][0]}">${SUB[x.status][1]}</span>` : ''; };
  let mode = MODES.some(m => m[0] === arg) ? arg : (MODES.some(m => m[0] === store.get('att_mode')) ? store.get('att_mode') : 'class');
  let resetT = null, today = [], selSession = null, day = todayISO(), search = '';

  view.innerHTML = `
    <p class="small"><a href="#/home" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}Αρχική</a></p>
    <h1>Παρουσίες ${help('attendance')}</h1>
    <div class="seg ci-modes" id="modes">${MODES.map(([k, l, i]) => `<button data-mode="${k}">${icon(i, 'sm')}<span>${l}</span></button>`).join('')}</div>
    <div class="card ci-result" id="result"></div>
    <div id="panel"></div>
    <div id="recent"></div>`;

  const idle = () => { const el = $('#result'); if (!el) return; el.className = 'card ci-result idle';
    el.innerHTML = `<span>${mode === 'class' ? 'Διαλέξτε τμήμα · ✓ σε όποιον ήρθε' : 'Πατήστε όνομα = παρών · ξανά = αναίρεση'}</span>`; };
  async function loadToday() {
    const [f, t] = dayRange(todayISO());
    today = await q(sb.from('attendance').select('id, member_id, checked_in_at, method, class_type_id').eq('gym_id', g).gte('checked_in_at', f).lt('checked_in_at', t));
  }
  const drawRecent = () => {
    const el = $('#recent'); if (!el) return;
    if (mode === 'all') { el.innerHTML = ''; return; }
    const xs = today.slice().sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at));
    el.innerHTML = `<h2>Ήρθαν σήμερα: ${new Set(xs.map(x => x.member_id)).size}</h2><div class="card" style="padding:4px 14px">${xs.slice(0, 40).map((x, i) =>
      `<div class="row nowrap" style="padding:8px 0;${i ? 'border-top:1px solid var(--line)' : ''}">${avatar(names[x.member_id] || '?', '', x.member_id)}
        <b class="grow ellipsis">${esc(names[x.member_id] || '')}</b><span class="small muted nowrap">${hhmm(x.checked_in_at)} · ${esc(CT[x.class_type_id] || METHOD_LBL[x.method] || '')}</span></div>`).join('')
      || '<div class="empty">Κανείς ακόμα σήμερα</div>'}</div>`;
  };

  // Σημείωση παρουσίας (σήμερα) με ένδειξη συνδρομής
  async function markPresent(id, method, ct) {
    try {
      const r = await q(sb.rpc('checkin', { p_gym: g, p_code: id, p_method: method, p_class_type: ct || null }));
      const [cls, lbl] = SUB[r.status] || SUB.none, bad = (['expired', 'none'].includes(r.status) || r.covers === false) && r.is_athlete;
      const over = r.weekly_limit && r.week_used > r.weekly_limit;
      beep(!bad); if (navigator.vibrate) navigator.vibrate(bad ? [200, 100, 200] : 40);
      if (!r.already) today.push({ member_id: r.member_id, checked_in_at: new Date().toISOString(), method, class_type_id: ct || null });
      const el = $('#result'); el.className = 'card ci-result ' + (bad ? 'bad' : 'ok');
      el.innerHTML = `${avatar(r.name, 'lg', r.member_id)}<div class="grow"><b class="nm">${esc(r.name)}</b>
        <div>${r.already ? 'Είχε ήδη σημειωθεί σήμερα' : r.covers === false ? `Παρών · η συνδρομή του δεν καλύπτει ${esc(r.activity || 'αυτή τη δραστηριότητα')}` : bad ? 'Παρών · να περάσει από τη γραμματεία για τη συνδρομή' : 'Παρών ✓'}${r.activity ? ` <span class="muted small">· ${esc(r.activity)}</span>` : ''}</div>
        ${over ? `<div class="small" style="margin-top:4px"><span class="badge b-warn">${r.week_used}/${r.weekly_limit} αυτή την εβδομάδα · πάνω από το όριο</span></div>` : ''}
        ${r.is_athlete ? `<div class="small" style="margin-top:4px"><span class="badge ${cls}">${lbl}</span> <span class="muted">${esc(subLine(r))}</span></div>` : ''}</div>`;
      clearTimeout(resetT); resetT = setTimeout(idle, 6000);
      drawRecent();
      return r;
    } catch { beep(false); return null; }
  }

  // ---------- Τμήμα ----------
  async function drawClass() {
    const ss = await q(sb.rpc('sessions_for', { p_gym: g, p_from: todayISO(), p_to: todayISO() }));
    const live = ss.filter(x => !x.cancelled && (x.booked || x.kind === 'group'));
    if (!selSession || !live.some(x => x.session_id === selSession)) {
      const now = Date.now(), cand = live.find(x => new Date(x.ends_at).getTime() > now - 30 * 6e4) || live[live.length - 1];
      selSession = cand?.session_id || null;
    }
    const P = $('#panel'); if (!P || mode !== 'class') return;
    if (!live.length) { P.innerHTML = `<div class="card empty">${icon('cal')}<p>Κανένα τμήμα σήμερα.</p>
      <p class="small">Για όσους ήρθαν χωρίς τμήμα, πατήστε «Όλοι».</p><a class="btn secondary small" href="#/classes">Πρόγραμμα τμημάτων</a></div>`; return; }
    const cur = live.find(x => x.session_id === selSession);
    const bk = await q(sb.from('bookings').select('id, member_id, status, created_at').eq('session_id', selSession).order('created_at'));
    const present = new Set(today.map(x => x.member_id));
    const rows = bk.filter(b => b.status !== 'cancelled');
    P.innerHTML = `<div class="chips">${live.map(x => `<button class="chip ${x.session_id === selSession ? 'active' : ''}" data-ses="${x.session_id}">
        <b>${hhmm(x.starts_at)}</b> ${esc(x.name)} <span class="badge b-muted">${x.booked}/${x.capacity}</span></button>`).join('')}</div>
      <div class="card" style="padding:4px 14px">
        <div class="row between nowrap" style="padding:10px 0"><div><b>${esc(cur.name)}</b> <span class="muted small">${hhmm(cur.starts_at)}–${hhmm(cur.ends_at)}${cur.coach_name ? ' · ' + esc(cur.coach_name) : ''}</span></div>
          <button class="btn ghost small" id="addB">${icon('plus', 'sm')}Ήρθε χωρίς κράτηση</button></div>
        ${rows.map(b => { const ok = b.status === 'attended' || (b.status === 'booked' && present.has(b.member_id)), wl = b.status === 'waitlist';
          return `<div class="row nowrap ci-row" style="border-top:1px solid var(--line);${wl ? 'opacity:.6' : ''}">${avatar(names[b.member_id] || '?', '', b.member_id)}
            <div class="grow"><b>${esc(names[b.member_id] || '')}</b><div class="small">${wl ? '<span class="badge b-muted">αναμονή</span> ' : ''}${b.status === 'no_show' ? '<span class="badge b-bad">δεν ήρθε</span> ' : ''}${subBadge(b.member_id)}</div></div>
            ${wl ? '' : `<button class="tick ${ok ? 'on' : ''}" data-bk="${b.id}" data-mem="${b.member_id}" aria-label="Ήρθε">${icon('check')}</button>`}</div>`; }).join('')
          || '<div class="empty">Καμία κράτηση σε αυτό το τμήμα.</div>'}</div>`;
    $$('[data-ses]', P).forEach(b => b.onclick = () => { selSession = b.dataset.ses; drawClass(); });
    $$('[data-bk]', P).forEach(b => b.onclick = async () => {
      if (b.classList.contains('on')) { await q(sb.rpc('mark_booking', { p_booking: b.dataset.bk, p_status: 'booked' })); b.classList.remove('on'); return; }
      const r = await markPresent(b.dataset.mem, 'class', cur.class_type_id);
      if (r && r.already) await q(sb.rpc('mark_booking', { p_booking: b.dataset.bk, p_status: 'attended' }));
      if (r) { b.classList.add('on'); maybeDropin(r, cur.class_type_id); }
    });
    $('#addB').onclick = () => pickMember('Ήρθε χωρίς κράτηση', async m => {
      try { await q(sb.rpc('book_session', { p_session: selSession, p_member: m.id }));
        { const x = await markPresent(m.id, 'class', cur.class_type_id); if (x) maybeDropin(x, cur.class_type_id); }
        drawClass(); } catch {} });
  }
  function pickMember(title, onPick) {
    sheet(title, `<div class="search">${icon('search', 'sm')}<input id="pm" placeholder="Όνομα" autocomplete="off"></div><div id="pml"></div>
      <button class="btn ghost block" id="guest" style="margin-top:10px">${icon('plus', 'sm')}Νέος επισκέπτης (χωρίς email)</button>`, (el, close) => {
      $('#guest', el).onclick = () => { close(); guestSheet(onPick); };
      const draw = t => { $('#pml', el).innerHTML = members.filter(m => m.is_athlete && m.full_name.toLowerCase().includes(t)).slice(0, 12).map(m =>
        `<button class="card tap list-item" data-pm="${m.id}" style="width:100%;text-align:left;margin:8px 0 0;padding:8px">${avatar(m.full_name, '', m.id)}<b class="grow">${esc(m.full_name)}</b>${icon('plus', 'sm')}</button>`).join('');
        $$('[data-pm]', el).forEach(b => b.onclick = () => { close(); onPick(members.find(m => m.id === b.dataset.pm)); }); };
      $('#pm', el).oninput = e => draw(e.target.value.toLowerCase().trim()); draw(''); setTimeout(() => $('#pm', el).focus(), 50);
    });
  }

  // ---------- Νέος επισκέπτης (μόνο όνομα/τηλέφωνο) ----------
  function guestSheet(onDone) {
    sheet('Νέος επισκέπτης', `<form id="gf"><div class="field"><label>Ονοματεπώνυμο</label><input name="n" required autocomplete="off"></div>
      <div class="field"><label>Τηλέφωνο</label><input name="ph" type="tel" autocomplete="off"></div>
      <p class="tiny muted">Χωρίς email. Αν αργότερα θέλει λογαριασμό, συμπληρώνετε το email από τα Μέλη.</p>
      <button class="btn block">Προσθήκη</button></form>`, (el, close) => {
      $('#gf', el).onsubmit = async e => { e.preventDefault(); const f = e.target;
        try { const m = await q(sb.from('gym_members').insert({ gym_id: g, full_name: f.n.value.trim(), phone: f.ph.value || null, is_athlete: true,
            notes: 'Επισκέπτης', email: null }).select('id, full_name, is_athlete').single());
          members.push(m); names[m.id] = m.full_name; close(); onDone(m); } catch {} };
    });
  }
  // ---------- Μεμονωμένη προπόνηση: όταν ήρθε χωρίς ενεργή συνδρομή ----------
  function maybeDropin(r, typeId) {
    if (!r.is_athlete || (!['expired', 'none'].includes(r.status) && r.covers !== false) || !priced.length) return;
    let tid = priced.some(t => t.id === typeId) ? typeId : priced[0].id;
    sheet('Μεμονωμένη προπόνηση', `<p style="margin-top:0"><b>${esc(r.name)}</b> δεν έχει ενεργή συνδρομή.</p>
      ${priced.length > 1 ? `<div class="chips" id="dt">${priced.map(t => `<button class="chip ${t.id === tid ? 'active' : ''}" data-t="${t.id}">${esc(t.name)} · ${money(t.dropin_price)}</button>`).join('')}</div>` :
        `<p>${esc(priced[0].name)} · <b>${money(priced[0].dropin_price)}</b></p>`}
      <label class="tiny">Πληρωμή</label>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <button class="btn" data-pay="cash">Μετρητά</button><button class="btn" data-pay="card">Κάρτα</button>
        <button class="btn secondary" data-pay="iris">IRIS</button><button class="btn secondary" data-pay="later">Θα πληρώσει</button></div>
      <button class="btn ghost block" data-close>Όχι μεμονωμένη (π.χ. θα κάνει συνδρομή)</button>`, (el, close) => {
      $$('#dt .chip', el).forEach(c => c.onclick = () => { tid = c.dataset.t; $$('#dt .chip', el).forEach(x => x.classList.toggle('active', x === c)); });
      $$('[data-pay]', el).forEach(b => b.onclick = async () => {
        const paid = b.dataset.pay !== 'later';
        try { const x = await q(sb.rpc('dropin', { p_member: r.member_id, p_class_type: tid, p_paid: paid, p_method: paid ? b.dataset.pay : 'cash' }));
          close(); beep(true);
          const el2 = $('#result'); el2.className = 'card ci-result ok';
          el2.innerHTML = `${avatar(r.name, 'lg', r.member_id)}<div class="grow"><b class="nm">${esc(r.name)}</b><div>${esc(x.plan)} · ${money(x.price)}</div>
            <div class="small" style="margin-top:4px">${paid ? `<span class="badge b-ok">Πληρώθηκε · ${METHOD[b.dataset.pay]}</span>` : '<span class="badge b-warn">Θα πληρώσει</span>'}</div></div>`;
          SS[r.member_id] = { status: 'active' };
          clearTimeout(resetT); resetT = setTimeout(idle, 6000);
          if (mode === 'all') drawAll(); else drawClass();
        } catch {} });
    });
  }

  // ---------- Όλοι (παρουσίες ημέρας) ----------
  async function drawAll() {
    const P = $('#panel'); if (!P || mode !== 'all') return;
    const [f, t] = dayRange(day);
    const rows0 = day === todayISO() ? today : await q(sb.from('attendance').select('id, member_id, method, checked_in_at, class_type_id').eq('gym_id', g).gte('checked_in_at', f).lt('checked_in_at', t));
    const rows = rows0.filter(r => (r.class_type_id || null) === act);
    const present = new Map(rows.map(r => [r.member_id, r])), ath = members.filter(m => m.is_athlete);
    if (!$('#nlist')) {
      P.innerHTML = `<div class="card row between nowrap" style="padding:8px">
          <button class="icon-btn" id="prev" aria-label="Προηγούμενη ημέρα">${icon('left')}</button>
          <div class="center grow"><div id="dayName" class="small muted"></div>${dateField('day', day)}</div>
          <button class="icon-btn" id="next" aria-label="Επόμενη ημέρα">${icon('right')}</button></div>
        <div class="row between nowrap"><h2 id="cnt" style="margin:8px 0"></h2></div>
        <div class="search">${icon('search', 'sm')}<input id="q" placeholder="Αναζήτηση αθλητή" autocomplete="off" value="${esc(search)}"></div>
        <div class="chips" id="actc"></div>
        <div class="grid cols-4" id="nlist"></div>`;
      bindDate('day', v => { day = v > todayISO() ? todayISO() : v; drawAll(); });
      $('#prev').onclick = () => { day = addDays(day, -1); drawAll(); };
      $('#next').onclick = () => { if (day < todayISO()) { day = addDays(day, 1); drawAll(); } };
      $('#q').oninput = e => { search = e.target.value.toLowerCase(); drawAll(); };
    }
    $('#dayName').textContent = day === todayISO() ? 'Σήμερα' : DAYS[new Date(day + 'T12:00:00').getDay()];
    $('[data-show="day"]').textContent = fmtDate(day); $('#day').value = day; $('#next').disabled = day >= todayISO();
    $('#actc').innerHTML = ctypes.length ? ctypes.map(x => `<button class="chip ${x.id === act ? 'active' : ''}" data-act="${x.id}"><span class="ses-dot" style="background:${esc(x.color)}"></span>${esc(x.name)}</button>`).join('') : '';
    $$('#actc [data-act]').forEach(c => c.onclick = () => { act = c.dataset.act; store.set('att_act', act); drawAll(); });
    $('#cnt').textContent = `Παρόντες${act ? ' · ' + (CT[act] || '') : ''}: ${present.size} από ${ath.length}`;
    $('#nlist').innerHTML = ath.filter(a => a.full_name.toLowerCase().includes(search)).map(a => { const r = present.get(a.id);
      return `<button class="card tap att ${r ? 'on' : ''}" data-m="${a.id}">
        ${r ? `<span class="att-ok">${icon('check', 'sm')}</span>` : ''}
        <div style="display:flex;justify-content:center">${avatar(a.full_name, '', a.id)}</div><b class="small" style="display:block;margin-top:6px">${esc(a.full_name)}</b>
        <div class="tiny muted">${r ? hhmm(r.checked_in_at) + ' · ' + (METHOD_LBL[r.method] || '') : '—'}</div>
        ${subBadge(a.id)}</button>`; }).join('');
    $$('[data-m]', P).forEach(b => b.onclick = async () => {
      const id = b.dataset.m;
      if (present.has(id)) {
        confirmSheet('Αναίρεση παρουσίας', `${names[id]}: να σβηστεί η παρουσία της ${fmtDate(day)};`, 'Αναίρεση', async () => {
          let dq = sb.from('attendance').delete().eq('member_id', id).gte('checked_in_at', f).lt('checked_in_at', t);
          dq = act ? dq.eq('class_type_id', act) : dq.is('class_type_id', null);
          await q(dq);
          if (day === todayISO()) today = today.filter(x => !(x.member_id === id && (x.class_type_id || null) === act));
          drawAll(); }, true);
        return;
      }
      if (day === todayISO()) { const r = await markPresent(id, 'manual', act); if (r) maybeDropin(r, act); }
      else await q(sb.from('attendance').insert({ gym_id: g, member_id: id, checked_in_at: new Date(day + 'T12:00:00').toISOString(), method: 'manual', class_type_id: act }));
      drawAll();
    });
  }

  function setMode(k) {
    mode = k; store.set('att_mode', k);
    $$('#modes button').forEach(b => b.classList.toggle('active', b.dataset.mode === k));
    history.replaceState(null, '', '#/checkin/' + k);
    $('#panel').innerHTML = k === 'class' ? '<p class="muted">Φόρτωση…</p>' : '';
    k === 'class' ? drawClass() : drawAll();
    idle(); drawRecent();
  }
  $$('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  await loadToday();
  setMode(mode);
};

// =====================================================================
// Τμήματα & κρατήσεις (αντί για εξωτερικό ημερολόγιο)
// =====================================================================
const WD = ['Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ', 'Κυρ'];
const isoDow = d => (new Date(d + 'T12:00:00').getDay() + 6) % 7;            // 0 = Δευτέρα
const weekStart = d => addDays(d, -isoDow(d));
const athDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });   // yyyy-mm-dd τοπικά
function dayStrip(days, sel, counts = {}) {
  return `<div class="daystrip">${days.map(d => `<button data-day="${d}" class="${d === sel ? 'active' : ''} ${d === todayISO() ? 'today' : ''}">
    <span>${WD[isoDow(d)]}</span><b>${+d.slice(8)}</b>${counts[d] ? `<i>${counts[d]}</i>` : '<i></i>'}</button>`).join('')}</div>`;
}
const fillBar = x => { const pct = Math.min(100, Math.round(100 * x.booked / x.capacity));
  return `<div class="meter" style="width:70px"><i style="width:${pct}%;background:${pct >= 100 ? 'var(--bad)' : pct >= 75 ? 'var(--warn)' : 'var(--ok)'}"></i></div>`; };

routes.classes = async (view, arg) => {
  if (arg === 'setup') return classSetup(view);
  const g = st.cur.gym_id;
  let wk = weekStart(todayISO()), sel = todayISO(), fAct = '';
  view.innerHTML = `<div class="head-row"><h1>Τμήματα ${help('classes')}</h1><a class="btn" href="#/classes/setup">${icon('clock', 'sm')}Ωράρια</a></div>
    <div class="row between nowrap"><button class="icon-btn" id="pw" aria-label="Προηγούμενη εβδομάδα">${icon('left')}</button>
      <b id="wkl" class="small"></b><button class="icon-btn" id="nw" aria-label="Επόμενη εβδομάδα">${icon('right')}</button></div>
    <div id="strip"></div><div id="acts"></div><div id="dayact"></div><div id="list"></div>`;
  let ss = [];
  const load = async () => { ss = await q(sb.rpc('sessions_for', { p_gym: g, p_from: wk, p_to: addDays(wk, 6) })); draw(); };
  const draw = () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(wk, i)), counts = {};
    ss.forEach(x => { if (x.booked && !x.cancelled) { const d = athDay(x.starts_at); counts[d] = (counts[d] || 0) + x.booked; } });
    $('#wkl').textContent = `${fmtDate(days[0])} – ${fmtDate(days[6])}`;
    $('#strip').innerHTML = dayStrip(days, sel, counts);
    $$('#strip [data-day]').forEach(b => b.onclick = () => { sel = b.dataset.day; draw(); });
    const dayXs = ss.filter(x => athDay(x.starts_at) === sel).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    // Κουμπάκια δραστηριότητας, όπως στον αθλητή
    const acts = [...new Map(dayXs.map(x => [x.class_type_id, { name: x.name, color: x.color }])).entries()];
    if (fAct && !acts.some(([k]) => k === fAct)) fAct = '';
    $('#acts').innerHTML = acts.length > 1 ? `<div class="chips act-chips"><button class="chip ${fAct ? '' : 'active'}" data-act="">Όλα</button>${acts.map(([k, a]) =>
      `<button class="chip ${fAct === k ? 'active' : ''}" data-act="${k}"><span class="ses-dot" style="background:${esc(a.color)}"></span>${esc(a.name)}</button>`).join('')}</div>` : '';
    $$('#acts [data-act]').forEach(b => b.onclick = () => { fAct = b.dataset.act; draw(); });
    const xs = dayXs.filter(x => !fAct || x.class_type_id === fAct);
    // Ακύρωση όλης της ημέρας (π.χ. αργία) ή επαναφορά
    const future = dayXs.filter(x => new Date(x.ends_at).getTime() > Date.now()), live = future.filter(x => !x.cancelled), dead = future.filter(x => x.cancelled);
    $('#dayact').innerHTML = future.length ? `<div class="row between nowrap day-bar"><span class="small muted">${fmtDateDay(sel)}</span>
      ${live.length ? `<button class="btn ghost small danger-t" id="cday">${icon('x', 'sm')}Ακύρωση όλης της ημέρας</button>`
        : `<button class="btn ghost small" id="rday">Επαναφορά ημέρας</button>`}</div>` : '';
    if ($('#cday')) $('#cday').onclick = () => cancelSessionsSheet(live, true, load);
    if ($('#rday')) $('#rday').onclick = async () => { await q(sb.from('class_sessions').update({ cancelled: false }).in('id', dead.map(x => x.session_id))); toast('Η ημέρα επανήλθε'); load(); };
    $('#list').innerHTML = xs.length ? `<div class="card" style="padding:4px 14px">${xs.map((x, i) => `
        <button class="ses-row ${x.cancelled ? 'cancelled' : ''}" data-s="${x.session_id}" style="${i ? 'border-top:1px solid var(--line)' : ''}">
          <span class="ses-time">${hhmm(x.starts_at)}</span><span class="ses-dot" style="background:${esc(x.color)}"></span>
          <span class="grow"><b>${esc(x.name)}</b><span class="small muted"> ${x.coach_name ? esc(x.coach_name) : ''}</span>
            ${x.cancelled ? '<span class="badge b-bad">ακυρώθηκε</span>' : ''}</span>
          <span class="nowrap small">${x.kind === 'personal' ? (x.booked ? '<span class="badge b-info">κλεισμένο</span>' : '<span class="muted">ελεύθερο</span>')
            : `${fillBar(x)} ${x.booked}/${x.capacity}`}</span></button>`).join('')}</div>`
      : `<div class="card empty">${icon('cal')}<p>Κανένα τμήμα αυτή την ημέρα.</p><a class="btn small" href="#/classes/setup">Ωράρια</a></div>`;
    $$('#list [data-s]').forEach(b => b.onclick = () => sessionSheet(ss.find(x => x.session_id === b.dataset.s), load));
  };
  $('#pw').onclick = () => { wk = addDays(wk, -7); sel = wk; load(); };
  $('#nw').onclick = () => { wk = addDays(wk, 7); sel = wk; load(); };
  await load();
};

// Ακύρωση μίας ώρας ή όλης της ημέρας, με προαιρετική ειδοποίηση (push/email μέσω ανακοίνωσης)
async function cancelSessionsSheet(xs, isDay, after) {
  const g = st.cur.gym_id, ids = xs.map(x => x.session_id), cts = [...new Set(xs.map(x => x.class_type_id))];
  const [bk, att] = await Promise.all([
    q(sb.from('bookings').select('member_id').in('session_id', ids).in('status', ['booked', 'attended'])),
    has('messages') ? q(sb.from('attendance').select('member_id').eq('gym_id', g).in('class_type_id', cts).gte('checked_in_at', new Date(Date.now() - 60 * 864e5).toISOString())) : []]);
  const booked = [...new Set(bk.map(b => b.member_id))], all = [...new Set([...booked, ...att.map(a => a.member_id)])];
  const day = fmtDateDay(athDay(xs[0].starts_at)), acts = [...new Set(xs.map(x => x.name))].join(', ');
  const what = isDay ? `${day} (${acts})` : `${xs[0].name} · ${day} ${hhmm(xs[0].starts_at)}`;
  const msgOn = has('messages');
  let to = booked.length ? 'booked' : 'all';
  sheet(isDay ? 'Ακύρωση ημέρας' : 'Ακύρωση ώρας', `<p style="margin-top:0">${esc(what)}: ${isDay ? `ακυρώνονται ${xs.length} ${xs.length === 1 ? 'ώρα' : 'ώρες'}` : 'ακυρώνεται'}.
      ${booked.length ? `${booked.length} ${booked.length === 1 ? 'αθλητής είχε' : 'αθλητές είχαν'} κλείσει θέση και θα τη δουν ακυρωμένη.` : 'Κανείς δεν έχει κλείσει θέση.'}</p>
    ${msgOn ? `<label class="check" style="margin:4px 0 8px"><input type="checkbox" id="cnN" ${booked.length ? 'checked' : ''}>Ειδοποίηση αθλητών</label>
    <div id="cnX">
      <div class="chips wrap" id="cnT" style="margin-bottom:8px">
        <button type="button" class="chip" data-to="booked" ${booked.length ? '' : 'disabled'}>Όσοι έχουν κλείσει (${booked.length})</button>
        <button type="button" class="chip" data-to="all">${isDay ? 'Όλοι αυτών των τμημάτων' : 'Όλοι του ' + esc(xs[0].name)} (${all.length})</button></div>
      <p class="tiny muted" style="margin:-2px 0 8px">«Όλοι»: όσοι έχουν κλείσει θέση και όσοι ήρθαν σε ${esc(acts)} τις τελευταίες 60 ημέρες.</p>
      <div class="field"><label>Μήνυμα (προαιρετικό)</label><textarea id="cnB" rows="2" maxlength="600" placeholder="π.χ. Λόγω αργίας. Τα λέμε την επόμενη φορά!"></textarea></div></div>` : ''}
    <div class="row"><button class="btn danger grow" id="cnGo">Ακύρωση${isDay ? ' ημέρας' : ' ώρας'}</button><button class="btn secondary grow" data-close>Πίσω</button></div>`, (el, close) => {
    const paint = () => { if (!msgOn) return; $$('#cnT [data-to]', el).forEach(c => c.classList.toggle('active', c.dataset.to === to));
      $('#cnX', el).style.display = $('#cnN', el).checked ? '' : 'none'; };
    if (msgOn) { $('#cnN', el).onchange = paint; $$('#cnT [data-to]', el).forEach(c => c.onclick = () => { to = c.dataset.to; paint(); }); }
    paint();
    $('#cnGo', el).onclick = async () => { const btn = $('#cnGo', el); btn.disabled = true;
      try { await q(sb.from('class_sessions').update({ cancelled: true }).in('id', ids)); } catch { btn.disabled = false; return; }
      let sent = 0;
      if (msgOn && $('#cnN', el).checked) { const rcp = to === 'booked' ? booked : all, extra = $('#cnB', el).value.trim();
        if (rcp.length) try {
          const body = `${isDay ? 'Ακυρώνονται τα τμήματα' : 'Ακυρώνεται το τμήμα'} ${what}.${extra ? '\n' + extra : ''}`;
          const r = await q(sb.rpc('send_announcement', { p_gym: g, p_body: body, p_title: isDay ? 'Ακύρωση τμημάτων' : 'Ακύρωση τμήματος', p_target: 'members', p_session: null, p_members: rcp }));
          pushNotify({ message_id: r.message_id }); sent = r.recipients; } catch {} }
      close(); toast((isDay ? 'Η ημέρα ακυρώθηκε' : 'Η ώρα ακυρώθηκε') + (sent ? ` · ειδοποιήθηκαν ${sent}` : '')); after(); };
  });
}

async function sessionSheet(x, after) {
  const g = st.cur.gym_id;
  const [bk, mem, plan] = await Promise.all([q(sb.from('bookings').select('id, member_id, status, created_at').eq('session_id', x.session_id).order('created_at')),
    q(sb.from('gym_members').select('id, full_name, is_athlete').eq('gym_id', g).eq('status', 'active').order('full_name')),
    q(sb.from('class_plans').select('id').eq('session_id', x.session_id).limit(1))]);
  const names = Object.fromEntries(mem.map(m => [m.id, m.full_name])), live = bk.filter(b => ['booked', 'attended', 'no_show'].includes(b.status));
  const ST = { booked: ['b-info', 'κράτηση'], attended: ['b-ok', 'ήρθε'], no_show: ['b-bad', 'δεν ήρθε'] };
  sheet(`${esc(x.name)} · ${hhmm(x.starts_at)}`, `
    <p class="small muted" style="margin-top:0">${fmtDateDay(athDay(x.starts_at))} · ${hhmm(x.starts_at)}–${hhmm(x.ends_at)}${x.coach_name ? ' · ' + esc(x.coach_name) : ''} · ${x.booked}/${x.capacity} θέσεις</p>
    ${live.map(b => `<div class="row nowrap" style="padding:8px 0;border-top:1px solid var(--line)">${avatar(names[b.member_id] || '?', 'sm', b.member_id)}
      <b class="grow">${esc(names[b.member_id] || '')}</b><span class="badge ${ST[b.status][0]}">${ST[b.status][1]}</span>
      <button class="icon-btn" data-cx="${b.id}" title="Αφαίρεση" aria-label="Αφαίρεση" style="color:var(--bad)">${icon('x', 'sm')}</button></div>`).join('')
      || '<div class="empty">Καμία κράτηση</div>'}
    <button class="btn block" id="cpS" style="margin-top:12px">${icon('play', 'sm')}${plan[0] ? 'Πρόγραμμα μαθήματος · Έναρξη' : 'Πρόγραμμα μαθήματος'}</button>
    <div class="search" style="margin-top:12px">${icon('plus', 'sm')}<input id="am" placeholder="Προσθήκη αθλητή (όνομα)" autocomplete="off"></div><div id="aml"></div>
    <button class="btn ${x.cancelled ? 'secondary' : 'danger'} block" id="cs" style="margin-top:14px">${x.cancelled ? 'Επαναφορά ώρας' : 'Ακύρωση αυτής της ώρας'}</button>`, (el, close) => {
    $('#cpS', el).onclick = () => { close(); sessionPlan(x); };
    $$('[data-cx]', el).forEach(b => b.onclick = async () => { const id = b.dataset.cx, ci = await q(sb.rpc('cancel_info', { p_booking: id }));
      const go = async charge => { const r = await q(sb.rpc('cancel_booking', { p_booking: id, p_charge: charge }));
        toast(r.charged ? 'Ακυρώθηκε · χρεώθηκε επίσκεψη' : 'Ακυρώθηκε'); close(); after(); };
      if (!ci.late) return go(false);
      sheet('Εκπρόθεσμη ακύρωση', `<p>Η ακύρωση γίνεται λιγότερο από ${ci.hours} ώρες πριν. Να χρεωθεί επίσκεψη;</p>
        <div class="row"><button class="btn grow" data-ch="0">Χωρίς χρέωση</button><button class="btn danger grow" data-ch="1">Με χρέωση</button></div>`, (e2, c2) => {
        $$('[data-ch]', e2).forEach(x => x.onclick = () => { c2(); go(x.dataset.ch === '1'); }); }); });
    $('#am', el).oninput = e => { const t = e.target.value.toLowerCase().trim();
      $('#aml', el).innerHTML = !t ? '' : mem.filter(m => m.is_athlete && m.full_name.toLowerCase().includes(t) && !live.some(b => b.member_id === m.id)).slice(0, 6).map(m =>
        `<button class="card tap list-item" data-add="${m.id}" style="width:100%;text-align:left;margin:8px 0 0;padding:8px">${avatar(m.full_name, 'sm', m.id)}<b class="grow">${esc(m.full_name)}</b>${icon('plus', 'sm')}</button>`).join('');
      $$('[data-add]', el).forEach(b => b.onclick = async () => {
        try { await q(sb.rpc('book_session', { p_session: x.session_id, p_member: b.dataset.add })); toast('Προστέθηκε'); close(); after(); } catch {} }); };
    $('#cs', el).onclick = () => !x.cancelled ? (close(), cancelSessionsSheet([x], false, after)) : confirmSheet('Επαναφορά',
      x.cancelled ? 'Η ώρα θα ξαναγίνει διαθέσιμη για κρατήσεις.' : 'Οι αθλητές δεν θα μπορούν να κλείσουν αυτή την ώρα. Όσοι είχαν κλείσει θα τη δουν ακυρωμένη.', x.cancelled ? 'Επαναφορά' : 'Ακύρωση ώρας',
      async () => { await q(sb.from('class_sessions').update({ cancelled: !x.cancelled }).eq('id', x.session_id)); close(); after(); }, !x.cancelled);
  });
}

// =====================================================================
// Προγράμματα μαθήματος (ομαδικά): λίστα βημάτων με χρόνο ή επαναλήψεις,
// προαιρετικά σετ / ξεκούραση / γύρους. Τρέχουν αυτόματα σε οθόνη ή tablet.
// =====================================================================
const cpSecs = it => it.mode === 'time' ? (it.seconds || 0) : (it.reps || 0) * 3;   // εκτίμηση: 3″ ανά επανάληψη
function cpDuration(p, items) {
  let one = 0;
  items.forEach((it, i) => { one += it.sets * cpSecs(it) + (it.sets - (i === items.length - 1 ? 1 : 0)) * (it.rest_sec || 0); });
  return one * p.rounds + (p.rounds - 1) * (p.round_rest || 0);
}
const cpItemTxt = it => `${it.sets > 1 ? it.sets + ' × ' : ''}${it.mode === 'time' ? dur(it.seconds || 0) : (it.reps || 0) + ' επαν.'}${it.rest_sec ? ' · ξεκ. ' + dur(it.rest_sec) : ''}`;
async function loadClassPlan(id) {
  const p = await q(sb.from('class_plans').select('*, class_types(name, color), class_sessions(starts_at), class_plan_items(*, exercises(animation_code))').eq('id', id).single());
  p.items = (p.class_plan_items || []).sort((a, b) => a.sort_order - b.sort_order);
  return p;
}
async function copyClassPlan(srcId, extra) {
  const src = await loadClassPlan(srcId);
  const np = await q(sb.from('class_plans').insert({ gym_id: st.cur.gym_id, class_type_id: src.class_type_id, name: src.name, rounds: src.rounds,
    round_rest: src.round_rest, created_by: st.cur.member_id, ...extra }).select('id').single());
  if (src.items.length) await q(sb.from('class_plan_items').insert(src.items.map((it, i) => ({ gym_id: st.cur.gym_id, plan_id: np.id, sort_order: i + 1,
    exercise_id: it.exercise_id, title: it.title, mode: it.mode, seconds: it.seconds, reps: it.reps, sets: it.sets, rest_sec: it.rest_sec, notes: it.notes }))));
  return np.id;
}
// Από το μάθημα (Τμήματα → ώρα): άνοιγμα ή δημιουργία προγράμματος
async function sessionPlan(x) {
  const ex = await q(sb.from('class_plans').select('id').eq('session_id', x.session_id).limit(1));
  if (ex[0]) { location.hash = '#/cplan/' + ex[0].id; return; }
  const tpl = await q(sb.from('class_plans').select('id, name, class_type_id, rounds, class_plan_items(id)').eq('gym_id', st.cur.gym_id).is('session_id', null).order('name'));
  const mine = tpl.filter(t => t.class_type_id === x.class_type_id), other = tpl.filter(t => t.class_type_id !== x.class_type_id);
  const row = t => `<button class="card tap list-item" data-tpl="${t.id}" style="width:100%;text-align:left;margin:0 0 8px;padding:10px">
    <b class="grow">${esc(t.name)}</b><span class="small muted">${t.class_plan_items.length} βήματα${t.rounds > 1 ? ' · ' + t.rounds + ' γύροι' : ''}</span></button>`;
  sheet(`Πρόγραμμα · ${x.name} ${hhmm(x.starts_at)}`, `
    <button class="btn block" id="cpNew">${icon('plus', 'sm')}Νέο πρόγραμμα</button>
    ${tpl.length ? `<h3 style="margin:14px 0 8px">Από πρότυπο</h3>${mine.map(row).join('')}${other.length && mine.length ? '<p class="tiny muted">Άλλα τμήματα</p>' : ''}${other.map(row).join('')}` : ''}`, (el, close) => {
    const go = id => { close(); location.hash = '#/cplan/' + id; };
    $('#cpNew', el).onclick = async () => { const p = await q(sb.from('class_plans').insert({ gym_id: st.cur.gym_id, class_type_id: x.class_type_id,
      session_id: x.session_id, name: `${x.name} ${fmtDate(athDay(x.starts_at))}`, created_by: st.cur.member_id }).select('id').single()); go(p.id); };
    $$('[data-tpl]', el).forEach(b => b.onclick = async () => go(await copyClassPlan(b.dataset.tpl, { session_id: x.session_id, class_type_id: x.class_type_id })));
  });
}

// Βιβλιοθήκη → Μαθήματα: πρότυπα ομαδικών προγραμμάτων
routes.cplans = async view => {
  const [ps, cts] = await Promise.all([
    q(sb.from('class_plans').select('id, name, rounds, round_rest, class_type_id, class_types(name, color), class_plan_items(sets, mode, seconds, reps, rest_sec)')
      .eq('gym_id', st.cur.gym_id).is('session_id', null).order('name')),
    q(sb.from('class_types').select('id, name').eq('gym_id', st.cur.gym_id).eq('active', true).order('name'))]);
  view.innerHTML = `<div class="head-row"><p class="small muted" style="margin:0">Προγράμματα για ομαδικά μαθήματα. Τα ξεκινάτε από Τμήματα → ώρα μαθήματος.</p>
      <button class="btn small" id="ncp">${icon('plus', 'sm')}Νέο</button></div>
    ${ps.length ? `<div class="card rows">${ps.map(p => `<a class="mrow tap" href="#/cplan/${p.id}" style="text-decoration:none;color:inherit">
      <span class="ses-dot" style="background:${esc(p.class_types?.color || 'var(--muted-2)')}"></span>
      <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(p.name)}</b>
        <div class="tiny muted">${p.class_types ? esc(p.class_types.name) + ' · ' : ''}${p.class_plan_items.length} βήματα${p.rounds > 1 ? ' · ' + p.rounds + ' γύροι' : ''} · ~${Math.round(cpDuration(p, p.class_plan_items) / 60)}′</div></div>${icon('right', 'sm')}</a>`).join('')}</div>`
      : `<div class="card empty">${icon('timer')}<p>Κανένα πρότυπο μαθήματος ακόμα.</p></div>`}`;
  $('#ncp').onclick = () => sheet('Νέο πρότυπο μαθήματος', `<form id="nf"><div class="field"><label>Όνομα</label><input name="n" required placeholder="π.χ. Kick box · Κυκλική"></div>
    ${cts.length ? `<div class="field"><label>Τμήμα</label><select name="ct"><option value="">—</option>${cts.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>` : ''}
    <button class="btn block">Δημιουργία</button></form>`, (el, close) => {
    $('#nf', el).onsubmit = async e => { e.preventDefault(); close();
      const p = await q(sb.from('class_plans').insert({ gym_id: st.cur.gym_id, name: e.target.n.value.trim(), class_type_id: e.target.ct?.value || null,
        created_by: st.cur.member_id }).select('id').single());
      location.hash = '#/cplan/' + p.id; };
  });
};

routes.cplan = async (view, id) => {
  const [p, exs, cts] = await Promise.all([loadClassPlan(id), gymExercises(),
    q(sb.from('class_types').select('id, name').eq('gym_id', st.cur.gym_id).eq('active', true).order('name'))]);
  const isTpl = !p.session_id, saved = () => toast('Αποθηκεύτηκε');
  const back = isTpl ? ['#/library/cplans', 'Μαθήματα'] : ['#/classes', 'Τμήματα'];
  const itemBody = it => `<div class="seg mini" data-mode style="margin:8px 0 0"><button class="${it.mode === 'time' ? 'active' : ''}" data-v="time">Χρόνος</button>
      <button class="${it.mode === 'reps' ? 'active' : ''}" data-v="reps">Επαναλήψεις</button></div>
    <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(64px,1fr));margin-top:8px">
      <div><label class="tiny">Σετ</label><input type="number" inputmode="numeric" min="1" max="50" data-f="sets" value="${it.sets}"></div>
      ${it.mode === 'time' ? `<div><label class="tiny">Λεπτά</label><input type="number" inputmode="numeric" min="0" data-t="m" value="${it.seconds ? Math.floor(it.seconds / 60) : ''}"></div>
        <div><label class="tiny">Δευτ.</label><input type="number" inputmode="numeric" min="0" max="59" data-t="s" value="${it.seconds ? it.seconds % 60 : ''}"></div>`
        : `<div><label class="tiny">Επαναλήψεις</label><input type="number" inputmode="numeric" min="1" data-f="reps" value="${it.reps ?? ''}"></div>`}
      <div><label class="tiny">Ξεκούραση (δευτ.)</label><input type="number" inputmode="numeric" min="0" step="5" data-f="rest_sec" value="${it.rest_sec || ''}" placeholder="0"></div></div>`;
  const draw = () => {
    const total = cpDuration(p, p.items);
    view.innerHTML = `
      <p class="small"><a href="${back[0]}" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}${esc(back[1])}</a></p>
      <h1 style="margin-bottom:4px">${esc(p.name)}</h1>
      <p class="small muted" style="margin-top:0">${p.class_types ? esc(p.class_types.name) : 'Χωρίς τμήμα'}${p.class_sessions ? ' · ' + fmtDateDay(athDay(p.class_sessions.starts_at)) + ' ' + hhmm(p.class_sessions.starts_at) : ' · πρότυπο'} · διάρκεια ~${Math.max(1, Math.round(total / 60))}′</p>
      <button class="btn block big-play" id="play" ${p.items.length ? '' : 'disabled'}>${icon('play')}Έναρξη μαθήματος</button>
      <div class="card"><div class="form-grid">
        <div class="field"><label>Όνομα</label><input data-pf="name" value="${esc(p.name)}"></div>
        ${isTpl && cts.length ? `<div class="field"><label>Τμήμα</label><select data-pf="class_type_id"><option value="">—</option>${cts.map(c => `<option value="${c.id}" ${c.id === p.class_type_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label>Γύροι</label><input data-pf="rounds" type="number" min="1" max="50" inputmode="numeric" value="${p.rounds}"></div>
        <div class="field"><label>Διάλειμμα γύρων (δευτ.)</label><input data-pf="round_rest" type="number" min="0" step="15" inputmode="numeric" value="${p.round_rest || ''}" placeholder="0"></div></div>
        <p class="tiny muted" style="margin:6px 0 0">Με 1 γύρο το πρόγραμμα γίνεται μία φορά. Με περισσότερους, όλη η λίστα επαναλαμβάνεται.</p></div>
      <div class="card"><b>Βήματα <span class="muted small">${p.items.length}</span></b>
        ${p.items.map((it, i) => `<div data-it="${it.id}" style="padding:12px 0;border-top:1px solid var(--line);margin-top:${i ? 0 : 10}px">
          <div class="row nowrap"><span class="pick-n" style="background:var(--muted-2)">${i + 1}</span>
            ${it.exercises?.animation_code ? `<span class="stick-btn">${Stickman.svg(it.exercises.animation_code).replace('class="stick"', 'class="stick" style="width:40px;height:40px"')}</span>` : ''}
            <input class="grow" data-title value="${esc(it.title)}" style="min-width:0">
            <button class="icon-btn" data-mv="-1" ${i === 0 ? 'disabled' : ''} title="Πάνω">${icon('up', 'sm')}</button>
            <button class="icon-btn" data-mv="1" ${i === p.items.length - 1 ? 'disabled' : ''} title="Κάτω">${icon('down', 'sm')}</button>
            <button class="icon-btn" data-del style="color:var(--bad)" title="Αφαίρεση">${icon('x', 'sm')}</button></div>
          <div class="it-body">${itemBody(it)}</div></div>`).join('')}
        <div class="row" style="gap:8px;margin-top:10px"><button class="btn ghost grow" id="addEx">${icon('plus', 'sm')}Ασκήσεις</button>
          <button class="btn ghost grow" id="addFree">${icon('plus', 'sm')}Ελεύθερο βήμα</button>
          <button class="btn ghost grow" id="addTpl">${icon('list', 'sm')}Από πρότυπο</button></div>
        <p class="tiny muted" style="margin:6px 0 0">Ελεύθερο βήμα: π.χ. «Ζέσταμα», «Σχοινάκι», «Shadow boxing». Με επαναλήψεις η οθόνη περιμένει να πατήσετε «Επόμενο».</p></div>
      <div class="row" style="gap:8px">${isTpl ? '' : `<button class="btn secondary small grow" id="asTpl">Ως πρότυπο</button>`}
        <button class="btn ghost small grow" id="delP" style="color:var(--bad)">${icon('x', 'sm')}Διαγραφή</button></div>`;
    bind();
  };
  const reorder = async () => { await Promise.all(p.items.map((x, k) => q(sb.from('class_plan_items').update({ sort_order: k + 1 }).eq('id', x.id)))); };
  const bind = () => {
    $$('[data-pf]', view).forEach(i => i.onchange = async () => {
      const k = i.dataset.pf, v = i.type === 'number' ? (num(i.value) ?? (k === 'rounds' ? 1 : 0)) : (i.value.trim() || (k === 'name' ? p.name : null));
      p[k] = v; await q(sb.from('class_plans').update({ [k]: v }).eq('id', p.id)); saved(); if (k !== 'name' && k !== 'class_type_id') draw(); });
    $$('[data-it]', view).forEach(box => {
      const it = p.items.find(x => x.id === box.dataset.it);
      const upd = async (patch, redraw) => { Object.assign(it, patch); await q(sb.from('class_plan_items').update(patch).eq('id', it.id)); saved(); if (redraw) draw(); };
      $('[data-title]', box).onchange = e => upd({ title: e.target.value.trim() || it.title });
      $$('[data-mode] button', box).forEach(b => b.onclick = () => b.dataset.v !== it.mode &&
        upd(b.dataset.v === 'time' ? { mode: 'time', seconds: it.seconds || 45 } : { mode: 'reps', reps: it.reps || 10 }, true));
      $$('[data-f]', box).forEach(i => i.onchange = () => { const k = i.dataset.f;
        upd({ [k]: k === 'sets' ? Math.max(1, num(i.value) || 1) : k === 'rest_sec' ? (num(i.value) || 0) : num(i.value) }); });
      $$('[data-t]', box).forEach(i => i.onchange = () => { const t = (num($('[data-t="m"]', box).value) || 0) * 60 + (num($('[data-t="s"]', box).value) || 0);
        upd({ seconds: t || 30 }); });
      $('[data-del]', box).onclick = async () => { await q(sb.from('class_plan_items').delete().eq('id', it.id)); p.items.splice(p.items.indexOf(it), 1); await reorder(); draw(); };
      $$('[data-mv]', box).forEach(b => b.onclick = async () => { const i = p.items.indexOf(it), j = i + +b.dataset.mv;
        [p.items[i], p.items[j]] = [p.items[j], p.items[i]]; await reorder(); draw(); });
    });
    const addItems = async rows => {
      const ins = await q(sb.from('class_plan_items').insert(rows.map((r, k) => ({ gym_id: st.cur.gym_id, plan_id: p.id, sort_order: p.items.length + k + 1, sets: 1, rest_sec: 15, ...r })))
        .select('*, exercises(animation_code)'));
      p.items.push(...ins.sort((a, b) => a.sort_order - b.sort_order)); draw(); };
    $('#addEx').onclick = () => exercisePicker(exs, list => addItems(list.map(ex => ({ exercise_id: ex.id, title: ex.name, mode: 'time', seconds: 45 }))));
    $('#addFree').onclick = () => sheet('Ελεύθερο βήμα', `<form id="ff"><div class="field"><label>Τίτλος</label><input name="t" required placeholder="π.χ. Ζέσταμα"></div>
      <button class="btn block">Προσθήκη</button></form>`, (el, close) => {
      $('#ff', el).onsubmit = e => { e.preventDefault(); close(); addItems([{ title: e.target.t.value.trim(), mode: 'time', seconds: 60, rest_sec: 0 }]); }; });
    $('#addTpl').onclick = async () => {
      const tpl = await q(sb.from('class_plans').select('id, name, class_type_id, rounds, class_plan_items(id)').eq('gym_id', st.cur.gym_id).is('session_id', null).neq('id', p.id).order('name'));
      if (!tpl.length) return toast('Δεν υπάρχουν πρότυπα. Φτιάξτε στη Βιβλιοθήκη → Μαθήματα.', true);
      tpl.sort((a, b) => (b.class_type_id === p.class_type_id) - (a.class_type_id === p.class_type_id));
      sheet('Από πρότυπο', `<p class="small muted" style="margin-top:0">${p.items.length ? 'Τα βήματα του προτύπου προστίθενται στο τέλος.' : 'Αντιγράφονται τα βήματα, οι γύροι και το διάλειμμα.'}</p>
        ${tpl.map(t => `<button class="card tap list-item" data-t="${t.id}" style="width:100%;text-align:left;margin:0 0 8px;padding:10px"><b class="grow">${esc(t.name)}</b>
          <span class="small muted">${t.class_plan_items.length} βήματα${t.rounds > 1 ? ' · ' + t.rounds + ' γύροι' : ''}</span></button>`).join('')}`, (el, close) => {
        $$('[data-t]', el).forEach(b => b.onclick = async () => { close(); const src = await loadClassPlan(b.dataset.t);
          if (!p.items.length) { p.rounds = src.rounds; p.round_rest = src.round_rest;
            await q(sb.from('class_plans').update({ rounds: src.rounds, round_rest: src.round_rest }).eq('id', p.id)); }
          if (src.items.length) await addItems(src.items.map(it => ({ exercise_id: it.exercise_id, title: it.title, mode: it.mode, seconds: it.seconds, reps: it.reps,
            sets: it.sets, rest_sec: it.rest_sec, notes: it.notes })));
          else draw();
          toast('Προστέθηκε: ' + src.name); }); });
    };
    $('#play').onclick = () => classPlayer(p);
    const at = $('#asTpl');
    if (at) at.onclick = () => sheet('Αποθήκευση ως πρότυπο', `<form id="tn"><div class="field"><label>Όνομα προτύπου</label>
        <input name="n" required value="${esc(p.class_types?.name || p.name)}"></div><button class="btn block">Αποθήκευση</button></form>`, (el, close) => {
      $('#tn', el).onsubmit = async e => { e.preventDefault(); close();
        await copyClassPlan(p.id, { session_id: null, name: e.target.n.value.trim() }); toast('Αποθηκεύτηκε στη Βιβλιοθήκη → Μαθήματα'); }; });
    $('#delP').onclick = () => confirmSheet('Διαγραφή', `«${p.name}»: διαγράφεται με όλα τα βήματα.`, 'Διαγραφή', async () => {
      await q(sb.from('class_plans').delete().eq('id', p.id)); toast('Διαγράφηκε'); location.hash = back[0]; }, true);
  };
  draw();
};

// Αυτόματη εκτέλεση σε πλήρη οθόνη (tablet / τηλεόραση): αντίστροφη μέτρηση, ήχοι, παύση, επόμενο/προηγούμενο
function classPlayer(p) {
  const items = p.items, steps = [{ kind: 'ready', sec: 10 }];
  for (let r = 1; r <= p.rounds; r++) items.forEach((it, i) => {
    for (let k = 1; k <= it.sets; k++) {
      steps.push({ kind: 'work', it, r, k, sec: it.mode === 'time' ? it.seconds || 30 : null });
      const lastInRound = i === items.length - 1 && k === it.sets, lastAll = lastInRound && r === p.rounds;
      if (lastInRound && !lastAll && p.round_rest) steps.push({ kind: 'rrest', sec: p.round_rest, r });
      else if (!lastAll && it.rest_sec) steps.push({ kind: 'rest', sec: it.rest_sec });
    }
  });
  steps.push({ kind: 'done' });
  const nextWork = i => steps.slice(i + 1).find(s => s.kind === 'work');
  let idx = 0, left = steps[0].sec, paused = false, last = performance.now(), lock = null, beeped = -1;
  const el = document.createElement('div'); el.className = 'player';
  document.body.appendChild(el);
  try { el.requestFullscreen?.().catch(() => {}); } catch {}
  try { navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {}); } catch {}
  const totalWork = steps.filter(s => s.kind === 'work').length;
  const render = () => {
    const s = steps[idx], nw = nextWork(idx), doneN = steps.slice(0, idx).filter(x => x.kind === 'work').length;
    const head = s.kind === 'work' ? esc(s.it.title) : s.kind === 'ready' ? 'Ετοιμαστείτε' : s.kind === 'rrest' ? 'Διάλειμμα γύρου' : s.kind === 'rest' ? 'Ξεκούραση' : 'Τέλος! 💪';
    const sub = s.kind === 'work' ? [p.rounds > 1 ? `Γύρος ${s.r}/${p.rounds}` : '', s.it.sets > 1 ? `Σετ ${s.k}/${s.it.sets}` : ''].filter(Boolean).join(' · ')
      : s.kind === 'rrest' ? `Ακολουθεί γύρος ${s.r + 1}/${p.rounds}` : s.kind === 'done' ? esc(p.name) : '';
    const big = s.kind === 'done' ? '' : s.sec == null ? `${s.it.reps || ''}<small>επαναλήψεις</small>` : fmtTime(Math.max(0, Math.ceil(left)));
    el.className = 'player ' + s.kind + (paused ? ' paused' : '');
    el.innerHTML = `<div class="pl-top"><span>${esc(p.name)}</span><span>${doneN}/${totalWork}</span>
        <button class="pl-x" data-a="x" aria-label="Έξοδος">${icon('x')}</button></div>
      <div class="pl-bar"><i style="width:${100 * doneN / totalWork}%"></i></div>
      <div class="pl-main">
        ${s.kind === 'work' && s.it.exercises?.animation_code ? `<div class="pl-stick">${Stickman.svg(s.it.exercises.animation_code, true)}</div>` : ''}
        <div class="pl-txt"><div class="pl-head">${head}</div>${sub ? `<div class="pl-sub">${sub}</div>` : ''}
          <div class="pl-big">${big}</div>
          ${s.kind !== 'done' && nw && (s.kind !== 'work' || nw !== s) ? `<div class="pl-next">Επόμενο: <b>${esc(nw.it.title)}</b> · ${nw.sec ? dur(nw.sec) : (nw.it.reps || '') + ' επαν.'}</div>` : ''}
          ${paused ? '<div class="pl-paused">ΠΑΥΣΗ</div>' : ''}</div></div>
      <div class="pl-ctl">${s.kind === 'done' ? `<button class="btn big" data-a="x">Κλείσιμο</button>` : `
        <button class="pl-b" data-a="prev" aria-label="Προηγούμενο">${icon('left')}</button>
        <button class="pl-b main" data-a="pause" aria-label="Παύση">${paused ? icon('play') : IC_PAUSE}</button>
        <button class="pl-b" data-a="next" aria-label="Επόμενο">${icon('right')}</button>`}</div>`;
  };
  const go = i => { idx = Math.max(0, Math.min(steps.length - 1, i)); left = steps[idx].sec ?? 0; beeped = -1;
    const k = steps[idx].kind; if (k === 'work') { beep(false); } else if (k === 'done') { beep(true); setTimeout(() => beep(true), 250); } render(); };
  const close = () => { clearInterval(tm); window.removeEventListener('keydown', key); window.removeEventListener('hashchange', close);
    try { lock?.release(); } catch {} try { document.fullscreenElement && document.exitFullscreen(); } catch {} el.remove(); };
  const act = a => { if (a === 'x') close(); else if (a === 'pause') { paused = !paused; render(); } else if (a === 'next') go(idx + 1); else if (a === 'prev') go(idx - 1); };
  el.onclick = e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); };
  const key = e => { if (e.key === ' ') { e.preventDefault(); act('pause'); } else if (e.key === 'ArrowRight') act('next'); else if (e.key === 'ArrowLeft') act('prev'); else if (e.key === 'Escape') act('x'); };
  window.addEventListener('keydown', key); window.addEventListener('hashchange', close);
  const tm = setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    const s = steps[idx]; if (paused || s.sec == null || s.kind === 'done') return;
    left -= dt; const c = Math.ceil(left);
    if (c <= 3 && c >= 1 && c !== beeped) { beeped = c; beep(true); }
    if (left <= 0) go(idx + 1); else { const b = $('.pl-big', el); if (b) b.textContent = fmtTime(c); }
  }, 200);
  render();
}
const IC_PAUSE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';

// Ωράρια: δραστηριότητες και οι ώρες τους. Δύο ματιές: ανά δραστηριότητα ή ανά ημέρα.
async function classSetup(view) {
  const g = st.cur.gym_id;
  const [types, slots, coaches] = await Promise.all([
    q(sb.from('class_types').select('*').eq('gym_id', g).order('name')),
    q(sb.from('class_slots').select('*').eq('gym_id', g).eq('active', true).order('weekday').order('start_time')),
    q(sb.from('gym_members').select('id, full_name').eq('gym_id', g).eq('status', 'active').or('is_coach.eq.true,is_owner.eq.true'))]);
  const cName = Object.fromEntries(coaches.map(c => [c.id, c.full_name]));
  const T = Object.fromEntries(types.map(t => [t.id, t]));
  const hm = t => (t || '').slice(0, 5);
  // Ομάδες «ίδια δραστηριότητα + ίδια ώρα» → μία γραμμή με τις ημέρες της
  const rowsOf = ct => [...groupBy(slots.filter(s => s.class_type_id === ct), s => hm(s.start_time) + '|' + hm(s.end_time))]
    .map(([k, xs]) => ({ ct, s: k.split('|')[0], e: k.split('|')[1], days: xs.map(x => x.weekday).sort(), ids: xs.map(x => x.id) }))
    .sort((a, b) => a.s.localeCompare(b.s));
  let mode = store.get('slot_view') || 'act', dsel = isoDow(todayISO()) + 1;
  view.innerHTML = `<p class="small"><a href="#/classes" class="row nowrap" style="gap:2px;text-decoration:none">${icon('left', 'sm')}Τμήματα</a></p>
    <div class="head-row"><h1>Ωράρια ${help('classSetup')}</h1><button class="btn small" id="nt">${icon('plus', 'sm')}Δραστηριότητα</button></div>
    <div class="seg" id="vm"><button data-m="act" class="${mode === 'act' ? 'active' : ''}">Ανά δραστηριότητα</button><button data-m="day" class="${mode === 'day' ? 'active' : ''}">Ανά ημέρα</button></div>
    <div id="sv"></div>`;
  const draw = () => {
    const V = $('#sv');
    if (mode === 'act') {
      V.innerHTML = `<p class="small muted" style="margin-top:0">Πατήστε μια ώρα για να την αλλάξετε ή το «+» κάτω από μια ημέρα για νέα ώρα. Η αλλαγή ώρας περνάει σε όλες τις ημέρες που έχουν την ίδια ώρα.</p>` + (types.map(t => `
        <div class="card" style="border-left:4px solid ${esc(t.color)}${t.active ? '' : ';opacity:.6'}">
          <div class="row between nowrap"><div style="min-width:0"><b>${esc(t.name)}</b> <span class="badge ${t.kind === 'group' ? 'b-info' : 'b-brand'}">${t.kind === 'group' ? 'Με θέσεις' : 'Personal 1-1'}</span>${t.has_program ? ' <span class="badge b-ok">Με πρόγραμμα</span>' : ''}${t.auto_attend ? ' <span class="badge b-muted">Αυτόματη παρουσία</span>' : ''}
            ${t.active ? '' : '<span class="badge b-muted">ανενεργό</span>'}
            <div class="small muted">${t.kind === 'group' ? t.capacity + ' θέσεις · ' : ''}${t.duration_min}′${t.coach_id ? ' · ' + esc(cName[t.coach_id] || '') : ''}${t.dropin_price != null ? ' · μεμονωμένη ' + money(t.dropin_price) : ''}</div></div>
            <button class="icon-btn" data-et="${t.id}" title="Ρυθμίσεις δραστηριότητας" aria-label="Ρυθμίσεις δραστηριότητας">${icon('edit', 'sm')}</button></div>
          <div class="wk-grid">${WD.map((d, i) => `<div class="wk-h ${i + 1 === isoDow(todayISO()) + 1 ? 'today' : ''}">${d}</div>`).join('')}
            ${WD.map((d, i) => `<div class="wk-c">${rowsOf(t.id).filter(r => r.days.includes(i + 1)).map(r =>
              `<button class="wk-t" data-row="${t.id}|${r.s}|${r.e}" aria-label="${d} ${r.s}">${r.s}${r.e ? `<small>${r.e}</small>` : ''}</button>`).join('')}
              ${t.active ? `<button class="wk-add" data-ad="${t.id}|${i + 1}" aria-label="Νέα ώρα ${d}">+</button>` : ''}</div>`).join('')}</div>
          ${t.active ? `<button class="btn ghost small" data-as="${t.id}" style="margin-top:8px">${icon('plus', 'sm')}Νέα ώρα σε πολλές ημέρες</button>` : ''}</div>`).join('') || '<div class="card empty">Δεν υπάρχουν δραστηριότητες ακόμα.</div>');
    } else {
      const xs = slots.filter(s => s.weekday === dsel && T[s.class_type_id]).sort((a, b) => a.start_time.localeCompare(b.start_time));
      V.innerHTML = `<div class="chips wd-chips">${WD.map((d, i) => `<button class="chip ${dsel === i + 1 ? 'active' : ''}" data-wd="${i + 1}">${d}
          <span class="muted">${slots.filter(s => s.weekday === i + 1).length}</span></button>`).join('')}</div>
        <div class="card" style="padding:4px 14px">${xs.map((s, i) => { const t = T[s.class_type_id];
          return `<button class="ses-row" data-row="${t.id}|${hm(s.start_time)}|${hm(s.end_time)}" style="${i ? 'border-top:1px solid var(--line)' : ''}">
            <span class="ses-time">${hm(s.start_time)}</span><span class="ses-dot" style="background:${esc(t.color)}"></span>
            <span class="grow"><b>${esc(t.name)}</b>${s.end_time ? `<span class="small muted"> έως ${hm(s.end_time)}</span>` : ''}</span>${icon('right', 'sm')}</button>`; }).join('')
          || '<div class="empty">Καμία ώρα αυτή την ημέρα</div>'}</div>
        <div class="row" style="gap:8px"><button class="btn grow" id="addDay">${icon('plus', 'sm')}Νέα ώρα</button>
          ${xs.length ? `<button class="btn secondary grow" id="copyDay">Αντιγραφή ημέρας σε…</button>` : ''}</div>`;
      $$('[data-wd]', V).forEach(b => b.onclick = () => { dsel = +b.dataset.wd; draw(); });
      $('#addDay').onclick = () => pickType(t => slotSheet(t, null, [dsel]));
      if ($('#copyDay')) $('#copyDay').onclick = () => copyDay(dsel, xs);
    }
    $$('[data-et]', V).forEach(b => b.onclick = () => typeSheet(T[b.dataset.et]));
    $$('[data-as]', V).forEach(b => b.onclick = () => slotSheet(T[b.dataset.as], null, []));
    $$('[data-ad]', V).forEach(b => b.onclick = () => { const [ct, w] = b.dataset.ad.split('|'); slotSheet(T[ct], null, [+w]); });
    $$('[data-row]', V).forEach(b => b.onclick = () => { const [ct, s, e] = b.dataset.row.split('|');
      slotSheet(T[ct], rowsOf(ct).find(r => r.s === s && r.e === e)); });
  };
  const pickType = fn => types.filter(t => t.active).length === 1 ? fn(types.find(t => t.active))
    : sheet('Ποια δραστηριότητα;', types.filter(t => t.active).map(t => `<button class="card tap list-item" data-pt="${t.id}" style="width:100%;text-align:left;margin-bottom:8px">
        <span class="ses-dot" style="background:${esc(t.color)}"></span><b class="grow">${esc(t.name)}</b>${icon('right', 'sm')}</button>`).join(''), (el, close) => {
      $$('[data-pt]', el).forEach(b => b.onclick = () => { close(); fn(T[b.dataset.pt]); }); });
  // Κλείνει μελλοντικές ώρες που φτιάχτηκαν ήδη από slots που αφαιρούνται
  const retire = async ids => { if (!ids.length) return;
    await q(sb.from('class_slots').update({ active: false }).in('id', ids));
    await sb.from('class_sessions').update({ cancelled: true }).in('slot_id', ids).gt('starts_at', new Date().toISOString()); };
  // Μία ώρα (ή διάστημα για personal) σε πολλές ημέρες: επιλογή ημερών με κουμπάκια
  function slotSheet(t, row, preDays) {
    const pers = t.kind === 'personal', picked = new Set(row ? row.days : preDays || []);
    sheet(`${row ? 'Αλλαγή ώρας' : 'Νέα ώρα'} · ${t.name}`, `<form id="sf"><label class="tiny">Ημέρες</label>
      <div class="wd-pick" id="wd">${WD.map((d, i) => `<button type="button" class="${picked.has(i + 1) ? 'on' : ''}" data-w="${i + 1}">${d}</button>`).join('')}</div>
      <div class="row tiny" style="gap:10px;margin:-2px 0 12px"><button type="button" class="linkbtn" data-q="1,2,3,4,5">Δευ–Παρ</button><button type="button" class="linkbtn" data-q="1,3,5">Δευ·Τετ·Παρ</button>
        <button type="button" class="linkbtn" data-q="2,4">Τρί·Πέμ</button><button type="button" class="linkbtn" data-q="1,2,3,4,5,6,7">Όλες</button></div>
      <div class="form-grid"><div class="field"><label>${pers ? 'Από' : 'Ώρα έναρξης'}</label><input name="s" type="time" required value="${row ? row.s : pers ? '10:00' : '18:00'}" step="300"></div>
        ${pers ? `<div class="field"><label>Έως</label><input name="e" type="time" required value="${row ? row.e : '13:00'}" step="300"></div>` : ''}</div>
      ${pers ? `<p class="tiny muted">Χωρίζεται σε ραντεβού των ${t.duration_min}′.</p>` : `<p class="tiny muted">Διάρκεια ${t.duration_min}′ · ${t.capacity} θέσεις.</p>`}
      <button class="btn block">${row ? 'Αποθήκευση' : 'Προσθήκη'}</button>
      ${row ? '<button type="button" class="btn ghost block danger-t" id="delRow" style="margin-top:8px">Διαγραφή αυτής της ώρας</button>' : ''}</form>`, (el, close) => {
      const paint = () => $$('#wd button', el).forEach(c => c.classList.toggle('on', picked.has(+c.dataset.w)));
      $$('#wd button', el).forEach(c => c.onclick = () => { const w = +c.dataset.w; picked.has(w) ? picked.delete(w) : picked.add(w); paint(); });
      $$('[data-q]', el).forEach(c => c.onclick = () => { picked.clear(); c.dataset.q.split(',').forEach(w => picked.add(+w)); paint(); });
      $('#sf', el).onsubmit = async e => { e.preventDefault(); const f = e.target, s = f.s.value, en = pers ? f.e.value : '';
        if (!picked.size) return toast('Διαλέξτε ημέρα', true);
        if (pers && en <= s) return toast('Η ώρα λήξης πρέπει να είναι μετά την έναρξη', true);
        const same = row && row.s === s && row.e === en;
        // Αν άλλαξε η ώρα: οι παλιές ώρες κλείνουν και μπαίνουν νέες. Αλλιώς μόνο οι ημέρες που προστέθηκαν/αφαιρέθηκαν.
        const keep = same ? new Set(row.days.filter(w => picked.has(w))) : new Set();
        const old = row ? slots.filter(x => row.ids.includes(x.id)) : [];
        await retire(old.filter(x => !keep.has(x.weekday)).map(x => x.id));
        const add = [...picked].filter(w => !keep.has(w) && !slots.some(x => x.class_type_id === t.id && x.weekday === w && hm(x.start_time) === s && hm(x.end_time) === en && !old.includes(x)));
        if (add.length) await q(sb.from('class_slots').insert(add.map(w => ({ gym_id: g, class_type_id: t.id, weekday: w, start_time: s, end_time: pers ? en : null }))));
        close(); toast('Αποθηκεύτηκε'); route(); };
      if ($('#delRow', el)) $('#delRow', el).onclick = () => { close(); confirmSheet('Διαγραφή ώρας', `${t.name} ${row.s}: φεύγει από όλες τις ημέρες. Οι επόμενες ώρες που είχαν ήδη βγει ακυρώνονται.`, 'Διαγραφή',
        async () => { await retire(row.ids); route(); }, true); };
    });
  }
  function copyDay(from, xs) {
    const picked = new Set();
    sheet(`Αντιγραφή ${WD[from - 1]} σε…`, `<p class="small muted" style="margin-top:0">${xs.length} ώρες της ${WD[from - 1]} μπαίνουν και στις ημέρες που θα διαλέξετε (όσες δεν υπάρχουν ήδη).</p>
      <div class="wd-pick" id="cw">${WD.map((d, i) => i + 1 === from ? `<button type="button" disabled>${d}</button>` : `<button type="button" data-w="${i + 1}">${d}</button>`).join('')}</div>
      <button class="btn block" id="cgo" style="margin-top:12px">Αντιγραφή</button>`, (el, close) => {
      $$('#cw [data-w]', el).forEach(c => c.onclick = () => { const w = +c.dataset.w; picked.has(w) ? picked.delete(w) : picked.add(w); c.classList.toggle('on', picked.has(w)); });
      $('#cgo', el).onclick = async () => { if (!picked.size) return toast('Διαλέξτε ημέρα', true);
        const rows = []; [...picked].forEach(w => xs.forEach(x => { if (!slots.some(y => y.weekday === w && y.class_type_id === x.class_type_id && hm(y.start_time) === hm(x.start_time) && hm(y.end_time) === hm(x.end_time)))
          rows.push({ gym_id: g, class_type_id: x.class_type_id, weekday: w, start_time: x.start_time, end_time: x.end_time }); }));
        if (rows.length) await q(sb.from('class_slots').insert(rows));
        close(); toast(rows.length ? `Προστέθηκαν ${rows.length} ώρες` : 'Υπήρχαν ήδη'); route(); };
    });
  }
  function typeSheet(t) {
    const isNew = !t; t = t || { kind: 'group', capacity: 12, duration_min: 60, color: st.cur.primary_color || '#d71920', active: true };
    sheet(isNew ? 'Νέα δραστηριότητα' : t.name, `<form id="tf">
      <div class="field"><label>Όνομα</label><input name="name" required value="${esc(t.name || '')}" placeholder="π.χ. Kickboxing"></div>
      <div class="field"><label>Είδος</label><div class="seg" id="kind"><button type="button" data-k="group" class="${t.kind === 'group' ? 'active' : ''}">Με ώρες & θέσεις</button>
        <button type="button" data-k="personal" class="${t.kind === 'personal' ? 'active' : ''}">Personal 1-1</button></div></div>
      <div class="form-grid"><div class="field" id="capF"><label>Θέσεις</label><input name="capacity" type="number" min="1" value="${t.capacity}"></div>
        <div class="field"><label>Διάρκεια (λεπτά)</label><input name="duration_min" type="number" min="10" step="5" value="${t.duration_min}"></div>
        <div class="field"><label>Χρώμα</label><input name="color" type="color" value="${esc(t.color)}"></div>
        <div class="field"><label>Τιμή μεμονωμένης (€)</label><input name="dropin_price" type="number" step="0.5" min="0" inputmode="decimal" value="${t.dropin_price ?? ''}" placeholder="—"></div></div>
      <label class="check" style="margin:4px 0 4px"><input type="checkbox" name="has_program" ${t.has_program ? 'checked' : ''}>Με πρόγραμμα ασκήσεων</label>
      <p class="tiny muted" style="margin:0 0 10px">Π.χ. Gym, Calisthenics, Personal. Χωρίς πρόγραμμα (Kick box, Pilates) ο αθλητής δεν καταγράφει τίποτα: μετράει η παρουσία.</p>
      <label class="check" style="margin:4px 0 4px"><input type="checkbox" name="auto_attend" ${t.auto_attend ? 'checked' : ''}>Αυτόματη παρουσία</label>
      <p class="tiny muted" style="margin:0 0 10px">Όποιος κλείνει θέση μετράει ότι ήρθε και χρεώνεται η επίσκεψη. Δεν χρειάζεται να παίρνετε παρουσίες.</p>
      <div class="field"><label>Προπονητής</label><select name="coach_id"><option value="">—</option>${coaches.map(c => `<option value="${c.id}" ${c.id === t.coach_id ? 'selected' : ''}>${esc(c.full_name)}</option>`).join('')}</select></div>
      ${isNew ? '' : `<label class="check" style="margin:4px 0 12px"><input type="checkbox" name="active" ${t.active ? 'checked' : ''}>Ενεργό</label>`}
      <button class="btn block">Αποθήκευση</button></form>`, (el, close) => {
      let kind = t.kind; const syncKind = () => { $('#capF', el).style.display = kind === 'group' ? '' : 'none'; }; syncKind();
      $$('#kind button', el).forEach(b => b.onclick = () => { kind = b.dataset.k; $$('#kind button', el).forEach(x => x.classList.toggle('active', x === b)); syncKind(); });
      $('#tf', el).onsubmit = async e => { e.preventDefault(); const f = e.target;
        const row = { name: f.name.value.trim(), kind, capacity: kind === 'group' ? num(f.capacity.value) || 1 : 1, duration_min: num(f.duration_min.value) || 60,
          color: f.color.value, coach_id: f.coach_id.value || null, active: isNew ? true : f.active.checked, dropin_price: num(f.dropin_price.value), has_program: f.has_program.checked, auto_attend: f.auto_attend.checked };
        await q(isNew ? sb.from('class_types').insert({ ...row, gym_id: g }) : sb.from('class_types').update(row).eq('id', t.id));
        close(); route(); };
    });
  }
  $('#nt').onclick = () => typeSheet(null);
  $$('#vm button').forEach(b => b.onclick = () => { mode = b.dataset.m; store.set('slot_view', mode); $$('#vm button').forEach(x => x.classList.toggle('active', x === b)); draw(); });
  draw();
}

// =====================================================================
// Προσθήκη ραντεβού στο ημερολόγιο (με υπενθύμιση 1 ώρα πριν)
// =====================================================================
function calSheet(x) {
  const t = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const title = `${x.name} · ${st.cur.gym_name}`, desc = x.coach_name ? 'Προπονητής: ' + x.coach_name : '';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Omnisoft Gym//EL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${x.session_id}@omnisoft-gym`, `DTSTAMP:${t(Date.now())}`, `DTSTART:${t(x.starts_at)}`, `DTEND:${t(x.ends_at)}`,
    `SUMMARY:${title.replace(/[,;]/g, ' ')}`, desc ? `DESCRIPTION:${desc.replace(/[,;]/g, ' ')}` : '', `LOCATION:${st.cur.gym_name.replace(/[,;]/g, ' ')}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:Σε 1 ώρα: ${x.name}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const gUrl = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title)
    + `&dates=${t(x.starts_at)}/${t(x.ends_at)}&details=${encodeURIComponent(desc)}&location=${encodeURIComponent(st.cur.gym_name)}`;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  sheet('Προσθήκη στο ημερολόγιο', `<p class="small muted" style="margin-top:0">${esc(x.name)} · ${fmtDateDay(athDay(x.starts_at))} ${hhmm(x.starts_at)}<br>
      Θα σου έρθει ειδοποίηση 1 ώρα πριν.</p>
    <button class="btn block" id="calP">${icon('cal', 'sm')}${ios ? 'Ημερολόγιο iPhone' : 'Ημερολόγιο κινητού'}</button>
    <a class="btn secondary block" id="calG" href="${gUrl}" target="_blank" rel="noopener" style="margin-top:8px">Google Calendar</a>
    <button class="btn ghost block" data-close style="margin-top:8px">Όχι τώρα</button>`, (el, close) => {
    $('#calP', el).onclick = () => {
      if (ios) location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
        a.download = 'rantevou.ics'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      close(); };
    $('#calG', el).addEventListener('click', () => setTimeout(close, 300));
  });
}

// =====================================================================
// Story για Instagram/Facebook μετά την προπόνηση (εικόνα 1080×1920)
// =====================================================================
const STORY_LINES = ['Beast mode: ON 🔥', 'Ο καναπές περιμένει… αύριο 🛋️', 'Σήμερα δεν βρήκα δικαιολογία 😎', 'Ιδρώτας = πρόοδος 💦',
  'Έγινε κι αυτό! ✅', 'Λίγο ακόμα… και τα κατάφερα 💪', 'Παίζουμε μπάλα με τα κιλά ⚡', 'Ούτε σήμερα με λύγισαν 🦾'];
const STORY_THEMES = [
  { bg: ['brand', '#0b0f14'], ink: '#fff', tile: 'rgba(255,255,255,.12)', accent: '#ffd54a' },
  { bg: ['#ff3d71', '#7b2ff7'], ink: '#fff', tile: 'rgba(255,255,255,.16)', accent: '#fff36b' },
  { bg: ['#00c9a7', '#0b3d91'], ink: '#fff', tile: 'rgba(255,255,255,.14)', accent: '#c6ff4a' },
  { bg: ['#fdfcfb', '#e2d1c3'], ink: '#111', tile: 'rgba(0,0,0,.06)', accent: 'brand' }];
async function storyImage(d, k, withLogo = true) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), brand = st.cur.primary_color || '#d71920', th = STORY_THEMES[k % STORY_THEMES.length];
  const col = v => v === 'brand' ? brand : v, font = (w, s) => `${w} ${s}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const grd = g.createLinearGradient(0, 0, W * .4, H); grd.addColorStop(0, col(th.bg[0])); grd.addColorStop(1, col(th.bg[1]));
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // Διακοσμητικοί κύκλοι και λωρίδες
  g.globalAlpha = .18; g.fillStyle = th.ink;
  [[W * .9, H * .12, 300], [W * .05, H * .55, 220], [W * .85, H * .88, 380]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  g.globalAlpha = .08; g.save(); g.translate(W / 2, H / 2); g.rotate(-.35);
  for (let i = -12; i < 12; i++) g.fillRect(i * 90, -H, 34, H * 2);
  g.restore(); g.globalAlpha = 1;
  g.fillStyle = th.ink; g.textBaseline = 'alphabetic';
  // Λογότυπο + όνομα γυμναστηρίου
  let y = 170;
  if (withLogo && st.cur.logo_url) {
    try { const img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = st.cur.logo_url; });
      const h = 150, w = Math.min(420, img.naturalWidth * h / img.naturalHeight); g.drawImage(img, (W - w) / 2, 90, w, h); y = 320; } catch {}
  }
  g.textAlign = 'center'; g.font = font(800, 54); g.fillText(st.cur.gym_name.toUpperCase(), W / 2, y);
  // Ημερομηνία
  g.font = font(500, 38); g.globalAlpha = .8; g.fillText(fmtDateDay(d.date), W / 2, y + 64); g.globalAlpha = 1;
  // Κεντρικό σύνθημα (σπάει σε γραμμές)
  const line = STORY_LINES[(d.seed + k) % STORY_LINES.length];
  g.font = font(900, 104); const words = line.split(' '), lines = []; let cur = '';
  words.forEach(w => { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > W - 140) { lines.push(cur); cur = w; } else cur = t; }); lines.push(cur);
  let ly = 640 - (lines.length - 1) * 56;
  g.save(); g.translate(W / 2, 0); g.rotate(-.04);
  lines.forEach(l => { g.fillText(l, 0, ly); ly += 118; }); g.restore();
  // Πλακίδια με τα νούμερα
  const tiles = [d.mins ? [d.mins + '′', 'διάρκεια'] : ['#' + (d.nth || 1), 'προπόνηση του μήνα'], [String(d.sets), 'σετ'], [d.vol ? Math.round(d.vol).toLocaleString('el-GR') : '—', 'κιλά συνολικά'],
    [String(d.ex), 'ασκήσεις']];
  const tw = 430, th2 = 250, gx = (W - tw * 2 - 40) / 2, gy = 1010;
  tiles.forEach(([v, l], i) => { const x = gx + (i % 2) * (tw + 40), yy = gy + Math.floor(i / 2) * (th2 + 40);
    g.fillStyle = th.tile; g.beginPath(); g.roundRect ? g.roundRect(x, yy, tw, th2, 44) : g.rect(x, yy, tw, th2); g.fill();
    g.fillStyle = th.ink; g.font = font(900, 104); g.fillText(v, x + tw / 2, yy + 140);
    g.fillStyle = th.ink; g.globalAlpha = .75; g.font = font(600, 36); g.fillText(l, x + tw / 2, yy + 200); g.globalAlpha = 1; });
  if (d.prs) { g.fillStyle = col(th.accent); g.font = font(800, 44); g.fillText(`🏆 ${d.prs} ${d.prs === 1 ? 'νέο ρεκόρ' : 'νέα ρεκόρ'}!`, W / 2, 1600); }
  // Πρόγραμμα + υπογραφή
  g.fillStyle = th.ink; g.font = font(700, 42); g.fillText(d.title, W / 2, d.prs ? 1680 : 1660);
  g.globalAlpha = .6; g.font = font(500, 30); g.fillText('Omnisoft Gym', W / 2, H - 90); g.globalAlpha = 1;
  try { return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(), 'image/png')); }
  catch { return withLogo ? storyImage(d, k, false) : null; }   // εξωτερικό λογότυπο χωρίς CORS → χωρίς λογότυπο
}
function storySheet(d) {
  let k = Math.floor(Math.random() * STORY_THEMES.length), blob = null, url = null;
  sheet('Story', `<div class="story-prev"><img id="stImg" alt="Story"></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn secondary grow" id="stNext">🎲 Άλλο στυλ</button>
      <button class="btn grow" id="stShare">${icon('send', 'sm')}Κοινοποίηση</button></div>
    <p class="tiny muted center" style="margin-bottom:0">Στο Instagram διάλεξε «Story» από τη λίστα κοινοποίησης.</p>`, (el, close) => {
    const draw = async () => { $('#stShare', el).disabled = true; blob = await storyImage(d, k);
      if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); $('#stImg', el).src = url; $('#stShare', el).disabled = false; };
    $('#stNext', el).onclick = () => { k++; draw(); };
    $('#stShare', el).onclick = async () => {
      const file = new File([blob], 'proponisi.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: st.cur.gym_name }); } catch {}
      } else { const a = document.createElement('a'); a.href = url; a.download = 'proponisi.png'; document.body.appendChild(a); a.click(); a.remove();
        toast('Η εικόνα αποθηκεύτηκε. Ανέβασέ τη ως story.'); }
    };
    draw();
  });
}

// Κρατήσεις αθλητή
routes.book = async view => {
  const g = st.cur.gym_id, gy = await q(sb.from('gyms').select('book_ahead_days, cancel_hours').eq('id', g).single());
  const ahead = Math.min(28, gy?.book_ahead_days || 14);
  let sel = todayISO(), ss = [], fAct = '';
  view.innerHTML = `<h1>Κλείσε ραντεβού ${help('book')}</h1><div id="mine"></div><div id="strip"></div><div id="acts"></div><div id="list"></div>
    <p class="tiny muted center">Δωρεάν ακύρωση έως ${gy?.cancel_hours ?? 2} ώρες πριν.</p>`;
  const load = async () => { ss = await q(sb.rpc('sessions_for', { p_gym: g, p_from: todayISO(), p_to: addDays(todayISO(), ahead) })); draw(); };
  const act = async (fn, args, msg) => { try { const r = await q(sb.rpc(fn, args)); toast(msg(r)); await load(); } catch {} };
  const mine = x => ['booked', 'attended'].includes(x.my_status);
  const draw = () => {
    const now = Date.now(), up = ss.filter(x => ['booked', 'attended'].includes(x.my_status) && !x.cancelled && new Date(x.ends_at).getTime() > now);
    $('#mine').innerHTML = up.length ? `<h2>Τα ραντεβού μου</h2><div class="card" style="padding:4px 14px">${up.map((x, i) => `
      <div class="row nowrap" style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><span class="ses-dot" style="background:${esc(x.color)}"></span>
        <div class="grow"><b>${esc(x.name)}</b><div class="small muted">${fmtDateDay(athDay(x.starts_at))} · ${hhmm(x.starts_at)}</div></div>
        <button class="icon-btn" data-cal="${x.session_id}" title="Στο ημερολόγιο" aria-label="Στο ημερολόγιο">${icon('cal', 'sm')}</button>
        <button class="btn secondary small" data-cancel="${x.my_booking}">Ακύρωση</button></div>`).join('')}</div>` : '';
    const days = Array.from({ length: ahead + 1 }, (_, i) => addDays(todayISO(), i)), counts = {};
    const visible = x => !x.cancelled && new Date(x.starts_at).getTime() > now && (x.kind !== 'personal' || mine(x) || x.booked < x.capacity);
    ss.forEach(x => { if (visible(x)) { const d = athDay(x.starts_at); counts[d] = (counts[d] || 0) + 1; } });
    $('#strip').innerHTML = `<h2>Ελεύθερες ώρες</h2>` + dayStrip(days, sel, counts);
    // Όλες οι δραστηριότητες σε μία λίστα. Personal = ώρα με μία θέση (οι πιασμένες δεν φαίνονται)
    const dayXs = ss.filter(x => athDay(x.starts_at) === sel && visible(x)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    // Φίλτρο δραστηριότητας (Gym, Personal, Kick box…) για την ημέρα
    const acts = [...new Map(dayXs.map(x => [x.class_type_id, { name: x.name, color: x.color }])).entries()];
    if (fAct && !acts.some(([k]) => k === fAct)) fAct = '';
    $('#acts').innerHTML = acts.length > 1 ? `<div class="chips act-chips"><button class="chip ${fAct ? '' : 'active'}" data-act="">Όλα</button>${acts.map(([k, a]) =>
      `<button class="chip ${fAct === k ? 'active' : ''}" data-act="${k}"><span class="ses-dot" style="background:${esc(a.color)}"></span>${esc(a.name)}</button>`).join('')}</div>` : '';
    const xs = dayXs.filter(x => !fAct || x.class_type_id === fAct);
    const free = x => x.capacity - x.booked;
    const sub = x => x.kind === 'personal' ? (mine(x) ? 'δικό σου' : 'ελεύθερο') : (free(x) <= 0 ? 'πλήρες' : free(x) + (free(x) === 1 ? ' ελεύθερη θέση' : ' ελεύθερες θέσεις'));
    const btn = x => mine(x) ? `<button class="btn secondary small" data-cancel="${x.my_booking}">${icon('check', 'sm')}Κλεισμένο</button>`
      : free(x) <= 0 ? `<button class="btn ghost small" disabled>Πλήρες</button>`
      : `<button class="btn small" data-book="${x.session_id}">Κράτηση</button>`;
    $('#list').innerHTML = xs.length ? `<div class="card" style="padding:4px 14px">${xs.map((x, i) => `
        <div class="row nowrap" style="padding:12px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><span class="ses-time">${hhmm(x.starts_at)}</span>
          <span class="ses-dot" style="background:${esc(x.color)}"></span><div class="grow" style="min-width:0"><b>${esc(x.name)}</b>
          <div class="small muted">${x.coach_name ? esc(x.coach_name) + ' · ' : ''}${sub(x)}</div></div>${btn(x)}</div>`).join('')}</div>`
      : `<div class="card empty">${icon('cal')}<p>Δεν υπάρχουν ελεύθερες ώρες αυτή την ημέρα.</p></div>`;
    $$('#strip [data-day]').forEach(b => b.onclick = () => { sel = b.dataset.day; draw(); });
    $$('#acts [data-act]').forEach(b => b.onclick = () => { fAct = b.dataset.act; draw(); });
    $$('[data-book]', view).forEach(b => b.onclick = async () => { const x = ss.find(y => y.session_id === b.dataset.book);
      try { await q(sb.rpc('book_session', { p_session: x.session_id })); toast('Η θέση σας κλείστηκε ✓'); calSheet(x); await load(); } catch {} });
    $$('[data-cal]', view).forEach(b => b.onclick = () => calSheet(ss.find(y => y.session_id === b.dataset.cal)));
    $$('[data-cancel]', view).forEach(b => b.onclick = async () => { let ci; try { ci = await q(sb.rpc('cancel_info', { p_booking: b.dataset.cancel })); } catch { return; }
      const x = ss.find(y => y.my_booking === b.dataset.cancel);
      const txt = !ci.late ? 'Δωρεάν ακύρωση.'
        : ci.charge ? `Η ακύρωση γίνεται λιγότερο από ${ci.hours} ώρες πριν, οπότε θα χρεωθεί μία επίσκεψη.`
        : `Η ακύρωση γίνεται λιγότερο από ${ci.hours} ώρες πριν. Δεν θα χρεωθείς: σου μένουν ${ci.free_left} ${ci.free_left === 1 ? 'δωρεάν ακύρωση' : 'δωρεάν ακυρώσεις'} αυτόν τον μήνα.`;
      sheet(x ? `${x.name} · ${hhmm(x.starts_at)}` : 'Κράτηση', `${x ? `<p class="small muted" style="margin-top:0">${fmtDateDay(athDay(x.starts_at))} · ${hhmm(x.starts_at)}–${hhmm(x.ends_at)}${x.coach_name ? ' · ' + esc(x.coach_name) : ''}</p>` : ''}
        ${x ? `<button class="btn secondary block" data-calx>${icon('cal', 'sm')}Προσθήκη στο ημερολόγιο</button>` : ''}
        <button class="btn danger block" data-cx style="margin-top:8px">${ci.charge ? 'Ακύρωση με χρέωση' : 'Ακύρωση κράτησης'}</button>
        <p class="tiny muted center" style="margin-bottom:0">${esc(txt)}</p>`, (el, close) => {
        const cb = $('[data-calx]', el); if (cb) cb.onclick = () => { close(); calSheet(x); };
        $('[data-cx]', el).onclick = () => { close(); act('cancel_booking', { p_booking: b.dataset.cancel }, r => r.charged ? 'Ακυρώθηκε · χρεώθηκε επίσκεψη' : 'Η κράτηση ακυρώθηκε'); }; }); });
  };
  await load();
};

// =====================================================================
// Συνδρομές (ιδιοκτήτης)
// =====================================================================
function memState(ms) {   // κατάσταση στον client για τον αθλητή
  const t = todayISO();
  const valid = ms.filter(s => s.status === 'active' && s.start_date <= t && (!s.end_date || s.end_date >= t) && (s.kind === 'time' || s.visits_used < s.visits_total))
    .sort((a, b) => (a.end_date || '9999').localeCompare(b.end_date || '9999'));   // τρέχουσα = αυτή που λήγει πρώτη
  const cur = valid[0] || ms.find(s => s.status === 'frozen') || ms.filter(s => s.status !== 'cancelled')[0];
  // «Ενεργή έως»: συνεχόμενες προπληρωμένες χρονικές συνδρομές με ίδιες δραστηριότητες (ίδιο με cover_until στη βάση)
  let until = cur?.end_date || null; const next = [];
  if (cur && cur.kind === 'time' && cur.status === 'active' && until) {
    const sameActs = (a, b) => !a?.length || !b?.length || (a.length === b.length && a.every(x => b.includes(x)));
    for (;;) {
      const n = ms.filter(s => s.id !== cur.id && s.status === 'active' && s.kind === 'time' && s.end_date > until
        && s.start_date <= addDays(until, 1) && sameActs(s.activity_ids, cur.activity_ids))
        .sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
      if (!n) break;
      until = n.end_date;
    }
    ms.filter(s => s.id !== cur.id && s.status === 'active' && s.kind === 'time' && s.start_date > cur.start_date && s.end_date <= until
      && sameActs(s.activity_ids, cur.activity_ids)).sort((a, b) => a.start_date.localeCompare(b.start_date)).forEach(s => next.push(s));
  }
  return { cur, valid: valid.length > 0, until, next };
}
routes.plans = async view => {
  view.innerHTML = `<div class="head-row"><h1>Πακέτα</h1>${has('shop') ? `<a class="btn secondary small" href="#/shop">${icon('bag', 'sm')}Βιτρίνα</a>` : ''}</div>
    <p class="small muted" style="margin:-4px 0 10px">Τα πακέτα που πουλάτε (τιμοκατάλογος). Τυπώνονται για να τα δίνετε σε αθλητές.</p><div id="sc"></div>`;
  await SUBS.plans($('#sc'));
};
routes.subs = async (view, sub) => {
  sub = sub === 'payments' ? 'payments' : 'status';
  view.innerHTML = `<div class="head-row"><h1>Ταμείο ${help('subs')}</h1></div>
    <div class="seg">${[['status', 'Συνδρομές'], ['payments', 'Πληρωμές']].map(([k, l]) =>
      `<button data-s="${k}" class="${k === sub ? 'active' : ''}">${l}</button>`).join('')}</div>
    <p class="small muted" style="margin:-4px 0 10px">${{ status: 'Ποιος έχει ενεργή συνδρομή, ποιος λήγει και ποιος χρωστάει. Πατήστε αθλητή για ανανέωση ή πληρωμή.',
      payments: 'Τι εισπράχθηκε κάθε μήνα, ανά τρόπο πληρωμής και ανά ημέρα.' }[sub]}</p><div id="sc"></div>`;
  $$('[data-s]', view).forEach(b => b.onclick = () => location.hash = '#/subs/' + b.dataset.s);
  await SUBS[sub]($('#sc'));
};
const SUBS = {
  async load() {
    const g = st.cur.gym_id;
    const [status, members, plans, mems, pays] = await Promise.all([
      q(sb.rpc('sub_status', { p_gym: g })),
      q(sb.from('gym_members').select('id, full_name, email, phone').eq('gym_id', g).eq('is_athlete', true).eq('status', 'active').order('full_name')),
      q(sb.from('membership_plans').select('*').eq('gym_id', g).order('sort_order')),
      q(sb.from('memberships').select('*').eq('gym_id', g).order('start_date', { ascending: false })),
      q(sb.from('payments').select('*').eq('gym_id', g).order('paid_on', { ascending: false }))
    ]);
    const bal = {};
    mems.filter(m => m.status !== 'cancelled').forEach(m => bal[m.member_id] = (bal[m.member_id] || 0) + +m.price);
    pays.forEach(p => bal[p.member_id] = (bal[p.member_id] || 0) - +p.amount);
    return { status: Object.fromEntries(status.map(s => [s.member_id, s])), members, plans, mems, pays, bal };
  },
  async status(el) {
    const D = await SUBS.load(), month = todayISO().slice(0, 7);
    const cnt = k => D.members.filter(m => (D.status[m.id]?.status || 'none') === k).length;
    const debt = Object.values(D.bal).filter(v => v > 0.009).reduce((a, v) => a + v, 0);
    const income = D.pays.filter(p => p.paid_on.startsWith(month)).reduce((a, p) => a + +p.amount, 0);
    let filter = 'all', search = '', FX = { plan: '', ends: '', debt: '' };
    const passFX = m => { const s = D.status[m.id] || {}, b = D.bal[m.id] || 0;
      if (FX.plan && s.plan_name !== FX.plan) return false;
      if (FX.ends && !(s.end_date && s.end_date >= todayISO() && s.end_date <= addDays(todayISO(), +FX.ends))) return false;
      if (FX.debt && !(b > +FX.debt)) return false;
      return true; };
    // Τα νούμερα είναι κουμπιά: εισπράξεις → Πληρωμές, τα υπόλοιπα φιλτράρουν τη λίστα
    el.innerHTML = `<div class="kpis kpi-btns">
        <a class="kpi accent" href="#/subs/payments"><b>${money(income)}</b><span>εισπράξεις ${MONTHS[+month.slice(5) - 1].toLowerCase()} ›</span></a>
        <button class="kpi" data-kf="debt"><b style="color:${debt ? 'var(--bad)' : 'inherit'}">${money(debt)}</b><span>οφειλές</span></button>
        <button class="kpi" data-kf="act"><b>${cnt('active') + cnt('expiring')}</b><span>ενεργές</span></button>
        <button class="kpi" data-kf="gone"><b style="color:${cnt('expired') ? 'var(--bad)' : 'inherit'}">${cnt('expired') + cnt('none')}</b><span>ληγμένες / χωρίς</span></button></div>
      ${!D.plans.length ? `<div class="card" style="border-color:var(--warn-line);background:var(--warn-soft)">Ορίστε πρώτα τα <a href="#/plans">πακέτα</a> της σχολής.</div>` : ''}
      <div class="row nowrap" style="gap:8px;margin-bottom:10px"><div class="search grow" style="margin:0">${icon('search', 'sm')}<input id="q" placeholder="Αναζήτηση αθλητή"></div><span id="fxB" class="fxb"></span></div>
      <div class="chips" id="flt">${[['all', 'Όλοι', D.members.length, 'b-muted'], ['expiring', 'Λήγουν', cnt('expiring'), 'b-warn'],
        ['expired', 'Ληγμένες', cnt('expired'), 'b-bad'], ['debt', 'Οφειλή', D.members.filter(m => D.bal[m.id] > 0.009).length, 'b-bad'],
        ['none', 'Χωρίς', cnt('none'), 'b-muted'], ['frozen', 'Πάγωμα', cnt('frozen'), 'b-info']].map(([k, l, n, c]) =>
        `<button class="chip ${k === 'all' ? 'active' : ''}" data-f="${k}">${l} <span class="badge ${c}">${n}</span></button>`).join('')}</div>
      <div class="card rows" id="list"></div>`;
    const draw = () => {
      const xs = D.members.filter(m => { const s = D.status[m.id]?.status || 'none';
        const ok = filter === 'all' ? true : filter === 'debt' ? D.bal[m.id] > 0.009 : filter === 'act' ? ['active', 'expiring'].includes(s)
          : filter === 'gone' ? ['expired', 'none'].includes(s) : s === filter;
        return ok && m.full_name.toLowerCase().includes(search) && passFX(m); });
      $('#fxB').innerHTML = filterBtn('fxBtn', FX);
      $('#fxBtn').onclick = () => filterSheet([
        { k: 'plan', l: 'Πακέτο', opts: [...new Set(Object.values(D.status).map(x => x.plan_name).filter(Boolean))].sort().map(p => [p, p]) },
        { k: 'ends', l: 'Λήγει μέσα σε', opts: [['7', '7 ημέρες'], ['14', '14 ημέρες'], ['30', '30 ημέρες']] },
        { k: 'debt', l: 'Οφειλή πάνω από', opts: [['0', '0 €'], ['50', '50 €'], ['100', '100 €']] }], FX, T => { FX = T; draw(); });
      $('#list').innerHTML = xs.map(m => { const s = D.status[m.id] || { status: 'none' }, [c, l] = SUB[s.status], b = D.bal[m.id] || 0;
        const renew = ['expiring', 'expired', 'none'].includes(s.status);
        return `<div class="mrow" data-m="${m.id}">${avatar(m.full_name, 'sm', m.id)}<div class="grow" style="min-width:0">
          <b class="ellipsis" style="display:block">${esc(m.full_name)}</b>
          <div class="row" style="gap:4px;margin-top:4px"><span class="badge ${c}">${l}</span>${b > 0.009 ? `<span class="badge b-bad">οφειλή ${money(b)}</span>` : ''}
            ${s.status !== 'none' ? `<span class="tiny muted ellipsis">${esc(subLine(s))}</span>` : ''}</div></div>
          ${renew ? `<button class="btn small" data-renew="${m.id}" title="${s.status === 'none' ? 'Νέα συνδρομή' : 'Ανανέωση'}">${icon('plus', 'sm')}<span class="hide-sm">${s.status === 'none' ? 'Νέα' : 'Ανανέωση'}</span></button>` : ''}
          ${b > 0.009 ? `<button class="btn secondary small" data-pay="${m.id}" title="Πληρωμή">${icon('euro', 'sm')}</button>` : ''}</div>`; }).join('')
        || '<div class="empty">Κανένας αθλητής</div>';
      $$('[data-m]').forEach(b => b.onclick = e => { if (e.target.closest('[data-renew],[data-pay]')) return; SUBS.memberSheet(b.dataset.m, D); });
      $$('[data-renew]').forEach(b => b.onclick = () => SUBS.newSheet(b.dataset.renew, D));
      $$('[data-pay]').forEach(b => b.onclick = () => SUBS.paySheet(b.dataset.pay, D));
    };
    $('#q').oninput = e => { search = e.target.value.toLowerCase(); draw(); };
    const setF = f => { filter = filter === f && f !== 'all' ? 'all' : f;
      $$('#flt .chip').forEach(x => x.classList.toggle('active', x.dataset.f === filter));
      $$('[data-kf]', el).forEach(x => x.classList.toggle('sel', x.dataset.kf === filter)); draw(); };
    $$('#flt .chip').forEach(c => c.onclick = () => setF(c.dataset.f));
    $$('[data-kf]', el).forEach(c => c.onclick = () => setF(c.dataset.kf));
    draw();
  },
  // Ενιαίο «Συνδρομή & πληρωμές»: κατάσταση/υπόλοιπο, 2 μεγάλα κουμπιά, ιστορικό κινήσεων με υπόλοιπο
  memberSheet(id, D) {
    const m = D.members.find(x => x.id === id), s = D.status[id] || { status: 'none' }, b = D.bal[id] || 0;
    const ms = D.mems.filter(x => x.member_id === id), ps = D.pays.filter(x => x.member_id === id);
    const cur = memState(ms).cur;
    const rows = [...ms.filter(x => x.status !== 'cancelled').map(x => ({ d: x.start_date, t: x.plan_name,
        sub: `${fmtDate(x.start_date)}${x.end_date ? ' – ' + fmtDate(x.end_date) : ''}${x.kind === 'visits' ? ` · ${x.visits_used}/${x.visits_total} επισκέψεις` : ''}${x.status === 'frozen' ? ' · σε πάγωμα' : ''}${x.notes ? ' · ' + x.notes : ''}`, dr: +x.price, cr: 0 })),
      ...ps.map(x => ({ d: x.paid_on, t: 'Πληρωμή · ' + METHOD[x.method], sub: fmtDate(x.paid_on) + (x.notes ? ' · ' + x.notes : ''), dr: 0, cr: +x.amount, pid: x.id }))]
      .sort((a, c) => a.d.localeCompare(c.d) || c.dr - a.dr);
    let run = 0; rows.forEach(r => { run += r.dr - r.cr; r.bal = run; });
    const debt = b > 0.009;
    sheet(m.full_name, `
      <div class="card sub-head ${debt ? 'debt' : ''}"><span class="badge ${SUB[s.status][0]}">${SUB[s.status][1]}</span>
        <div class="sub-big" style="color:${debt ? 'var(--bad)' : 'var(--ok)'}">${debt ? 'Χρωστάει ' + money(b) : b < -0.009 ? 'Προπληρωμή ' + money(-b) : 'Εξοφλημένος'}</div>
        <div class="small muted">${esc(subLine(s))}</div></div>
      <div class="sub-acts" style="margin-bottom:14px"><button class="btn big-btn" data-a="new">${icon('plus', 'sm')}${cur ? 'Ανανέωση' : 'Νέα συνδρομή'}</button>
        <button class="btn ${debt ? '' : 'secondary'} big-btn" data-a="pay">${icon('euro', 'sm')}Πληρωμή</button></div>
      <h2 style="margin:0 0 6px">Ιστορικό</h2>
      ${rows.length ? `<div class="ledger"><div class="lg-h"><span>Κίνηση</span><span>Ποσό</span><span>Υπόλοιπο</span></div>
        ${rows.slice().reverse().map(r => `<div class="lg-r ${r.pid ? 'tap' : ''}" ${r.pid ? `data-delpay="${r.pid}"` : ''}><span><b>${esc(r.t)}</b><small>${esc(r.sub)}</small></span>
          <span class="${r.cr ? 'ok' : ''}">${r.cr ? '−' + money(r.cr) : '+' + money(r.dr)}</span><b>${money(r.bal)}</b></div>`).join('')}</div>
        <p class="tiny muted">Η συνδρομή προσθέτει στο υπόλοιπο, η πληρωμή (πράσινο) αφαιρεί. Πατήστε μια πληρωμή για διαγραφή.</p>`
        : '<div class="card empty">Καμία κίνηση ακόμα</div>'}
      <div class="row center" style="gap:18px;margin-top:10px">
        ${cur && cur.status !== 'cancelled' ? `<button class="linkbtn small" data-a="freeze">${cur.status === 'frozen' ? 'Ξεπάγωμα' : 'Πάγωμα'} συνδρομής</button>
          <button class="linkbtn small" data-a="cancel" style="color:var(--bad)">Ακύρωση συνδρομής</button>` : ''}
        </div>
      ${contactBtns(m)}`, (el, close) => {
      const first = voc(m.full_name);
      contactBind(el, m, debt ? `Γεια σου ${first}! Σου θυμίζω ότι υπάρχει υπόλοιπο ${money(b)} για τη συνδρομή σου. Μπορείς να το τακτοποιήσεις στην επόμενη επίσκεψή σου.`
        : ['expiring', 'expired'].includes(s.status) && s.end_date ? `Γεια σου ${first}! Η συνδρομή σου ${s.status === 'expired' ? 'έληξε' : 'λήγει'} στις ${fmtDate(s.end_date)}. Θέλεις να την ανανεώσουμε;`
        : `Γεια σου ${first}! `, close);
      $('[data-a="new"]', el).onclick = () => { close(); SUBS.newSheet(id, D); };
      $('[data-a="pay"]', el).onclick = () => { close(); SUBS.paySheet(id, D); };
      const fz = $('[data-a="freeze"]', el);
      if (fz) fz.onclick = async () => { await q(sb.rpc('freeze_membership', { p_id: cur.id, p_freeze: cur.status !== 'frozen' })); close();
        toast(cur.status === 'frozen' ? 'Η λήξη μετατέθηκε κατά τις ημέρες παγώματος' : 'Η συνδρομή πάγωσε'); route(); };
      const cn = $('[data-a="cancel"]', el);
      if (cn) cn.onclick = () => { close(); confirmSheet('Ακύρωση συνδρομής', `${cur.plan_name}: η συνδρομή ακυρώνεται και δεν μετράει στο υπόλοιπο.`, 'Ακύρωση συνδρομής', async () => {
        await q(sb.from('memberships').update({ status: 'cancelled' }).eq('id', cur.id)); route(); }, true); };
      $$('[data-delpay]', el).forEach(bt => bt.onclick = () => { close(); confirmSheet('Διαγραφή πληρωμής', 'Η πληρωμή θα διαγραφεί οριστικά.', 'Διαγραφή', async () => {
        await q(sb.from('payments').delete().eq('id', bt.dataset.delpay)); route(); }, true); });
    });
  },
  newSheet(id, D) {
    const m = D.members.find(x => x.id === id), plans = D.plans.filter(p => p.active);
    if (!plans.length) { toast('Ορίστε πρώτα πακέτα', true); location.hash = '#/plans'; return; }
    const last = D.mems.find(x => x.member_id === id && x.status !== 'cancelled');
    const def = plans.find(p => p.id === last?.plan_id) || plans[0];
    sheet('Συνδρομή · ' + m.full_name, `<form id="nf">
      <div class="field"><label>Πακέτο</label><select name="plan">${plans.map(p => `<option value="${p.id}" ${p.id === def.id ? 'selected' : ''}>${esc(p.name)} · ${money(p.price)}</option>`).join('')}</select></div>
      <div class="form-grid"><div class="field"><label>Έναρξη</label>${dateField('nstart', '')}<div class="tiny muted" style="margin-top:4px">Κενό = αμέσως ή μετά τη λήξη της τρέχουσας</div></div>
        <div class="field"><label>Τιμή (€)</label><input name="price" type="number" step="0.01" inputmode="decimal" value="${def.price}"></div></div>
      <div class="form-grid"><div class="field"><label>Πληρώθηκαν τώρα (€)</label><input name="paid" type="number" step="0.01" inputmode="decimal" value="${def.price}"></div>
        <div class="field"><label>Τρόπος</label><select name="method">${Object.entries(METHOD).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
      <div class="field"><label>Σημείωση</label><input name="notes" placeholder="π.χ. έκπτωση φοιτητή"></div>
      <button class="btn block">Καταχώρηση</button></form>`, (el, close) => {
      bindDate('nstart'); $('[data-show="nstart"]', el).textContent = 'Αυτόματα';
      const f = $('#nf', el);
      f.plan.onchange = () => { const p = plans.find(x => x.id === f.plan.value); f.price.value = p.price; f.paid.value = p.price; };
      f.price.oninput = () => { f.paid.value = f.price.value; };
      f.onsubmit = async e => { e.preventDefault();
        try { await q(sb.rpc('new_membership', { p_member: id, p_plan: f.plan.value, p_start: $('#nstart').value || null,
            p_price: num(f.price.value), p_paid: num(f.paid.value) || 0, p_method: f.method.value, p_notes: f.notes.value || null }));
          close(); toast('Η συνδρομή καταχωρήθηκε'); route(); } catch {} };
    });
  },
  paySheet(id, D) {
    const m = D.members.find(x => x.id === id), b = Math.max(0, D.bal[id] || 0);
    const cur = memState(D.mems.filter(x => x.member_id === id)).cur;
    sheet('Πληρωμή · ' + m.full_name, `<form id="pf">${b > 0.009 ? `<p>Οφειλή: <b style="color:var(--bad)">${money(b)}</b></p>` : ''}
      <div class="form-grid"><div class="field"><label>Ποσό (€)</label><input name="amount" type="number" step="0.01" inputmode="decimal" required value="${b ? b.toFixed(2) : ''}"></div>
        <div class="field"><label>Τρόπος</label><select name="method">${Object.entries(METHOD).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field"><label>Ημερομηνία</label>${dateField('pdate', todayISO())}</div></div>
      <div class="field"><label>Σημείωση</label><input name="notes"></div>
      <p class="tiny muted">Η εφαρμογή καταγράφει την πληρωμή. Η απόδειξη εκδίδεται από το σύστημα τιμολόγησης της σχολής.</p>
      <button class="btn block">Καταχώρηση πληρωμής</button></form>`, (el, close) => {
      bindDate('pdate');
      $('#pf', el).onsubmit = async e => { e.preventDefault(); const f = e.target;
        try { await q(sb.from('payments').insert({ gym_id: st.cur.gym_id, member_id: id, membership_id: cur?.id || null, amount: num(f.amount.value),
            method: f.method.value, paid_on: $('#pdate').value || todayISO(), notes: f.notes.value || null }));
          close(); toast('Η πληρωμή καταχωρήθηκε'); route(); } catch {} };
    });
  },
  async payments(el) {
    const D = await SUBS.load();
    const allNames = Object.fromEntries((await q(sb.from('gym_members').select('id, full_name').eq('gym_id', st.cur.gym_id))).map(m => [m.id, m.full_name]));
    // Περίοδος: Εβδομάδα / Μήνας / Έτος με βελάκια. Οι τρόποι πληρωμής λειτουργούν και ως φίλτρο.
    let per = store.get('pay_per') || 'm', anchor = todayISO(), meth = '', FP = { plan: '' };
    const memPlan = Object.fromEntries(D.mems.map(m => [m.id, m.plan_name]));
    const range = () => {
      if (per === 'w') { const f = weekStart(anchor); return [f, addDays(f, 6), `${fmtDate(f).slice(0, 5)} – ${fmtDate(addDays(f, 6))}`]; }
      if (per === 'y') { const y = anchor.slice(0, 4); return [y + '-01-01', y + '-12-31', y]; }
      const ym = anchor.slice(0, 7), d = new Date(ym + '-01T12:00:00'); d.setMonth(d.getMonth() + 1); d.setDate(0);
      return [ym + '-01', isoOf(d), `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`];
    };
    const shift = k => { const d = new Date(anchor + 'T12:00:00');
      if (per === 'w') d.setDate(d.getDate() + 7 * k); else if (per === 'y') d.setFullYear(d.getFullYear() + k); else { d.setDate(15); d.setMonth(d.getMonth() + k); }
      anchor = isoOf(d); };
    el.innerHTML = `<div class="seg mini" id="per" style="margin-bottom:8px">${[['w', 'Εβδομάδα'], ['m', 'Μήνας'], ['y', 'Έτος']].map(([k, l]) =>
        `<button data-p="${k}" class="${per === k ? 'active' : ''}">${l}</button>`).join('')}</div>
      <div class="card row between nowrap" style="padding:8px"><button class="icon-btn" id="pm">${icon('left')}</button>
      <b id="ml" class="center grow"></b><button class="icon-btn" id="nm">${icon('right')}</button></div>
      <div class="row between nowrap" style="margin-bottom:10px"><span class="tiny muted" id="fpL"></span><span id="fpB" class="fxb"></span></div><div id="pc"></div>`;
    const draw = () => {
      const [f, t, lbl] = range(); $('#ml').textContent = lbl;
      $('#nm').disabled = t >= todayISO() && f <= todayISO();
      const all = D.pays.filter(p => p.paid_on >= f && p.paid_on <= t && (!FP.plan || memPlan[p.membership_id] === FP.plan)), tot = all.reduce((a, p) => a + +p.amount, 0);
      $('#fpB').innerHTML = filterBtn('fpBtn', { ...FP, meth });
      $('#fpL').textContent = [FP.plan, meth && METHOD[meth]].filter(Boolean).join(' · ');
      $('#fpBtn').onclick = () => filterSheet([
        { k: 'meth', l: 'Τρόπος πληρωμής', opts: Object.entries(METHOD) },
        { k: 'plan', l: 'Πακέτο', opts: [...new Set(D.mems.map(m => m.plan_name).filter(Boolean))].sort().map(p => [p, p]) }], { ...FP, meth }, T => { meth = T.meth; FP = { plan: T.plan }; draw(); });
      const xs = meth ? all.filter(p => p.method === meth) : all, shown = xs.reduce((a, p) => a + +p.amount, 0);
      const byM = groupBy(all, p => p.method);
      const sold = D.mems.filter(m => m.status !== 'cancelled' && m.start_date >= f && m.start_date <= t);
      $('#pc').innerHTML = `<div class="card"><b style="font-size:26px">${money(meth ? shown : tot)}</b>
          <div class="small muted">${meth ? `${METHOD[meth]} · ${xs.length} πληρωμές από ${money(tot)} συνολικά` : `${all.length} πληρωμές · ${sold.length} νέες συνδρομές`}</div></div>
        ${all.length ? `<div class="card"><div class="row between nowrap"><b>Ανά τρόπο πληρωμής</b>${meth ? '<button class="linkbtn small" data-m="">Όλοι οι τρόποι</button>' : '<span class="tiny muted">πατήστε για φίλτρο</span>'}</div>
          ${[...byM].sort((a, b) => b[1].length - a[1].length).map(([k, ys]) => { const v = ys.reduce((a, p) => a + +p.amount, 0);
          return `<button class="meth-row ${meth === k ? 'on' : ''} ${meth && meth !== k ? 'dim' : ''}" data-m="${meth === k ? '' : k}"><div class="row between small"><span>${METHOD[k]} <span class="muted">· ${ys.length}</span></span><b>${money(v)}</b></div>
          <div class="meter"><i style="width:${tot ? 100 * v / tot : 0}%;background:var(--brand)"></i></div></button>`; }).join('')}</div>` : ''}
        ${xs.length ? [...groupBy(xs.slice().sort((a, b) => b.paid_on.localeCompare(a.paid_on)), p => p.paid_on)].map(([d, ys]) => `<div class="row between nowrap day-head"><b>${fmtDateDay(d)}</b><b>${money(ys.reduce((a, p) => a + +p.amount, 0))}</b></div>
          <div class="card" style="padding:4px 14px">${ys.map((p, i) => `<div class="row nowrap" style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}">
          ${avatar(allNames[p.member_id] || '?', 'sm', p.member_id)}<div class="grow"><b>${esc(allNames[p.member_id] || '')}</b>
          <div class="small muted">${METHOD[p.method]}${p.notes ? ' · ' + esc(p.notes) : ''}</div></div><b>${money(p.amount)}</b></div>`).join('')}</div>`).join('')
          : '<div class="card empty">Καμία πληρωμή</div>'}`;
      $$('[data-m]', el).forEach(b => b.onclick = () => { meth = b.dataset.m; draw(); });
    };
    $$('#per button', el).forEach(b => b.onclick = () => { per = b.dataset.p; store.set('pay_per', per); anchor = todayISO();
      $$('#per button', el).forEach(x => x.classList.toggle('active', x === b)); draw(); });
    $('#pm').onclick = () => { shift(-1); draw(); };
    $('#nm').onclick = () => { shift(1); draw(); };
    draw();
  },
  async plans(el) {
    const [plans, cts] = await Promise.all([q(sb.from('membership_plans').select('*').eq('gym_id', st.cur.gym_id).order('sort_order')),
      q(sb.from('class_types').select('id, name, color').eq('gym_id', st.cur.gym_id).eq('active', true).order('name'))]);
    const ctN = Object.fromEntries(cts.map(c => [c.id, c.name]));
    const actTxt = p => (p.activity_ids?.length ? p.activity_ids.map(i => ctN[i]).filter(Boolean).join(' + ') : 'Όλες οι δραστηριότητες') + (p.weekly_limit ? ` · ${p.weekly_limit}×/εβδ.` : '');
    el.innerHTML = `<div class="row between" style="margin-bottom:12px"><span class="muted small">${plans.filter(p => p.active).length} ενεργά πακέτα</span>
      <div class="row nowrap" style="gap:6px"><button class="btn secondary small" id="jqP">${icon('qr', 'sm')}QR εγγραφής</button><button class="btn secondary small" id="prP">${icon('print', 'sm')}Εκτύπωση</button>
      <button class="btn small" id="np">${icon('plus', 'sm')}Πακέτο</button></div></div>
      <div class="grid cols-2">${plans.map(p => `<button class="card tap list-item" data-p="${p.id}" style="text-align:left;width:100%;${p.active ? '' : 'opacity:.5'}">
        <div class="logo" style="background:var(--brand-soft);color:var(--brand)">${icon(p.kind === 'time' ? 'clock' : 'checkSq')}</div>
        <div class="grow"><b>${esc(p.name)}</b><div class="small muted">${p.kind === 'time' ? `${p.months} ${p.months === 1 ? 'μήνας' : 'μήνες'}` :
          `${p.visits} επισκέψεις${p.valid_days ? ` · ισχύ ${p.valid_days} ημ.` : ''}`}${p.active ? '' : ' · ανενεργό'}</div><div class="tiny muted">${esc(actTxt(p))}</div>${p.description ? `<div class="tiny muted ellipsis">${esc(p.description)}</div>` : ''}</div>
        <b style="font-size:18px">${money(p.price)}</b></button>`).join('') || '<div class="card empty">Κανένα πακέτο ακόμα</div>'}</div>`;
    const edit = p => {
      const isNew = !p; p = p || { kind: 'time', months: 1, price: '', active: true };
      sheet(isNew ? 'Νέο πακέτο' : p.name, `<form id="plf">
        <div class="field"><label>Όνομα</label><input name="name" required value="${esc(p.name || '')}" placeholder="π.χ. Μηνιαίο kickboxing"></div>
        <div class="seg" id="kseg"><button type="button" data-k="time" class="${p.kind === 'time' ? 'active' : ''}">Συνδρομή</button>
          <button type="button" data-k="visits" class="${p.kind === 'visits' ? 'active' : ''}">Επισκέψεις</button></div>
        <div class="form-grid"><div class="field" data-for="time"><label>Μήνες</label><input name="months" type="number" min="1" value="${p.months ?? 1}"></div>
          <div class="field" data-for="visits"><label>Επισκέψεις</label><input name="visits" type="number" min="1" value="${p.visits ?? 10}"></div>
          <div class="field" data-for="visits"><label>Ισχύ (ημέρες, προαιρετικό)</label><input name="valid_days" type="number" min="1" value="${p.valid_days ?? ''}"></div>
          <div class="field"><label>Τιμή (€)</label><input name="price" type="number" step="0.01" inputmode="decimal" required value="${p.price}"></div>
          <div class="field"><label>Φορές/εβδομάδα (προαιρετικό)</label><input name="weekly_limit" type="number" min="1" max="14" value="${p.weekly_limit ?? ''}" placeholder="απεριόριστες"></div></div>
        ${cts.length ? `<label class="tiny">Ισχύει για</label><div class="chips" id="pacts" style="margin-bottom:4px">${cts.map(c =>
          `<button type="button" class="chip ${(p.activity_ids || []).includes(c.id) ? 'active' : ''}" data-pa="${c.id}"><span class="ses-dot" style="background:${esc(c.color)}"></span>${esc(c.name)}</button>`).join('')}</div>
          <p class="tiny muted" style="margin:0 0 10px">Καμία επιλογή = όλες. Π.χ. «Kick box + Pilates» για mix πακέτο.</p>` : ''}
        <div class="field"><label>Περιγραφή (εμφανίζεται στην εκτύπωση)</label><input name="description" value="${esc(p.description || '')}" placeholder="π.χ. Απεριόριστες προπονήσεις σε όλα τα τμήματα"></div>
        <label class="check" style="margin-bottom:14px"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}>Ενεργό (εμφανίζεται στις νέες συνδρομές)</label>
        <button class="btn block">Αποθήκευση</button></form>`, (el2, close) => {
        let kind = p.kind; const f = $('#plf', el2);
        const sync = () => { $$('[data-for]', el2).forEach(x => x.style.display = x.dataset.for === kind ? '' : 'none');
          $$('#kseg button', el2).forEach(x => x.classList.toggle('active', x.dataset.k === kind)); };
        $$('#kseg button', el2).forEach(x => x.onclick = () => { kind = x.dataset.k; sync(); }); sync();
        $$('#pacts .chip', el2).forEach(c => c.onclick = () => c.classList.toggle('active'));
        f.onsubmit = async e => { e.preventDefault();
          const row = { gym_id: st.cur.gym_id, name: f.name.value.trim(), kind, price: num(f.price.value) || 0, active: f.active.checked,
            months: kind === 'time' ? num(f.months.value) : null, visits: kind === 'visits' ? num(f.visits.value) : null,
            valid_days: kind === 'visits' ? num(f.valid_days.value) : null, description: f.description.value.trim() || null,
            weekly_limit: num(f.weekly_limit.value) || null, activity_ids: (() => { const a = $$('#pacts .chip.active', el2).map(c => c.dataset.pa); return a.length ? a : null; })() };
          if (isNew) row.sort_order = plans.length + 1;
          await q(isNew ? sb.from('membership_plans').insert(row) : sb.from('membership_plans').update(row).eq('id', p.id));
          close(); toast('Αποθηκεύτηκε'); route(); };
      });
    };
    $('#np').onclick = () => edit(null);
    $('#prP').onclick = () => printPlans(plans.filter(p => p.active));
    $('#jqP').onclick = joinQrSheet;
    $$('[data-p]').forEach(b => b.onclick = () => edit(plans.find(p => p.id === b.dataset.p)));
  }
};

// ---------- QR εγγραφής αθλητών ----------
let qrLib = null;
function loadQR() {
  if (window.qrcode) return Promise.resolve();
  return qrLib || (qrLib = new Promise((res, rej) => { const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js'; sc.onload = res;
    sc.onerror = () => { qrLib = null; rej(new Error('QR')); }; document.head.appendChild(sc); }));
}
const joinUrl = code => location.origin + location.pathname + '?join=' + code;
function qrDataUrl(text, cell = 8) { const qr = window.qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createDataURL(cell, 2); }
async function gymJoin() {
  const [g] = await Promise.all([q(sb.from('gyms').select('id, name, join_code, join_enabled').eq('id', st.cur.gym_id).single()), loadQR().catch(() => {})]);
  return g;
}
async function joinQrSheet() {
  let g; try { g = await gymJoin(); } catch { return; }
  if (!window.qrcode) return toast('Δεν φόρτωσε το QR, δοκιμάστε ξανά', true);
  const owner = st.cur.is_owner;
  sheet('QR εγγραφής αθλητών', `<div class="center"><img class="join-qr" id="jqImg" alt="QR εγγραφής" src="${qrDataUrl(joinUrl(g.join_code))}"></div>
    <p class="small center" style="margin:8px 0 2px">Ο αθλητής σκανάρει με την κάμερα του κινητού, φτιάχνει λογαριασμό και μπαίνει κατευθείαν στο <b>${esc(g.name)}</b>.</p>
    <p class="tiny muted center" id="jqUrl" style="word-break:break-all">${esc(joinUrl(g.join_code))}</p>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn secondary grow" id="jqCopy">Αντιγραφή συνδέσμου</button>
      <button class="btn grow" id="jqPrint">${icon('print', 'sm')}Εκτύπωση</button></div>
    ${owner ? `<button class="btn ghost block" id="jqNew" style="margin-top:8px">Νέος κωδικός</button>
      <p class="tiny muted center" style="margin:4px 0 0">Ο νέος κωδικός ακυρώνει τα παλιά QR (π.χ. αν κυκλοφόρησε εκεί που δεν πρέπει).</p>` : ''}`, (el, close) => {
    $('#jqCopy', el).onclick = async () => { try { await navigator.clipboard.writeText(joinUrl(g.join_code)); toast('Αντιγράφηκε'); } catch { toast('Αντιγράψτε τον σύνδεσμο χειροκίνητα', true); } };
    $('#jqPrint', el).onclick = () => { close(); printJoinPoster(g); };
    if (owner) $('#jqNew', el).onclick = () => confirmSheet('Νέος κωδικός', 'Τα QR που έχετε ήδη τυπώσει θα σταματήσουν να λειτουργούν. Συνέχεια;', 'Νέος κωδικός', async () => {
      g.join_code = await q(sb.rpc('rotate_join_code', { p_gym: g.id }));
      $('#jqImg', el).src = qrDataUrl(joinUrl(g.join_code)); $('#jqUrl', el).textContent = joinUrl(g.join_code); toast('Νέος κωδικός'); });
  });
}
function printJoinPoster(g) {
  $('#printArea')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="printArea"><section class="plpage qrposter">
    <div class="plgym">${esc(g.name)}</div><h1 class="pltitle">Κάνε εγγραφή στην εφαρμογή</h1>
    <img src="${qrDataUrl(joinUrl(g.join_code), 12)}" alt=""><p>Σκάναρε με την κάμερα του κινητού σου, φτιάξε λογαριασμό
    και δες το πρόγραμμά σου, κλείσε θέση στα τμήματα και παρακολούθησε την πρόοδό σου.</p></section></div>`);
  const done = () => { $('#printArea')?.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 200);
}

// ---------- Εκτύπωση τιμοκαταλόγου πακέτων (A4) με στοιχεία γυμναστηρίου ----------
async function printPlans(plans) {
  if (!plans.length) return toast('Δεν υπάρχουν ενεργά πακέτα για εκτύπωση', true);
  const [g, ct] = await Promise.all([q(sb.from('gyms').select('*').eq('id', st.cur.gym_id).single()),
    q(sb.from('class_types').select('name, dropin_price').eq('gym_id', st.cur.gym_id).eq('active', true).order('name')), loadQR().catch(() => {})]);
  const drop = ct.filter(t => t.dropin_price != null);
  sheet('Εκτύπωση πακέτων', `<p class="small muted" style="margin-top:0">Σελίδα A4 με τα ενεργά πακέτα και τα στοιχεία της σχολής
      (από τις Ρυθμίσεις). Για να μη φαίνεται κάποιο πακέτο, κάντε το ανενεργό.</p>
    ${drop.length ? '<label class="check" style="margin-bottom:10px"><input type="checkbox" id="ppD" checked>Τιμές μεμονωμένης προπόνησης ανά τμήμα</label>' : ''}
    ${window.qrcode && g.join_code && g.join_enabled ? '<label class="check" style="margin-bottom:10px"><input type="checkbox" id="ppQ" checked>QR εγγραφής στην εφαρμογή</label>' : ''}
    <div class="field"><label>Τίτλος</label><input id="ppT" value="Πακέτα συνδρομών"></div>
    <div class="field"><label>Σημείωση στο τέλος (προαιρετικά)</label><textarea id="ppN" rows="2" placeholder="π.χ. Οικογενειακή έκπτωση 10% · Δωρεάν δοκιμαστική προπόνηση"></textarea></div>
    ${!g.address && !g.email && !g.website ? `<p class="tiny muted">Συμπληρώστε διεύθυνση, email και ιστοσελίδα στις <a href="#/settings">Ρυθμίσεις</a> για να φαίνονται στο χαρτί.</p>` : ''}
    <button class="btn block" id="ppGo">${icon('print', 'sm')}Εκτύπωση</button>`, (el, close) => {
    $('#ppGo', el).onclick = () => {
      const withQ = $('#ppQ', el)?.checked, withD = $('#ppD', el)?.checked, title = $('#ppT', el).value.trim(), note = $('#ppN', el).value.trim(); close();
      const dur = p => p.kind === 'time' ? `${p.months} ${p.months === 1 ? 'μήνας' : 'μήνες'}` : `${p.visits} ${p.visits === 1 ? 'επίσκεψη' : 'επισκέψεις'}${p.valid_days ? ` · ισχύ ${p.valid_days} ημέρες` : ''}`;
      const contact = [g.address, g.city, g.phone && 'Τηλ. ' + g.phone, g.email, g.website].filter(Boolean);
      $('#printArea')?.remove();
      document.body.insertAdjacentHTML('beforeend', `<div id="printArea"><section class="plpage">
        <header class="plhead">${g.logo_url ? `<img src="${esc(g.logo_url)}" alt="">` : ''}<div><div class="plgym">${esc(g.name)}</div>
          <div class="plcontact">${contact.map(esc).join(' · ')}</div></div></header>
        <h1 class="pltitle">${esc(title || 'Πακέτα συνδρομών')}</h1>
        <table class="pltable"><tbody>${plans.map(p => `<tr><td><b>${esc(p.name)}</b><small>${esc(dur(p))}${p.description ? ' · ' + esc(p.description) : ''}</small></td>
          <td class="plprice">${money(p.price)}</td></tr>`).join('')}</tbody></table>
        ${withD && drop.length ? `<h2 class="plsub">Μεμονωμένη προπόνηση</h2><table class="pltable"><tbody>${drop.map(t =>
          `<tr><td><b>${esc(t.name)}</b></td><td class="plprice">${money(t.dropin_price)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${note ? `<div class="plnote">${esc(note)}</div>` : ''}
        ${withQ ? `<div class="plqr"><img src="${qrDataUrl(joinUrl(g.join_code), 6)}" alt=""><div><b>Κάνε εγγραφή στην εφαρμογή</b>
          <span>Σκάναρε με την κάμερα του κινητού σου για να δεις το πρόγραμμά σου και να κλείνεις θέση στα τμήματα.</span></div></div>` : ''}
        <footer class="plfoot">Τιμές σε ευρώ · ${fmtDate(todayISO())}</footer></section></div>`);
      const done = () => { $('#printArea')?.remove(); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(() => window.print(), 150);
    };
  });
}

// =====================================================================
// Αθλητής: η κάρτα μου (QR check-in + συνδρομή + πληρωμές)
// =====================================================================
// Έτοιμο μήνυμα από τον αθλητή προς τη σχολή (μπορεί να το αλλάξει πριν το στείλει) → συνομιλία με τη σχολή + push
function askSchool(text) {
  sheet('Μήνυμα στη σχολή', `<textarea id="akT" rows="4" style="width:100%">${esc(text)}</textarea>
    <button class="btn block" id="akS" style="margin-top:10px">${icon('send', 'sm')}Αποστολή</button>
    <p class="tiny muted center" style="margin:6px 0 0">Θα το δει η σχολή στα Μηνύματα και θα σου απαντήσει εκεί.</p>`, (el, close) => {
    $('#akS', el).onclick = async () => { const body = $('#akT', el).value.trim(); if (!body) return; $('#akS', el).disabled = true;
      try { const r = await q(sb.rpc('send_thread_message', { p_gym: st.cur.gym_id, p_body: body, p_member: null }));
        pushNotify({ message_id: r.message_id }); close(); toast('Στάλθηκε στη σχολή'); } catch { $('#akS', el).disabled = false; } };
  });
}
routes.card = async view => {
  const id = st.cur.member_id;
  const [me, ms, ps, plans, cts] = await Promise.all([
    q(sb.from('gym_members').select('full_name').eq('id', id).single()),
    q(sb.from('memberships').select('*').eq('member_id', id).order('start_date', { ascending: false })),
    q(sb.from('payments').select('*').eq('member_id', id).order('paid_on', { ascending: false })),
    q(sb.from('membership_plans').select('*').eq('gym_id', st.cur.gym_id).eq('active', true).order('sort_order').order('price')),
    q(sb.from('class_types').select('id, name').eq('gym_id', st.cur.gym_id))
  ]);
  const { cur, valid, until, next } = memState(ms), msgOn = has('messages');
  const ctN = Object.fromEntries(cts.map(c => [c.id, c.name]));
  const pDur = p => p.kind === 'time' ? `${p.months} ${p.months === 1 ? 'μήνας' : 'μήνες'}` : `${p.visits} ${p.visits === 1 ? 'επίσκεψη' : 'επισκέψεις'}${p.valid_days ? ` · ισχύ ${p.valid_days} ημέρες` : ''}`;
  const bal = ms.filter(m => m.status !== 'cancelled').reduce((a, m) => a + +m.price, 0) - ps.reduce((a, p) => a + +p.amount, 0);
  const left = until ? Math.round((new Date(until + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 864e5) : null;
  const status = !cur ? 'none' : cur.status === 'frozen' ? 'frozen' : !valid ? 'expired'
    : ((left != null && left <= 7) || (cur.kind === 'visits' && cur.visits_total - cur.visits_used <= 2)) ? 'expiring' : 'active';
  view.innerHTML = `<h1>Η συνδρομή μου ${help('mysub')}</h1>
    <div class="card list-item me-head">${avatar(me.full_name, '', st.cur.member_id)}
      <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(me.full_name)}</b><div class="tiny" style="opacity:.75">${esc(st.cur.gym_name)}</div></div></div>
    <div class="card"><div class="row between"><b>Συνδρομή</b><span class="badge ${SUB[status][0]}">${SUB[status][1]}</span></div>
      ${cur ? `<h2 style="margin:10px 0 4px">${esc(cur.plan_name)}</h2>
        ${cur.kind === 'visits' ? `<div class="row between small"><span>Επισκέψεις</span><b>${cur.visits_total - cur.visits_used} από ${cur.visits_total}</b></div>
          <div class="meter" style="margin:6px 0 8px"><i style="width:${100 * (cur.visits_total - cur.visits_used) / cur.visits_total}%;background:var(--brand)"></i></div>` : ''}
        ${until ? `<div class="sub-until">${valid ? 'Ενεργή έως' : 'Έληξε στις'} <b>${fmtDate(until)}</b>${left != null && left >= 0 ? ` <span class="small muted">· απομένουν ${left} ημέρες</span>` : ''}</div>
          <div class="tiny muted" style="margin-top:2px">Τρέχουσα: ${fmtDate(cur.start_date)} – ${fmtDate(cur.end_date)}${next.length ? ` · <button class="linkbtn tiny" id="subNext">+${next.length} ${next.length === 1 ? 'προπληρωμένη' : 'προπληρωμένες'}</button>` : ''}</div>
          ${next.length ? `<div id="subNextL" class="sub-next" hidden>${[cur, ...next].map((x, i) => `<div class="row between small"><span>${i ? '' : '▸ '}${fmtDate(x.start_date)} – ${fmtDate(x.end_date)}</span><span class="muted">${i ? 'προπληρωμένη' : 'τρέχουσα'}</span></div>`).join('')}</div>` : ''}` : ''}
        ${cur.status === 'frozen' ? `<p class="small">Σε πάγωμα από ${fmtDate(cur.frozen_from)}. Η λήξη θα μετατεθεί.</p>` : ''}`
      : '<p class="muted">Δεν υπάρχει συνδρομή. Επικοινωνήστε με τη σχολή.</p>'}
      </div>
    ${bal > 0.009 ? `<div class="card row between nowrap" style="border-color:var(--b-bad);background:var(--bad-soft)">
      <div><b>Υπόλοιπο προς εξόφληση</b><div class="small muted">Εξοφλείται στη σχολή</div></div>
      <span style="font-size:26px;font-weight:800;color:var(--bad)">${money(bal)}</span></div>` : ''}
    ${plans.length ? `<h2>Πακέτα σχολής</h2><div class="pk-grid">${plans.map(p => { const mine = cur && cur.plan_id === p.id;
      return `<div class="pk ${mine ? 'mine' : ''}">
        <div class="pk-top"><span class="pk-ico">${icon(p.kind === 'time' ? 'clock' : 'checkSq', 'sm')}</span>
          <div class="grow" style="min-width:0"><b class="pk-name">${esc(p.name)}</b>
            <div class="pk-meta">${pDur(p)}${p.weekly_limit ? ` · ${p.weekly_limit}×/εβδ.` : ''}${mine ? ' · <b style="color:var(--brand)">το πακέτο σου</b>' : ''}</div></div>
          <div class="pk-price">${money(p.price)}</div></div>
        ${p.description ? `<p class="pk-desc">${esc(p.description)}</p>` : ''}
        <div class="pk-bot"><div class="pk-acts">${(p.activity_ids?.length ? p.activity_ids.map(a => ctN[a]).filter(Boolean) : ['Όλες οι δραστηριότητες']).map(a => `<span>${esc(a)}</span>`).join('')}</div>
          ${msgOn ? `<button class="btn ${mine ? '' : 'secondary'} small" data-want="${p.id}">${mine ? 'Ανανέωση' : 'Το θέλω'}</button>` : ''}</div></div>`; }).join('')}</div>` : ''}
    <div class="card pk-ask"><div class="grow"><b>Ανανέωση ή αλλαγή πακέτου;</b><div class="small muted">${msgOn ? 'Στείλε με ένα πάτημα μήνυμα στη σχολή και θα σε ενημερώσουν.' : 'Μίλησε με τη σχολή.'}</div></div>
      ${msgOn ? `<button class="btn small" id="askRenew">${icon('send', 'sm')}Μήνυμα</button>` : ''}</div>`;
  if ($('#subNext')) $('#subNext').onclick = () => { const l = $('#subNextL'); l.hidden = !l.hidden; };
  if ($('#askRenew')) $('#askRenew').onclick = () => askSchool(cur ? `Γεια σας! Θα ήθελα να ανανεώσω τη συνδρομή μου (${cur.plan_name}).` : 'Γεια σας! Θα ήθελα να ξεκινήσω συνδρομή. Ποιο πακέτο μου προτείνετε;');
  $$('[data-want]', view).forEach(b => b.onclick = () => { const p = plans.find(x => x.id === b.dataset.want), mine = cur && cur.plan_id === p.id;
    askSchool(mine ? `Γεια σας! Θα ήθελα να ανανεώσω τη συνδρομή μου (${p.name}, ${money(p.price)}).` : `Γεια σας! Θα ήθελα το πακέτο «${p.name}» (${money(p.price)}).`); });
};

// =====================================================================
// Βιτρίνα προϊόντων: ο αθλητής βλέπει (χωρίς αγορά), το προσωπικό διαχειρίζεται
// =====================================================================
const prodAvail = p => p.stock === 0 ? '<span class="badge b-bad">Εξαντλήθηκε</span>' : '<span class="badge b-ok">Διαθέσιμο στη σχολή</span>';
const prodImg = (p, cls = '') => p.photo_url ? `<img class="prod-img ${cls}" src="${esc(p.photo_url)}" alt="" loading="lazy">` : `<div class="prod-img ${cls} empty-img">${icon('bag')}</div>`;
routes.shop = async view => {
  if (isStaff(st.cur)) return shopAdmin(view);
  const ps = await q(sb.from('products').select('*').eq('gym_id', st.cur.gym_id).eq('active', true).order('sort_order').order('name'));
  const msgOn = has('messages');
  const want = p => askSchool(p.stock === 0 ? `Γεια σας! Το «${p.name}» θα ξαναέρθει; Θα με ενδιέφερε.` : `Γεια σας! Θα ήθελα το «${p.name}»${p.price != null ? ` (${money(p.price)})` : ''}.`);
  view.innerHTML = `<h1>Βιτρίνα</h1>
    ${ps.length ? `<div class="prod-grid">${ps.map(p => `<div class="card prod">
        <div data-p="${p.id}" class="tap" style="cursor:pointer">${prodImg(p)}</div>
        <div class="prod-body"><b data-p="${p.id}" style="cursor:pointer">${esc(p.name)}</b>${p.price != null ? `<div class="prod-price">${money(p.price)}</div>` : ''}${prodAvail(p)}
          ${msgOn ? `<button class="btn secondary small block" data-want="${p.id}" style="margin-top:2px">${p.stock === 0 ? 'Ρώτα' : 'Το θέλω'}</button>` : ''}</div></div>`).join('')}</div>`
    : '<div class="card empty">Η σχολή δεν έχει προσθέσει ακόμα προϊόντα.</div>'}`;
  $$('[data-want]', view).forEach(b => b.onclick = () => want(ps.find(x => x.id === b.dataset.want)));
  $$('[data-p]', view).forEach(b => b.onclick = () => { const p = ps.find(x => x.id === b.dataset.p);
    sheet(p.name, `${prodImg(p, 'big')}${p.price != null ? `<div class="prod-price" style="font-size:24px;margin:10px 0 4px">${money(p.price)}</div>` : ''}
      <div style="margin:6px 0 10px">${prodAvail(p)}</div>${p.description ? `<p style="white-space:pre-line">${esc(p.description)}</p>` : ''}
      ${msgOn ? `<button class="btn block" id="pWant">${icon('send', 'sm')}${p.stock === 0 ? 'Ρώτα αν θα ξαναέρθει' : 'Το θέλω'}</button>` : '<p class="tiny muted">Για αγορά ρώτα στη σχολή.</p>'}`, (el, close) => {
      if ($('#pWant', el)) $('#pWant', el).onclick = () => { close(); want(p); }; }); });
};
async function shopAdmin(view) {
  const ps = await q(sb.from('products').select('*').eq('gym_id', st.cur.gym_id).order('sort_order').order('name'));
  view.innerHTML = `<div class="head-row"><h1>Βιτρίνα</h1><button class="btn small" id="pNew">${icon('plus', 'sm')}Προϊόν</button></div>
    <p class="small muted" style="margin:-4px 0 10px">Προϊόντα που πουλάτε στη σχολή (ρούχα, γάντια, συμπληρώματα…). Οι αθλητές τα βλέπουν στο μενού «Βιτρίνα», χωρίς αγορά μέσα από την εφαρμογή.</p>
    ${has('shop') ? '' : `<div class="card" style="border-color:var(--warn-line);background:var(--warn-soft)">Η βιτρίνα είναι κλειστή και οι αθλητές δεν τη βλέπουν. Ανοίγει από τις <a href="#/settings">Ρυθμίσεις → Δυνατότητες</a>.</div>`}
    ${ps.length ? `<div class="card rows">${ps.map(p => `<div class="mrow" data-p="${p.id}">${prodImg(p, 'sm')}
      <div class="grow" style="min-width:0"><b class="ellipsis">${esc(p.name)}</b>
        <div class="tiny muted">${p.price != null ? money(p.price) : 'χωρίς τιμή'}${p.stock != null ? ` · απόθεμα ${p.stock}` : ''}</div></div>
      ${!p.active ? '<span class="badge b-muted">κρυφό</span>' : p.stock === 0 ? '<span class="badge b-bad">εξαντλήθηκε</span>' : ''}${icon('right', 'sm')}</div>`).join('')}</div>`
    : '<div class="card empty">Δεν υπάρχουν προϊόντα. Πατήστε «+ Προϊόν».</div>'}`;
  $('#pNew').onclick = () => productSheet(null, ps.length);
  $$('[data-p]', view).forEach(b => b.onclick = () => productSheet(ps.find(x => x.id === b.dataset.p)));
}
function productSheet(p, n = 0) {
  const isNew = !p; p = p || { active: true };
  let photo = p.photo_url || null, blob = null;
  sheet(isNew ? 'Νέο προϊόν' : p.name, `<form id="pf">
    <div class="row nowrap" style="gap:12px;margin-bottom:10px"><div id="pImg">${prodImg({ photo_url: photo }, 'sm')}</div>
      <div class="grow"><button type="button" class="btn secondary small" id="pPh">${icon('camera', 'sm')}${photo ? 'Αλλαγή' : 'Φωτογραφία'}</button>
        <button type="button" class="link-btn small" id="pPhX" ${photo ? '' : 'hidden'}>Αφαίρεση</button></div></div>
    <div class="field"><label>Όνομα</label><input name="name" required value="${esc(p.name || '')}" placeholder="π.χ. Γάντια boxing 12oz"></div>
    <div class="form-grid"><div class="field"><label>Τιμή (€)</label><input name="price" type="number" step="0.01" min="0" inputmode="decimal" value="${p.price ?? ''}"></div>
      <div class="field"><label>Απόθεμα (κενό = δεν μετράω)</label><input name="stock" type="number" min="0" value="${p.stock ?? ''}"></div></div>
    <div class="field"><label>Περιγραφή (προαιρετικά)</label><textarea name="description" rows="3" placeholder="μεγέθη, χρώματα…">${esc(p.description || '')}</textarea></div>
    <label class="check" style="margin:4px 0 14px"><input type="checkbox" name="active" ${p.active !== false ? 'checked' : ''}>Εμφανίζεται στους αθλητές</label>
    <button class="btn block">Αποθήκευση</button>
    ${isNew ? '' : `<button type="button" class="btn secondary block danger-t" id="pDel" style="margin-top:8px">${icon('x', 'sm')}Διαγραφή</button>`}</form>`, (el, close) => {
    const show = () => { $('#pImg', el).innerHTML = prodImg({ photo_url: blob ? URL.createObjectURL(blob) : photo }, 'sm'); $('#pPhX', el).hidden = !(blob || photo); };
    $('#pPh', el).onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async () => { const file = inp.files[0]; if (!file) return;
        try { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
          const M = 1024, k = Math.min(1, M / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
          blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); show(); } catch { toast('Δεν διαβάστηκε η εικόνα', true); } };
      inp.click(); };
    $('#pPhX', el).onclick = () => { blob = null; photo = null; show(); };
    const old = p.photo_url, rmOld = () => { if (old && old !== photo) { const i = old.indexOf('/photos/'); if (i > 0) sb.storage.from('photos').remove([old.slice(i + 8)]).catch(() => {}); } };
    $('#pf', el).onsubmit = async e => { e.preventDefault(); const f = e.target, b = $('button.btn:not(.secondary)', f); b.disabled = true;
      try {
        if (blob) { const path = `${st.cur.gym_id}/products/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.jpg`;
          const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
          if (up.error) throw up.error; photo = sb.storage.from('photos').getPublicUrl(path).data.publicUrl; }
        const row = { name: f.name.value.trim(), price: num(f.price.value), stock: num(f.stock.value), description: f.description.value.trim() || null,
          active: f.active.checked, photo_url: photo };
        if (isNew) await q(sb.from('products').insert({ ...row, gym_id: st.cur.gym_id, sort_order: n }));
        else await q(sb.from('products').update(row).eq('id', p.id));
        rmOld(); close(); toast('Αποθηκεύτηκε'); route();
      } catch (err) { b.disabled = false; if (err?.message) toast(friendly(err.message), true); } };
    const d = $('#pDel', el); if (d) d.onclick = () => { close(); confirmSheet('Διαγραφή προϊόντος', `«${p.name}»: διαγράφεται οριστικά.`, 'Διαγραφή', async () => {
      await q(sb.from('products').delete().eq('id', p.id)); photo = null; rmOld(); toast('Διαγράφηκε'); route(); }, true); };
  });
}
// =====================================================================
// Διαχείριση πλατφόρμας
// =====================================================================
const billRule = b => `${money(b.base_fee ?? b.min_fee ?? 0)} πάγιο${b.included ? ` με ${b.included} αθλητές` : ''} + ${money(b.per_athlete || 0)} ανά ${b.included ? 'επιπλέον ' : ''}ενεργό αθλητή${b.per_athlete_2 != null && +b.per_athlete_2 !== +b.per_athlete ? ` (από τον ${(b.tier1_upto || 50) + 1}ο: ${money(b.per_athlete_2)})` : ''}${+b.cap > 0 ? `, έως ${money(b.cap)}` : ''}.`;
// ---------- Οι φίλοι μου: συστάσεις σχολής σε σχολή ----------
const inviteUrl = code => location.origin + location.pathname + '?ref=' + code;
function inviteSheet(g, email) {
  const url = inviteUrl(g.ref_code);
  const subj = `Πρόσκληση από ${g.name}`;
  const body = `Γεια σου!\n\nΣτη σχολή μας (${g.name}) χρησιμοποιούμε αυτή την εφαρμογή για μέλη, ραντεβού, συνδρομές και προπονήσεις. Νομίζω ότι θα σου φανεί χρήσιμη.\n\nΓράψου από εδώ και διάλεξε πακέτο: ${url}\n\nΜε την εγγραφή έχεις δώρο 1 μήνα δωρεάν ή δωρεάν εισαγωγή των δεδομένων σου.`;
  sheet('Στείλε την πρόσκληση', `${email ? `<p class="small muted" style="margin-top:0">Προς <b>${esc(email)}</b></p>` : ''}
    ${window.qrcode ? `<div style="display:flex;justify-content:center;margin:4px 0 12px"><img src="${qrDataUrl(url, 6)}" alt="QR" style="width:180px;height:180px;image-rendering:pixelated"></div>` : ''}
    <p class="tiny center muted" style="word-break:break-all">${esc(url)}</p>
    ${email ? `<a class="btn block" href="mailto:${esc(email)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}" data-close>${icon('send', 'sm')}Με email</a>` : ''}
    ${navigator.share ? `<button class="btn ${email ? 'secondary ' : ''}block" id="ivS" style="margin-top:8px">${icon('chat', 'sm')}Viber, WhatsApp, Messenger…</button>` : ''}
    <button class="btn secondary block" id="ivC" style="margin-top:8px">Αντιγραφή συνδέσμου</button>`, (el, close) => {
    const s = $('#ivS', el); if (s) s.onclick = () => navigator.share({ title: subj, text: body.replace(url, '').trim(), url }).then(close).catch(() => {});
    $('#ivC', el).onclick = () => navigator.clipboard.writeText(url).then(() => toast('Ο σύνδεσμος αντιγράφηκε'), () => toast(url));
  });
}
// Email πρόσκλησης από την εφαρμογή (Edge Function invite-school, μέσω του SMTP της εφαρμογής)
async function sendInvite(g, id, email) {
  try {
    const { data, error } = await sb.functions.invoke('invite-school', { body: { referral_id: id } });
    if (error) throw error;
    if (data?.status === 'sent') return toast(`Στάλθηκε πρόσκληση στο ${email}`);
    if (data?.status === 'too_soon') return toast('Η πρόσκληση στάλθηκε πριν από λίγο. Δοκίμασε ξανά σε μία ώρα.');
    if (data?.status === 'exists') { toast('Ο φίλος έχει ήδη λογαριασμό στην εφαρμογή. Στείλε του τον σύνδεσμο.'); return inviteSheet(g, email); }
    if (data?.status === 'joined') return toast('Ο φίλος έχει ήδη γραφτεί');
    throw new Error(data?.error || 'invite');
  } catch { toast('Δεν στάλθηκε το email. Στείλε τον σύνδεσμο αλλιώς.', true); inviteSheet(g, email); }
}
const REF_ST = { waiting: ['b-muted', 'Περιμένει'], joined: ['b-info', 'Γράφτηκε'], earned: ['b-ok', '🎁 Κέρδισες 1 μήνα'] };
async function friendsCard(g) {
  loadQR().catch(() => {});
  const draw = async () => {
    const rows = await q(sb.rpc('my_referrals', { p_gym: g.id }));
    $('#frL').innerHTML = rows.length ? `<div class="rows">${rows.map(r => `<div class="mrow" style="cursor:default">${avatar(r.friend_gym || r.email || '?', 'sm')}
      <div class="grow" style="min-width:0"><b class="ellipsis">${esc(r.friend_gym || r.email || 'Από τον σύνδεσμο')}</b>
        <div class="tiny muted">${r.friend_gym && r.email ? esc(r.email) + ' · ' : ''}${fmtDate(r.created_at)}${r.status === 'earned' ? ` · δωρεάν πάγιο στην περίοδο από ${fmtDate(r.free_period)}` : ''}</div></div>
      <span class="badge ${REF_ST[r.status][0]}">${REF_ST[r.status][1]}</span>
      ${r.status === 'waiting' ? `<button class="icon-btn" data-inv="${r.id}" data-em="${esc(r.email || '')}" aria-label="Ξανά πρόσκληση">${icon('send', 'sm')}</button>
        <button class="icon-btn" data-rm="${r.id}" aria-label="Αφαίρεση">${icon('x', 'sm')}</button>` : ''}</div>`).join('')}</div>`
      : '<p class="small muted" style="margin:0">Δεν έχεις στείλει ακόμα πρόσκληση.</p>';
    $$('[data-inv]', $('#frL')).forEach(b => b.onclick = () => sheet('Ξανά πρόσκληση', `<p class="small muted" style="margin-top:0">${esc(b.dataset.em)}</p>
      <button class="btn block" id="rsE">${icon('send', 'sm')}Νέο email πρόσκλησης</button>
      <button class="btn secondary block" id="rsO" style="margin-top:8px">${icon('chat', 'sm')}Αποστολή αλλιώς (Viber, σύνδεσμος…)</button>`, (el, close) => {
      $('#rsE', el).onclick = async () => { close(); await sendInvite(g, b.dataset.inv, b.dataset.em); draw(); };
      $('#rsO', el).onclick = () => { close(); inviteSheet(g, b.dataset.em); }; }));
    $$('[data-rm]', $('#frL')).forEach(b => b.onclick = () => confirmSheet('Αφαίρεση φίλου', 'Το email βγαίνει από τη λίστα σου.', 'Αφαίρεση', async () => {
      await q(sb.rpc('remove_referral', { p_id: b.dataset.rm })); draw(); }, true));
  };
  $('#frF').onsubmit = async e => { e.preventDefault(); const f = e.target, email = f.email.value.trim();
    try { const r = await q(sb.rpc('add_referral', { p_gym: g.id, p_email: email })); f.reset(); await draw();
      if (r.linked) toast(`Η σχολή «${r.friend_gym}» είναι ήδη γραμμένη και μετράει για σένα!`);
      else { await sendInvite(g, r.id, email.toLowerCase()); draw(); } } catch {} };
  $('#frLink').onclick = () => inviteSheet(g, null);
  await draw();
}
const PLAN = { trial: ['b-info', 'Δοκιμαστικό'], basic: ['b-brand', 'Με χρέωση'], pro: ['b-brand', 'Pro'], free: ['b-ok', 'Δωρεάν'] };
const GSTAT = { pending: ['b-warn', 'Σε αναμονή'], active: ['b-ok', 'Ενεργό'], suspended: ['b-bad', 'Σε αναστολή'] };
// =====================================================================
// Μηνύματα: συνομιλίες αθλητή ↔ γυμναστηρίου, ανακοινώσεις, υποστήριξη (ιδιοκτήτες ↔ Omnisoft)
// =====================================================================
const timeAgo = iso => { if (!iso) return ''; const d = new Date(iso), now = new Date(), diff = (now - d) / 60000;
  if (diff < 1) return 'τώρα'; if (diff < 60) return Math.floor(diff) + "'";
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' });
  if (diff < 7 * 1440) return DAYS[d.getDay()] + ' ' + d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' });
  return fmtDate(iso.slice(0, 10)); };
const pushNotify = b => { try { sb.functions.invoke('push', { body: b }).catch(() => {}); } catch {} };
const KIND = { idea: ['b-info', 'Πρόταση'], problem: ['b-bad', 'Πρόβλημα'], question: ['b-muted', 'Ερώτηση'] };

// Αδιάβαστα → σήματα στο μενού και στο εικονίδιο της εφαρμογής
let unreadTimer = null;
async function refreshUnread() {
  if (!st.user) return;
  try {
    const u = await q(sb.rpc('unread_counts', { p_gym: st.cur?.gym_id || null }));
    const msgs = (u.threads || 0) + (u.announcements || 0) + (u.support || 0), adm = u.admin_support || 0;
    st.unread = u;
    $$('[data-badge="messages"]').forEach(b => { b.textContent = msgs > 99 ? '99+' : msgs; b.hidden = !msgs; });
    $$('[data-badge="admin"]').forEach(b => { b.textContent = adm; b.hidden = !adm; });
    if ('setAppBadge' in navigator) (msgs + adm ? navigator.setAppBadge(msgs + adm) : navigator.clearAppBadge()).catch?.(() => {});
  } catch {}
}
function startUnread() {
  refreshUnread();
  if (!unreadTimer) {
    unreadTimer = setInterval(refreshUnread, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshUnread(); });
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'push') { refreshUnread(); if (location.hash.startsWith('#/messages')) route(); } });
  }
}

// ---------- Push ειδοποιήσεις ----------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!window.APP_CONFIG?.vapidPublicKey;
const b64ToU8 = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...b].map(c => c.charCodeAt(0))); };
async function pushState() {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
async function enablePush() {
  let step = 'permission';
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(perm === 'denied' ? 'Οι ειδοποιήσεις είναι μπλοκαρισμένες. Επιτρέψτε τες από τις ρυθμίσεις του browser για αυτή τη σελίδα.' : 'Δεν δόθηκε άδεια για ειδοποιήσεις', true); return false; }
    step = 'service-worker';
    if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('sw.js');
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('service worker timeout')), 8000))]);
    step = 'subscribe';
    const key = b64ToU8(window.APP_CONFIG.vapidPublicKey);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sub.toJSON().keys?.p256dh) { await sub.unsubscribe().catch(() => {}); sub = null; }
    if (!sub) {
      try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); }
      catch (e) {   // παλιά συνδρομή με άλλο κλειδί: την ακυρώνουμε και ξαναδοκιμάζουμε
        const old = await reg.pushManager.getSubscription(); if (!old) throw e;
        await old.unsubscribe(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
    }
    step = 'save';
    const j = sub.toJSON();
    await q(sb.rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: navigator.userAgent.slice(0, 200) }));
    toast('Οι ειδοποιήσεις ενεργοποιήθηκαν'); return true;
  } catch (e) {
    const msg = `${e?.name || ''} ${e?.message || e}`.trim();
    const noService = navigator.brave || /push service|not available|AbortError/i.test(msg);
    sheet('Δεν ενεργοποιήθηκαν οι ειδοποιήσεις', `<p>${noService && step === 'subscribe'
      ? 'Αυτός ο browser δεν έχει υπηρεσία ειδοποιήσεων (συμβαίνει π.χ. στον Brave ή σε browser μέσα από άλλες εφαρμογές). Ανοίξτε την εφαρμογή στον <b>Chrome</b> (Android/υπολογιστής) ή από την αρχική οθόνη στο <b>iPhone</b>.'
      : 'Κάτι δεν πήγε καλά. Δοκιμάστε ξανά σε λίγο ή ανοίξτε την εφαρμογή από την αρχική οθόνη του κινητού.'}</p>
      <p class="tiny muted">Λεπτομέρειες για την υποστήριξη: ${esc(step)} · ${esc(msg).slice(0, 200)}</p>
      <button class="btn block" data-close>Εντάξει</button>`);
    console.warn('enablePush', step, e); return false;
  }
}
// Κάθε φορά που ανοίγει η εφαρμογή: αν υπάρχει άδεια, ανανεώνουμε τη συνδρομή της συσκευής για τον τρέχοντα χρήστη
async function syncPush() {
  try { if ((await pushState()) !== 'on') return; const reg = await navigator.serviceWorker.ready, j = (await reg.pushManager.getSubscription()).toJSON();
    await sb.rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: navigator.userAgent.slice(0, 200) }); } catch {}
}
async function pushBanner(el) {
  const s = await pushState();
  if (s === 'on') { el.innerHTML = ''; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  el.innerHTML = `<div class="card push-card row nowrap">${icon('bell')}<div class="grow small">${
    s === 'denied' ? 'Οι ειδοποιήσεις είναι μπλοκαρισμένες. Επιτρέψτε τες από τις ρυθμίσεις του κινητού για αυτή την εφαρμογή.' :
    s === 'unsupported' ? (ios && !standalone ? 'Για ειδοποιήσεις στο iPhone, βάλτε πρώτα την εφαρμογή στην αρχική οθόνη (Κοινοποίηση → Προσθήκη στην οθόνη Αφετηρίας).' : 'Αυτή η συσκευή δεν υποστηρίζει ειδοποιήσεις.') :
    '<b>Ειδοποιήσεις στο κινητό</b><br>Μάθετε αμέσως για νέα μηνύματα και ανακοινώσεις.'}</div>
    ${s === 'off' ? '<button class="btn small" id="pushOn">Ενεργοποίηση</button>' : ''}</div>`;
  const b = $('#pushOn', el); if (b) b.onclick = async () => { b.disabled = true; if (await enablePush()) el.innerHTML = ''; else b.disabled = false; };
}

// ---------- Κοινό παράθυρο συνομιλίας ----------
async function chatView(view, o) {
  view.innerHTML = `${o.top || `<div class="chat-head row nowrap"><a class="icon-btn" href="${o.back}" aria-label="Πίσω">${icon('left')}</a>
      <div class="grow" style="min-width:0"><b class="ellipsis">${esc(o.title)}</b>${o.sub ? `<div class="tiny muted ellipsis">${o.sub}</div>` : ''}</div>${o.actions || ''}</div>`}
    <div class="chat-list" id="chatList"><div class="empty">Φόρτωση…</div></div>
    ${o.canSend === false ? '' : `<form class="chat-compose" id="chatForm"><textarea name="b" rows="1" maxlength="4000" placeholder="${esc(o.placeholder || 'Γράψτε μήνυμα…')}" required></textarea>
      <button class="btn" aria-label="Αποστολή">${icon('send')}</button></form>`}`;
  let last = '';
  const draw = async () => {
    const rows = await o.load();
    const sig = rows.map(r => r.id).join(); if (sig === last) return; last = sig;
    const list = $('#chatList'); if (!list) return;
    list.innerHTML = rows.length ? rows.map((r, i) => {
      const day = r.created_at.slice(0, 10), newDay = !i || rows[i - 1].created_at.slice(0, 10) !== day;
      return `${newDay ? `<div class="chat-day">${fmtDateDay(day)}</div>` : ''}<div class="bubble ${r.mine ? 'me' : ''}">
        ${!r.mine && r.who ? `<div class="who">${esc(r.who)}</div>` : ''}<div class="txt">${esc(r.body)}</div>
        <div class="when">${new Date(r.created_at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</div></div>`; }).join('')
      : `<div class="empty">${esc(o.empty || 'Κανένα μήνυμα ακόμα')}</div>`;
    window.scrollTo(0, document.body.scrollHeight);
    o.markRead && o.markRead().then(refreshUnread).catch(() => {});
  };
  await draw();
  st.timers.push(setInterval(() => { if (document.visibilityState === 'visible') draw().catch(() => {}); }, 15000));
  const f = $('#chatForm');
  if (f) {
    const ta = $('textarea', f); ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !/android|iphone|ipad/i.test(navigator.userAgent)) { e.preventDefault(); f.requestSubmit(); } };
    f.onsubmit = async e => { e.preventDefault(); const body = ta.value.trim(); if (!body) return; const btn = $('button', f); btn.disabled = true;
      try { await o.send(body); ta.value = ''; ta.style.height = 'auto'; last = ''; await draw(); } catch {} finally { btn.disabled = false; ta.focus(); } };
  }
}

// ---------- Η καρτέλα «Μηνύματα» ----------
routes.messages = async (view, arg = '') => {
  const g = st.cur.gym_id, staff = isStaff(st.cur), owner = st.cur.is_owner;
  // Νήμα / αίτημα υποστήριξης
  if (arg.startsWith('thread-') || arg.startsWith('with-')) return msgThread(view, arg);
  if (arg.startsWith('ticket-')) return supportThread(view, arg.slice(7), '#/messages/support');
  const segs = staff ? [['chats', 'Συνομιλίες'], ['ann', 'Ανακοινώσεις'], ...(owner ? [['support', 'Υποστήριξη']] : [])]
                     : [['chat', 'Με τη σχολή'], ['ann', 'Ανακοινώσεις']];
  const u = st.unread || {};
  let sub = segs.some(s => s[0] === arg) ? arg : (staff ? segs[0][0] : (u.announcements && !u.threads ? 'ann' : 'chat'));
  if (!staff && sub === 'chat') return msgThread(view, 'mine', true);
  if (!staff) { view.innerHTML = athleteMsgTop('ann') + '<div id="mc"></div>'; pushBanner($('#pushBox')); return msgAnnouncements($('#mc'), false); }
  const cnt = { chats: u.threads, ann: u.announcements, support: u.support, chat: u.threads };
  view.innerHTML = `<div class="head-row"><h1>Μηνύματα</h1>${staff && sub === 'ann' ? `<button class="btn small" id="newAnn">${icon('plus', 'sm')}Ανακοίνωση</button>` :
      staff && sub === 'chats' ? `<button class="btn small" id="newChat">${icon('plus', 'sm')}Μήνυμα</button>` :
      sub === 'support' ? `<button class="btn small" id="newTk">${icon('plus', 'sm')}Νέο αίτημα</button>` : ''}</div>
    <div id="pushBox"></div>
    <div class="seg">${segs.map(([k, l]) => `<button data-ms="${k}" class="${k === sub ? 'active' : ''}">${l}${cnt[k] ? ` <span class="nbadge inline">${cnt[k]}</span>` : ''}</button>`).join('')}</div>
    <div id="mc"></div>`;
  pushBanner($('#pushBox'));
  $$('[data-ms]', view).forEach(b => b.onclick = () => location.hash = '#/messages/' + b.dataset.ms);
  const el = $('#mc');
  if (sub === 'chats') return msgInbox(el);
  if (sub === 'ann') return msgAnnouncements(el, staff);
  if (sub === 'support') return supportList(el, '#/messages/ticket-');
};

// Κεφαλίδα «Μηνύματα» του αθλητή (ίδια σε συνομιλία και ανακοινώσεις)
function athleteMsgTop(sub) {
  const u = st.unread || {}, cnt = { chat: u.threads, ann: u.announcements };
  return `<div class="head-row"><h1>Μηνύματα</h1></div><div id="pushBox"></div>
    <div class="seg">${[['chat', 'Με τη σχολή'], ['ann', 'Ανακοινώσεις']].map(([k, l]) =>
      `<a href="#/messages/${k}" class="${k === sub ? 'active' : ''}">${l}${cnt[k] && k !== sub ? ` <span class="nbadge inline">${cnt[k]}</span>` : ''}</a>`).join('')}</div>`;
}

// Λίστα συνομιλιών (προσωπικό)
async function msgInbox(el) {
  const g = st.cur.gym_id, me = st.cur.member_id;
  const [threads, unread] = await Promise.all([
    q(sb.from('gym_threads').select('id, member_id, last_at, last_body, gym_members!inner(full_name)').eq('gym_id', g).order('last_at', { ascending: false }).limit(200)),
    q(sb.from('msg_inbox').select('message_id, gym_messages!inner(thread_id)').eq('member_id', me).is('read_at', null).not('gym_messages.thread_id', 'is', null))]);
  const U = {}; unread.forEach(r => { const t = r.gym_messages?.thread_id; if (t) U[t] = (U[t] || 0) + 1; });
  let search = '';
  el.innerHTML = `${threads.length > 6 ? `<div class="search">${icon('search', 'sm')}<input id="tq" placeholder="Αναζήτηση μέλους"></div>` : ''}<div class="card rows" id="tl"></div>`;
  const draw = () => {
    const list = threads.filter(t => !search || t.gym_members.full_name.toLowerCase().includes(search));
    $('#tl').innerHTML = list.map(t => `<a class="mrow tap" href="#/messages/thread-${t.id}" style="text-decoration:none;color:inherit">${avatar(t.gym_members.full_name, 'sm', t.member_id)}
      <div class="grow" style="min-width:0"><div class="row between nowrap"><b class="ellipsis">${esc(t.gym_members.full_name)}</b><span class="tiny muted">${timeAgo(t.last_at)}</span></div>
      <div class="small ${U[t.id] ? '' : 'muted'} ellipsis">${U[t.id] ? '<b>' : ''}${esc(t.last_body || '')}${U[t.id] ? '</b>' : ''}</div></div>
      ${U[t.id] ? `<span class="nbadge inline">${U[t.id]}</span>` : ''}</a>`).join('')
      || `<div class="empty">Καμία συνομιλία ακόμα.<br><span class="small">Όταν ένας αθλητής στείλει μήνυμα, εμφανίζεται εδώ. Μπορείτε και να γράψετε εσείς σε κάποιον με «Μήνυμα».</span></div>`;
  };
  draw();
  if ($('#tq')) $('#tq').oninput = e => { search = e.target.value.trim().toLowerCase(); draw(); };
  $('#newChat').onclick = () => pickMembers('Μήνυμα σε…', false, ids => { if (ids[0]) location.hash = '#/messages/with-' + ids[0]; });
}

// Επιλογή μελών (ένα ή πολλά)
async function pickMembers(title, multi, done, preset = []) {
  const ms = await q(sb.from('gym_members').select('id, full_name, is_athlete, is_coach, is_owner').eq('gym_id', st.cur.gym_id).eq('status', 'active').neq('id', st.cur.member_id).order('full_name'));
  const sel = new Set(preset);
  sheet(title, `<div class="search">${icon('search', 'sm')}<input id="pmq" placeholder="Αναζήτηση"></div>
    <div class="card rows pick-list" id="pml"></div>${multi ? '<button class="btn block" id="pmOk">Επιλογή</button>' : ''}`, (el, close) => {
    let s = '';
    const draw = () => { $('#pml', el).innerHTML = ms.filter(m => !s || m.full_name.toLowerCase().includes(s)).map(m => `<button type="button" class="mrow tap ${sel.has(m.id) ? 'picked' : ''}" data-pm="${m.id}">
        ${avatar(m.full_name, 'sm', m.id)}<div class="grow" style="text-align:left"><b>${esc(m.full_name)}</b><div class="tiny muted">${m.is_owner ? 'Ιδιοκτήτης' : m.is_coach ? 'Προπονητής' : 'Αθλητής'}</div></div>
        ${multi ? `<span class="pick-dot">${sel.has(m.id) ? icon('check', 'sm') : ''}</span>` : ''}</button>`).join('') || '<div class="empty">Κανένα μέλος</div>';
      $$('[data-pm]', el).forEach(b => b.onclick = () => { const id = b.dataset.pm;
        if (!multi) { close(); return done([id]); } sel.has(id) ? sel.delete(id) : sel.add(id); draw(); $('#pmOk', el).textContent = `Επιλογή (${sel.size})`; }); };
    draw(); $('#pmq', el).oninput = e => { s = e.target.value.trim().toLowerCase(); draw(); };
    if (multi) $('#pmOk', el).onclick = () => { close(); done([...sel]); };
  });
}

// Συνομιλία (αθλητής: η δική του · προσωπικό: με ένα μέλος)
async function msgThread(view, arg, isMine) {
  const g = st.cur.gym_id, me = st.cur.member_id, staff = isStaff(st.cur);
  let threadId = null, memberId = null, title = st.cur.gym_name, sub = '';
  if (arg.startsWith('thread-')) {
    threadId = arg.slice(7);
    const t = (await q(sb.from('gym_threads').select('id, member_id, gym_members!inner(full_name)').eq('id', threadId)))[0];
    if (!t) { location.hash = '#/messages'; return; }
    memberId = t.member_id;
    if (staff && memberId !== me) { title = t.gym_members.full_name; sub = `<a href="#/athlete/${memberId}">Καρτέλα μέλους</a>`; }
  } else if (arg.startsWith('with-')) {
    memberId = arg.slice(5);
    const [m] = await q(sb.from('gym_members').select('id, full_name').eq('id', memberId));
    if (!m) { location.hash = '#/messages'; return; }
    title = m.full_name; sub = `<a href="#/athlete/${memberId}">Καρτέλα μέλους</a>`;
    const t = (await q(sb.from('gym_threads').select('id').eq('gym_id', g).eq('member_id', memberId)))[0];
    threadId = t?.id || null;
  } else {   // ο αθλητής
    memberId = me; sub = 'Το βλέπουν ο ιδιοκτήτης και οι προπονητές';
    const t = (await q(sb.from('gym_threads').select('id').eq('gym_id', g).eq('member_id', me)))[0];
    threadId = t?.id || null;
  }
  const toMember = staff && memberId !== me;
  await chatView(view, {
    title, sub, back: '#/messages',
    top: isMine ? athleteMsgTop('chat') + `<div class="tiny muted chat-note">${sub}</div>` : '',
    placeholder: toMember ? 'Μήνυμα προς ' + title : 'Μήνυμα στη σχολή…',
    empty: toMember ? 'Ξεκινήστε τη συνομιλία' : 'Στείλτε μήνυμα στη σχολή. Θα το δουν ο ιδιοκτήτης και οι προπονητές.',
    load: async () => threadId ? (await q(sb.from('gym_messages').select('id, body, created_at, sender_member, sender_name, from_staff').eq('thread_id', threadId).order('created_at').limit(300)))
      .map(r => ({ ...r, mine: toMember ? r.from_staff : r.sender_member === me, who: toMember ? (r.from_staff ? r.sender_name : '') : (r.from_staff ? r.sender_name : '') })) : [],
    send: async body => { const r = await q(sb.rpc('send_thread_message', { p_gym: g, p_body: body, p_member: toMember ? memberId : null }));
      threadId = r.thread_id; pushNotify({ message_id: r.message_id }); },
    markRead: () => threadId ? sb.rpc('mark_read', { p_gym: g, p_thread: threadId }) : Promise.resolve()
  });  if (isMine && $('#pushBox')) pushBanner($('#pushBox'));
}

// Ανακοινώσεις (προσωπικό: στέλνει και βλέπει όλες · αθλητής: όσες του ήρθαν)
async function msgAnnouncements(el, staff) {
  const g = st.cur.gym_id, me = st.cur.member_id;
  if (!staff) {
    const rows = await q(sb.from('msg_inbox').select('read_at, gym_messages!inner(id, title, body, sender_name, created_at, thread_id)').eq('member_id', me)
      .is('gym_messages.thread_id', null).limit(200));
    rows.sort((a, b) => b.gym_messages.created_at.localeCompare(a.gym_messages.created_at));
    el.innerHTML = `${rows.map(r => annCard(r.gym_messages, !r.read_at)).join('') || '<div class="card empty">Καμία ανακοίνωση ακόμα</div>'}`;
    if (rows.some(r => !r.read_at)) sb.rpc('mark_read', { p_gym: g, p_announcements: true }).then(refreshUnread);
    return;
  }
  const [rows, stats] = await Promise.all([
    q(sb.from('gym_messages').select('id, title, body, sender_name, created_at, audience').eq('gym_id', g).is('thread_id', null).order('created_at', { ascending: false }).limit(100)),
    q(sb.from('msg_inbox').select('message_id, read_at, gym_messages!inner(gym_id, thread_id)').eq('gym_messages.gym_id', g).is('gym_messages.thread_id', null).limit(5000))]);
  const S = {}; stats.forEach(s => { const x = S[s.message_id] || (S[s.message_id] = [0, 0]); x[0]++; if (s.read_at) x[1]++; });
  el.innerHTML = rows.map(m => annCard(m, false, S[m.id], true)).join('') || `<div class="card empty">Καμία ανακοίνωση ακόμα.<br><span class="small">Ενημερώστε όλους τους αθλητές, όσους έχουν κλείσει ένα τμήμα ή συγκεκριμένα μέλη (π.χ. ακύρωση μαθήματος, αλλαγή ωραρίου, tips).</span></div>`;
  $('#newAnn').onclick = () => announceSheet();
  $$('[data-ann]', el).forEach(c => c.onclick = () => annRecipients(rows.find(m => m.id === c.dataset.ann)));
}
function annCard(m, unread, stat, staff) {
  return `<div class="card ann ${unread ? 'unread' : ''}"${staff ? ` data-ann="${m.id}" style="cursor:pointer"` : ''}><div class="row between nowrap"><b>${esc(m.title || 'Ανακοίνωση')}</b><span class="tiny muted">${timeAgo(m.created_at)}</span></div>
    <div class="txt">${esc(m.body)}</div><div class="row between nowrap" style="margin-top:6px"><span class="tiny muted">${esc(m.sender_name || '')}${m.audience ? ' · προς ' + esc(m.audience) : ''}${stat ? ` · διαβάστηκε ${stat[1]}/${stat[0]}` : ''}</span>${staff ? '<span class="tiny" style="color:var(--brand);font-weight:600;white-space:nowrap;margin-left:8px">Παραλήπτες ›</span>' : ''}</div></div>`;
}
// Σε ποιους πήγε μια ανακοίνωση και ποιοι τη διάβασαν
async function annRecipients(m) {
  const rows = await q(sb.from('msg_inbox').select('read_at, member_id, gym_members(full_name, user_id)').eq('message_id', m.id).limit(2000));
  const when = t => new Date(t).toLocaleString('el-GR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const grp = [['Διάβασαν', rows.filter(r => r.read_at)], ['Δεν διάβασαν ακόμα', rows.filter(r => !r.read_at && r.gym_members?.user_id)],
               ['Χωρίς λογαριασμό στην εφαρμογή', rows.filter(r => !r.gym_members?.user_id)]];
  grp.forEach(([, a]) => a.sort((x, y) => (x.gym_members?.full_name || '').localeCompare(y.gym_members?.full_name || '', 'el')));
  sheet(m.title || 'Ανακοίνωση', `<p class="small muted" style="margin-top:0">Στάλθηκε σε ${rows.length} ${rows.length === 1 ? 'μέλος' : 'μέλη'} · ${when(m.created_at)}</p>
    ${grp.filter(([, a]) => a.length).map(([t, a]) => `<h4 style="margin:14px 0 4px">${t} (${a.length})</h4><div class="card rows" style="padding:4px 12px">${a.map(r =>
      `<div class="mrow" style="cursor:default">${avatar(r.gym_members?.full_name || '?', '', r.member_id)}<div class="grow">${esc(r.gym_members?.full_name || '—')}</div>
       <span class="tiny muted nowrap">${r.read_at ? '✓ ' + when(r.read_at) : r.gym_members?.user_id ? 'email / ειδοποίηση' : 'δεν τη βλέπει'}</span></div>`).join('')}</div>`).join('')}
    ${grp[2][1].length ? '<p class="tiny muted">Όσοι δεν έχουν λογαριασμό δεν βλέπουν την ανακοίνωση. Στείλτε τους πρόσκληση από Μέλη → «Χωρίς λογαριασμό».</p>' : ''}`);
}
async function announceSheet(preset = {}) {
  const g = st.cur.gym_id;
  const sess = (await q(sb.rpc('sessions_for', { p_gym: g, p_from: todayISO(), p_to: addDays(todayISO(), 7) }))).filter(s => new Date(s.ends_at || s.starts_at) > new Date() && s.booked > 0);
  let target = preset.session ? 'session' : 'athletes', session = preset.session || null, members = [];
  sheet('Νέα ανακοίνωση', `<div class="field"><label>Προς</label><div class="chips wrap" id="anT">
      ${[['athletes', 'Όλοι οι αθλητές'], ['all', 'Όλα τα μέλη'], ['session', 'Τμήμα'], ['members', 'Επιλεγμένα μέλη']].map(([k, l]) => `<button type="button" class="chip ${k === target ? 'active' : ''}" data-t="${k}">${l}</button>`).join('')}</div></div>
    <div id="anX"></div>
    <div class="field"><label>Τίτλος (προαιρετικά)</label><input id="anTi" maxlength="120" placeholder="π.χ. Αλλαγή ωραρίου" value="${esc(preset.title || '')}"></div>
    <div class="field"><label>Μήνυμα</label><textarea id="anB" rows="4" maxlength="4000" placeholder="Γράψτε την ενημέρωση…">${esc(preset.body || '')}</textarea></div>
    <button class="btn block" id="anGo">${icon('send', 'sm')}Αποστολή</button>
    <p class="tiny muted center" style="margin:6px 0 0">Οι παραλήπτες τη βλέπουν στα Μηνύματα και, αν έχουν ενεργοποιήσει ειδοποιήσεις, στο κινητό τους.</p>`, (el, close) => {
    const drawX = () => {
      const x = $('#anX', el);
      if (target === 'session') x.innerHTML = sess.length ? `<div class="field"><label>Ώρα τμήματος (επόμενες 7 ημέρες, με κρατήσεις)</label><select id="anS">${sess.map(s =>
          `<option value="${s.session_id}" ${s.session_id === session ? 'selected' : ''}>${esc(s.name)} · ${fmtDateDay(public_day(s.starts_at))} ${new Date(s.starts_at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })} · ${s.booked} κρατήσεις</option>`).join('')}</select></div>`
        : '<p class="small muted">Δεν υπάρχουν ώρες με κρατήσεις τις επόμενες 7 ημέρες.</p>';
      else if (target === 'members') x.innerHTML = `<div class="field"><button type="button" class="btn secondary block" id="anM">${members.length ? `Επιλεγμένα: ${members.length}` : 'Επιλογή μελών'}</button></div>`;
      else x.innerHTML = '';
      const s = $('#anS', el); if (s) { session = s.value; s.onchange = () => session = s.value; }
      const mb = $('#anM', el); if (mb) mb.onclick = () => pickMembers('Παραλήπτες', true, ids => { members = ids; drawX(); }, members);
    };
    drawX();
    $$('[data-t]', el).forEach(b => b.onclick = () => { target = b.dataset.t; $$('[data-t]', el).forEach(c => c.classList.toggle('active', c === b)); drawX(); });
    $('#anGo', el).onclick = async () => {
      const body = $('#anB', el).value.trim(); if (!body) return toast('Γράψτε το μήνυμα', true);
      if (target === 'session' && !session) return toast('Διαλέξτε ώρα', true);
      if (target === 'members' && !members.length) return toast('Διαλέξτε μέλη', true);
      const btn = $('#anGo', el); btn.disabled = true;
      try { const r = await q(sb.rpc('send_announcement', { p_gym: st.cur.gym_id, p_body: body, p_title: $('#anTi', el).value.trim() || null,
          p_target: target, p_session: target === 'session' ? session : null, p_members: target === 'members' ? members : null }));
        pushNotify({ message_id: r.message_id }); close(); toast(`Στάλθηκε σε ${r.recipients} ${r.recipients === 1 ? 'μέλος' : 'μέλη'}`);
        if (location.hash === '#/messages/ann') route(); else location.hash = '#/messages/ann';
      } catch { btn.disabled = false; }
    };
  });
}
const public_day = iso => { const d = new Date(iso); return isoOf(d); };

// ---------- Υποστήριξη (ιδιοκτήτης ↔ Omnisoft) ----------
async function supportList(el, hrefPrefix, adminMode) {
  let q0 = sb.from('support_threads').select('id, gym_id, kind, subject, status, last_at, last_body, admin_unread, owner_unread, gyms(name)').order('last_at', { ascending: false }).limit(300);
  if (!adminMode) q0 = q0.eq('gym_id', st.cur.gym_id);
  const rows = await q(q0);
  let flt = 'open';
  el.innerHTML = `${adminMode ? '' : '<p class="small muted" style="margin-top:0">Προτάσεις, προβλήματα ή ερωτήσεις για την εφαρμογή. Απαντά η ομάδα της Omnisoft.</p>'}
    <div class="chips" id="sf"><button class="chip active" data-f="open">Ανοιχτά</button><button class="chip" data-f="closed">Κλειστά</button><button class="chip" data-f="all">Όλα</button></div><div class="card rows" id="sl"></div>`;
  const draw = () => {
    const list = rows.filter(r => flt === 'all' || r.status === flt);
    $('#sl').innerHTML = list.map(r => { const un = adminMode ? r.admin_unread : r.owner_unread;
      return `<a class="mrow tap" href="${hrefPrefix}${r.id}" style="text-decoration:none;color:inherit"><div class="grow" style="min-width:0">
        <div class="row between nowrap"><b class="ellipsis">${un ? '● ' : ''}${esc(r.subject)}</b><span class="tiny muted">${timeAgo(r.last_at)}</span></div>
        <div class="row nowrap" style="gap:6px;margin-top:2px"><span class="badge ${KIND[r.kind][0]}">${KIND[r.kind][1]}</span>${adminMode ? `<span class="tiny muted ellipsis">${esc(r.gyms?.name || '')}</span>` : ''}
          ${r.status === 'closed' ? '<span class="badge b-ok">Κλειστό</span>' : ''}</div>
        <div class="small muted ellipsis">${esc(r.last_body || '')}</div></div></a>`; }).join('') || '<div class="empty">Κανένα αίτημα</div>';
  };
  draw();
  $$('[data-f]', el).forEach(c => c.onclick = () => { flt = c.dataset.f; $$('[data-f]', el).forEach(x => x.classList.toggle('active', x === c)); draw(); });
  const nb = $('#newTk'); if (nb && !adminMode) nb.onclick = () => sheet('Νέο αίτημα υποστήριξης', `<div class="field"><label>Είδος</label><div class="chips" id="tkK">
      ${Object.entries(KIND).map(([k, [, l]], i) => `<button type="button" class="chip ${i === 1 ? 'active' : ''}" data-k="${k}">${l}</button>`).join('')}</div></div>
    <div class="field"><label>Θέμα</label><input id="tkS" maxlength="200" placeholder="Σύντομα, τι αφορά"></div>
    <div class="field"><label>Περιγραφή</label><textarea id="tkB" rows="5" maxlength="4000" placeholder="Περιγράψτε τι θέλετε ή τι συνέβη (σε ποια οθόνη, τι πατήσατε)…"></textarea></div>
    <button class="btn block" id="tkGo">${icon('send', 'sm')}Αποστολή</button>`, (e2, close) => {
    let kind = 'problem';
    $$('[data-k]', e2).forEach(c => c.onclick = () => { kind = c.dataset.k; $$('[data-k]', e2).forEach(x => x.classList.toggle('active', x === c)); });
    $('#tkGo', e2).onclick = async () => { const s = $('#tkS', e2).value.trim(), b = $('#tkB', e2).value.trim();
      if (!s || !b) return toast('Συμπληρώστε θέμα και περιγραφή', true);
      try { const r = await q(sb.rpc('support_new', { p_gym: st.cur.gym_id, p_kind: kind, p_subject: s, p_body: b }));
        pushNotify({ support_message_id: r.message_id }); close(); toast('Το αίτημα στάλθηκε'); location.hash = '#/messages/ticket-' + r.thread_id; } catch {} };
  });
}
async function supportThread(view, id, back, adminMode) {
  const [t] = await q(sb.from('support_threads').select('id, kind, subject, status, gyms(name)').eq('id', id));
  if (!t) { location.hash = back; return; }
  await chatView(view, {
    title: t.subject, sub: `${KIND[t.kind][1]}${adminMode ? ' · ' + esc(t.gyms?.name || '') : ''} · ${t.status === 'open' ? 'Ανοιχτό' : 'Κλειστό'}`, back,
    actions: `<button class="btn secondary small" id="tkSt">${t.status === 'open' ? 'Κλείσιμο' : 'Άνοιγμα'}</button>`,
    placeholder: adminMode ? 'Απάντηση προς τη σχολή…' : 'Γράψτε μήνυμα…',
    load: async () => (await q(sb.from('support_messages').select('id, body, created_at, sender_name, from_admin').eq('thread_id', id).order('created_at')))
      .map(r => ({ ...r, mine: adminMode ? r.from_admin : !r.from_admin, who: r.sender_name })),
    send: async body => { const r = await q(sb.rpc('support_reply', { p_thread: id, p_body: body })); pushNotify({ support_message_id: r.message_id }); },
    markRead: () => sb.rpc('support_update', { p_thread: id, p_read: true })
  });
  $('#tkSt').onclick = async () => { await q(sb.rpc('support_update', { p_thread: id, p_status: t.status === 'open' ? 'closed' : 'open' })); toast('Ενημερώθηκε'); route(); };
}

routes.admin = async (view, sub) => {
  sub = sub || 'gyms';
  if (sub.startsWith('support-')) return supportThread(view, sub.slice(8), '#/admin/support', true);
  const au = st.unread?.admin_support || 0;
  view.innerHTML = `<h1>Διαχείριση</h1>
    <div class="seg">${[['gyms', 'Σχολές'], ['billing', 'Χρεώσεις'], ['support', 'Υποστήριξη'], ['library', 'Ασκήσεις'], ['platform', 'Ρυθμίσεις'], ['admins', 'Admins']].map(([k, l]) =>
      `<button data-s="${k}" class="${k === sub ? 'active' : ''}">${l}${k === 'support' && au ? ` <span class="nbadge inline">${au}</span>` : ''}</button>`).join('')}</div><div id="ac"></div>`;
  $$('[data-s]', view).forEach(b => b.onclick = () => location.hash = '#/admin/' + b.dataset.s);
  await ADMIN[sub]($('#ac'));
};
const ADMIN = {
  async support(el) { await supportList(el, '#/admin/support-', true); },
  async billing(el) {
    let ref = todayISO();
    const load = async () => {
      const rows = await q(sb.rpc('billing_period', { p_ref: ref }));
      const tot = rows.reduce((a, r) => a + +r.amount, 0), ath = rows.reduce((a, r) => a + r.active_athletes, 0), isNow = ref === todayISO();
      el.innerHTML = `<div class="card row between nowrap" style="padding:8px"><button class="icon-btn" id="pm" aria-label="Προηγούμενη περίοδος">${icon('left')}</button>
          <b>${isNow ? 'Τρέχουσες περίοδοι' : 'Περίοδοι που περιέχουν ' + fmtDate(ref)}</b>
          <button class="icon-btn" id="nm" aria-label="Επόμενη περίοδος" ${isNow ? 'disabled' : ''}>${icon('right')}</button></div>
        <div class="kpis"><div class="kpi accent"><b>${money(tot)}</b><span>σύνολο χρεώσεων${isNow ? ' (μέχρι σήμερα)' : ''}</span></div>
          <div class="kpi"><b>${ath}</b><span>ενεργοί αθλητές</span></div><div class="kpi"><b>${rows.filter(r => +r.amount > 0).length}</b><span>σχολές με χρέωση</span></div></div>
        <div class="card" style="padding:4px 14px">${rows.map((r, i) => `<div class="row nowrap" style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}">
          <div class="grow"><b>${esc(r.gym_name)}</b> <span class="badge b-muted">${TIERS[r.tier] || r.tier}</span> <span class="badge ${(PLAN[r.plan] || PLAN.basic)[0]}">${(PLAN[r.plan] || [, r.plan])[1]}</span>
            <div class="small muted">${fmtDate(r.period_from)} – ${fmtDate(addDays(r.period_to, -1))} · ${r.active_athletes} ενεργοί αθλητές</div>
            <div class="tiny muted">πάγιο ${r.referral_free ? `<s>${money(r.base_fee)}</s> 0 € 🎁 σύσταση` : money(r.min_fee)}${r.extra_athletes ? ` + αθλητές ${money(r.athletes_fee)} (${Math.min(r.extra_athletes, r.tier1_upto)} × ${money(r.per_athlete)}${r.extra_athletes > r.tier1_upto ? ` + ${r.extra_athletes - r.tier1_upto} × ${money(r.per_athlete_2)}` : ''})` : ''}${+r.cap > 0 && +r.gross > +r.cap ? ` = ${money(r.gross)} → όριο ${money(r.cap)}` : ''}${['trial', 'free'].includes(r.plan) ? ' · χωρίς χρέωση' : ''}</div>
            ${r.over_tier2 ? '<div class="tiny"><span class="badge b-warn">πάνω από 150 αθλητές · ειδική προσφορά</span></div>' : ''}</div>
          <div style="text-align:right"><b style="font-size:17px">${money(r.amount)}</b><div class="tiny muted">με ΦΠΑ ${money(r.amount * 1.24)}</div></div></div>`).join('') || '<div class="empty">Καμία σχολή</div>'}</div>
        <p class="tiny muted">Κάθε σχολή χρεώνεται ανά περίοδο από την ημέρα έναρξης της συνδρομής της: πάγιο του πακέτου + φθίνουσα χρέωση ανά ενεργό αθλητή (τουλάχιστον μία παρουσία μέσα στην περίοδο). Με 🎁 σύσταση το πάγιο της περιόδου είναι 0 €. Τα ποσά είναι χωρίς ΦΠΑ. Δοκιμαστικά και δωρεάν δεν χρεώνονται.</p>`;
      $('#pm').onclick = () => { ref = addMonths(ref, -1); load(); };
      $('#nm').onclick = () => { const n = addMonths(ref, 1); ref = n >= todayISO() ? todayISO() : n; load(); };
    };
    await load();
  },
  async gyms(el) {
    const [gyms, stats, staff] = await Promise.all([q(sb.from('gyms').select('*').order('created_at', { ascending: false })), q(sb.rpc('admin_gym_stats')),
      q(sb.rpc('admin_gym_staff'))]);
    const S = Object.fromEntries(stats.map(s => [s.gym_id, s])), STF = groupBy(staff, x => x.gym_id);
    let search = '';
    let filter = 'all';
    el.innerHTML = `<div class="kpis">${['pending', 'active', 'suspended'].map(s => `<div class="kpi ${s === 'pending' && gyms.some(g => g.status === s) ? 'accent' : ''}">
      <b>${gyms.filter(g => g.status === s).length}</b><span>${GSTAT[s][1]}</span></div>`).join('')}
      <div class="kpi"><b>${stats.reduce((a, s) => a + s.athletes, 0)}</b><span>αθλητές συνολικά</span></div></div>
      <div class="row nowrap" style="margin-bottom:10px"><div class="search grow" style="margin:0">${icon('search', 'sm')}<input id="gq" placeholder="Αναζήτηση σχολής, ιδιοκτήτη ή email"></div>
        <button class="btn small" id="newGym">${icon('plus', 'sm')}Νέο</button></div>
      <div class="chips" id="flt"><button class="chip active" data-f="all">Όλα</button>${Object.entries(GSTAT).map(([k, [, l]]) => `<button class="chip" data-f="${k}">${l}</button>`).join('')}</div>
      <div class="grid cols-2" id="gl"></div>`;
    const draw = () => {
      const own = g => (STF.get(g.id) || []).filter(x => x.is_owner);
      $('#gl').innerHTML = gyms.filter(g => (filter === 'all' || g.status === filter) &&
          [g.name, g.city, g.email, ...own(g).flatMap(o => [o.full_name, o.email])].join(' ').toLowerCase().includes(search))
        .map(g => { const s = S[g.id] || {}, exp = g.paid_until && g.paid_until < todayISO();
        return `<button class="card tap" data-g="${g.id}" style="text-align:left;width:100%"><div class="list-item">
          <div class="logo" style="background:${esc(g.primary_color)}">${esc(g.name.slice(0, 2).toUpperCase())}</div>
          <div class="grow" style="min-width:0"><b>${esc(g.name)}</b><div class="small muted">${esc(g.city || '—')} · εγγραφή ${fmtDate(g.created_at)}</div>
            ${own(g).map(o => `<div class="small ellipsis" style="margin-top:4px">${esc(o.full_name)}${o.has_account ? '' : ' <span class="badge b-warn">χωρίς λογ.</span>'}</div>
              <div class="small muted ellipsis">${esc(o.email || '')}</div>`).join('')}</div>
          <span class="badge ${GSTAT[g.status][0]}">${GSTAT[g.status][1]}</span></div>
          <div class="row small" style="margin-top:10px;gap:14px"><span><b>${s.athletes ?? 0}</b> αθλητές</span>
            <span><b>${s.sessions_30d ?? 0}</b> προπ. 30ημ.</span><span class="muted">τελ. ${fmtDate(s.last_activity)}</span></div>
          <div class="row" style="margin-top:8px;gap:6px"><span class="badge b-muted">${TIERS[g.tier] || g.tier}</span><span class="badge ${(PLAN[g.plan] || PLAN.basic)[0]}">${(PLAN[g.plan] || [, g.plan])[1]}</span>
            ${g.welcome_offer === 'import' ? '<span class="badge b-warn">θέλει εισαγωγή δεδομένων</span>' : ''}
            <span class="badge ${exp ? 'b-bad' : 'b-muted'}">έως ${fmtDate(g.paid_until)}</span></div></button>`; }).join('') || '<div class="card empty">Καμία σχολή</div>';
      $$('[data-g]').forEach(b => b.onclick = () => ADMIN.gymSheet(gyms.find(g => g.id === b.dataset.g), S[b.dataset.g], STF.get(b.dataset.g) || [], gyms));
    };
    $('#gq').oninput = e => { search = e.target.value.toLowerCase(); draw(); };
    $('#newGym').onclick = () => ADMIN.newGym();
    $$('#flt .chip').forEach(c => c.onclick = () => { filter = c.dataset.f; $$('#flt .chip').forEach(x => x.classList.toggle('active', x === c)); draw(); });
    draw();
  },
  newGym() {
    sheet('Νέα σχολή', `<p class="small muted" style="margin-top:0">Ενεργοποιείται αμέσως, χωρίς αίτηση. Ο ιδιοκτήτης φτιάχνει λογαριασμό
      στην εφαρμογή με <b>το ίδιο email</b> και μπαίνει κατευθείαν ως ιδιοκτήτης.</p>
      <form id="ng"><div class="form-grid">
        <div class="field"><label>Όνομα σχολής</label><input name="name" required></div>
        <div class="field"><label>Πόλη</label><input name="city"></div>
        <div class="field"><label>Ονοματεπώνυμο ιδιοκτήτη</label><input name="owner" required></div>
        <div class="field"><label>Email ιδιοκτήτη</label><input name="email" type="email" required></div>
        <div class="field"><label>Τηλέφωνο</label><input name="phone" type="tel"></div>
        <div class="field"><label>Χρέωση</label><select name="plan">${Object.entries(PLAN).map(([k, [, l]]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
        <div class="field"><label>Πακέτο εφαρμογής</label><select name="tier">${Object.entries(TIERS).map(([k, l]) => `<option value="${k}" ${k === 'medium' ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
        <button class="btn block">Δημιουργία</button></form>`, (el, close) => {
      $('#ng', el).onsubmit = async e => { e.preventDefault(); const f = e.target;
        try { await q(sb.rpc('admin_create_gym', { p_name: f.name.value, p_owner_name: f.owner.value, p_owner_email: f.email.value,
            p_city: f.city.value || null, p_phone: f.phone.value || null, p_plan: f.plan.value, p_tier: f.tier.value }));
          close(); toast('Η σχολή δημιουργήθηκε'); route(); } catch {} };
    });
  },
  gymSheet(g, s = {}, staff = [], gyms = []) {
    const ago = d => d ? fmtDate(d) : 'ποτέ';
    sheet(g.name, `<div class="row" style="gap:6px;margin-bottom:12px"><span class="badge ${GSTAT[g.status][0]}">${GSTAT[g.status][1]}</span>
        <span class="badge b-muted">${s.members ?? 0} μέλη · ${s.athletes ?? 0} ενεργοί αθλητές · ${s.linked ?? 0} με λογαριασμό</span></div>
      <h3>Ιδιοκτήτης & προπονητές</h3>
      <div class="card rows" style="margin-bottom:12px">${staff.map(x => `<div class="mrow">${avatar(x.full_name, 'sm')}<div class="grow" style="min-width:0">
          <div class="row nowrap" style="gap:6px"><b class="ellipsis">${esc(x.full_name)}</b>${x.is_owner ? '<span class="badge b-brand">Ιδιοκτ.</span>' : '<span class="badge b-info">Προπ.</span>'}
            ${x.status !== 'active' ? '<span class="badge b-muted">ανενεργός</span>' : ''}</div>
          <div class="tiny"><a href="mailto:${esc(x.email || '')}">${esc(x.email || '—')}</a>${x.phone ? ` · <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>` : ''}</div>
          <div class="tiny muted">${x.has_account ? `λογαριασμός από ${fmtDate(x.account_created)} · τελ. σύνδεση ${ago(x.last_sign_in)}` : 'δεν έχει φτιάξει λογαριασμό ακόμα'}</div></div></div>`).join('')
        || '<div class="empty">Κανένας</div>'}</div>
      ${g.welcome_offer ? `<p class="small" style="margin:0 0 10px">${icon('gift', 'sm')} Δώρο εγγραφής: <b>${g.welcome_offer === 'import' ? 'δωρεάν εισαγωγή δεδομένων' : '1 μήνας δωρεάν'}</b></p>` : ''}
      <p class="tiny muted" style="margin:0 0 10px">Κωδικός σύστασης: <b>${esc(g.ref_code || '')}</b></p>
      <div class="row" style="margin-bottom:14px">${g.status !== 'active' ? `<button class="btn grow" data-st="1">${icon('check', 'sm')}Έγκριση</button>` :
        `<button class="btn danger grow" data-st="0">Αναστολή</button>`}</div>
      <form id="gf"><div class="form-grid">
        <div class="field"><label>Όνομα</label><input name="name" value="${esc(g.name)}"></div>
        <div class="field"><label>Πόλη</label><input name="city" value="${esc(g.city || '')}"></div>
        <div class="field"><label>Τηλέφωνο</label><input name="phone" value="${esc(g.phone || '')}"></div>
        <div class="field"><label>Email σχολής</label><input name="email" type="email" value="${esc(g.email || '')}"></div>
        <div class="field"><label>Διεύθυνση</label><input name="address" value="${esc(g.address || '')}"></div>
        <div class="field"><label>Χρέωση</label><select name="plan">${Object.entries(PLAN).map(([k, [, l]]) => `<option value="${k}" ${k === g.plan ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Πακέτο εφαρμογής</label><select name="tier">${Object.entries(TIERS).map(([k, l]) => `<option value="${k}" ${k === g.tier ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Σύσταση από</label><select name="referrer" id="gref"><option value="">—</option>${gyms.filter(x => x.id !== g.id).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Ισχύει έως</label>${dateField('gpaid', g.paid_until || '')}</div>
        <div class="field"><label>Χρώμα εφαρμογής</label><input name="primary_color" type="color" value="${esc(g.primary_color)}"></div>
        <div class="field"><label>Χρώμα πάνω μπάρας</label><input name="secondary_color" type="color" value="${esc(g.secondary_color || '#111111')}"></div>
        <div class="field"><label>Έναρξη συνδρομής (χρέωσης)</label>${dateField('gbill', g.bill_start || '')}</div></div>
        <h3 style="margin-top:6px">Ειδική χρέωση <span class="small muted">(κενό = τιμή πακέτου)</span></h3><div class="form-grid">
          <div class="field"><label>Πάγιο / μήνα (€)</label><input name="bill_min_fee" type="number" step="0.01" min="0" value="${g.bill_min_fee ?? ''}"></div>
          <div class="field"><label>Αθλητές που περιλαμβάνει</label><input name="bill_included" type="number" min="0" value="${g.bill_included ?? ''}"></div>
          <div class="field"><label>€ ανά αθλητή (ίδια για όλους)</label><input name="bill_per_athlete" type="number" step="0.01" min="0" value="${g.bill_per_athlete ?? ''}"></div>
          <div class="field"><label>Ανώτατο / μήνα (€, 0 = χωρίς)</label><input name="bill_cap" type="number" step="0.01" min="0" value="${g.bill_cap ?? ''}"></div></div>
        <div class="field"><label>Σημειώσεις διαχείρισης</label><textarea name="admin_notes" rows="2">${esc(g.admin_notes || '')}</textarea></div>
        <button class="btn block">Αποθήκευση</button></form>`, (el, close) => {
      bindDate('gpaid'); bindDate('gbill');
      let refWas = '';
      sb.from('gym_referrals').select('referrer_gym').eq('referred_gym', g.id).then(({ data }) => { refWas = data?.[0]?.referrer_gym || ''; const x = $('#gref', el); if (x) x.value = refWas; });
      $$('[data-st]', el).forEach(b => b.onclick = async () => { const first = b.dataset.st === '1' && !g.approved_at;
        await q(sb.rpc('approve_gym', { p_gym: g.id, p_active: b.dataset.st === '1' }));
        if (first) sb.functions.invoke('account', { body: { action: 'gym_approved', gym_id: g.id } })
          .then(({ data }) => toast(data?.sent ? 'Στάλθηκε email στον ιδιοκτήτη' : 'Δεν στάλθηκε email στον ιδιοκτήτη', !data?.sent));
        close(); toast(b.dataset.st === '1' ? 'Εγκρίθηκε' : 'Τέθηκε σε αναστολή'); route(); });
      $('#gf', el).onsubmit = async e => { e.preventDefault(); const f = e.target;
        if (f.referrer.value !== refWas) await q(sb.rpc('admin_set_referrer', { p_gym: g.id, p_referrer: f.referrer.value || null }));
        await q(sb.from('gyms').update({ name: f.name.value, city: f.city.value || null, phone: f.phone.value || null, plan: f.plan.value, tier: f.tier.value,
          email: f.email.value.trim() || null, address: f.address.value.trim() || null,
          paid_until: $('#gpaid').value || null, primary_color: f.primary_color.value, secondary_color: f.secondary_color.value, bill_start: $('#gbill').value || null,
          admin_notes: f.admin_notes.value || null,
          bill_min_fee: num(f.bill_min_fee.value), bill_included: num(f.bill_included.value), bill_per_athlete: num(f.bill_per_athlete.value), bill_cap: num(f.bill_cap.value) }).eq('id', g.id));
        close(); toast('Αποθηκεύτηκε'); route(); };
    });
  },
  async library(el) {
    const lib = await q(sb.from('exercise_library').select('*').order('muscle_group').order('name_el'));
    let search = '';
    el.innerHTML = `<div class="row nowrap" style="margin-bottom:12px"><div class="search grow" style="margin:0">${icon('search', 'sm')}<input id="q" placeholder="Αναζήτηση στη βιβλιοθήκη (${lib.length})"></div>
      <button class="btn small" id="newL">${icon('plus', 'sm')}Νέα</button></div><p class="small muted">Η βιβλιοθήκη είναι κοινή για όλες τις σχολές. Από εδώ προσθέτουν ασκήσεις και από εδώ θα αντιστοιχίζει το AI τις φωτογραφίες εξοπλισμού.</p><div id="ll"></div>`;
    const draw = () => { const xs = lib.filter(l => (l.name_el + ' ' + (l.name_en || '')).toLowerCase().includes(search));
      $('#ll').innerHTML = [...groupBy(xs, l => l.muscle_group)].map(([g, ys]) => `<h2>${esc(g)}</h2><div class="grid cols-3">${ys.map(l => `
        <button class="card tap list-item" data-l="${l.id}" style="text-align:left;width:100%">${Stickman.svg(l.code)}<div class="grow"><b>${esc(l.name_el)}</b>
        <div class="small muted">${esc(l.name_en || '')} · ${esc(metricLabel[l.metric_type])}</div><div class="tiny muted">${esc(l.equipment_type)}</div></div></button>`).join('')}</div>`).join('');
      $$('[data-l]').forEach(b => b.onclick = () => ADMIN.libSheet(lib.find(l => l.id === b.dataset.l), lib)); };
    $('#q').oninput = e => { search = e.target.value.toLowerCase(); draw(); };
    $('#newL').onclick = () => ADMIN.libSheet(null, lib);
    draw();
  },
  libSheet(l, lib) {
    const isNew = !l; l = l || { metric_type: 'reps_weight', default_increment_kg: 2.5, motion: 'stand' };
    sheet(isNew ? 'Νέα άσκηση βιβλιοθήκης' : l.name_el, `<form id="lf"><div class="form-grid">
      <div class="field"><label>Όνομα (ελληνικά)</label><input name="name_el" required value="${esc(l.name_el || '')}"></div>
      <div class="field"><label>Όνομα (αγγλικά)</label><input name="name_en" value="${esc(l.name_en || '')}"></div>
      <div class="field"><label>Μυϊκή ομάδα</label><input name="muscle_group" required list="mg" value="${esc(l.muscle_group || '')}">
        <datalist id="mg">${[...new Set(lib.map(x => x.muscle_group))].map(g => `<option>${esc(g)}</option>`).join('')}</datalist></div>
      <div class="field"><label>Εξοπλισμός</label><input name="equipment_type" required list="eq" value="${esc(l.equipment_type || '')}">
        <datalist id="eq">${[...new Set(lib.map(x => x.equipment_type))].map(g => `<option>${esc(g)}</option>`).join('')}</datalist></div>
      <div class="field"><label>Μέτρηση</label><select name="metric_type">${Object.entries(metricLabel).map(([k, v]) => `<option value="${k}" ${k === l.metric_type ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label>Βήμα αύξησης (κ.)</label><input name="inc" type="number" step="0.5" value="${fmtNum(l.default_increment_kg)}"></div></div>
      <div class="field"><label>Κίνηση stickman</label><div class="row nowrap"><select name="motion" class="grow">${Stickman.motions.map(m =>
        `<option value="${m}" ${m === (l.motion || 'stand') ? 'selected' : ''}>${esc(Stickman.labels[m] || m)}</option>`).join('')}</select><div id="mp"></div></div></div>
      <div class="field"><label>Οδηγίες εκτέλεσης</label><textarea name="cues" rows="2">${esc(l.cues || '')}</textarea></div>
      <button class="btn block">Αποθήκευση</button></form>`, (el, close) => {
      const f = $('#lf', el), prev = () => $('#mp', el).innerHTML = Stickman.svgMotion(f.motion.value); f.motion.onchange = prev; prev();
      f.onsubmit = async e => { e.preventDefault();
        const row = { name_el: f.name_el.value.trim(), name_en: f.name_en.value.trim() || null, muscle_group: f.muscle_group.value.trim(),
          equipment_type: f.equipment_type.value.trim(), metric_type: f.metric_type.value, default_increment_kg: num(f.inc.value) ?? 0,
          motion: f.motion.value, cues: f.cues.value || null };
        if (isNew) row.code = (row.name_en || row.name_el).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Date.now().toString(36).slice(-4);
        await q(isNew ? sb.from('exercise_library').insert(row) : sb.from('exercise_library').update(row).eq('id', l.id));
        Stickman.setMap({ [row.code || l.code]: row.motion }); close(); toast('Αποθηκεύτηκε'); route(); };
    });
  },
  async platform(el) {
    const p = await q(sb.from('platform_settings').select('*').eq('id', 1).single());
    el.innerHTML = `<form id="pf">
      <div class="card"><h3>Νέες σχολές</h3><label class="check" style="margin:10px 0 14px"><input type="checkbox" name="allow_gym_signup" ${p.allow_gym_signup ? 'checked' : ''}>Επιτρέπονται νέες αιτήσεις εγγραφής</label>
        <div class="form-grid"><div class="field"><label>Αρχικό πακέτο</label><select name="default_plan">${Object.entries(PLAN).map(([k, [, l]]) => `<option value="${k}" ${k === p.default_plan ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label>Ημέρες δοκιμής</label><input name="default_trial_days" type="number" value="${p.default_trial_days}"></div>
          <div class="field"><label>Χρώμα εφαρμογής</label><input name="default_primary_color" type="color" value="${esc(p.default_primary_color)}"></div></div></div>
      <div class="card"><h3>Χρέωση εφαρμογής</h3><p class="small muted">Πάγιο ανά πακέτο και περίοδο συνδρομής + φθίνουσα χρέωση ανά ενεργό αθλητή. Τιμές χωρίς ΦΠΑ.</p>
        <div class="form-grid"><div class="field"><label>Πάγιο Μικρό (€)</label><input name="fee_small" type="number" step="0.01" min="0" value="${p.fee_small}"></div>
          <div class="field"><label>Πάγιο Μεσαίο (€)</label><input name="fee_medium" type="number" step="0.01" min="0" value="${p.fee_medium}"></div>
          <div class="field"><label>Πάγιο Pro (€)</label><input name="fee_pro" type="number" step="0.01" min="0" value="${p.fee_pro}"></div>
          <div class="field"><label>Αθλητές που περιλαμβάνει</label><input name="bill_included" type="number" min="0" value="${p.bill_included}"></div>
          <div class="field"><label>€ ανά αθλητή έως τον…</label><input name="bill_per_athlete" type="number" step="0.01" min="0" value="${p.bill_per_athlete}"></div>
          <div class="field"><label>…αθλητή</label><input name="tier1_upto" type="number" min="0" value="${p.tier1_upto}"></div>
          <div class="field"><label>€ ανά αθλητή μετά</label><input name="per_athlete_2" type="number" step="0.01" min="0" value="${p.per_athlete_2}"></div>
          <div class="field"><label>Ανώτατο / μήνα (€, 0 = χωρίς)</label><input name="bill_cap" type="number" step="0.01" min="0" value="${p.bill_cap}"></div></div></div>
      <button class="btn block">Αποθήκευση</button></form>`;
    $('#pf').onsubmit = async e => { e.preventDefault(); const f = e.target;
      const upd = { allow_gym_signup: f.allow_gym_signup.checked, default_plan: f.default_plan.value,
        default_trial_days: num(f.default_trial_days.value), default_primary_color: f.default_primary_color.value, updated_at: new Date().toISOString(),
        fee_small: num(f.fee_small.value) ?? 0, fee_medium: num(f.fee_medium.value) ?? 0, fee_pro: num(f.fee_pro.value) ?? 0,
        tier1_upto: num(f.tier1_upto.value) ?? 50, per_athlete_2: num(f.per_athlete_2.value) ?? 0,
        bill_included: num(f.bill_included.value) ?? 0, bill_per_athlete: num(f.bill_per_athlete.value) ?? 0, bill_cap: num(f.bill_cap.value) ?? 0 };
      await q(sb.from('platform_settings').update(upd).eq('id', 1)); toast('Αποθηκεύτηκε'); };
  },
  async admins(el) {
    const list = await q(sb.rpc('admin_list_admins'));
    el.innerHTML = `<div class="card">${list.map((a, i) => `<div class="row nowrap" style="padding:10px 0;${i ? 'border-top:1px solid var(--line)' : ''}">
      ${avatar(a.email)}<div class="grow"><b>${esc(a.email)}</b><div class="small muted">από ${fmtDate(a.created_at)}</div></div>
      ${a.user_id !== st.user.id ? `<button class="btn danger small" data-rm="${a.user_id}">Αφαίρεση</button>` : '<span class="badge b-muted">εσείς</span>'}</div>`).join('')}</div>
      <form class="card" id="af"><h3>Νέος διαχειριστής</h3><p class="small muted">Ο χρήστης πρέπει να έχει ήδη λογαριασμό.</p>
        <div class="row nowrap"><input name="email" type="email" required placeholder="email" class="grow"><button class="btn">Προσθήκη</button></div></form>`;
    $$('[data-rm]').forEach(b => b.onclick = () => confirmSheet('Αφαίρεση διαχειριστή', 'Ο χρήστης δεν θα έχει πλέον πρόσβαση στη διαχείριση.', 'Αφαίρεση', async () => {
      await q(sb.rpc('admin_remove_admin', { p_user: b.dataset.rm })); route(); }, true));
    $('#af').onsubmit = async e => { e.preventDefault(); try { await q(sb.rpc('admin_add_admin', { p_email: e.target.email.value })); toast('Προστέθηκε'); route(); } catch {} };
  }
};

// =====================================================================
// Εκκίνηση
// =====================================================================
// ---------- Πολιτική απορρήτου (GDPR): αποδοχή στην πρώτη σύνδεση ή όταν αλλάξει η έκδοση ----------
const PRIVACY_VERSION = '2026-11-29';
async function privacyAccepted() {
  try { const r = await q(sb.from('user_consents').select('privacy_version').eq('user_id', st.user.id));
    return r.length > 0 && r[0].privacy_version === PRIVACY_VERSION; } catch { return true; }
}
function renderPrivacy() {
  applyTheme(null);
  app.innerHTML = `<div class="auth-wrap"><form class="auth-card" id="pvForm">${authLogo()}
    <h1>Πολιτική απορρήτου</h1>
    <p class="small">Η εφαρμογή κρατά τα στοιχεία που χρειάζεται η σχολή για τη συνδρομή και την προπόνησή σου:
      στοιχεία επικοινωνίας, παρουσίες, κρατήσεις, πληρωμές, προγράμματα και καταγραφές. Ύψος και βάρος είναι προαιρετικά.
      Τα δεδομένα φιλοξενούνται στην ΕΕ, τα βλέπει μόνο η σχολή σου και δεν δίνονται σε τρίτους.</p>
    <p class="small"><a href="privacy.html" target="_blank" rel="noopener">Διάβασε ολόκληρη την πολιτική απορρήτου</a></p>
    <label class="check" style="margin:12px 0 16px"><input type="checkbox" name="ok" required>Διάβασα και αποδέχομαι την πολιτική απορρήτου</label>
    <button class="btn block">Συνέχεια</button>
    <p class="small center" style="margin-top:14px"><button type="button" class="link-btn" id="logout">Αποσύνδεση</button></p>
  </form></div>`;
  $('#logout').onclick = () => sb.auth.signOut();
  $('#pvForm').onsubmit = async e => { e.preventDefault(); const b = $('button.btn', e.target); b.disabled = true;
    try { await q(sb.rpc('accept_privacy', { p_version: PRIVACY_VERSION })); await start(); } catch { b.disabled = false; } };
}

// Όνομα χρήστη στο Supabase (Authentication → Users → Display name): «Όνομα · Γυμναστήριο (ρόλος)»
function syncDisplayName() {
  try {
    const ms = st.memberships || [];
    const role = m => m.is_owner ? 'ιδιοκτήτης' : m.is_coach ? 'προπονητής' : 'αθλητής';
    const main = ms.find(m => m.is_owner) || ms.find(m => m.is_coach) || ms[0];
    const name = (main && main.full_name) || '';
    const label = (st.isAdmin ? 'Διαχειριστής · ' : '') + (ms.length ? `${name} · ${ms.map(m => `${m.gym_name} (${role(m)})`).join(', ')}` : st.user.email);
    const md = st.user.user_metadata || {};
    if (md.display_name !== label) sb.auth.updateUser({ data: { display_name: label, full_name: name || md.full_name || '' } }).catch(() => {});
  } catch {}
}

async function start() {
  if (NOT_CONFIGURED) return renderConfigMissing();
  const { data } = await sb.auth.getSession();
  st.user = data.session?.user || null;
  if (!st.user) { try { sessionStorage.removeItem('pw_recovery'); } catch {} return renderAuth(); }
  if (needsNewPassword()) return renderNewPassword();
  const md0 = st.user.user_metadata || {};
  if (md0.invited_member && !md0.pw_set) return renderNewPassword(true);   // ήρθε από πρόσκληση της σχολής: ορίζει κωδικό
  try { await loadMe(); } catch { return; }
  if (!(await privacyAccepted())) return renderPrivacy();
  syncDisplayName(); syncPush();
  const join = store.get('join_code');
  if (join) {
    store.del('join_code');
    try { const r = await q(sb.rpc('join_gym', { p_code: join }));
      store.set('gym_member', r.member_id); await loadMe();
      toast(r.new ? `Καλώς ήρθες στο ${r.gym_name}!` : `Είσαι ήδη μέλος στο ${r.gym_name}`); } catch {}
  }
  if (!st.memberships.length && !st.isAdmin) return store.get('ref_code') ? renderRegisterGym() : renderNoGym();
  if (store.get('ref_code') && !st.memberships.some(m => m.is_owner)) return renderRegisterGym();
  if (st.cur && st.cur.gym_status !== 'active' && !st.isAdmin && !st.memberships.some(m => m.gym_status === 'active')) return renderPending();
  try { if (sessionStorage.getItem('open_after') === 'messages') { sessionStorage.removeItem('open_after');
    history.replaceState(null, '', location.pathname + '#/messages'); } } catch {}
  if (location.hash !== '#/messages' && st.cur && st.cur.is_athlete && !isStaff(st.cur) && st.cur.gym_status === 'active'
      && !(st.user.user_metadata || {}).onboarded && store.get('onb_' + st.user.id) !== '1') return renderWelcome();
  shell(); route();
}
function needsNewPassword() { try { return sessionStorage.getItem('pw_recovery') === '1'; } catch { return false; } }
// Νέος κωδικός μετά από «Ξέχασα τον κωδικό»: ολόκληρη οθόνη, δεν κλείνει μέχρι να αλλάξει ο κωδικός
function renderNewPassword(setup) {
  applyTheme(null);
  const gname = (st.user?.user_metadata || {}).gym_name;
  app.innerHTML = `<div class="auth-wrap"><form class="auth-card" id="npForm">${authLogo()}
    <h1>${setup ? 'Καλώς ήρθες!' : 'Νέος κωδικός'}</h1>
    ${setup ? `<p class="small">${gname ? `Η σχολή <b>${esc(gname)}</b> σε προσκάλεσε στην εφαρμογή. ` : ''}Όρισε έναν κωδικό για να μπαίνεις.</p>` : ''}
    <p class="small muted">${esc(st.user?.email || '')}</p>
    <div class="field"><label>Νέος κωδικός</label><input type="password" name="p1" minlength="6" required autocomplete="new-password"></div>
    <div class="field"><label>Επανάληψη κωδικού</label><input type="password" name="p2" minlength="6" required autocomplete="new-password"></div>
    <button class="btn block">Αποθήκευση κωδικού</button>
    <p class="small center" style="margin-top:14px"><button type="button" class="link-btn" id="npOut">Ακύρωση</button></p>
  </form></div>`;
  $('#npOut').onclick = () => { try { sessionStorage.removeItem('pw_recovery'); } catch {} sb.auth.signOut(); };
  if (setup) $('#npOut').textContent = 'Αποσύνδεση';
  $('#npForm').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.p1.value !== f.p2.value) return toast('Οι κωδικοί δεν ταιριάζουν', true);
    const b = $('button.btn', f); b.disabled = true;
    try { await q(sb.auth.updateUser({ password: f.p1.value, data: { pw_set: true } }));
      try { sessionStorage.removeItem('pw_recovery'); } catch {}
      toast('Ο κωδικός άλλαξε'); await start(); } catch { b.disabled = false; }
  };
}
if (sb) sb.auth.onAuthStateChange((ev, session) => {
  const uid = session?.user?.id || null;
  if (ev === 'PASSWORD_RECOVERY') { try { sessionStorage.setItem('pw_recovery', '1'); } catch {} st.user = session?.user || st.user; setTimeout(start, 0); return; }
  if ((ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') && uid !== (st.user?.id || null)) setTimeout(start, 0);
});
start();
})();
