'use strict';
/* LIFF ชำระค่าธรรมเนียมขยะ — ข้อมูลจากเซิร์ฟเวอร์ใส่ผ่าน textContent เท่านั้น (ไม่ใช้ innerHTML) */
const $app = document.getElementById('app'), $bar = document.getElementById('bar'), $toasts = document.getElementById('toasts');
const METHOD = {QR: 'QR พร้อมเพย์', BANK: 'โอนผ่านธนาคาร', CASH: 'เงินสด'};
const CAT = {RESIDENTIAL: 'ที่อยู่อาศัย', COMMERCIAL: 'ร้านค้า/กิจการ'};
const REL = {OWNER: 'เจ้าของบ้าน', FAMILY: 'ญาติหรือคนในบ้าน', TENANT: 'ผู้เช่า', OTHER: 'อื่นๆ'};
const REQ_ST = {PENDING: ['warning', 'รอตรวจสอบ'], APPROVED: ['success', 'อนุมัติแล้ว'], REJECTED: ['danger', 'ไม่อนุมัติ']};
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const CHIPS = ['บ้านฉัน', 'บ้านพ่อแม่', 'บ้านเช่า', 'ร้านค้า'];
const NET_ERR = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง';

let cfg = {}, addrOpts = null, data = null, reqs = [], tab = 'home', loadErr = '', receipts = null, rcErr = '';
let sel = {inv: new Set(), yr: new Map()}, open = new Set();
let quote = {busy: false, err: '', amt: 0, items: []}, qTimer = 0, qSeq = 0;
let pay = null, pollT = 0, SH = null;

