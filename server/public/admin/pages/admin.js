'use strict';
/* รายงาน, ผู้ใช้, ตั้งค่า, บันทึกการใช้งาน */

/** แถวตั้งค่า: ซ้ายหัวข้อ/คำอธิบาย ขวาการ์ดตัวควบคุม */
const settingRow = (title, desc, card) => el('section', {class: 'setting'}, el('div', null, el('h3', null, title), desc ? el('p', {class: 'desc'}, desc) : null), card);

App.pages.reports = async root => {
  const msg = el('div'), bmsg = el('div'), dlBtn = btn('secondary', 'download', 'ดาวน์โหลด CSV');
  const dl = async () => {
    put(msg); dlBtn.disabled = true;
    try {
      const r = await api('GET', '/api/staff/reports/outstanding.csv', null, true);
      if (!r.ok) { put(msg, errAlert('ดาวน์โหลดไม่สำเร็จ')); return; }
      const url = URL.createObjectURL(await r.blob()), a = el('a', {href: url, download: 'outstanding.csv'});
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); toast('ดาวน์โหลดรายงานแล้ว');
    } catch (e) { if (e.message !== '401') put(msg, errAlert('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')); }
    finally { dlBtn.disabled = false; }
  };
  dlBtn.addEventListener('click', dl);
  const nowBE = new Date(Date.now() + 7 * 3600e3), y0 = nowBE.getUTCFullYear() + 543;
  const mo = sel(MON.map((m, i) => [i + 1, m]), nowBE.getUTCMonth() + 1), yr = sel([y0 + 1, y0, y0 - 1].map(y => [y, y]), y0);
  const genBtn = btn('primary', 'receipt', 'ออกใบแจ้งหนี้');
  genBtn.addEventListener('click', async () => {
    const period = yr.value + '-' + String(mo.value).padStart(2, '0');
    if (!await confirmDialog({title: 'ออกใบแจ้งหนี้ประจำงวด', message: 'ออกใบแจ้งหนี้งวด ' + fper(period) + ' ให้ทุกบ้านที่เปิดใช้งานและมีอัตรา? บ้านที่มีใบแจ้งหนี้งวดนี้แล้วจะถูกข้าม', confirm: 'ออกใบแจ้งหนี้'})) return;
    put(bmsg); genBtn.disabled = true;
    const r = await App.call(bmsg, 'POST', '/api/staff/billing/generate', {period});
    genBtn.disabled = false;
    if (r && r.ok) { put(bmsg, infoAlert('งวด ' + fper(period) + ' สร้างใหม่ ' + num(r.data.created) + ' ฉบับ · ข้าม ' + num(r.data.skipped) + ' หลัง', 'success', 'circle-check')); toast('ออกใบแจ้งหนี้งวด ' + fper(period) + ' แล้ว'); }
  });
  put(root, pageHead('รายงาน', 'ส่งออกข้อมูลและออกใบแจ้งหนี้ประจำงวด'),
    settingRow('รายงานผู้ค้างชำระ', 'รายชื่อบ้านที่มียอดค้างทั้งหมด เปิดใน Excel ได้ (UTF-8)', el('div', {class: 'card'}, el('div', {class: 'card-body stack'}, el('div', {class: 'row'}, dlBtn, el('span', {class: 'small subtle'}, 'outstanding.csv')), msg))),
    can('billing.manage') ? settingRow('ออกใบแจ้งหนี้ประจำงวด', 'สร้างใบแจ้งหนี้ให้ทุกบ้านที่เปิดใช้งานและมีอัตรา ทำซ้ำได้โดยไม่ซ้ำฉบับ',
      el('div', {class: 'card'}, el('div', {class: 'form-grid'}, field('เดือน', mo), field('ปี (พ.ศ.)', yr)), el('div', {class: 'card-footer', style: 'display:flex;gap:12px;align-items:center;justify-content:flex-end'}, el('div', {class: 'grow'}, bmsg), genBtn))) : null);
};

