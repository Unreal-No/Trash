'use strict';
/* แกนหลักของระบบหลังบ้าน: helper, api, ธีม, login, app shell, router, command palette */
const App = {pages: {}, user: null, me: null, token: '', cleanup: null, seq: 0, _opts: null, config: null, counts: {}, _countsAt: 0};

/* ---------- ค่าคงที่ / ป้ายข้อความ ---------- */
const CAT = {RESIDENTIAL: 'ที่อยู่อาศัย', COMMERCIAL: 'ร้านค้า/กิจการ'};
const PAY = {
  PAID: {label: 'ชำระแล้ว', kind: 'success', cssVar: '--success'},
  DUE: {label: 'รอชำระ', kind: 'warning', cssVar: '--warning'},
  OVERDUE: {label: 'ค้างชำระ', kind: 'danger', cssVar: '--danger'},
  NONE: {label: 'ยังไม่ออกใบแจ้งหนี้', kind: '', cssVar: '--text-3'},
};
const METHOD = {QR: ['QR พร้อมเพย์', 'brand'], BANK: ['โอน', 'info'], CASH: ['เงินสด', '']};
const ROLE = {ADMIN: 'ผู้ดูแลระบบ', SUPERVISOR: 'หัวหน้า/ผู้ตรวจสอบ', CASHIER: 'เจ้าหน้าที่การเงิน', SURVEYOR: 'เจ้าหน้าที่สำรวจ', VIEWER: 'ผู้บริหาร/ดูอย่างเดียว'};
const ROLE_DESC = {
  ADMIN: 'ใช้งานได้ทุกเมนู รวมถึงจัดการผู้ใช้ ตั้งค่าระบบ และออกใบแจ้งหนี้ประจำงวด',
  SUPERVISOR: 'จัดการทะเบียนบ้าน ตรวจสอบและอนุมัติข้อมูล อนุมัติคำขอผูก LINE ดูรายงาน',
  CASHIER: 'รับชำระเงินสดและ QR พร้อมเพย์ อนุมัติคำขอผูก LINE ดูทะเบียนบ้านและภาพรวม',
  SURVEYOR: 'เพิ่ม/แก้ไขข้อมูลบ้านและปักหมุดตำแหน่ง โดยข้อมูลที่แก้จะรอหัวหน้าตรวจสอบ',
  VIEWER: 'ดูภาพรวม ทะเบียนบ้าน และรายงานได้อย่างเดียว แก้ไขข้อมูลไม่ได้',
};
const RELATION = {OWNER: 'เจ้าของ', FAMILY: 'ญาติ/คนในบ้าน', TENANT: 'ผู้เช่า', OTHER: 'อื่นๆ'};
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const FIELD = {houseNo: 'เลขที่บ้าน', moo: 'หมู่', soi: 'ซอย', road: 'ถนน', community: 'ชุมชน', subdistrict: 'ตำบล/แขวง', ownerName: 'ชื่อเจ้าของ', phone: 'โทรศัพท์', category: 'ประเภท', rateSatang: 'อัตรา', lat: 'ละติจูด', lng: 'ลองจิจูด', note: 'หมายเหตุ', active: 'สถานะใช้งาน', code: 'รหัส'};