/* ---------- helpers ---------- */
const NS = 'http://www.w3.org/2000/svg';
function icon(name, cls) {
  const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  s.setAttribute('class', 'icon' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '/assets/icons.svg#i-' + name); s.append(u); return s;
}
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in (props || {})) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(Infinity).forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return e;
}
const put = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter(c => c != null && c !== false));
const fnum = s => (s / 100).toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const baht = s => fnum(s) + ' บาท';
const fdate = d => { const x = new Date(d); return isNaN(x) ? String(d || '-') : x.toLocaleString('th-TH', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok'}); };
const fday = d => { const x = new Date(d); return isNaN(x) ? String(d || '-') : x.toLocaleDateString('th-TH', {dateStyle: 'medium', timeZone: 'Asia/Bangkok'}); };
const ftime = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleTimeString('th-TH', {hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok'}); };
const fmonth = d => { const x = new Date(d); return isNaN(x) ? 'ไม่ระบุวันที่' : x.toLocaleDateString('th-TH', {month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok'}); };
const fper = p => { const m = /^(\d{4})-(\d{2})$/.exec(p || ''); return m && MON[+m[2] - 1] ? MON[+m[2] - 1] + ' ' + m[1] : String(p || '-'); };
const perSummary = ps => { const a = (ps || []).slice().sort(); return a.length > 3 ? fper(a[0]) + ' – ' + fper(a[a.length - 1]) + ' (' + a.length + ' งวด)' : a.map(fper).join(', '); };
const isLate = i => { const t = new Date(i.dueDate).getTime(); return !isNaN(t) && t + 864e5 < Date.now(); };
const unpaidOf = a => (a.invoices || []).filter(i => i.status === 'UNPAID');

async function api(method, path, body) {
  const h = {Authorization: 'Bearer ' + liff.getIDToken()};
  if (body) h['Content-Type'] = 'application/json';
  const r = await fetch(path, {method, headers: h, body: body ? JSON.stringify(body) : undefined});
  let j = null; try { j = await r.json(); } catch (e) {}
  return {status: r.status, ok: r.ok, data: j || {}};
}
const tryApi = async (...a) => { try { return await api(...a); } catch (e) { return {status: 0, ok: false, data: {error: NET_ERR}}; } };

function toast(msg, kind) {
  const t = el('div', {class: 'toast' + (kind === 'err' ? ' err' : '')}, icon(kind === 'err' ? 'circle-alert' : 'circle-check'), el('span', null, msg));
  $toasts.append(t); setTimeout(() => t.remove(), 3200);
}
const alertBox = (msg, kind) => el('div', {class: 'alert alert-' + (kind || 'danger'), role: 'alert'}, icon(kind === 'info' ? 'info' : 'circle-alert'), el('div', null, msg));

/* ---------- bottom sheet ---------- */
function closeSheet() {
  if (!SH) return;
  const s = SH; SH = null;
  s.el.remove(); s.bd.remove(); document.body.classList.remove('lock');
  try { if (s.prev && s.prev.isConnected) s.prev.focus(); } catch (e) {}
  if (s.o.onClose) s.o.onClose();
}
function openSheet(o) {
  closeSheet();
  const s = {o, prev: document.activeElement};
  s.bd = el('div', {class: 'backdrop', onclick: () => { if (o.dismiss !== false) closeSheet(); }});
  s.head = el('div', {class: 'sh-head'}); s.body = el('div', {class: 'sh-body'}); s.foot = el('div', {class: 'sh-foot', hidden: true});
  s.el = el('div', {class: 'sheet s' + (o.full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.label || ''}, s.head, s.body, s.foot);
  s.setFoot = (...k) => { const a = k.flat(Infinity).filter(Boolean); put(s.foot, a); s.foot.hidden = !a.length; };
  /** หัวเรื่อง: title, back (fn), step {n,of} */
  s.setHead = (title, back, step) => {
    s.head.classList.toggle('has-back', !!back);
    put(s.head,
      back ? el('button', {class: 'icon-btn', type: 'button', 'aria-label': 'ย้อนกลับ', onclick: back}, icon('arrow-left', 'icon-lg')) : null,
      el('div', {class: 'sh-title'}, title),
      step ? el('span', {class: 'sh-step'}, step.n + '/' + step.of) : null,
      el('button', {class: 'icon-btn', type: 'button', 'aria-label': 'ปิด', onclick: closeSheet}, icon('x', 'icon-lg')));
  };
  document.body.append(s.bd, s.el); document.body.classList.add('lock'); SH = s;
  return s;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && SH && SH.o.dismiss !== false) closeSheet(); });

/* ---------- init ---------- */
async function init() {
  put($app, skeletons());
  try {
    cfg = await (await fetch('/api/config')).json();
    const m = cfg.municipality || {};
    document.getElementById('muni').textContent = m.name || 'ระบบชำระค่าธรรมเนียมขยะ';
    // โหมดสาธิต (เปิดในเบราว์เซอร์ทั่วไป ไม่ผ่าน LINE)
    if (cfg.demo) window.liff = {init: async () => {}, isLoggedIn: () => true, login() {}, getIDToken: () => 'demo-U1'};
    await liff.init({liffId: cfg.liffId});
    if (!liff.isLoggedIn()) { liff.login(); return; }
  } catch (e) {
    put($app, alertBox('ไม่สามารถเริ่มระบบได้ กรุณาปิดแล้วเปิดใหม่อีกครั้ง')); return;
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
  await load();
  const tk = linkToken();
  if (tk) { try { history.replaceState(null, '', location.pathname); } catch (e) {} tokenFlow(tk); }
}

function linkToken() {
  const p = new URLSearchParams(location.search); let t = p.get('link');
  if (!t && p.get('liff.state')) {
    const st = p.get('liff.state'), i = st.indexOf('?');
    t = new URLSearchParams(i >= 0 ? st.slice(i + 1) : st.replace(/^\//, '')).get('link');
  }
  return t && t.trim() ? t.trim() : null;
}

function setTab(t) {
  tab = t;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  render();
  if (t === 'rc') loadReceipts();
}

async function load(quiet) {
  if (!quiet) { loadErr = ''; if (!data) put($app, skeletons()); }
  const r = await tryApi('GET', '/api/liff/accounts');
  if (!r.ok) { if (!data) { loadErr = r.data.error || 'โหลดข้อมูลไม่สำเร็จ'; render(); } return false; }
  setData(r.data); render(); loadReqs(); return true;
}
async function loadReqs() {
  const r = await tryApi('GET', '/api/liff/link-requests'); // อาจยังไม่มีบนเซิร์ฟเวอร์ (404) — ข้ามเงียบๆ
  reqs = r.ok && Array.isArray(r.data.items) ? r.data.items : [];
  if (tab === 'home' && data) render();
}
function setData(d) {
  data = {accounts: d.accounts || [], currentFiscalYear: d.currentFiscalYear};
  const ids = new Set(); data.accounts.forEach(a => unpaidOf(a).forEach(i => ids.add(i.id)));
  [...sel.inv].forEach(id => { if (!ids.has(id)) sel.inv.delete(id); });
  const codes = new Set(data.accounts.map(a => a.code));
  [...sel.yr].forEach(([k, v]) => { if (!codes.has(v.payerCode)) sel.yr.delete(k); });
  scheduleQuote();
}

/* ---------- render: บ้านของฉัน ---------- */
function skeletons() {
  const sk = (w, h) => el('div', {class: 'skeleton', style: 'width:' + w + ';height:' + h + 'px'});
  return [0, 1].map(() => el('div', {class: 'card sk-card'}, sk('40%', 16), sk('70%', 14), sk('100%', 44)));
}

function render() {
  const bar = tab === 'home' && data && data.accounts.length && (sel.inv.size || sel.yr.size);
  $app.classList.toggle('has-bar', !!bar);
  if (tab === 'rc') renderReceipts(); else renderHome();
  updateBar();
}

function renderHome() {
  if (loadErr && !data) {
    put($app, alertBox(loadErr), el('button', {class: 'btn btn-secondary btn-lg btn-block', type: 'button', onclick: () => load()}, icon('refresh-cw'), 'ลองใหม่')); return;
  }
  if (!data) { put($app, skeletons()); return; }
  const accs = data.accounts, out = [];
  if (!accs.length) {
    out.push(el('div', {class: 'card'}, el('div', {class: 'empty'}, icon('house'),
      el('h3', {style: 'color:var(--text)'}, 'ยังไม่มีบ้านที่เชื่อมไว้'),
      el('p', {class: 'small'}, 'เชื่อมบ้านของคุณเพื่อดูยอดค้างและชำระผ่าน LINE'),
      el('button', {class: 'btn btn-primary btn-lg', type: 'button', style: 'margin-top:8px', onclick: () => addHouse()}, 'เพิ่มบ้าน'))));
    if (reqs.length) out.push(requestsSection());
  } else {
    out.push(summaryCard(), ...accs.map(houseCard));
    if (reqs.length) out.push(requestsSection());
    out.push(el('button', {class: 'btn btn-secondary btn-lg btn-block', type: 'button', onclick: () => addHouse()}, icon('plus'), 'เพิ่มบ้าน'));
  }
  put($app, out);
}

function summaryCard() {
  let total = 0, n = 0, houses = 0;
  data.accounts.forEach(a => { const u = unpaidOf(a); if (u.length) houses++; u.forEach(i => { total += i.amountSatang; n++; }); });
  const card = el('div', {class: 'card sum'}, el('div', {class: 'sum-label'}, 'ยอดค้างชำระทั้งหมด'),
    el('div', {class: 'sum-amt'}, fnum(total), el('small', null, 'บาท')));
  if (!n) { card.append(el('div', {class: 'sum-ok'}, icon('circle-check'), 'ไม่มีรายการค้างชำระ')); return card; }
  card.append(el('div', {class: 'sum-meta'}, 'ค้าง ' + n + ' งวด · ' + houses + ' บ้าน'),
    el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: ev => {
      sel = {inv: new Set(), yr: new Map()};
      data.accounts.forEach(a => unpaidOf(a).forEach(i => sel.inv.add(i.id)));
      payNow(ev.currentTarget);
    }}, 'ชำระทั้งหมด'));
  return card;
}

function houseCard(a) {
  const fy = data.currentFiscalYear, un = unpaidOf(a), tot = un.reduce((s, i) => s + i.amountSatang, 0), late = un.filter(isLate).length;
  const pill = !un.length ? el('span', {class: 'pill pill-success'}, 'ชำระแล้ว')
    : late ? el('span', {class: 'pill pill-danger'}, 'เกินกำหนด ' + late + ' งวด') : el('span', {class: 'pill pill-warning'}, 'ค้างชำระ');
  const panel = el('div', {class: 'panel', hidden: !open.has(a.code)});
  const due = el('button', {class: 'due', type: 'button', 'aria-expanded': String(open.has(a.code)), onclick: () => {
    const on = !open.has(a.code); if (on) open.add(a.code); else open.delete(a.code);
    due.setAttribute('aria-expanded', String(on)); panel.hidden = !on;
  }}, el('div', {class: 'due-l'}, el('div', {class: 'due-k'}, un.length ? 'ค้างชำระ ' + un.length + ' งวด' : 'ยอดค้างชำระ'),
    un.length ? el('div', {class: 'due-v'}, fnum(tot), ' บาท') : el('div', {class: 'due-v zero'}, 'ไม่มีรายการค้างชำระ')),
    pill, icon('chevron-down', 'chev'));
  if (un.length) {
    panel.append(el('div', {class: 'panel-h'}, 'เลือกงวดที่ต้องการชำระ'),
      ...un.map(i => opt(sel.inv.has(i.id), el('span', null, fper(i.period), el('span', {class: 'opt-s' + (isLate(i) ? ' late' : '')}, 'ครบกำหนด ' + fday(i.dueDate))),
        baht(i.amountSatang), on => { if (on) sel.inv.add(i.id); else sel.inv.delete(i.id); changed(); })));
  }
  panel.append(el('div', {class: 'panel-h'}, 'ชำระเป็นรายปี'),
    opt(sel.yr.has(a.code + '|' + fy), 'ทั้งปีงบประมาณ ' + fy, '', on => toggleYr(a.code, fy, on)),
    opt(sel.yr.has(a.code + '|' + (fy + 1)), 'ล่วงหน้าทั้งปี ' + (fy + 1), '', on => toggleYr(a.code, fy + 1, on)));
  return el('div', {class: 'card house'},
    el('div', {class: 'house-top'},
      el('div', {class: 'grow'},
        el('div', {class: 'house-name'}, a.label, el('span', {class: 'pill pill-brand no-dot'}, CAT[a.category] || a.category || '')),
        el('div', {class: 'house-addr'}, icon('map-pin', 'icon-sm'), el('span', null, a.address || a.addressMasked || '-')),
        a.nameMasked ? el('div', {class: 'house-owner'}, icon('user', 'icon-sm'), a.nameMasked) : null),
      el('button', {class: 'icon-btn', type: 'button', 'aria-label': 'ตัวเลือกของ ' + a.label, onclick: () => houseMenu(a)}, icon('ellipsis', 'icon-lg'))),
    due, panel);
}

function opt(checked, text, amt, onchange) {
  const c = el('input', {type: 'checkbox', checked, onchange: () => onchange(c.checked)});
  return el('label', {class: 'opt'}, c, el('span', {class: 'opt-t'}, text), amt ? el('span', {class: 'opt-a'}, amt) : null);
}
function toggleYr(code, fy, on) {
  const k = code + '|' + fy;
  if (on) sel.yr.set(k, {payerCode: code, fiscalYear: fy}); else sel.yr.delete(k);
  changed();
}
function changed() { scheduleQuote(); updateBar(); $app.classList.toggle('has-bar', !!(sel.inv.size || sel.yr.size)); }

function requestsSection() {
  return el('div', {class: 'stack', style: 'gap:8px'}, el('div', {class: 'sec-h'}, 'คำขอเชื่อมบ้าน'),
    el('div', {class: 'card'}, reqs.map(q => {
      const st = REQ_ST[q.status] || ['', q.status || ''];
      return el('div', {class: 'req-item'}, icon('send', 'icon-lg'),
        el('div', {class: 'grow'}, el('div', {style: 'font-weight:500'}, q.label || q.address),
          el('div', {class: 'small muted'}, q.address || ''),
          el('div', {class: 'xs subtle'}, (REL[q.relation] || '') + (q.createdAt ? ' · ส่งเมื่อ ' + fday(q.createdAt) : '')),
          q.reviewNote ? el('div', {class: 'req-note'}, 'เจ้าหน้าที่แจ้ง: ' + q.reviewNote) : null),
        el('span', {class: 'pill pill-' + st[0]}, st[1]));
    })));
}

/* ---------- เมนูบ้าน / บัตรผู้ชำระ / ยกเลิกเชื่อม ---------- */
function houseMenu(a) {
  const s = openSheet({label: a.label});
  s.setHead(a.label);
  put(s.body, el('div', {class: 'small muted', style: 'margin-top:-6px'}, 'รหัสผู้ชำระ ' + a.code + (a.rateSatang ? ' · อัตรา ' + baht(a.rateSatang) + '/เดือน' : '')),
    el('div', null,
      el('button', {class: 'act', type: 'button', onclick: () => payerCard(a)}, icon('qr-code'), el('span', null, 'บัตรผู้ชำระ (แสดงที่เคาน์เตอร์)')),
      el('button', {class: 'act danger', type: 'button', onclick: () => confirmUnlink(a)}, icon('unlink'), 'ยกเลิกการเชื่อม')));
}

async function payerCard(a) {
  const s = openSheet({label: 'บัตรผู้ชำระ'});
  s.setHead('บัตรผู้ชำระ');
  put(s.body, el('div', {class: 'skeleton', style: 'width:264px;height:264px;align-self:center'}));
  const r = await tryApi('GET', '/api/liff/accounts/' + encodeURIComponent(a.code) + '/card');
  if (SH !== s) return;
  if (!r.ok || !r.data.qrDataUrl) { put(s.body, alertBox(r.data.error || 'โหลดบัตรไม่สำเร็จ')); return; }
  put(s.body, el('div', {class: 'center'}, el('div', {style: 'font-weight:600'}, a.label), el('div', {class: 'small muted'}, a.address || '')),
    el('div', {class: 'qrbox'}, el('img', {src: r.data.qrDataUrl, alt: 'QR บัตรผู้ชำระ ' + a.code})),
    el('div', {class: 'center'}, el('div', {class: 'big-amt', style: 'font-size:var(--fs-xl)'}, a.code), el('div', {class: 'xs subtle'}, r.data.text || '')),
    el('div', {class: 'alert'}, icon('info'), el('div', null, 'ให้เจ้าหน้าที่สแกนเพื่อชำระที่เคาน์เตอร์')));
}

function confirmUnlink(a) {
  const s = openSheet({label: 'ยกเลิกการเชื่อม'});
  s.setHead('ยกเลิกการเชื่อมบ้าน');
  const err = el('div');
  put(s.body, el('p', null, 'ยกเลิกการเชื่อม "' + a.label + '" ใช่หรือไม่?'),
    el('p', {class: 'small muted', style: 'margin-top:-8px'}, 'คุณจะไม่เห็นยอดค้างของบ้านหลังนี้ใน LINE จนกว่าจะเชื่อมใหม่'), err);
  const go = el('button', {class: 'btn btn-danger btn-lg btn-block', type: 'button', onclick: async () => {
    go.disabled = true; put(err);
    const r = await tryApi('DELETE', '/api/liff/accounts/' + encodeURIComponent(a.code));
    if (r.ok) { open.delete(a.code); closeSheet(); toast('ยกเลิกการเชื่อมแล้ว'); await load(true); return; }
    put(err, alertBox(r.data.error || 'ยกเลิกไม่สำเร็จ')); go.disabled = false;
  }}, 'ยกเลิกการเชื่อม');
  s.setFoot(go, el('button', {class: 'btn btn-secondary btn-lg btn-block', type: 'button', onclick: closeSheet}, 'ไม่ยกเลิก'));
}

/* ---------- quote + pay bar ---------- */
function body() { return {invoiceIds: [...sel.inv], years: [...sel.yr.values()]}; }
function scheduleQuote() {
  clearTimeout(qTimer); const seq = ++qSeq, b = body();
  if (!b.invoiceIds.length && !b.years.length) { quote = {busy: false, err: '', amt: 0, items: []}; return; }
  quote.busy = true; quote.err = '';
  qTimer = setTimeout(async () => {
    const r = await tryApi('POST', '/api/liff/quote', b);
    if (seq !== qSeq) return;
    quote = r.ok ? {busy: false, err: '', amt: r.data.amountSatang, items: r.data.items || []} : {busy: false, err: r.data.error || 'คำนวณยอดไม่สำเร็จ', amt: 0, items: []};
    updateBar();
  }, 300);
}
function updateBar() {
  const on = tab === 'home' && data && data.accounts.length && (sel.inv.size || sel.yr.size);
  $bar.classList.toggle('hidden', !on); document.body.classList.toggle('has-paybar', !!on);
  if (!on) return;
  const ok = !quote.busy && !quote.err && quote.items.length > 0;
  const btn = el('button', {class: 'btn btn-primary btn-lg', type: 'button', disabled: !ok, onclick: ev => payNow(ev.currentTarget)}, icon('qr-code'), 'ชำระด้วย QR');
  put($bar, quote.err ? el('div', {class: 'paybar-err'}, alertBox(quote.err)) : null,
    el('div', {class: 'paybar-in'}, el('div', {class: 'paybar-t'},
      el('div', {class: 'paybar-k'}, quote.busy ? 'กำลังคำนวณ…' : quote.items.length + ' รายการ'),
      el('div', {class: 'paybar-v'}, quote.busy || quote.err ? ' ' : 'รวม ' + baht(quote.amt))), btn));
}

/* ---------- ชำระเงิน (bottom sheet) ---------- */
async function payNow(btn) {
  btn.disabled = true;
  const r = await tryApi('POST', '/api/liff/orders', body());
  btn.disabled = false;
  if (!r.ok) { quote.err = r.data.error || 'สร้าง QR ไม่สำเร็จ'; toast(quote.err, 'err'); updateBar(); return; }
  quote.err = '';
  pay = {o: r.data, status: 'OPEN'};
  paySheet(); startPoll();
}

function paySheet() {
  const o = pay.o, groups = new Map();
  (o.items || []).forEach(i => { const k = i.label || i.payerCode; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  const s = openSheet({label: 'ชำระด้วย QR', onClose: () => { const paid = pay && pay.status === 'PAID'; stopPoll(); pay = null; if (paid) toast('ชำระเงินสำเร็จ'); load(true); }});
  s.setHead('ชำระด้วย QR');
  const st = el('div'); pay.ui = st;
  const m = cfg.municipality || {};
  const counter = 'หรือชำระเงินสดที่เคาน์เตอร์เทศบาล' + (m.officeHours ? ' ' + m.officeHours : '') + (m.phone ? ' โทร ' + m.phone : '');
  put(s.body,
    el('div', {class: 'qrbox', id: 'qrbox'}, el('img', {src: o.qrDataUrl, alt: 'QR พร้อมเพย์'})),
    el('div', {class: 'center'}, el('div', {class: 'big-amt'}, fnum(o.amountSatang), el('small', {style: 'font-size:var(--fs-md);font-weight:500;margin-left:6px'}, 'บาท')),
      el('div', {class: 'xs subtle', style: 'margin-top:4px'}, 'เลขที่ ' + o.orderNo + (o.expiresAt ? ' · หมดอายุ ' + ftime(o.expiresAt) + ' น.' : ''))),
    st,
    el('div', {class: 'items-s'}, [...groups].map(([k, its]) => el('div', {style: 'margin-bottom:6px'}, el('div', {style: 'font-weight:500;color:var(--text)'}, k),
      its.map(i => el('div', {class: 'r'}, el('span', null, fper(i.period)), el('span', null, baht(i.amountSatang))))))),
    el('div', {class: 'alert'}, icon('building-2'), el('div', null, counter)));
  drawPayStatus(s);
}

function drawPayStatus(s) {
  s = s || SH; if (!pay || !pay.ui || !s) return;
  const o = pay.o, qb = document.getElementById('qrbox');
  if (qb) qb.classList.toggle('done', pay.status === 'PAID');
  if (pay.status === 'PAID') {
    put(pay.ui, el('div', {class: 'status ok', role: 'status'}, icon('circle-check'), 'ชำระเงินสำเร็จ ใบเสร็จส่งเข้า LINE แล้ว'));
    s.setFoot(el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: () => { closeSheet(); setTab('rc'); }}, icon('receipt'), 'ดูใบเสร็จ'));
    return;
  }
  const line = pay.status === 'MISMATCH' || pay.status === 'REFUND' ? el('div', {class: 'status bad', role: 'alert'}, icon('circle-alert'), 'ยอดเงินไม่ตรงหรือรายการซ้ำ เจ้าหน้าที่จะติดต่อกลับ')
    : pay.status === 'TIMEOUT' ? el('div', {class: 'status'}, icon('clock'), 'หมดเวลารอการชำระเงิน หากชำระแล้วโปรดตรวจสอบในแท็บใบเสร็จ')
    : el('div', {class: 'status', role: 'status'}, el('span', {class: 'spin'}), 'รอการชำระเงิน…');
  put(pay.ui, line);
  const foot = [];
  if (pay.status === 'OPEN') foot.push(el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: () => saveQr(o)}, icon('download'), 'บันทึกรูป QR แล้วเปิดแอปธนาคาร'));
  if (cfg.demo && pay.status === 'OPEN') foot.push(el('button', {class: 'btn btn-secondary btn-lg btn-block', type: 'button', onclick: async ev => {
    const b = ev.currentTarget; b.disabled = true;
    const r = await tryApi('POST', '/api/demo/pay', {orderNo: o.orderNo});
    b.disabled = false; if (!r.ok) toast(r.data.error || 'จำลองไม่สำเร็จ', 'err'); else checkOrder();
  }}, 'จำลองการชำระเงิน (สาธิต)'));
  s.setFoot(foot);
}
function saveQr(o) {
  try { const a = el('a', {href: o.qrDataUrl, download: 'qr-' + o.orderNo + '.png'}); document.body.append(a); a.click(); a.remove(); } catch (e) {}
  toast('หากไม่ได้บันทึก ให้กดค้างที่รูป QR แล้วเลือกบันทึกรูป');
}

function stopPoll() { clearInterval(pollT); }
async function checkOrder() {
  if (!pay) return;
  const no = pay.o.orderNo, r = await tryApi('GET', '/api/liff/orders/' + encodeURIComponent(no));
  if (!pay || pay.o.orderNo !== no) return;
  if (r.ok && r.data.status && r.data.status !== 'OPEN') {
    pay.status = r.data.status; stopPoll(); drawPayStatus();
    if (pay.status === 'PAID') { sel = {inv: new Set(), yr: new Map()}; scheduleQuote(); load(true); receipts = null; }
  }
}
function startPoll() {
  stopPoll(); const end = Date.now() + 10 * 60 * 1000;
  pollT = setInterval(() => {
    if (!pay) return stopPoll();
    if (Date.now() > end) { pay.status = 'TIMEOUT'; stopPoll(); drawPayStatus(); return; }
    checkOrder();
  }, 5000);
}

/* ---------- ใบเสร็จ ---------- */
async function loadReceipts() {
  if (receipts) return;
  rcErr = ''; render();
  const r = await tryApi('GET', '/api/liff/receipts');
  if (r.ok) receipts = r.data.receipts || []; else rcErr = r.data.error || 'โหลดใบเสร็จไม่สำเร็จ';
  if (tab === 'rc') render();
}
function renderReceipts() {
  if (rcErr) { put($app, alertBox(rcErr), el('button', {class: 'btn btn-secondary btn-lg btn-block', type: 'button', onclick: loadReceipts}, icon('refresh-cw'), 'ลองใหม่')); return; }
  if (!receipts) { put($app, skeletons()); return; }
  if (!receipts.length) { put($app, el('div', {class: 'card'}, el('div', {class: 'empty'}, icon('receipt'), el('h3', {style: 'color:var(--text)'}, 'ยังไม่มีใบเสร็จ'), el('p', {class: 'small'}, 'ใบเสร็จจะแสดงที่นี่หลังชำระเงิน')))); return; }
  const groups = new Map();
  receipts.slice().sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt)).forEach(x => { const k = fmonth(x.paidAt); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
  put($app, [...groups].map(([k, rs]) => el('div', {class: 'stack', style: 'gap:8px'}, el('div', {class: 'rc-month'}, k),
    el('div', {class: 'card'}, el('div', {class: 'list'}, rs.map(x => {
      const kids = [el('div', {class: 'rc-ico'}, icon('receipt', 'icon-lg')),
        el('div', {class: 'grow'}, el('div', {style: 'font-weight:500'}, x.label || x.payerCode),
          el('div', {class: 'small muted'}, perSummary(x.periods)),
          el('div', {class: 'xs subtle'}, fday(x.paidAt) + ' · ' + (METHOD[x.method] || x.method || ''))),
        el('div', {class: 'rc-amt'}, baht(x.amountSatang)), x.verifyUrl ? icon('chevron-right', 'subtle') : null];
      return x.verifyUrl ? el('a', {class: 'list-item clickable rc-item', href: x.verifyUrl, target: '_blank', rel: 'noopener'}, kids) : el('div', {class: 'list-item rc-item'}, kids);
    }))))));
}

/* ---------- ส่วนประกอบฟอร์มที่ใช้ซ้ำ ---------- */
/** ชิปชื่อเรียก + ช่องพิมพ์เอง — คืน {node, get()} */
function labelPicker(init, onChange) {
  const inp = el('input', {class: 'input input-lg', type: 'text', maxlength: '30', autocomplete: 'off', placeholder: 'หรือพิมพ์ชื่อเรียกเอง', value: init || '', 'aria-label': 'ชื่อเรียก'});
  const chips = CHIPS.map(t => el('button', {class: 'chip', type: 'button', 'aria-pressed': String(t === init), onclick: () => { inp.value = t; sync(); onChange(); }}, t));
  const sync = () => chips.forEach((c, i) => c.setAttribute('aria-pressed', String(inp.value.trim() === CHIPS[i])));
  inp.addEventListener('input', () => { sync(); onChange(); });
  return {node: el('div', {class: 'stack', style: 'gap:10px'}, el('div', {class: 'chips'}, chips), inp), get: () => inp.value.trim()};
}
function consentBox(onChange, init) {
  const cb = el('input', {type: 'checkbox', checked: !!init, onchange: onChange});
  return {node: el('div', {class: 'consent'}, el('label', {class: 'check'}, cb, el('span', null, 'ข้าพเจ้ายินยอมให้เทศบาลเก็บและใช้ข้อมูลเพื่อการเรียกเก็บค่าธรรมเนียมขยะ ตาม', el('a', {href: '/privacy.html', target: '_blank', rel: 'noopener'}, 'นโยบายคุ้มครองข้อมูลส่วนบุคคล')))), get: () => cb.checked};
}

/* ---------- เพิ่มบ้าน (wizard) ---------- */
let W = null;
function addHouse() {
  W = {view: 'search', hn: '', opts: {subdistrict: '', community: '', road: '', soi: ''}, more: false, results: null, searchErr: '', picked: null,
    method: 'phone', digits: '', relation: 'OWNER', contact: '', note: '', label: '', consent: false, err: '', errStatus: 0,
    pc: '', inv: ''};
  const s = openSheet({full: true, dismiss: false, label: 'เพิ่มบ้าน', onClose: () => { W = null; }});
  if (!addrOpts) fetch('/api/public/address-options').then(r => r.json()).then(o => { addrOpts = o || {}; if (W && W.view === 'search') drawWizard(); }).catch(() => {});
  drawWizard();
}
const STEP = {search: 1, method: 2, label: 3};
function drawWizard() {
  const s = SH; if (!s || !W) return;
  const v = W.view, back = {method: 'search', label: 'method', classic: 'search'}[v];
  s.setHead(v === 'done' ? 'ส่งคำขอแล้ว' : v === 'classic' ? 'เชื่อมด้วยเลขใบแจ้งหนี้' : 'เพิ่มบ้าน', back ? () => { W.err = ''; W.view = back; drawWizard(); } : null, STEP[v] ? {n: STEP[v], of: 3} : null);
  const prog = STEP[v] ? el('div', {class: 'sh-prog', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': '3', 'aria-valuenow': String(STEP[v])}, el('span', {style: 'width:' + (STEP[v] / 3 * 100) + '%'})) : null;
  s.el.querySelector('.sh-prog')?.remove(); if (prog) s.head.after(prog);
  ({search: wizSearch, method: wizMethod, label: wizLabel, classic: wizClassic, done: wizDone}[v])(s);
  s.body.scrollTop = 0;
}

function wizSearch(s) {
  const hn = el('input', {class: 'input input-lg', type: 'text', inputmode: 'text', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', placeholder: 'เช่น 99/1', value: W.hn, 'aria-label': 'บ้านเลขที่'});
  const fields = [['subdistrict', 'subdistricts', 'ตำบล'], ['community', 'communities', 'ชุมชน'], ['road', 'roads', 'ถนน'], ['soi', 'sois', 'ซอย']];
  const selects = fields.map(([k, ok, name]) => {
    const sl = el('select', {class: 'select', 'aria-label': name}, el('option', {value: ''}, 'ทั้งหมด'), ((addrOpts || {})[ok] || []).map(x => el('option', {value: x}, x)));
    sl.value = W.opts[k]; sl.addEventListener('change', () => { W.opts[k] = sl.value; });
    return el('div', {class: 'field'}, el('label', {class: 'label'}, name), sl);
  });
  const adv = el('div', {class: 'grid2', hidden: !W.more}, selects);
  const more = el('button', {class: 'more', type: 'button', 'aria-expanded': String(W.more), onclick: () => { W.more = !W.more; adv.hidden = !W.more; more.setAttribute('aria-expanded', String(W.more)); }}, 'ระบุเพิ่มเติม', icon('chevron-down'));
  const out = el('div');
  const go = el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: search}, icon('search'), 'ค้นหา');
  hn.addEventListener('input', () => { W.hn = hn.value; });
  hn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  drawResults(out);
  async function search() {
    W.hn = hn.value.trim(); W.searchErr = '';
    if (!W.hn) { W.results = null; W.searchErr = 'กรุณากรอกบ้านเลขที่'; drawResults(out); hn.focus(); return; }
    const q = {houseNo: W.hn, ...W.opts};
    const qs = Object.keys(q).filter(k => q[k]).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
    go.disabled = true; put(out, el('div', {class: 'skeleton', style: 'height:64px'}));
    const r = await tryApi('GET', '/api/liff/houses/search?' + qs);
    go.disabled = false; if (SH !== s || !W) return;
    if (!r.ok) { W.results = null; W.searchErr = r.data.error || 'ค้นหาไม่สำเร็จ'; } else W.results = r.data.items || [];
    drawResults(out);
  }
  put(s.body,
    el('div', null, el('h2', {class: 'sh-h'}, 'ค้นหาบ้านของคุณ'), el('p', {class: 'sh-lead'}, 'ใช้บ้านเลขที่ที่ลงทะเบียนไว้กับเทศบาล ไม่ต้องใช้เลขใบแจ้งหนี้')),
    el('div', {class: 'field'}, el('label', {class: 'label'}, 'บ้านเลขที่ *'), hn, el('div', {class: 'hint'}, 'ค้นหาแบบตรงตัว — 3 จะไม่แสดง 13 หรือ 3/1')),
    more, adv, go, out,
    el('button', {class: 'link-btn', type: 'button', onclick: () => { W.err = ''; W.view = 'classic'; drawWizard(); }}, 'มีเลขที่ใบแจ้งหนี้? เชื่อมด้วยเลขใบแจ้งหนี้'));
  s.setFoot();
}
function drawResults(out) {
  if (W.searchErr) { put(out, alertBox(W.searchErr)); return; }
  if (!W.results) { put(out); return; }
  if (!W.results.length) { put(out, el('div', {class: 'card'}, el('div', {class: 'empty', style: 'padding:24px 16px'}, icon('search'), el('div', {style: 'color:var(--text);font-weight:500'}, 'ไม่พบบ้านเลขที่นี้'),
    el('div', {class: 'small'}, 'ตรวจสอบบ้านเลขที่อีกครั้ง หรือติดต่อเทศบาล' + ((cfg.municipality || {}).phone ? ' โทร ' + cfg.municipality.phone : ''))))); return; }
  put(out, el('div', {class: 'sec-h', style: 'margin-bottom:8px'}, 'พบ ' + W.results.length + ' หลัง · แตะเพื่อเลือก'),
    el('div', {class: 'card', style: 'overflow:hidden'}, W.results.map(h => el('button', {class: 'hit', type: 'button', onclick: () => {
      W.picked = h; W.method = h.hasPhone ? 'phone' : 'request'; W.err = ''; W.view = 'method'; drawWizard();
    }}, el('div', {class: 'grow'}, el('div', {class: 'hit-t'}, h.address || h.houseNo), el('div', {class: 'hit-s'}, h.ownerMasked || ''),
      el('div', {style: 'margin-top:6px'}, el('span', {class: 'pill pill-brand no-dot'}, CAT[h.category] || h.category || ''))),
      icon('chevron-right', 'subtle')))));
}

function pickedCard(h) {
  return el('div', {class: 'card picked'}, el('div', {class: 'rc-ico'}, icon('house', 'icon-lg')),
    el('div', {class: 'grow'}, el('div', {style: 'font-weight:500'}, h.address || h.houseNo), el('div', {class: 'small muted'}, h.ownerMasked || '')));
}

function wizMethod(s) {
  const h = W.picked, next = el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: () => { W.err = ''; W.view = 'label'; drawWizard(); }}, 'ถัดไป');
  const valid = () => W.method === 'phone' ? /^\d{4}$/.test(W.digits) : (/^[0-9\s\-+]{9,15}$/.test(W.contact.trim()) && !!W.relation);
  const refresh = () => { next.disabled = !valid(); };
  const radio = (val, title, sub, bodyNodes) => {
    const r = el('input', {type: 'radio', name: 'm', value: val, checked: W.method === val, onchange: () => { W.method = val; refresh(); }});
    return el('div', {class: 'mcard'}, el('label', {class: 'mhead'}, r, el('div', {class: 'grow'}, el('div', {class: 'mt'}, title), el('div', {class: 'ms'}, sub))), el('div', {class: 'mbody'}, bodyNodes));
  };
  const boxes = [0, 1, 2, 3].map(i => el('input', {class: 'input digit', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '1', autocomplete: 'one-time-code', 'aria-label': 'เลขหลักที่ ' + (i + 1), value: W.digits[i] || ''}));
  const sync = () => { W.digits = boxes.map(b => b.value).join(''); refresh(); };
  boxes.forEach((b, i) => {
    b.addEventListener('input', () => { b.value = b.value.replace(/\D/g, '').slice(-1); sync(); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); });
    b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) { boxes[i - 1].value = ''; boxes[i - 1].focus(); sync(); } });
    b.addEventListener('focus', () => b.select());
    b.addEventListener('paste', e => {
      const t = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(-4); if (!t) return;
      e.preventDefault(); boxes.forEach((x, j) => { x.value = t[j] || ''; }); sync(); boxes[Math.min(t.length, 3)].focus();
    });
  });
  const rel = el('select', {class: 'select', 'aria-label': 'ความเกี่ยวข้อง'}, Object.keys(REL).map(k => el('option', {value: k}, REL[k])));
  rel.value = W.relation; rel.addEventListener('change', () => { W.relation = rel.value; refresh(); });
  const tel = el('input', {class: 'input', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '08x-xxx-xxxx', maxlength: '15', value: W.contact});
  tel.addEventListener('input', () => { W.contact = tel.value; refresh(); });
  const note = el('textarea', {class: 'textarea', maxlength: '200', placeholder: 'เช่น ชื่อในทะเบียนเป็นของคุณพ่อ'}); note.value = W.note;
  note.addEventListener('input', () => { W.note = note.value; });
  put(s.body, pickedCard(h),
    el('div', null, el('h2', {class: 'sh-h'}, 'ยืนยันว่าเป็นบ้านของคุณ'), el('p', {class: 'sh-lead'}, 'เลือกวิธีที่สะดวก')),
    h.hasPhone ? radio('phone', 'ยืนยันด้วยเบอร์โทร', 'เชื่อมได้ทันที', [el('div', {class: 'small muted'}, 'กรอกเลข 4 ตัวท้ายของเบอร์โทรที่ลงทะเบียนไว้กับเทศบาล'), el('div', {class: 'digits'}, boxes)]) : null,
    radio('request', 'ส่งคำขอให้เจ้าหน้าที่ตรวจสอบ', 'ใช้เวลา 1–2 วันทำการ', [
      el('div', {class: 'field'}, el('label', {class: 'label'}, 'คุณเป็น'), rel),
      el('div', {class: 'field'}, el('label', {class: 'label'}, 'เบอร์โทรติดต่อ *'), tel),
      el('div', {class: 'field'}, el('label', {class: 'label'}, 'หมายเหตุ (ถ้ามี)'), note)]),
    el('div', {class: 'infoRow'}, icon('building-2'), el('div', null, 'หรือไปที่เคาน์เตอร์เทศบาล ให้เจ้าหน้าที่แสดง QR แล้วสแกนด้วย LINE')));
  refresh(); s.setFoot(next);
}

function wizLabel(s) {
  const lp = labelPicker(W.label, () => { W.label = lp.get(); refresh(); }), cs = consentBox(() => { W.consent = cs.get(); refresh(); }, W.consent);
  const req = W.method === 'request';
  const go = el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: submit}, req ? 'ส่งคำขอ' : 'เชื่อมบ้านทันที');
  const errBox = el('div');
  const refresh = () => { go.disabled = !(lp.get() && cs.get()); };
  async function submit() {
    W.label = lp.get(); go.disabled = true; put(errBox);
    const p = W.picked;
    const r = req ? await tryApi('POST', '/api/liff/link-requests', {payerCode: p.code, label: W.label, relation: W.relation, note: W.note.trim(), contactPhone: W.contact.trim(), consent: true})
      : await tryApi('POST', '/api/liff/accounts/verify-phone', {payerCode: p.code, phoneLast4: W.digits, label: W.label, consent: true});
    if (SH !== s || !W) return;
    if (r.ok) {
      if (req) { W.view = 'done'; drawWizard(); loadReqs(); return; }
      setData(r.data); closeSheet(); render(); toast('เชื่อมบ้านเรียบร้อยแล้ว'); return;
    }
    const msg = r.status === 429 ? 'กรอกเบอร์ผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่ หรือส่งคำขอให้เจ้าหน้าที่ตรวจสอบ'
      : r.status === 404 && req ? 'ระบบส่งคำขอยังไม่พร้อมใช้งาน กรุณาลองใหม่ภายหลัง' : r.data.error || (req ? 'ส่งคำขอไม่สำเร็จ' : 'เบอร์โทรไม่ตรงกับที่ลงทะเบียนไว้');
    put(errBox, alertBox(msg), !req ? el('button', {class: 'btn btn-soft btn-block', type: 'button', style: 'margin-top:8px', onclick: () => { W.method = 'request'; W.view = 'method'; drawWizard(); }}, 'ส่งคำขอให้เจ้าหน้าที่ตรวจสอบแทน') : null);
    refresh();
  }
  put(s.body, pickedCard(W.picked),
    el('div', null, el('h2', {class: 'sh-h'}, 'ตั้งชื่อเรียกบ้าน'), el('p', {class: 'sh-lead'}, 'ช่วยให้จำได้ง่ายเมื่อมีหลายบ้าน')),
    lp.node, cs.node, errBox);
  refresh(); s.setFoot(go);
}

