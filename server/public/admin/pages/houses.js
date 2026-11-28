'use strict';
/* ทะเบียนบ้าน + รายละเอียด/แก้ไขบ้าน */

let houseQuery = {};
const EXTRA_FILTERS = ['moo', 'soi', 'road', 'subdistrict', 'category', 'payStatus', 'verified', 'q'];

App.pages.houses = async root => {
  const o = await App.opts();
  const q = Object.assign({page: 1, pageSize: 50}, houseQuery);
  const f = {
    houseNo: input({value: q.houseNo || '', placeholder: 'เช่น 25 หรือ 25/3', 'aria-label': 'เลขที่บ้าน (ตรงตัว)', inputmode: 'text', autocomplete: 'off'}),
    community: sel([['', 'ทุกชุมชน']].concat((o.communities || []).map(c => [c, c])), q.community || ''),
    moo: input({value: q.moo || '', list: 'dl-moos'}), soi: input({value: q.soi || '', list: 'dl-sois'}), road: input({value: q.road || '', list: 'dl-roads'}),
    subdistrict: input({value: q.subdistrict || '', list: 'dl-subdistricts'}),
    category: sel([['', 'ทั้งหมด'], ['RESIDENTIAL', CAT.RESIDENTIAL], ['COMMERCIAL', CAT.COMMERCIAL]], q.category || ''),
    payStatus: sel([['', 'ทั้งหมด']].concat(Object.keys(PAY).map(k => [k, PAY[k].label])), q.payStatus || ''),
    verified: sel([['', 'ทั้งหมด'], ['true', 'ตรวจสอบแล้ว'], ['false', 'รอตรวจสอบ']], q.verified || ''),
    q: input({value: q.q || '', placeholder: 'รหัส / ชื่อเจ้าของ'}),
  };
  const extra = el('div', {class: 'filter-extra', id: 'filter-extra', hidden: ''},
    field('ชื่อเจ้าของ / รหัส', f.q), field('ประเภท', f.category), field('สถานะการชำระ', f.payStatus), field('การตรวจสอบ', f.verified),
    field('หมู่', f.moo), field('ซอย', f.soi), field('ถนน', f.road), field('ตำบล/แขวง', f.subdistrict));
  const activeExtra = () => EXTRA_FILTERS.filter(k => q[k]).length;
  const moreBtn = btn('ghost', 'filter', null, {'aria-expanded': 'false', 'aria-controls': 'filter-extra', onclick: () => toggleExtra()});
  function toggleExtra(force) {
    const open = force != null ? force : extra.hidden;
    extra.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); paintMore();
  }
  function paintMore() { put(moreBtn, icon('filter'), el('span', null, 'ตัวกรองเพิ่มเติม'), activeExtra() ? el('span', {class: 'dot-count'}, activeExtra()) : null, icon(extra.hidden ? 'chevron-down' : 'chevron-down', 'icon-sm' + (extra.hidden ? '' : ' sort-asc'))); }
  paintMore();
  if (activeExtra()) toggleExtra(true);

  const form = el('form', {class: 'card filter-bar', role: 'search', onsubmit: e => { e.preventDefault(); q.page = 1; search(); }},
    el('div', {class: 'filter-main'},
      el('div', {class: 'field'}, el('div', {class: 'label-row'}, el('label', {class: 'label'}, 'เลขที่บ้าน'), el('span', {class: 'hint'}, 'ตรงตัว')), f.houseNo),
      field('ชุมชน', f.community),
      el('div', {class: 'filter-actions'}, btn('primary', 'search', 'ค้นหา', {type: 'submit'}), moreBtn,
        btn('ghost', 'x', null, {'aria-label': 'ล้างตัวกรอง', title: 'ล้างตัวกรอง', onclick: () => { houseQuery = {}; App.pages.houses(root); }}))),
    extra);
  f.community.addEventListener('change', () => { q.page = 1; search(); });
  ['category', 'payStatus', 'verified'].forEach(k => f[k].addEventListener('change', () => { q.page = 1; search(); }));

  const out = el('div', {class: 'card section-gap'});
  put(root, pageHead('ทะเบียนบ้าน', 'ค้นหา ตรวจสอบสถานะ และแก้ไขข้อมูลบ้านในเขตเทศบาล',
    can('house.write') ? btn('primary', 'plus', 'เพิ่มบ้าน', {onclick: () => { location.hash = '#house/new'; }}) : null), App.datalists(o), form, out);

  async function search() {
    for (const k of ['houseNo', 'community', 'moo', 'soi', 'road', 'subdistrict', 'category', 'payStatus', 'verified', 'q']) q[k] = f[k].value.trim();
    houseQuery = Object.assign({}, q); paintMore();
    put(out, el('div', {class: 'card-body'}, skel(6, 18)));
    const r = await App.call(out, 'GET', '/api/staff/houses?' + qs(q));
    if (!r) return;
    if (!r.ok) { put(out, el('div', {class: 'card-body'}, errAlert(errMsg(r.data)))); return; }
    const d = r.data, from = d.total ? (d.page - 1) * d.pageSize + 1 : 0, to = Math.min(d.total, d.page * d.pageSize);
    const go = p => () => { q.page = p; houseQuery.page = p; search(); };
    put(out, App.table([
      {h: 'ที่อยู่', f: h => [el('a', {href: '#house/' + h.id, class: 'strong'}, h.address || h.houseNo), el('span', {class: 'sub'}, h.code)]},
      {h: 'เจ้าของ', f: h => h.ownerName || el('span', {class: 'subtle'}, '-')},
      {h: 'ประเภท', f: h => CAT[h.category] || h.category},
      {h: 'อัตรา/เดือน', n: 1, f: h => money(h.rateSatang)},
      {h: 'สถานะ', f: h => el('div', {class: 'cell-stack'}, payPill(h.payStatus), verPill(h))},
      {h: 'ยอดค้าง (บาท)', n: 1, f: h => h.outstandingSatang ? money(h.outstandingSatang) : el('span', {class: 'subtle'}, '-')}],
    d.items, {onRow: h => { location.hash = '#house/' + h.id; }, emptyText: 'ไม่พบบ้านที่ตรงกับเงื่อนไข'}),
    el('div', {class: 'card-foot-bar'}, el('span', {class: 'num'}, d.total ? from + '–' + to + ' จาก ' + num(d.total) : '0 รายการ'),
      el('div', {class: 'row'}, btn('ghost', 'chevron-left', 'ก่อนหน้า', {sm: true, disabled: d.page <= 1, onclick: go(d.page - 1)}), btn('ghost', 'chevron-right', 'ถัดไป', {sm: true, disabled: to >= d.total, onclick: go(d.page + 1), class: 'btn-next'}))));
  }
  search();
};