App.pages.users = async root => {
  const roles = Object.keys(ROLE).map(k => [k, ROLE[k]]);
  const tbl = el('div', {class: 'card'}), msg = el('div');
  put(root, pageHead('ผู้ใช้', 'บัญชีเจ้าหน้าที่และสิทธิ์การใช้งาน', btn('primary', 'plus', 'เพิ่มผู้ใช้', {onclick: () => edit(null)})), msg, tbl);
  put(tbl, el('div', {class: 'card-body'}, skel(4, 20)));

  function edit(u) {
    const un = input({value: u ? u.username : '', disabled: !!u, autocomplete: 'off', autocapitalize: 'none'});
    const nm = input({value: u ? u.name : '', autocomplete: 'off'});
    const rl = sel(roles, u ? u.role : 'CASHIER');
    const rd = el('div', {class: 'hint role-desc'}, ROLE_DESC[rl.value]);
    rl.addEventListener('change', () => { rd.textContent = ROLE_DESC[rl.value] || ''; });
    const ac = el('input', {type: 'checkbox', class: 'switch', role: 'switch', id: 'u-active', checked: u ? u.active : true});
    const pw = input({type: 'password', autocomplete: 'new-password', placeholder: u ? 'เว้นว่าง = ไม่เปลี่ยน' : 'อย่างน้อย 8 ตัวอักษร'});
    const fm = el('div'), saveB = btn('primary', null, 'บันทึก');
    let m;
    saveB.addEventListener('click', async () => {
      if (pw.value && pw.value.length < 8) { put(fm, errAlert('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')); return; }
      if (!u && (!un.value.trim() || !nm.value.trim() || !pw.value)) { put(fm, errAlert('กรุณากรอกชื่อผู้ใช้ ชื่อ-สกุล และรหัสผ่าน')); return; }
      const b = {name: nm.value.trim(), role: rl.value};
      if (u) b.active = ac.checked;
      if (pw.value) b.password = pw.value;
      if (!u) b.username = un.value.trim();
      saveB.disabled = true;
      const r = await App.call(fm, u ? 'PUT' : 'POST', '/api/staff/users' + (u ? '/' + u.id : ''), b);
      saveB.disabled = false;
      if (r && r.ok) { m.close(); toast('บันทึกผู้ใช้แล้ว'); load(); }
    });
    m = modal({title: u ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้', width: 480, footer: [btn('ghost', null, 'ยกเลิก', {onclick: () => m.close()}), saveB],
      body: el('div', {class: 'stack', style: 'gap:16px'}, field('ชื่อผู้ใช้', un), field('ชื่อ-สกุล', nm), field('สิทธิ์', rl, null), rd, field(u ? 'รหัสผ่านใหม่' : 'รหัสผ่าน', pw),
        u ? el('label', {class: 'switch-row', for: 'u-active'}, el('div', null, el('div', {class: 't'}, 'เปิดใช้งานบัญชี'), el('div', {class: 'd'}, 'ปิดเพื่อระงับการเข้าสู่ระบบโดยไม่ลบข้อมูล')), ac) : null, fm)});
  }
  async function load() {
    const r = await App.call(msg, 'GET', '/api/staff/users');
    if (!r || !r.ok) { put(tbl); return; }
    put(msg);
    put(tbl, App.table([
      {h: 'ผู้ใช้', f: u => el('div', {class: 'user-cell'}, el('div', {class: 'avatar'}, (u.name || u.username || '?').charAt(0).toUpperCase()), el('div', null, el('div', {class: 'strong'}, u.name), el('div', {class: 'small subtle'}, u.username)))},
      {h: 'สิทธิ์', f: u => ROLE[u.role] || u.role},
      {h: 'สถานะ', f: u => el('div', {class: 'cell-stack'}, u.active ? pill('ใช้งาน', 'success') : pill('ปิดใช้งาน'), u.locked ? pill('ถูกล็อก', 'danger') : null)},
      {h: 'เข้าสู่ระบบล่าสุด', f: u => u.lastLoginAt ? fdt(u.lastLoginAt) : el('span', {class: 'subtle'}, 'ยังไม่เคย')},
      {h: '', n: 1, w: '56px', f: u => btn('ghost', 'pencil', null, {sm: true, 'aria-label': 'แก้ไข ' + u.username, onclick: () => edit(u)})}], r.data.items || [], {onRow: edit, emptyText: 'ยังไม่มีผู้ใช้'}));
  }
  await load();
};