/* ---------- DOM helpers (ไม่ใช้ innerHTML — ค่าทุกตัวเป็น text) ---------- */
/** replaceChildren ที่รับ array/null ได้ */
const put = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter(c => c != null && c !== false));
function el(tag, props, ...kids) {
  const e = document.createElement(tag); let val;
  for (const k in (props || {})) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') val = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(Infinity).forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
  if (val != null) e.value = val;
  return e;
}
function $(id) { return document.getElementById(id); }
const SVGNS = 'http://www.w3.org/2000/svg';
function icon(name, cls) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('class', 'icon' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '/assets/icons.svg#i-' + name);
  s.append(u); return s;
}
/** ปุ่ม: btn('primary','plus','เพิ่ม',{onclick}) — kind: primary|secondary|ghost|soft|danger-ghost|danger */
function btn(kind, iconName, label, props) {
  props = props || {};
  const cls = ['btn', 'btn-' + kind, props.sm ? 'btn-sm' : '', props.lg ? 'btn-lg' : '', props.block ? 'btn-block' : '', !label ? 'btn-icon' : '', props.class || ''].filter(Boolean).join(' ');
  const p = Object.assign({type: 'button'}, props, {class: cls}); delete p.sm; delete p.lg; delete p.block;
  return el('button', p, iconName ? icon(iconName) : null, label ? el('span', null, label) : null);
}
const pill = (text, kind, noDot) => el('span', {class: 'pill' + (kind ? ' pill-' + kind : '') + (noDot ? ' no-dot' : '')}, text);
const payPill = s => { const p = PAY[s] || {label: s || '-', kind: ''}; return pill(p.label, p.kind); };
const verPill = h => h && h.verified === false ? pill('รอตรวจสอบ', 'info') : null;
const methodPill = m => { const x = METHOD[m] || [m || '-', '']; return pill(x[0], x[1], true); };
const sel = (opts, cur, props) => el('select', Object.assign({class: 'select', value: cur == null ? '' : String(cur)}, props), opts.map(o => el('option', {value: o[0]}, o[1])));
const input = (props) => el('input', Object.assign({class: 'input', type: 'text'}, props));
/** field('ป้าย', control, 'คำอธิบาย') */
const field = (label, control, hint, extra) => el('div', {class: 'field' + (extra ? ' ' + extra : '')}, el('label', {class: 'label'}, label), control, hint ? el('div', {class: 'hint'}, hint) : null);
const skel = (n, h) => el('div', {class: 'stack', style: 'gap:10px'}, Array.from({length: n || 3}, (_, i) => el('div', {class: 'skeleton', style: 'height:' + (h || 16) + 'px;width:' + (i % 3 === 2 ? '62%' : '100%')})));
const empty = (ic, text, sub) => el('div', {class: 'empty'}, icon(ic), el('div', null, text), sub ? el('div', {class: 'small'}, sub) : null);
const errAlert = text => el('div', {class: 'alert alert-danger', role: 'alert'}, icon('circle-alert'), el('div', null, text));
const infoAlert = (text, kind, ic) => el('div', {class: 'alert' + (kind ? ' alert-' + kind : ''), role: kind === 'danger' ? 'alert' : null}, icon(ic || 'info'), el('div', null, text));

/** หัวหน้าเพจ: pageHead('ชื่อ','คำอธิบาย', actions) */
const pageHead = (title, desc, actions) => el('div', {class: 'page-head'},
  el('div', {class: 'grow'}, typeof title === 'string' ? el('h1', null, title) : title, desc ? el('p', {class: 'muted'}, desc) : null),
  actions ? el('div', {class: 'page-actions'}, actions) : null);

