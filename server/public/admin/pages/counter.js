'use strict';
/* รับชำระ (เคาน์เตอร์): สแกน/ค้นหาผู้ชำระ → เลือกรายการ → เงินสด หรือ QR พร้อมเพย์ */

/** สแกน QR ด้วยกล้อง (jsQR) → onText(ข้อความ) */
function openScanner(onText) {
  const video = el('video', {playsinline: '', autoplay: '', 'aria-label': 'ภาพจากกล้อง'}); video.muted = true;
  const msg = el('div'), hint = el('p', {class: 'small muted', style: 'margin-top:12px'}, 'นำ QR บนบัตรผู้ชำระมาอยู่ในกรอบ ระบบจะอ่านอัตโนมัติ');
  let stream = null, timer = 0, stopped = false, m;
  const stop = () => { stopped = true; clearInterval(timer); if (stream) stream.getTracks().forEach(t => t.stop()); };
  m = modal({title: 'สแกนด้วยกล้อง', width: 480, onClose: stop, body: [el('div', {class: 'cam'}, video, el('div', {class: 'frame'})), hint, msg],
    footer: btn('ghost', null, 'ปิด', {onclick: () => m.close()})});
  (async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { put(msg, errAlert('เบราว์เซอร์นี้ใช้กล้องไม่ได้ หรือหน้าเว็บไม่ได้เปิดผ่าน HTTPS — พิมพ์รหัสหรือใช้เครื่องสแกนบาร์โค้ดแทนได้')); return; }
    if (typeof jsQR !== 'function') { put(msg, errAlert('โหลดตัวอ่าน QR ไม่สำเร็จ')); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}}, audio: false});
      if (stopped) { stop(); return; }
      video.srcObject = stream; await video.play();
    } catch (e) {
      const n = e && e.name;
      put(msg, errAlert(n === 'NotAllowedError' || n === 'SecurityError' ? 'ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาตในเบราว์เซอร์แล้วลองใหม่' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'ไม่พบกล้องในอุปกรณ์นี้' : 'เปิดกล้องไม่สำเร็จ (กล้องอาจถูกใช้งานโดยแอปอื่น)'));
      return;
    }
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', {willReadFrequently: true});
    timer = setInterval(() => {
      if (video.readyState < 2 || !video.videoWidth) return;
      const w = Math.min(640, video.videoWidth), h = Math.round(video.videoHeight * w / video.videoWidth);
      cv.width = w; cv.height = h; ctx.drawImage(video, 0, 0, w, h);
      const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {inversionAttempts: 'dontInvert'});
      if (code && code.data) { m.close(); onText(code.data); }
    }, 200);
  })();
}