App.pages.settings = async root => {
  const r = await App.call(root, 'GET', '/api/staff/settings');
  if (!r || !r.ok) return;
  const s = r.data, ft = s.features || {}, mp = s.map || {}, mu = s.municipality || {}, ar = s.areas || {}, rates = s.rates || {};
  /** การ์ดหนึ่งหมวด: บันทึกแยกตามหมวด */
  const section = (title, desc, body, build, o) => {
    const m = el('div', {class: 'grow'}), b = btn('primary', null, 'บันทึก');
    b.addEventListener('click', async () => {
      put(m); b.disabled = true;
      const x = await App.call(m, 'PUT', '/api/staff/settings', build());
      b.disabled = false;
      if (x && x.ok) { toast('บันทึก' + title + 'แล้ว'); App.refreshMe().then(() => { if (o && o.rebuild) App.rebuildNav(); }).catch(() => {}); }
    });
    return settingRow(title, desc, el('div', {class: 'card'}, body, el('div', {class: 'card-footer'}, m, b)));
  };
  const txt = (v, p) => input(Object.assign({value: v == null ? '' : v}, p));
  const mf = {name: txt(mu.name), address: txt(mu.address), phone: txt(mu.phone, {inputmode: 'tel'}), officeHours: txt(mu.officeHours)};
  const FEATS = [['mapEnabled', 'แสดงแผนที่', 'เปิดเมนูแผนที่ให้เจ้าหน้าที่ที่มีสิทธิ์'], ['mapShowStatus', 'แสดงสีสถานะการชำระบนแผนที่', 'ปิดไว้หากไม่ต้องการให้เห็นสถานะค้างชำระรายบ้าน'], ['liffHouseSearch', 'ให้ประชาชนค้นหาบ้านใน LINE', 'ประชาชนค้นหาบ้านด้วยเลขที่เพื่อขอผูกบัญชี']];
  const sw = FEATS.map(([k]) => el('input', {type: 'checkbox', class: 'switch', role: 'switch', id: 'ft-' + k, checked: !!ft[k]}));
  const mm = {lat: txt(mp.lat, {type: 'number', step: 'any'}), lng: txt(mp.lng, {type: 'number', step: 'any'}), zoom: txt(mp.zoom, {type: 'number', min: 1, max: 19})};
  const rt = {RESIDENTIAL: txt((rates.RESIDENTIAL || 0) / 100, {type: 'number', min: 0, step: '0.01'}), COMMERCIAL: txt((rates.COMMERCIAL || 0) / 100, {type: 'number', min: 0, step: '0.01'})};
  const AREAS = {subdistricts: 'ตำบล/แขวง', communities: 'ชุมชน', roads: 'ถนน', sois: 'ซอย'};
  const ta = {}; for (const k in AREAS) { ta[k] = el('textarea', {class: 'textarea', rows: '5'}); ta[k].value = (ar[k] || []).join('\n'); }
  put(root, pageHead('ตั้งค่า', 'ข้อมูลเทศบาล ฟีเจอร์ อัตราค่าธรรมเนียม และรายการพื้นที่'),
    section('ข้อมูลเทศบาล', 'ชื่อและช่องทางติดต่อที่แสดงในใบเสร็จและ LINE', el('div', {class: 'form-grid'}, field('ชื่อ', mf.name), field('โทรศัพท์', mf.phone), field('ที่อยู่', mf.address, null, 'span-all'), field('เวลาทำการ', mf.officeHours)),
      () => ({municipality: Object.fromEntries(Object.keys(mf).map(k => [k, mf[k].value.trim()]))}), {rebuild: true}),
    section('ฟีเจอร์', 'เปิดหรือปิดความสามารถของระบบ',
      el('div', {class: 'card-body rows'}, FEATS.map(([k, t, d], i) => el('label', {class: 'switch-row', for: 'ft-' + k}, el('div', null, el('div', {class: 't'}, t), el('div', {class: 'd'}, d)), sw[i]))),
      () => ({features: Object.fromEntries(FEATS.map(([k], i) => [k, sw[i].checked]))}), {rebuild: true}),
    section('จุดกึ่งกลางแผนที่', 'ตำแหน่งและระดับซูมเริ่มต้นเมื่อเปิดแผนที่', el('div', {class: 'form-grid'}, field('ละติจูด', mm.lat), field('ลองจิจูด', mm.lng), field('ซูม (1–19)', mm.zoom)),
      () => ({map: {lat: +mm.lat.value, lng: +mm.lng.value, zoom: +mm.zoom.value}})),
    section('อัตราเริ่มต้น', 'บาทต่อเดือน ใช้เมื่อบ้านไม่ได้กำหนดอัตราเฉพาะ', el('div', {class: 'form-grid'}, field(CAT.RESIDENTIAL, rt.RESIDENTIAL), field(CAT.COMMERCIAL, rt.COMMERCIAL)),
      () => ({rates: {RESIDENTIAL: Math.round(+rt.RESIDENTIAL.value * 100), COMMERCIAL: Math.round(+rt.COMMERCIAL.value * 100)}})),
    section('รายการพื้นที่', 'หนึ่งรายการต่อบรรทัด ใช้เป็นตัวเลือกในฟอร์มและตัวกรอง', el('div', {class: 'form-grid'}, Object.keys(AREAS).map(k => field(AREAS[k], ta[k]))),
      () => ({areas: Object.fromEntries(Object.keys(AREAS).map(k => [k, ta[k].value.split('\n').map(x => x.trim()).filter(Boolean)]))})));
};

App.pages.audit = async root => {
  const holder = el('div', {class: 'card'}), f = input({placeholder: 'กรองตามการกระทำ เช่น LOGIN', 'aria-label': 'กรองตามการกระทำ', style: 'width:260px;max-width:100%'});
  put(root, pageHead('บันทึกการใช้งาน', 'ประวัติการดำเนินการของเจ้าหน้าที่ล่าสุด 200 รายการ', el('div', {class: 'input-group'}, icon('search'), f)), holder);
  put(holder, el('div', {class: 'card-body'}, skel(6, 18)));
  const r = await App.call(holder, 'GET', '/api/staff/audit?limit=200');
  if (!r || !r.ok) return;
  const items = r.data.items || [];
  const draw = () => {
    const t = f.value.trim().toLowerCase(), rows = t ? items.filter(a => String(a.action || '').toLowerCase().includes(t)) : items;
    put(holder, App.table([{h: 'เวลา', f: a => el('span', {class: 'nowrap num'}, fdt(a.at))}, {h: 'ผู้ใช้', f: a => a.actor}, {h: 'การกระทำ', f: a => pill(a.action, '', true)}, {h: 'เป้าหมาย', f: a => a.target || '-'}], rows, {emptyText: 'ไม่พบรายการ'}),
      el('div', {class: 'card-foot-bar'}, el('span', null, num(rows.length) + ' รายการ')));
  };
  f.addEventListener('input', draw); draw();
};