/* ---------- ฟอร์แมต ---------- */
const money = s => ((s || 0) / 100).toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const baht = s => money(s) + ' บาท';
const num = n => (n || 0).toLocaleString('th-TH');
const fper = p => { const m = /^(\d{4})-(\d{2})$/.exec(p || ''); return m && MON[+m[2] - 1] ? MON[+m[2] - 1] + ' ' + m[1] : String(p || '-'); };
const psum = ps => { const s = [...ps].sort(); return s.length > 3 ? fper(s[0]) + ' – ' + fper(s[s.length - 1]) + ' (' + s.length + ' งวด)' : s.map(fper).join(', '); };
const fdt = s => s ? new Date(s).toLocaleString('th-TH', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok'}) : '-';
const fd = s => s ? new Date(s).toLocaleDateString('th-TH', {dateStyle: 'medium', timeZone: 'Asia/Bangkok'}) : '-';
const errMsg = d => (d && d.error) || 'เกิดข้อผิดพลาด กรุณาลองใหม่';
const can = p => !!(App.user && App.user.permissions.includes(p));
const qs = o => { const p = new URLSearchParams(); for (const k in o) if (o[k] !== '' && o[k] != null) p.set(k, o[k]); return p.toString(); };
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const parseBaht = v => { const n = parseFloat(String(v || '').replace(/,/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const safeImg = (src, props) => /^data:image\/(png|jpeg|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(src || '') ? el('img', Object.assign({src}, props)) : null;
const copyText = async t => { try { await navigator.clipboard.writeText(t); return true; } catch (e) {
  const ta = el('textarea', {style: 'position:fixed;opacity:0'}); ta.value = t; document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
} };

/** Thai fiscal year ปัจจุบัน (เริ่ม ต.ค.) ตามเวลา Asia/Bangkok */
App.currentFY = () => { const d = new Date(Date.now() + 7 * 3600e3); return d.getUTCFullYear() + 543 + (d.getUTCMonth() >= 9 ? 1 : 0); };

/* ---------- ธีม ---------- */
const Theme = {
  get() { try { return localStorage.getItem('theme') || 'system'; } catch (e) { return 'system'; } },
  set(v) { try { localStorage.setItem('theme', v); } catch (e) {} Theme.apply(); },
  apply() {
    const v = Theme.get();
    if (v === 'light' || v === 'dark') document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme;
    window.dispatchEvent(new Event('themechange'));
  },
  cycle() { Theme.set({light: 'dark', dark: 'system', system: 'light'}[Theme.get()] || 'light'); },
  label: {light: 'สว่าง', dark: 'มืด', system: 'ตามระบบ'},
};
Theme.apply();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (Theme.get() === 'system') window.dispatchEvent(new Event('themechange')); }); } catch (e) {}
/** ลงทะเบียนฟังก์ชันที่ต้องเรียกใหม่เมื่อเปลี่ยนธีม (กราฟ/แผนที่) — คืนฟังก์ชันยกเลิก */
App.onTheme = fn => { window.addEventListener('themechange', fn); return () => window.removeEventListener('themechange', fn); };

/* ---------- toast ---------- */
function toast(msg, kind) {
  let host = $('toasts');
  if (!host) { host = el('div', {id: 'toasts', class: 'toast-host', role: 'status', 'aria-live': 'polite'}); document.body.append(host); }
  const t = el('div', {class: 'toast'}, icon(kind === 'error' ? 'circle-alert' : 'circle-check'), el('span', null, msg));
  host.append(t); setTimeout(() => t.remove(), kind === 'error' ? 5000 : 3200);
}

/* ---------- modal ---------- */
const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';
/** modal({title, body, footer, width, bare, align, onClose}) → {el, body, close} */
function modal(o) {
  const prev = document.activeElement;
  let closed = false;
  const back = el('div', {class: 'backdrop' + (o.align === 'top' ? ' backdrop-top' : '')});
  const close = () => {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', onKey, true); back.remove();
    if (o.onClose) try { o.onClose(); } catch (e) {}
    if (prev && prev.focus && document.contains(prev)) prev.focus();
  };
  const body = el('div', {class: o.bare ? '' : 'modal-body'}, o.body);
  const box = el('div', {class: 'modal' + (o.class ? ' ' + o.class : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'หน้าต่าง', tabindex: '-1', style: o.width ? 'width:min(' + o.width + 'px,100%)' : null},
    o.bare ? null : el('div', {class: 'modal-head'}, el('h3', null, o.title), btn('ghost', 'x', null, {sm: true, 'aria-label': 'ปิด', onclick: close})),
    body, o.footer ? el('div', {class: 'modal-foot'}, o.footer) : null);
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') {
      const f = [...box.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  back.addEventListener('mousedown', e => { if (e.target === back && !o.sticky) close(); });
  back.append(box); document.body.append(back);
  document.addEventListener('keydown', onKey, true);
  const af = box.querySelector('[data-autofocus]') || box.querySelector('input:not([type=hidden]),select,textarea');
  (af || box).focus();
  return {el: box, body, close};
}
/** ยืนยันการกระทำ → Promise<boolean> */
function confirmDialog(o) {
  return new Promise(res => {
    let m, done = false;
    const fin = v => () => { done = true; m.close(); res(v); };
    m = modal({title: o.title, width: 440, body: el('p', {class: 'muted'}, o.message), onClose: () => { if (!done) res(false); },
      footer: [btn('ghost', null, 'ยกเลิก', {onclick: fin(false)}), btn(o.danger ? 'danger' : 'primary', null, o.confirm || 'ยืนยัน', {onclick: fin(true), 'data-autofocus': ''})]});
  });
}

/* ---------- ตาราง ---------- */
/** cols=[{h, f(row), n:ตัวเลขชิดขวา, k:คีย์เรียง, w:ความกว้าง}], o={onRow(row), onSort, sortKey, sortDir, emptyText} */
App.table = (cols, rows, o) => {
  o = o || {};
  const th = cols.map(c => {
    const on = c.k && o.sortKey === c.k;
    const lbl = c.k && o.onSort ? el('button', {type: 'button', class: 'th-sort', onclick: () => o.onSort(c.k), 'aria-label': 'เรียงตาม ' + c.h}, c.h, on ? icon(o.sortDir > 0 ? 'chevron-down' : 'chevron-down', 'icon-sm sort-' + (o.sortDir > 0 ? 'asc' : 'desc')) : null) : c.h;
    return el('th', {class: c.n ? 'right' : '', style: c.w ? 'width:' + c.w : null, 'aria-sort': on ? (o.sortDir > 0 ? 'ascending' : 'descending') : null}, lbl);
  });
  const body = rows.length ? rows.map(r => {
    const tr = el('tr', {class: o.onRow ? 'clickable' : ''}, cols.map(c => el('td', {class: c.n ? 'num' : '', 'data-label': c.h}, c.f(r))));
    if (o.onRow) tr.addEventListener('click', e => { if (!e.target.closest('a,button,input,select,label')) o.onRow(r); });
    return tr;
  }) : [];
  return el('div', null, el('div', {class: 'table-wrap'}, el('table', {class: 'table'}, el('thead', null, el('tr', null, th)), el('tbody', null, body))),
    rows.length ? null : empty('inbox', o.emptyText || 'ไม่พบข้อมูล'));
};
const fmtVal = (f, v) => v == null || v === '' ? 'ว่าง' : f === 'category' ? (CAT[v] || v) : f === 'active' ? (v === true || v === 'true' || v === 1 ? 'ใช้งาน' : 'ปิดใช้งาน') : f === 'rateSatang' ? baht(+v) : String(v);
/** ตารางเปรียบเทียบ ฟิลด์ / เดิม / ใหม่ */
App.diff = d => el('table', {class: 'diff-table'}, el('thead', null, el('tr', null, el('th', null, 'ฟิลด์'), el('th', null, 'เดิม'), el('th', null, 'ใหม่'))),
  el('tbody', null, (d || []).map(x => el('tr', null, el('td', {class: 'muted'}, FIELD[x.field] || x.field), el('td', null, el('del', null, fmtVal(x.field, x.before))), el('td', null, el('strong', null, fmtVal(x.field, x.after)))))));
const tabs = (list, active, onChange) => {
  const wrap = el('div', {class: 'tabs', role: 'tablist'});
  const paint = a => put(wrap, list.map(t => el('button', {type: 'button', role: 'tab', 'aria-selected': t.id === a ? 'true' : 'false', onclick: () => { paint(t.id); onChange(t.id); }},
    t.label, t.count != null ? el('span', {class: 'tab-count'}, num(t.count)) : null)));
  paint(active); return wrap;
};

/** ตัวเลือกที่อยู่ (cache) */
App.opts = () => App._opts || (App._opts = api('GET', '/api/staff/address-options').then(r => r.ok ? r.data : {}).catch(() => ({})));
App.datalists = o => ['subdistricts', 'communities', 'roads', 'sois', 'moos'].map(k => el('datalist', {id: 'dl-' + k}, (o[k] || []).map(v => el('option', {value: v}))));

/* ---------- API ---------- */
async function api(method, path, body, raw) {
  const h = {Authorization: 'Bearer ' + App.token};
  if (body) h['Content-Type'] = 'application/json';
  const r = await fetch(path, {method, headers: h, body: body ? JSON.stringify(body) : undefined});
  if (r.status === 401) { App.logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'); throw new Error('401'); }
  if (raw) return r;
  let j = {}; try { j = await r.json(); } catch (e) {}
  return {ok: r.ok, status: r.status, data: j};
}
/** เรียก api แล้วแสดงข้อผิดพลาดใน box: คืน response หรือ null (box ว่างได้) */
App.call = async (box, ...a) => {
  try { const r = await api(...a); if (!r.ok && box) put(box, errAlert(errMsg(r.data))); return r; }
  catch (e) { if (e.message !== '401' && box) put(box, errAlert('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')); return null; }
};
const tok = {
  get() { try { return sessionStorage.getItem('staffToken') || ''; } catch (e) { return ''; } },
  set(v) { try { v ? sessionStorage.setItem('staffToken', v) : sessionStorage.removeItem('staffToken'); } catch (e) {} },
};
App.muniName = () => ((App.me && App.me.settings && App.me.settings.municipality) || (App.config && App.config.municipality) || {}).name || 'เทศบาล';
const monogram = () => el('div', {class: 'mono', 'aria-hidden': 'true'}, 'ทพ');

/* ---------- login ---------- */
App.logout = msg => {
  App.token = ''; App.user = null; tok.set('');
  if (App.cleanup) { try { App.cleanup(); } catch (e) {} App.cleanup = null; }
  document.body.classList.remove('nav-open');
  renderLogin(msg);
};

async function loadConfig() {
  if (App.config) return App.config;
  try { const r = await fetch('/api/config'); if (r.ok) App.config = await r.json(); } catch (e) {}
  return App.config;
}

function renderLogin(msg) {
  document.title = 'เข้าสู่ระบบ · ระบบค่าธรรมเนียมขยะ';
  const u = input({autocomplete: 'username', id: 'lg-u', autocapitalize: 'none', spellcheck: 'false'});
  const p = input({type: 'password', autocomplete: 'current-password', id: 'lg-p'});
  const box = el('div', {'aria-live': 'polite'}, msg ? errAlert(msg) : null);
  const name = el('div', {class: 'login-name'}, 'เทศบาล');
  const submit = btn('primary', null, 'เข้าสู่ระบบ', {type: 'submit', block: true, lg: true});
  const go = async e => {
    e.preventDefault();
    if (!u.value.trim() || !p.value) { put(box, errAlert('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน')); return; }
    submit.disabled = true;
    let r, d = {};
    try { r = await fetch('/api/staff/login', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({username: u.value.trim(), password: p.value})}); d = await r.json().catch(() => ({})); }
    catch (err) { put(box, errAlert('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')); submit.disabled = false; return; }
    submit.disabled = false;
    if (!r.ok) { put(box, errAlert(errMsg(d))); return; }
    App.token = d.token; tok.set(d.token); boot();
  };
  put($('root'), el('main', {class: 'login'},
    el('form', {class: 'card login-card', onsubmit: go},
      el('div', {class: 'login-brand'}, monogram(), name, el('div', {class: 'muted small'}, 'ระบบค่าธรรมเนียมขยะ · เจ้าหน้าที่')),
      box, field('ชื่อผู้ใช้', u), field('รหัสผ่าน', p), submit),
    el('p', {class: 'subtle xs login-foot'}, 'สำหรับเจ้าหน้าที่เทศบาลเท่านั้น · การใช้งานทุกครั้งถูกบันทึก')));
  u.focus();
  loadConfig().then(c => { if (c && c.municipality && c.municipality.name) name.textContent = c.municipality.name; });
}

/* ---------- เมนู ---------- */
const NAV = [
  {label: 'ภาพรวม', items: [['dashboard', 'ภาพรวม', 'layout-dashboard', 'dashboard.read']]},
  {label: 'งานบริการ', items: [['counter', 'รับชำระ', 'wallet', 'payment.cash'], ['links', 'คำขอผูก LINE', 'link', 'link.manage', 'links'], ['reviews', 'คิวตรวจสอบ', 'list-checks', 'house.verify', 'reviews']]},
  {label: 'ข้อมูล', items: [['houses', 'ทะเบียนบ้าน', 'house', 'house.read'], ['map', 'แผนที่', 'map', 'map.read'], ['reports', 'รายงาน', 'chart-column', 'report.read']]},
  {label: 'ระบบ', items: [['users', 'ผู้ใช้', 'users', 'user.manage'], ['settings', 'ตั้งค่า', 'settings', 'settings.manage'], ['audit', 'บันทึกการใช้งาน', 'scroll-text', 'audit.read']]},
];
const MENU = NAV.flatMap(g => g.items);
const ALIAS = {house: 'houses'};
const allowed = n => { const m = MENU.find(x => x[0] === (ALIAS[n] || n)); return !!m && !!App.pages[n] && can(m[3]) && (n !== 'map' || !!(App.me.settings.features || {}).mapEnabled); };

App.refreshMe = async () => {
  const r = await api('GET', '/api/staff/me');
  if (!r.ok) throw new Error('me');
  App.me = r.data; App.user = r.data.user;
};

/** จำนวนงานค้างบนเมนู (คำขอผูก LINE / คิวตรวจสอบ) */
App.refreshCounts = async force => {
  if (!App.user || (!force && Date.now() - App._countsAt < 20000)) return;
  App._countsAt = Date.now();
  const jobs = [];
  if (can('link.manage')) jobs.push(api('GET', '/api/staff/link-requests?status=PENDING').then(r => { if (r.ok) App.counts.links = (r.data.items || []).length; }).catch(() => {}));
  if (can('house.verify')) jobs.push(api('GET', '/api/staff/reviews').then(r => { if (r.ok) App.counts.reviews = (r.data.items || []).length; }).catch(() => {}));
  await Promise.all(jobs);
  document.querySelectorAll('[data-count]').forEach(b => { const n = App.counts[b.dataset.count] || 0; b.textContent = n > 99 ? '99+' : String(n); b.hidden = !n; });
};

function buildSidebar() {
  const groups = NAV.map(g => ({label: g.label, items: g.items.filter(m => allowed(m[0]))})).filter(g => g.items.length);
  const themeBtn = btn('ghost', Theme.get() === 'dark' ? 'moon' : 'sun', null, {class: 'theme-btn', onclick: () => { Theme.cycle(); sync(); }});
  const themeLabel = el('span', {class: 'side-label'});
  function sync() {
    const t = Theme.get();
    themeBtn.replaceChildren(icon(t === 'dark' ? 'moon' : 'sun'));
    themeBtn.setAttribute('aria-label', 'ธีม: ' + Theme.label[t] + ' (กดเพื่อเปลี่ยน)'); themeBtn.title = 'ธีม: ' + Theme.label[t];
    themeLabel.textContent = Theme.label[t];
  }
  sync();
  const u = App.user, initial = (u.name || u.username || '?').trim().charAt(0).toUpperCase();
  return el('aside', {class: 'sidebar', id: 'sidebar', 'aria-label': 'เมนูหลัก'},
    el('div', {class: 'brand'}, monogram(), el('div', {class: 'side-label brand-text'}, el('div', {class: 'brand-name'}, App.muniName()), el('div', {class: 'brand-sub'}, 'ระบบค่าธรรมเนียมขยะ'))),
    el('nav', {class: 'nav'}, groups.map(g => el('div', {class: 'nav-group'}, el('div', {class: 'nav-label side-label'}, g.label),
      g.items.map(m => el('a', {class: 'nav-item', href: '#' + m[0], 'data-r': m[0], title: m[1]}, icon(m[2]), el('span', {class: 'side-label grow'}, m[1]),
        m[4] ? el('span', {class: 'nav-badge', 'data-count': m[4], hidden: ''}, '0') : null))))),
    el('div', {class: 'side-foot'},
      el('div', {class: 'me'}, el('div', {class: 'avatar'}, initial), el('div', {class: 'side-label grow'}, el('div', {class: 'me-name'}, u.name), el('div', {class: 'me-role'}, ROLE[u.role] || u.role))),
      el('div', {class: 'foot-actions'}, themeBtn, themeLabel, el('span', {class: 'grow'}),
        btn('ghost', 'log-out', null, {'aria-label': 'ออกจากระบบ', title: 'ออกจากระบบ', onclick: () => { api('POST', '/api/staff/logout').catch(() => {}); App.logout(); }}))));
}

async function boot() {
  try { await App.refreshMe(); } catch (e) { if (e.message !== '401') renderLogin('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'); return; }
  loadConfig();
  const search = can('house.read') ? el('button', {type: 'button', class: 'search-trigger', 'aria-label': 'ค้นหาบ้านเลขที่ / รหัส', onclick: openPalette},
    icon('search'), el('span', {class: 'search-text'}, 'ค้นหาบ้านเลขที่ / รหัส'), el('span', {class: 'kbd search-kbd'}, 'Ctrl K')) : null;
  put($('root'), el('div', {class: 'shell'}, buildSidebar(), el('div', {class: 'nav-scrim', onclick: () => document.body.classList.remove('nav-open')}),
    el('div', {class: 'main-col'},
      el('header', {class: 'topbar'}, btn('ghost', 'menu', null, {class: 'menu-btn', 'aria-label': 'เปิดเมนู', onclick: () => document.body.classList.toggle('nav-open')}),
        el('nav', {class: 'crumbs', id: 'crumbs', 'aria-label': 'ตำแหน่งปัจจุบัน'}), search),
      el('main', {class: 'page', id: 'main'}))));
  App._countsAt = 0; App.refreshCounts(true);
  App.route();
}

App.rebuildNav = () => {
  const old = $('sidebar'); if (!old) return;
  old.replaceWith(buildSidebar());
  const cur = (location.hash.slice(1).split('/')[0]); const a = ALIAS[cur] || cur;
  document.querySelectorAll('.nav-item').forEach(x => { const on = x.dataset.r === a; x.classList.toggle('on', on); if (on) x.setAttribute('aria-current', 'page'); });
  App.refreshCounts(true);
};

/** ตั้ง breadcrumb บน top bar: App.crumbs([['ทะเบียนบ้าน','#houses'],['รหัส']]) */
App.crumbs = list => {
  const box = $('crumbs'); if (!box) return;
  put(box, list.map((c, i) => [i ? icon('chevron-right', 'icon-sm crumb-sep') : null,
    c[1] ? el('a', {href: c[1], class: 'crumb'}, c[0]) : el('span', {class: 'crumb crumb-now', 'aria-current': i === list.length - 1 ? 'page' : null}, c[0])]));
};

App.route = async () => {
  if (!App.user) return;
  if (App.cleanup) { try { App.cleanup(); } catch (e) {} App.cleanup = null; }
  const seq = ++App.seq, parts = location.hash.slice(1).split('/'), name = parts[0];
  if (!allowed(name)) { const f = MENU.find(m => allowed(m[0])); if (f) location.replace('#' + f[0]); else put($('main'), infoAlert('บัญชีนี้ไม่มีสิทธิ์ใช้งานเมนูใด', 'warning', 'circle-alert')); return; }
  const active = ALIAS[name] || name, m = MENU.find(x => x[0] === active);
  document.querySelectorAll('.nav-item').forEach(a => { const on = a.dataset.r === active; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.body.classList.remove('nav-open');
  document.title = m[1] + ' · ระบบค่าธรรมเนียมขยะ';
  App.crumbs([[m[1]]]);
  App.refreshCounts();
  const root = $('main');
  root.className = 'page'; window.scrollTo(0, 0);
  put(root, skel(4, 18));
  try {
    const c = await App.pages[name](root, decodeURIComponent(parts.slice(1).join('/')));
    if (typeof c === 'function') { if (seq === App.seq) App.cleanup = c; else c(); }
  } catch (e) { if (e.message !== '401' && seq === App.seq) put(root, errAlert('เกิดข้อผิดพลาด: ' + e.message)); }
};

/* ---------- command palette: ค้นหาบ้านทั่วระบบ (Ctrl/Cmd+K) ---------- */
const HOUSE_NO = /^[0-9๐-๙]+([/\-][0-9๐-๙]+)?$/;
function openPalette() {
  if (!can('house.read')) return;
  const inp = input({placeholder: 'พิมพ์บ้านเลขที่ (ตรงตัว) หรือรหัส/ชื่อเจ้าของ แล้วกด Enter', 'aria-label': 'ค้นหาบ้าน', autocomplete: 'off', 'data-autofocus': ''});
  const list = el('div', {class: 'pal-list', role: 'listbox'});
  let items = [], idx = 0, timer = 0, seq = 0, pending = false, m;
  const open = h => { m.close(); location.hash = '#house/' + h.id; };
  const paint = () => {
    put(list, items.map((h, i) => el('button', {type: 'button', role: 'option', 'aria-selected': i === idx ? 'true' : 'false', class: 'pal-item', onclick: () => open(h), onmousemove: () => { if (idx !== i) { idx = i; mark(); } }},
      icon('house'), el('div', {class: 'grow'}, el('div', {class: 'pal-title'}, h.address || h.houseNo), el('div', {class: 'small muted'}, h.code + (h.ownerName ? ' · ' + h.ownerName : ''))), payPill(h.payStatus))));
  };
  const mark = () => list.querySelectorAll('.pal-item').forEach((b, i) => { b.setAttribute('aria-selected', i === idx ? 'true' : 'false'); if (i === idx) b.scrollIntoView({block: 'nearest'}); });
  async function run() {
    const v = inp.value.trim(), s = ++seq; pending = false;
    if (!v) { items = []; put(list, el('div', {class: 'pal-hint small subtle'}, 'ตัวอย่าง: 25 หรือ 25/3 ค้นหาบ้านเลขที่ตรงตัว · H0001 หรือชื่อเจ้าของ ค้นหาแบบบางส่วน')); return; }
    put(list, el('div', {class: 'pal-hint'}, skel(2, 14)));
    const r = await App.call(null, 'GET', '/api/staff/houses?' + qs(HOUSE_NO.test(v) ? {houseNo: v, pageSize: 8} : {q: v, pageSize: 8}));
    if (s !== seq) return;
    if (!r || !r.ok) { put(list, el('div', {class: 'pal-hint'}, errAlert(r ? errMsg(r.data) : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'))); return; }
    items = r.data.items || []; idx = 0;
    if (items.length) paint(); else put(list, empty('search', 'ไม่พบบ้านที่ตรงกับ "' + v + '"'));
  }
  inp.addEventListener('input', () => { pending = true; clearTimeout(timer); timer = setTimeout(run, 220); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); idx = (idx + 1) % items.length; mark(); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); idx = (idx - 1 + items.length) % items.length; mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!pending && items[idx]) open(items[idx]); else { clearTimeout(timer); run().then(() => { if (items[0]) open(items[0]); }); } }
  });
  m = modal({bare: true, align: 'top', class: 'palette', width: 600, title: 'ค้นหาบ้าน', body: [el('div', {class: 'input-group pal-input'}, icon('search'), inp), list]});
  run();
}

App.start = () => {
  window.addEventListener('hashchange', App.route);
  window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && App.user) { e.preventDefault(); if (!document.querySelector('.palette')) openPalette(); } });
  App.token = tok.get();
  App.token ? boot() : renderLogin();
};

/** Leaflet helpers */
App.osm = map => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map);