function wizClassic(s) {
  const pc = el('input', {class: 'input input-lg', type: 'text', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'เช่น A0001'});
  const inv = el('input', {class: 'input input-lg', type: 'text', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'เช่น INV256911001'});
  pc.value = W.pc; inv.value = W.inv;
  const lp = labelPicker(W.label, () => { W.label = lp.get(); refresh(); }), cs = consentBox(() => { W.consent = cs.get(); refresh(); }, W.consent);
  const errBox = el('div'), go = el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: submit}, 'เชื่อมบ้าน');
  const refresh = () => { W.pc = pc.value; W.inv = inv.value; go.disabled = !(pc.value.trim() && inv.value.trim() && lp.get() && cs.get()); };
  pc.addEventListener('input', refresh); inv.addEventListener('input', refresh);
  async function submit() {
    go.disabled = true; put(errBox);
    const r = await tryApi('POST', '/api/liff/accounts', {payerCode: pc.value.trim(), invoiceNo: inv.value.trim(), label: lp.get(), consent: true});
    if (SH !== s || !W) return;
    if (r.ok) { setData(r.data); closeSheet(); render(); toast('เชื่อมบ้านเรียบร้อยแล้ว'); return; }
    put(errBox, alertBox(r.data.error || 'เชื่อมบ้านไม่สำเร็จ ตรวจสอบรหัสและเลขที่ใบแจ้งหนี้อีกครั้ง')); refresh();
  }
  put(s.body, el('div', null, el('h2', {class: 'sh-h'}, 'เชื่อมด้วยเลขใบแจ้งหนี้'), el('p', {class: 'sh-lead'}, 'ดูได้จากใบแจ้งหนี้กระดาษ ขอได้ที่เคาน์เตอร์เทศบาล')),
    el('div', {class: 'field'}, el('label', {class: 'label'}, 'รหัสผู้ชำระ'), pc), el('div', {class: 'field'}, el('label', {class: 'label'}, 'เลขที่ใบแจ้งหนี้'), inv),
    el('div', {class: 'field'}, el('label', {class: 'label'}, 'ชื่อเรียกบ้าน'), lp.node), cs.node, errBox);
  refresh(); s.setFoot(go);
}