/** QR ผูก LINE ของบ้าน (ให้ประชาชนสแกน) */
async function openLinkQr(h) {
  const box = el('div', {class: 'qr-box'}, skel(3, 18));
  let timer = 0, m;
  const foot = el('div', {class: 'row'});
  m = modal({title: 'QR ผูกบ้านกับ LINE', width: 400, body: box, footer: foot, onClose: () => clearInterval(timer)});
  async function gen() {
    clearInterval(timer); put(box, skel(3, 18)); put(foot);
    const r = await App.call(null, 'POST', '/api/staff/houses/' + encodeURIComponent(h.id) + '/link-token');
    if (!r || !r.ok) { put(box, errAlert(r ? errMsg(r.data) : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')); put(foot, btn('secondary', 'refresh-cw', 'ลองใหม่', {onclick: gen})); return; }
    const d = r.data, exp = new Date(d.expiresAt).getTime();
    const left = el('span', {class: 'qr-timer'});
    const img = safeImg(d.qrDataUrl, {class: 'qr-img', alt: 'QR สำหรับผูกบ้านกับ LINE', width: 240, height: 240});
    put(box, el('div', {class: 'muted small'}, h.address || h.houseNo), img || errAlert('แสดง QR ไม่ได้'),
      el('div', null, 'ให้ประชาชนสแกนด้วยกล้องโทรศัพท์หรือ LINE'), el('div', {class: 'small muted'}, 'ใช้ได้ครั้งเดียว · หมดอายุใน ', left));
    const copy = btn('secondary', 'copy', 'คัดลอกลิงก์', {onclick: async () => { toast(await copyText(d.url) ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกไม่สำเร็จ', 'ok'); }});
    put(foot, copy, btn('ghost', 'x', 'ปิด', {onclick: () => m.close()}));
    const tick = () => {
      const ms = exp - Date.now();
      if (ms <= 0) { clearInterval(timer); put(box, empty('clock', 'QR หมดอายุแล้ว', 'กดสร้างใหม่เพื่อออก QR ใบใหม่')); put(foot, btn('primary', 'refresh-cw', 'สร้าง QR ใหม่', {onclick: gen})); return; }
      left.textContent = mmss(ms);
    };
    tick(); timer = setInterval(tick, 1000);
  }
  gen();
}

const INV_ST = {PAID: ['ชำระแล้ว', 'success'], UNPAID: ['ค้างชำระ', 'warning'], VOID: ['ยกเลิก', '']};

App.pages.house = async (root, id) => {
  const isNew = id === 'new', o = await App.opts();
  let h = {active: true, category: 'RESIDENTIAL'}, extra = {};
  if (!isNew) {
    const r = await App.call(root, 'GET', '/api/staff/houses/' + encodeURIComponent(id));
    if (!r || !r.ok) { App.crumbs([['ทะเบียนบ้าน', '#houses'], ['ไม่พบข้อมูล']]); return; }
    h = r.data.house; extra = r.data;
  }
  const ro = !can('house.write');
  App.crumbs([['ทะเบียนบ้าน', '#houses'], [isNew ? 'เพิ่มบ้านใหม่' : (h.code || 'รายละเอียด')]]);

  /* ---- ฟอร์ม ---- */
  const txt = (k, extraProps) => input(Object.assign({value: h[k] == null ? '' : h[k], disabled: ro, autocomplete: 'off'}, extraProps));
  const f = {
    houseNo: txt('houseNo'), subdistrict: txt('subdistrict', {list: 'dl-subdistricts'}), moo: txt('moo', {list: 'dl-moos'}), soi: txt('soi', {list: 'dl-sois'}),
    road: txt('road', {list: 'dl-roads'}), community: txt('community', {list: 'dl-communities'}), ownerName: txt('ownerName'), phone: txt('phone', {inputmode: 'tel'}),
    lat: txt('lat', {type: 'number', step: 'any'}), lng: txt('lng', {type: 'number', step: 'any'}), code: txt('code'), note: el('textarea', {class: 'textarea', disabled: ro, rows: '2'}),
  };
  f.note.value = h.note || '';
  f.category = sel([['RESIDENTIAL', CAT.RESIDENTIAL], ['COMMERCIAL', CAT.COMMERCIAL]], h.category, {disabled: ro});
  f.rate = input({type: 'number', min: '0', step: '0.01', placeholder: 'ว่าง = อัตราเริ่มต้นตามประเภท', value: h.rateSatang != null ? (h.rateSatang / 100).toFixed(2) : '', disabled: ro, inputmode: 'decimal'});
  f.active = el('input', {type: 'checkbox', class: 'switch', role: 'switch', id: 'h-active', checked: h.active !== false, disabled: ro});
  const msg = el('div', {class: 'grow'}), mapDiv = el('div', {class: 'minimap'});
  const section = (title, desc, ...kids) => el('section', {class: 'form-section'}, el('div', null, el('h3', null, title), desc ? el('div', {class: 'card-desc'}, desc) : null), el('div', null, kids));

  async function save() {
    const b = {};
    ['houseNo', 'subdistrict', 'moo', 'soi', 'road', 'community', 'ownerName', 'phone', 'note'].forEach(k => b[k] = f[k].value.trim());
    b.category = f.category.value; b.active = f.active.checked;
    b.lat = f.lat.value === '' ? null : +f.lat.value; b.lng = f.lng.value === '' ? null : +f.lng.value;
    if (f.rate.value !== '') b.rateSatang = Math.round(+f.rate.value * 100);
    if (isNew && f.code.value.trim()) b.code = f.code.value.trim();
    if (!b.houseNo || !b.subdistrict) { put(msg, errAlert('กรุณากรอกเลขที่บ้านและตำบล/แขวง')); return; }
    saveBtn.disabled = true;
    const r = await App.call(msg, isNew ? 'POST' : 'PUT', '/api/staff/houses' + (isNew ? '' : '/' + h.id), b);
    saveBtn.disabled = false;
    if (!r || !r.ok) return;
    const auto = r.data.changeStatus === 'AUTO';
    toast(isNew ? 'เพิ่มบ้านแล้ว' : auto ? 'บันทึกแล้ว' : 'บันทึกแล้ว — รอหัวหน้าตรวจสอบ');
    if (!auto) App.refreshCounts(true);
    if (isNew) { location.hash = '#house/' + r.data.house.id; return; }
    App.route();
  }
  const saveBtn = btn('primary', null, isNew ? 'เพิ่มบ้าน' : 'บันทึกการแก้ไข', {onclick: save});
  const gps = btn('secondary', 'locate-fixed', 'ใช้ตำแหน่งปัจจุบัน', {sm: true, disabled: ro, onclick: () => {
    if (!navigator.geolocation) { put(msg, errAlert('อุปกรณ์ไม่รองรับ GPS')); return; }
    navigator.geolocation.getCurrentPosition(p => { put(msg); setPin(p.coords.latitude, p.coords.longitude, true); }, () => put(msg, errAlert('อ่านตำแหน่งไม่ได้ กรุณาอนุญาตการเข้าถึงตำแหน่ง')), {enableHighAccuracy: true, timeout: 15000});
  }});
  const wide = (label, ctl) => el('div', {class: 'field span-all'}, el('label', {class: 'label'}, label), ctl);
  const formCard = el('div', {class: 'card'},
    section('ที่อยู่', 'ตำแหน่งตามทะเบียนบ้าน', el('div', {class: 'form-grid'},
      field('เลขที่บ้าน', f.houseNo), field('หมู่', f.moo), field('ซอย', f.soi), field('ถนน', f.road), field('ชุมชน', f.community), field('ตำบล/แขวง', f.subdistrict))),
    section('ผู้ชำระ', 'ใช้ติดต่อและตรวจสอบตัวตนเมื่อประชาชนขอผูก LINE', el('div', {class: 'form-grid'},
      field('ชื่อเจ้าของ/ผู้ชำระ', f.ownerName), field('โทรศัพท์', f.phone, '4 ตัวท้ายใช้ยืนยันตัวตนผูก LINE'), wide('หมายเหตุ', f.note))),
    section('ค่าธรรมเนียม', 'อัตราต่อเดือนของบ้านหลังนี้', el('div', {class: 'form-grid'},
      field('ประเภท', f.category), field('อัตรา (บาท/เดือน)', f.rate), isNew ? field('รหัส', f.code, 'ว่าง = สร้างอัตโนมัติ') : null),
      el('label', {class: 'switch-row', for: 'h-active'}, el('div', null, el('div', {class: 't'}, 'เปิดใช้งาน'), el('div', {class: 'd'}, 'บ้านที่ปิดใช้งานจะไม่ถูกออกใบแจ้งหนี้')), f.active)),
    section('ตำแหน่ง', ro ? 'ตำแหน่งบนแผนที่' : 'คลิกแผนที่หรือลากหมุดเพื่อกำหนดตำแหน่ง',
      el('div', {class: 'form-grid', style: 'margin-bottom:12px'}, field('ละติจูด', f.lat), field('ลองจิจูด', f.lng), el('div', {class: 'field', style: 'justify-content:flex-end'}, gps)), mapDiv),
    ro ? null : el('div', {class: 'card-footer actions'}, msg, saveBtn));

  /* ---- ส่วนหัว ---- */
  const actions = [];
  if (!isNew && can('payment.cash')) actions.push(btn('primary', 'wallet', 'รับชำระ', {onclick: () => { location.hash = '#counter/' + encodeURIComponent(h.code); }}));
  if (!isNew && can('link.manage')) actions.push(btn('secondary', 'qr-code', 'QR ผูก LINE', {onclick: () => openLinkQr(h)}));
  const head = isNew ? pageHead('เพิ่มบ้านใหม่', 'กรอกข้อมูลทะเบียนบ้านและตำแหน่ง')
    : el('div', {class: 'page-head'}, el('div', {class: 'house-title grow'}, el('h1', null, h.address || h.houseNo),
      el('div', {class: 'pill-row'}, payPill(h.payStatus), pill(CAT[h.category] || h.category, '', true), verPill(h), h.active === false ? pill('ปิดใช้งาน', '', true) : null),
      el('div', {class: 'meta-line'}, el('span', null, 'รหัส ' + h.code), el('span', null, 'ผูก LINE ' + num(extra.lineLinks) + ' บัญชี'), h.outstandingSatang ? el('span', null, 'ยอดค้าง ' + baht(h.outstandingSatang)) : null,
        el('span', null, 'แก้ไขล่าสุด ' + fdt(h.updatedAt) + (h.updatedBy ? ' โดย ' + h.updatedBy : '')))),
    actions.length ? el('div', {class: 'page-actions'}, actions) : null);

  /* ---- แท็บ ---- */
  const inv = extra.invoices || [], rec = extra.receipts || [], chg = extra.changes || [];
  const today = new Date().toISOString().slice(0, 10);
  const panels = isNew ? null : {
    info: formCard,
    inv: el('div', {class: 'card'}, App.table([
      {h: 'เลขที่', f: i => el('span', {class: 'strong'}, i.invoiceNo)}, {h: 'งวด', f: i => fper(i.period)}, {h: 'จำนวน (บาท)', n: 1, f: i => money(i.amountSatang)},
      {h: 'สถานะ', f: i => { const s = INV_ST[i.status] || [i.status, '']; return i.status === 'UNPAID' && i.dueDate && String(i.dueDate).slice(0, 10) < today ? pill('เลยกำหนด', 'danger') : pill(s[0], s[1]); }},
      {h: 'ครบกำหนด', f: i => fd(i.dueDate)}], inv, {emptyText: 'ยังไม่มีใบแจ้งหนี้'})),
    rec: el('div', {class: 'card'}, App.table([
      {h: 'เลขที่', f: r => el('span', {class: 'strong'}, r.receiptNo)}, {h: 'วันที่', f: r => fdt(r.paidAt)}, {h: 'ช่องทาง', f: r => methodPill(r.method)},
      {h: 'งวด', f: r => psum(r.periods || [])}, {h: 'จำนวน (บาท)', n: 1, f: r => money(r.amountSatang)}], rec, {emptyText: 'ยังไม่มีใบเสร็จ'})),
    log: el('div', {class: 'card'}, chg.length ? chg.map(c => el('div', {class: 'change-item'},
      el('div', {class: 'row between wrap'}, el('div', null, el('span', {class: 'strong'}, c.action), el('span', {class: 'muted small'}, ' · ' + (c.staffName || '-') + ' · ' + fdt(c.at))), c.status ? pill(c.status === 'PENDING' ? 'รอตรวจสอบ' : c.status === 'REJECTED' ? 'ปฏิเสธ' : c.status === 'APPROVED' || c.status === 'AUTO' ? 'อนุมัติ' : c.status, c.status === 'PENDING' ? 'info' : c.status === 'REJECTED' ? 'danger' : 'success') : null),
      c.diff && c.diff.length ? App.diff(c.diff) : null)) : empty('inbox', 'ยังไม่มีประวัติการแก้ไข')),
  };
  let map = null, mapOk = false;
  const tabBar = isNew ? null : tabs([{id: 'info', label: 'ข้อมูลบ้าน'}, {id: 'inv', label: 'ใบแจ้งหนี้', count: inv.length}, {id: 'rec', label: 'ใบเสร็จ', count: rec.length}, {id: 'log', label: 'ประวัติการแก้ไข'}], 'info', t => {
    for (const k in panels) panels[k].hidden = k !== t;
    if (t === 'info' && map) setTimeout(() => map.invalidateSize(), 30);
  });
  if (panels) for (const k in panels) panels[k].hidden = k !== 'info';
  put(root, head, App.datalists(o), isNew ? null : el('div', {class: 'house-tabs'}, tabBar), isNew ? formCard : Object.values(panels));

  /* ---- แผนที่ปักหมุด ---- */
  const mc = (App.me.settings || {}).map || {lat: 16.0, lng: 102.6, zoom: 13};
  const has = h.lat != null && h.lng != null;
  map = L.map(mapDiv).setView(has ? [h.lat, h.lng] : [mc.lat, mc.lng], has ? 17 : mc.zoom);
  App.osm(map);
  let pin = null;
  function setPin(lat, lng, pan) {
    lat = +(+lat).toFixed(6); lng = +(+lng).toFixed(6);
    f.lat.value = lat; f.lng.value = lng;
    if (pin) pin.setLatLng([lat, lng]);
    else { pin = L.marker([lat, lng], {draggable: !ro}).addTo(map); pin.on('dragend', () => { const p = pin.getLatLng(); setPin(p.lat, p.lng); }); }
    if (pan) map.setView([lat, lng], 18);
  }
  if (has) setPin(h.lat, h.lng);
  if (!ro) map.on('click', e => setPin(e.latlng.lat, e.latlng.lng));
  const sync = () => { if (f.lat.value !== '' && f.lng.value !== '') setPin(f.lat.value, f.lng.value, true); };
  f.lat.addEventListener('change', sync); f.lng.addEventListener('change', sync);
  setTimeout(() => map.invalidateSize(), 100);
  return () => map.remove();
};