App.pages.counter = async (root, preset) => {
  const cur = App.currentFY();
  let payer = null, fy = cur, method = 'cash', paying = false, alive = true;
  const inv = new Set(), yr = new Map();
  let q = {ok: false, amt: 0, items: [], err: '', busy: false}, timer = 0, seq = 0;
  const stops = [];

  /* ---------- ซ้าย: ค้นหาผู้ชำระ ---------- */
  const scan = input({class: 'input input-lg', placeholder: 'สแกน QR บัตรผู้ชำระ หรือพิมพ์รหัส/บ้านเลขที่', 'aria-label': 'สแกนหรือพิมพ์รหัสผู้ชำระ / บ้านเลขที่', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: ''});
  const msg = el('div', {'aria-live': 'polite'}), picks = el('div'), payerBox = el('div');
  const camBtn = btn('secondary', 'camera', 'สแกนด้วยกล้อง', {lg: true, onclick: () => openScanner(t => { scan.value = t; resolve(t); })});
  scan.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); resolve(scan.value); } });
  const searchCard = el('div', {class: 'card'}, el('div', {class: 'scan-box'},
    el('div', {class: 'card-title'}, 'ค้นหาผู้ชำระ'),
    el('div', {class: 'scan-row'}, el('div', {class: 'input-group'}, icon('scan-line'), scan), camBtn),
    el('div', {class: 'hint'}, 'เครื่องสแกนบาร์โค้ด USB พิมพ์ข้อความแล้วกด Enter ให้เอง · พิมพ์เลขที่บ้านเพื่อค้นหาจากทะเบียน'), msg, picks));

  const houseLike = t => HOUSE_NO.test(t);
  async function resolve(text) {
    text = String(text || '').trim(); put(msg); put(picks);
    if (!text) return;
    put(msg, el('div', {class: 'row muted small'}, el('span', {class: 'spinner'}), 'กำลังค้นหา…'));
    try {
      const r = await api('GET', '/api/staff/resolve?text=' + encodeURIComponent(text));
      if (r.ok && r.data && r.data.payerCode) { put(msg); await loadPayer(r.data.payerCode); return; }
      if (houseLike(text)) {
        const h = await api('GET', '/api/staff/houses?' + qs({houseNo: text, pageSize: 20}));
        if (!h.ok) { put(msg, errAlert(errMsg(h.data))); return; }
        const items = h.data.items || [];
        if (items.length === 1) { put(msg); await loadPayer(items[0].code); return; }
        if (!items.length) { put(msg, infoAlert('ไม่พบบ้านเลขที่ "' + text + '" (ค้นแบบตรงตัว)', 'warning', 'circle-alert')); return; }
        put(msg, el('div', {class: 'small muted'}, 'พบ ' + items.length + ' หลัง เลือกบ้านที่ต้องการ'));
        put(picks, el('div', {class: 'pick-list'}, items.map(x => el('div', {class: 'list-item clickable', tabindex: '0', role: 'button', onclick: () => { put(picks); put(msg); loadPayer(x.code); },
          onkeydown: e => { if (e.key === 'Enter') { put(picks); put(msg); loadPayer(x.code); } }},
          el('div', {class: 'grow'}, el('div', {class: 'strong'}, x.address || x.houseNo), el('div', {class: 'small muted'}, x.code + (x.ownerName ? ' · ' + x.ownerName : ''))), payPill(x.payStatus), icon('chevron-right')))));
        return;
      }
      /* resolve ใช้ไม่ได้ (404/ยังไม่พร้อม) → ลองถือว่าเป็นรหัสผู้ชำระโดยตรง */
      const p = await api('GET', '/api/staff/payers/' + encodeURIComponent(text));
      if (p.ok) { put(msg); await loadPayer(text, p.data); return; }
      put(msg, infoAlert(r.status === 404 || p.status === 404 ? 'ไม่พบผู้ชำระที่ตรงกับ "' + text + '"' : errMsg(r.data), 'warning', 'circle-alert'));
    } catch (e) { if (e.message !== '401') put(msg, errAlert('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')); }
  }
  async function loadPayer(code, pre) {
    let d = pre;
    if (!d) {
      put(payerBox, el('div', {class: 'card'}, el('div', {class: 'card-body'}, skel(3, 18))));
      const r = await App.call(msg, 'GET', '/api/staff/payers/' + encodeURIComponent(code));
      if (!r || !r.ok) { put(payerBox); return; }
      d = r.data;
    }
    payer = d.payer; fy = d.currentFiscalYear || cur; inv.clear(); yr.clear();
    (d.invoices || []).filter(i => i.status === 'UNPAID').forEach(i => inv.add(i.id));
    scan.value = payer.code; renderPayer(d); requote(); paintSummary();
  }

  /* ---------- กลาง: ข้อมูลผู้ชำระ + รายการ ---------- */
  function renderPayer(d) {
    const un = (d.invoices || []).filter(i => i.status === 'UNPAID'), today = new Date().toISOString().slice(0, 10);
    const row = (checked, left, right, fn) => {
      const c = el('input', {type: 'checkbox', checked, onchange: () => { fn(c.checked); requote(); }});
      return el('label', {class: 'inv-row'}, el('span', {class: 'check'}, c, el('span', {class: 'grow'}, left)), right);
    };
    put(payerBox, el('div', {class: 'card'},
      el('div', {class: 'payer-head'}, el('div', {class: 'row between wrap'}, el('div', {class: 'payer-name'}, payer.name || payer.address), el('div', {class: 'row'}, pill(CAT[payer.category] || payer.category || '-', 'brand', true))),
        el('div', {class: 'muted'}, payer.address), el('div', {class: 'small subtle'}, 'รหัส ' + payer.code + ' · อัตรา ' + baht(payer.rateSatang) + '/เดือน')),
      el('div', {class: 'inv-group-label'}, 'ใบแจ้งหนี้ค้างชำระ'),
      un.length ? un.map(i => row(true, [fper(i.period), ' ', i.dueDate && String(i.dueDate).slice(0, 10) < today ? pill('เลยกำหนด', 'danger') : null], el('span', {class: 'inv-amt'}, baht(i.amountSatang)), on => { on ? inv.add(i.id) : inv.delete(i.id); }))
        : el('div', {class: 'inv-row', style: 'cursor:default'}, el('span', {class: 'muted'}, 'ไม่มีใบแจ้งหนี้ค้างชำระ')),
      el('div', {class: 'inv-group-label'}, 'ชำระเหมา'),
      [[fy, 'ทั้งปีงบประมาณ ' + fy], [fy + 1, 'ล่วงหน้าทั้งปี ' + (fy + 1)]].map(([y, t]) => row(false, [t, el('div', {class: 'hint'}, 'รวมทุกงวดของปีงบประมาณที่ยังไม่ชำระ')], null,
        on => { on ? yr.set(y, {payerCode: payer.code, fiscalYear: y}) : yr.delete(y); }))));
  }

  /* ---------- ขวา: สรุปการชำระ ---------- */
  const sumEmpty = el('div', {class: 'placeholder-card'}, empty('wallet', 'เลือกผู้ชำระเพื่อเริ่มรับชำระ', 'สแกน QR หรือพิมพ์รหัส/บ้านเลขที่ทางซ้าย'));
  const itemsBox = el('div', {class: 'sum-items'}), totalEl = el('div', {class: 'big'});
  const recv = input({class: 'input cash-input', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'จำนวนเงินที่รับ (บาท)', autocomplete: 'off'});
  const changeBox = el('div', {class: 'change-box'}), cashErr = el('div'), payErr = el('div', {'aria-live': 'polite'});
  const received = () => parseBaht(recv.value);
  const quick = el('div', {class: 'quick'}, btn('secondary', null, 'พอดี', {sm: true, onclick: () => { recv.value = (q.amt / 100).toFixed(2); paint(); recv.focus(); }}),
    [100, 500, 1000].map(n => btn('secondary', null, num(n), {sm: true, onclick: () => { recv.value = String(n); paint(); recv.focus(); }})));
  const cashPanel = el('div', {class: 'stack', style: 'gap:12px'}, field('รับเงินมา (บาท)', recv), quick, changeBox);
  const qrPanel = el('div', {class: 'alert'}, icon('qr-code'), el('div', null, 'ระบบจะแสดง QR พร้อมเพย์ให้ผู้ชำระสแกนจ่ายผ่านแอปธนาคารใดก็ได้ และออกใบเสร็จอัตโนมัติเมื่อได้รับเงิน'));
  const act = btn('primary', 'banknote', 'ยืนยันรับเงินสด', {lg: true, block: true, onclick: () => method === 'cash' ? payCash() : payQr()});
  const seg = el('div', {class: 'segmented full', role: 'tablist', 'aria-label': 'วิธีชำระเงิน'});
  const paintSeg = () => put(seg, [['cash', 'เงินสด'], ['qr', 'QR พร้อมเพย์']].map(([k, t]) => el('button', {type: 'button', role: 'tab', 'aria-selected': String(method === k), onclick: () => { method = k; put(payErr); paintSeg(); paint(); }}, t)));
  paintSeg();
  const sumBody = el('div', {class: 'sum-body', hidden: ''}, itemsBox,
    el('div', {class: 'sum-total'}, el('span', {class: 'muted'}, 'ยอดรวม'), totalEl), seg, cashPanel, qrPanel, cashErr, payErr, act);
  const sideCard = el('div', {class: 'card pos-side'}, el('div', {class: 'card-header'}, el('div', {class: 'card-title'}, 'สรุปการชำระ')), sumEmpty, sumBody);

  function paintSummary() { sumEmpty.hidden = !!payer; sumBody.hidden = !payer; paint(); }
  function paint() {
    if (!payer) return;
    const groups = new Map();
    q.items.forEach(i => { const k = i.label || i.payerCode || payer.code; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    put(itemsBox, q.busy ? skel(2, 14) : null, q.err ? errAlert(q.err) : null,
      !q.busy && !q.err && !q.items.length ? el('div', {class: 'muted'}, 'ยังไม่ได้เลือกรายการ') : null,
      !q.busy ? [...groups].map(([k, list]) => [groups.size > 1 || k ? el('div', {class: 'sum-group'}, k) : null, list.map(i => el('div', {class: 'sum-line'}, el('span', null, fper(i.period)), el('span', {class: 'num'}, money(i.amountSatang))))]) : null);
    totalEl.replaceChildren(money(q.ok ? q.amt : 0), ' ', el('small', null, 'บาท'));
    cashPanel.hidden = method !== 'cash'; qrPanel.hidden = method !== 'qr';
    const c = received() - q.amt, enough = q.ok && q.amt > 0 && received() >= q.amt;
    changeBox.className = 'change-box' + (received() && q.ok ? (c >= 0 ? ' ok' : ' short') : '');
    put(changeBox, el('span', {class: 'muted'}, received() && q.ok && c < 0 ? 'ยังขาด' : 'เงินทอน'), el('span', {class: 'big'}, !q.ok || !received() ? '-' : money(Math.abs(c)) + ' บาท'));
    put(act, icon(method === 'cash' ? 'banknote' : 'qr-code'), el('span', null, method === 'cash' ? 'ยืนยันรับเงินสด' : 'แสดง QR ให้ผู้ชำระสแกน'));
    act.disabled = paying || !(q.ok && q.amt > 0) || (method === 'cash' && !enough);
  }
  recv.addEventListener('input', paint);
  const body = () => ({invoiceIds: [...inv], years: [...yr.values()]});
  function requote() {
    clearTimeout(timer); const s = ++seq, b = body();
    put(payErr);
    if (!b.invoiceIds.length && !b.years.length) { q = {ok: false, amt: 0, items: [], err: '', busy: false}; paint(); return; }
    q = {ok: false, amt: 0, items: [], err: '', busy: true}; paint();
    timer = setTimeout(async () => {
      let n;
      try {
        const r = await api('POST', '/api/staff/quote', b);
        n = r.ok ? {ok: true, amt: r.data.amountSatang, items: r.data.items || [], err: '', busy: false} : {ok: false, amt: 0, items: [], err: errMsg(r.data), busy: false};
      } catch (e) { if (e.message === '401') return; n = {ok: false, amt: 0, items: [], err: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้', busy: false}; }
      if (alive && s === seq) { q = n; paint(); }
    }, 300);
  }

  async function payCash() {
    if (paying) return; paying = true; put(payErr); paint();
    const r = await App.call(payErr, 'POST', '/api/staff/counter/pay', Object.assign(body(), {receivedSatang: received()}));
    paying = false;
    if (r && r.ok) { toast('บันทึกการชำระเงินแล้ว'); showResult({receipts: r.data.receipts || [], amountSatang: r.data.amountSatang, changeSatang: r.data.changeSatang || 0, receivedSatang: received(), method: 'CASH', lineNotified: r.data.lineNotified}); }
    else paint();
  }
  async function payQr() {
    if (paying) return; paying = true; put(payErr); paint();
    const r = await App.call(payErr, 'POST', '/api/staff/counter/qr', body());
    paying = false; paint();
    if (r && r.ok) showQr(r.data);
  }

  /* ---------- หน้าต่าง QR สำหรับผู้ชำระ ---------- */
  function showQr(o) {
    let stopped = false, pollTimer = 0, cdTimer = 0, paid = null, m;
    const stage = el('div', {class: 'qr-pay'});
    const stop = () => { stopped = true; clearTimeout(pollTimer); clearInterval(cdTimer); };
    const exp = o.expiresAt ? new Date(o.expiresAt).getTime() : 0;
    const cd = el('span', {class: 'qr-timer'}), statusTxt = el('span', null, 'รอการชำระ…'), spin = el('span', {class: 'spinner'});
    const demo = App.config && App.config.demo;
    const demoBtn = demo ? btn('secondary', null, 'จำลองการชำระเงิน (สาธิต)', {sm: true, onclick: async () => { demoBtn.disabled = true; const r = await App.call(null, 'POST', '/api/demo/pay', {orderNo: o.orderNo}); if (!r || !r.ok) { demoBtn.disabled = false; toast(r ? errMsg(r.data) : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้', 'error'); } }}) : null;
    function paintOpen() {
      const img = safeImg(o.qrDataUrl, {class: 'qr-big', alt: 'QR พร้อมเพย์สำหรับชำระเงิน ' + baht(o.amountSatang)});
      put(stage, el('div', {class: 'muni'}, App.muniName()), el('div', {class: 'muted small'}, 'ค่าธรรมเนียมขยะ · ' + (payer.name || payer.address)),
        img || errAlert('แสดง QR ไม่ได้'), el('div', {class: 'qr-amount'}, money(o.amountSatang), ' ', el('small', {class: 'muted', style: 'font-size:var(--fs-lg);font-weight:500'}, 'บาท')),
        el('div', null, 'สแกนด้วยแอปธนาคารใดก็ได้'),
        el('div', {class: 'qr-status', role: 'status'}, spin, statusTxt, exp ? el('span', {class: 'subtle'}, '· หมดอายุใน ', cd) : null),
        el('div', {class: 'actions'}, btn('ghost', 'x', 'ยกเลิก', {onclick: () => m.close()}), demoBtn));
    }
    function paintPaid(rs) {
      put(stage, icon('circle-check', 'ok-icon'), el('h2', null, 'ชำระเงินเรียบร้อย'), el('div', {class: 'qr-amount'}, money(o.amountSatang), ' ', el('small', {class: 'muted', style: 'font-size:var(--fs-lg);font-weight:500'}, 'บาท')),
        rs.length ? el('div', {class: 'muted'}, 'ใบเสร็จเลขที่ ' + rs.map(r => r.receiptNo).join(', ')) : null,
        el('div', {class: 'actions'}, btn('secondary', 'printer', 'พิมพ์ใบเสร็จ', {onclick: () => window.print()}), btn('primary', 'check', 'เสร็จสิ้น', {onclick: () => m.close(), 'data-autofocus': ''})));
      stage.querySelector('[data-autofocus]').focus();
    }
    function paintWarn(st) {
      put(stage, icon('circle-alert', 'ok-icon'), el('h2', null, st === 'REFUND' ? 'รายการนี้ถูกคืนเงิน' : 'ยอดเงินที่ได้รับไม่ตรงกับรายการ'),
        infoAlert(st === 'REFUND' ? 'ระบบคืนเงินให้ผู้ชำระแล้ว ยังไม่ได้ออกใบเสร็จ กรุณาสร้างรายการใหม่' : 'กรุณาแจ้งหัวหน้าเพื่อตรวจสอบ ห้ามออกใบเสร็จจนกว่าจะยืนยันยอด', 'warning', 'circle-alert'),
        el('div', {class: 'actions'}, btn('primary', null, 'ปิด', {onclick: () => m.close()})));
      stage.querySelector('.ok-icon').style.color = 'var(--warning)';
    }
    const poll = async () => {
      if (stopped) return;
      try {
        const r = await api('GET', '/api/staff/orders/' + encodeURIComponent(o.orderNo));
        if (stopped) return;
        if (r.ok) {
          const st = r.data.status;
          if (st === 'PAID') {
            stop(); paid = {receipts: r.data.receipts || [], amountSatang: r.data.amountSatang || o.amountSatang, changeSatang: 0, receivedSatang: r.data.amountSatang || o.amountSatang, method: 'QR', lineNotified: null};
            buildPrint(paid.receipts, paid); paintPaid(paid.receipts); return;
          }
          if (st === 'MISMATCH' || st === 'REFUND') { stop(); paintWarn(st); return; }
        }
      } catch (e) { if (e.message === '401') return; }
      if (!stopped) pollTimer = setTimeout(poll, 3000);
    };
    m = modal({bare: true, class: 'qr-modal', title: 'QR พร้อมเพย์', width: 560, sticky: true, body: stage, onClose: () => { stop(); if (paid && alive) showResult(paid); }});
    paintOpen();
    if (exp) {
      const tick = () => { const ms = exp - Date.now(); if (ms <= 0) { cd.textContent = '00:00'; statusTxt.textContent = 'QR หมดอายุแล้ว — ปิดแล้วสร้างใหม่'; spin.hidden = true; clearInterval(cdTimer); } else cd.textContent = mmss(ms); };
      tick(); cdTimer = setInterval(tick, 1000);
    }
    pollTimer = setTimeout(poll, 3000);
    stops.push(() => m.close());
  }

  /* ---------- ผลลัพธ์ + ใบเสร็จ ---------- */
  function buildPrint(rs, info) {
    const now = new Date().toLocaleString('th-TH', {dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Bangkok'});
    const row = (a, b) => el('div', {class: 'r'}, el('span', null, a), el('span', null, b));
    put($('print'), rs.map(r => el('section', {class: 'print-receipt'},
      el('h2', null, App.muniName()), el('p', {class: 'sub'}, 'ใบเสร็จรับเงินค่าธรรมเนียมขยะ'), el('hr'),
      row('เลขที่ใบเสร็จ', r.receiptNo), row('ผู้ชำระ', payer.name || '-'), row('รหัส', r.payerCode || payer.code), row('ที่อยู่', payer.address || '-'),
      row('งวด', (r.periods || []).map(fper).join(', ')), row('วิธีชำระ', (METHOD[info.method] || [info.method])[0]), el('hr'),
      el('div', {class: 'r total'}, el('span', null, 'จำนวนเงิน'), el('span', null, baht(r.amountSatang))),
      info.method === 'CASH' && rs.length === 1 ? [row('รับเงิน', baht(info.receivedSatang)), row('เงินทอน', baht(info.changeSatang || 0))] : null,
      el('hr'), row('วันที่', now), el('div', {class: 'sign'}, 'ผู้รับเงิน ' + App.user.name))));
  }
  function showResult(info) {
    stops.length = 0;
    const rs = info.receipts || [];
    if (info.method === 'CASH') buildPrint(rs, info);
    const main = el('div', {class: 'card result-card'}, icon('circle-check', 'ok-icon'), el('h2', null, 'รับชำระเรียบร้อย'),
      el('div', null, el('div', {class: 'stat-value'}, baht(info.amountSatang)), el('div', {class: 'muted small'}, (METHOD[info.method] || [''])[0] + ' · ' + (payer.name || payer.address) + (info.method === 'CASH' ? ' · เงินทอน ' + baht(info.changeSatang || 0) : ''))),
      el('div', {class: 'receipts'}, rs.length ? rs.map(r => el('div', {class: 'list-item'}, icon('receipt'), el('div', {class: 'grow'}, el('div', {class: 'strong'}, 'ใบเสร็จ ' + r.receiptNo), el('div', {class: 'small muted'}, psum(r.periods || []))),
        el('span', {class: 'num'}, money(r.amountSatang)), r.verifyUrl ? el('a', {href: r.verifyUrl, target: '_blank', rel: 'noopener', 'aria-label': 'ตรวจสอบใบเสร็จ ' + r.receiptNo, title: 'ลิงก์ตรวจสอบใบเสร็จ'}, icon('external-link')) : null))
        : el('div', {class: 'list-item muted'}, 'ไม่มีข้อมูลใบเสร็จ')),
      info.lineNotified === true ? el('div', {class: 'small muted'}, 'ส่งแจ้งเตือนทาง LINE แล้ว') : info.lineNotified === false ? el('div', {class: 'small muted'}, 'ไม่ได้ส่งแจ้งเตือนทาง LINE (ผู้ชำระยังไม่ผูกบัญชี หรือส่งไม่สำเร็จ)') : null,
      el('div', {class: 'result-actions'}, btn('secondary', 'printer', 'พิมพ์ใบเสร็จ', {onclick: () => window.print()}), btn('primary', 'plus', 'รายการใหม่', {onclick: fresh, 'data-autofocus': ''})));
    put(root, pageHead('รับชำระ', 'บันทึกการรับชำระแล้ว'), main);
    main.querySelector('[data-autofocus]').focus();
  }
  function fresh() { history.replaceState(null, '', '#counter'); App.route(); }

  /* ---------- ประกอบหน้า ---------- */
  put(root, pageHead('รับชำระ', 'สแกนบัตรผู้ชำระหรือค้นหาบ้าน เลือกรายการ แล้วรับเงินสดหรือแสดง QR พร้อมเพย์'),
    el('div', {class: 'pos'}, el('div', {class: 'pos-main'}, searchCard, payerBox), sideCard));
  paintSummary();
  scan.focus();
  if (preset) { scan.value = preset; await loadPayer(preset); }
  return () => { alive = false; clearTimeout(timer); stops.forEach(f => f()); put($('print')); };
};