function wizDone(s) {
  put(s.body, el('div', {class: 'done-ico'}, icon('circle-check')),
    el('div', {class: 'center'}, el('h2', {class: 'sh-h'}, 'ส่งคำขอแล้ว'), el('p', {class: 'muted', style: 'margin-top:6px'}, 'เจ้าหน้าที่จะตรวจสอบภายใน 1–2 วันทำการ และแจ้งผลทาง LINE')));
  s.setFoot(el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: closeSheet}, 'เสร็จสิ้น'));
}

/* ---------- ผูกบ้านจาก QR ที่เคาน์เตอร์ (?link=<token>) ---------- */
async function tokenFlow(token) {
  const s = openSheet({label: 'เชื่อมบ้านจาก QR', dismiss: false});
  s.setHead('เชื่อมบ้านจาก QR');
  put(s.body, el('div', {class: 'skeleton', style: 'height:64px'}), el('div', {class: 'skeleton', style: 'height:48px'}));
  const r = await tryApi('GET', '/api/liff/link-token/' + encodeURIComponent(token));
  if (SH !== s) return;
  const fail = m => { put(s.body, el('div', {class: 'done-ico', style: 'background:var(--warning-soft);color:var(--warning)'}, icon('clock')),
    el('div', {class: 'center'}, el('h2', {class: 'sh-h'}, 'ลิงก์นี้ใช้ไม่ได้แล้ว'), el('p', {class: 'muted', style: 'margin-top:6px'}, m))); s.setFoot(el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: closeSheet}, 'ตกลง')); };
  if (!r.ok) { fail(r.status === 0 ? NET_ERR : 'QR นี้หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอให้เจ้าหน้าที่สร้าง QR ใหม่ที่เคาน์เตอร์'); return; }
  const lp = labelPicker('', () => refresh()), cs = consentBox(() => refresh()), errBox = el('div');
  const go = el('button', {class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: async () => {
    go.disabled = true; put(errBox);
    const b = await tryApi('POST', '/api/liff/accounts/by-token', {token, label: lp.get(), consent: true});
    if (SH !== s) return;
    if (b.ok) { setData(b.data); closeSheet(); render(); toast('เชื่อมบ้านเรียบร้อยแล้ว'); return; }
    if (b.status === 400 || b.status === 404 || b.status === 410) { fail('QR นี้หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอให้เจ้าหน้าที่สร้าง QR ใหม่ที่เคาน์เตอร์'); return; }
    put(errBox, alertBox(b.data.error || 'เชื่อมบ้านไม่สำเร็จ')); refresh();
  }}, 'ยืนยันเชื่อมบ้าน');
  const refresh = () => { go.disabled = !(lp.get() && cs.get()); };
  put(s.body, el('div', null, el('h2', {class: 'sh-h'}, 'ยืนยันเชื่อมบ้านนี้'), el('p', {class: 'sh-lead'}, 'เจ้าหน้าที่เทศบาลสร้าง QR ให้คุณ')),
    el('div', {class: 'card picked'}, el('div', {class: 'rc-ico'}, icon('house', 'icon-lg')), el('div', {class: 'grow'}, el('div', {style: 'font-weight:500'}, r.data.address || r.data.payerCode), r.data.expiresAt ? el('div', {class: 'xs subtle'}, 'ใช้ได้ถึง ' + ftime(r.data.expiresAt) + ' น.') : null)),
    el('div', {class: 'field'}, el('label', {class: 'label'}, 'ตั้งชื่อเรียกบ้าน'), lp.node), cs.node, errBox);
  s.setHead('เชื่อมบ้านจาก QR');
  refresh(); s.setFoot(go, el('button', {class: 'btn btn-ghost btn-lg btn-block', type: 'button', onclick: closeSheet}, 'ไว้ทีหลัง'));
}

init();
