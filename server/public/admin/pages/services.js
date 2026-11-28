'use strict';
/* งานบริการ: คิวตรวจสอบข้อมูลบ้าน + คำขอผูก LINE */

App.pages.reviews = async root => {
  const box = el('div', {class: 'stack-16'}), msg = el('div');
  put(root, pageHead('คิวตรวจสอบ', 'ข้อมูลบ้านที่เจ้าหน้าที่แก้ไข รอหัวหน้าอนุมัติหรือปฏิเสธ (ปฏิเสธ = ย้อนข้อมูลกลับ)'), msg, box);
  put(box, skel(4, 20));
  async function load() {
    const r = await App.call(msg, 'GET', '/api/staff/reviews');
    if (!r || !r.ok) { put(box); return; }
    put(msg);
    const items = r.data.items || [];
    App.counts.reviews = items.length; App.refreshCounts(true);
    put(box, items.length ? items.map(c => {
      const n = input({placeholder: 'หมายเหตุ (ไม่บังคับ)', 'aria-label': 'หมายเหตุการตรวจสอบ'}), err = el('div');
      const buttons = [];
      const decide = dec => async () => {
        buttons.forEach(b => { b.disabled = true; });
        const x = await App.call(err, 'POST', '/api/staff/reviews/' + c.id, {decision: dec, note: n.value.trim()});
        if (x && x.ok) { toast(dec === 'APPROVE' ? 'อนุมัติแล้ว' : 'ปฏิเสธแล้ว ย้อนข้อมูลกลับเรียบร้อย'); load(); } else buttons.forEach(b => { b.disabled = false; });
      };
      buttons.push(btn('danger-ghost', 'x', 'ปฏิเสธ', {onclick: decide('REJECT')}), btn('primary', 'check', 'อนุมัติ', {onclick: decide('APPROVE')}));
      return el('div', {class: 'card task'},
        el('div', {class: 'task-head'}, el('div', null, el('a', {href: '#house/' + c.houseId, class: 'strong'}, c.address || c.houseNo), el('div', {class: 'small muted'}, (c.code || '') + ' · ' + c.action + ' โดย ' + (c.staffName || '-') + ' · ' + fdt(c.at)))),
        el('div', {class: 'task-body'}, App.diff(c.diff), err),
        el('div', {class: 'task-foot'}, n, buttons));
    }) : el('div', {class: 'card'}, empty('circle-check', 'ไม่มีรายการรอตรวจสอบ', 'เมื่อมีการแก้ไขข้อมูลบ้านจะแสดงที่นี่')));
  }
  await load();
};

App.pages.links = async root => {
  const box = el('div', {class: 'stack-16'}), msg = el('div');
  put(root, pageHead('คำขอผูก LINE', 'ประชาชนขอผูกบ้านเข้ากับบัญชี LINE เพื่อดูยอดและชำระค่าธรรมเนียม'),
    infoAlert('ตรวจสอบตัวตนทางโทรศัพท์ก่อนอนุมัติ โดยโทรกลับเบอร์ที่ผู้ขอระบุ แล้วเทียบกับข้อมูลเจ้าของบ้าน', '', 'phone'), el('div', {class: 'section-gap'}, msg), box);
  put(box, skel(4, 20));
  async function load() {
    const r = await App.call(msg, 'GET', '/api/staff/link-requests?status=PENDING');
    if (!r || !r.ok) { put(box); return; }
    put(msg);
    const items = r.data.items || [];
    App.counts.links = items.length; App.refreshCounts(true);
    put(box, items.length ? items.map(c => {
      const n = input({placeholder: 'หมายเหตุถึงผู้ขอ (ไม่บังคับ)', 'aria-label': 'หมายเหตุ'}), err = el('div'), buttons = [];
      const decide = dec => async () => {
        buttons.forEach(b => { b.disabled = true; });
        const x = await App.call(err, 'POST', '/api/staff/link-requests/' + c.id, {decision: dec, note: n.value.trim()});
        if (x && x.ok) { toast(dec === 'APPROVE' ? 'อนุมัติแล้ว ส่งแจ้งเตือนทาง LINE' : 'ปฏิเสธคำขอแล้ว'); load(); } else buttons.forEach(b => { b.disabled = false; });
      };
      buttons.push(btn('danger-ghost', 'x', 'ปฏิเสธ', {onclick: decide('REJECT')}), btn('primary', 'check', 'อนุมัติ', {onclick: decide('APPROVE')}));
      const phone = c.contactPhone ? el('a', {href: 'tel:' + String(c.contactPhone).replace(/[^0-9+]/g, '')}, c.contactPhone) : el('span', {class: 'subtle'}, 'ไม่ได้ระบุ');
      return el('div', {class: 'card task'},
        el('div', {class: 'task-head'}, el('div', null, c.houseId ? el('a', {href: '#house/' + c.houseId, class: 'strong'}, c.address) : el('span', {class: 'strong'}, c.address), el('div', {class: 'small muted'}, (c.payerCode || '') + (c.ownerName ? ' · เจ้าของ ' + c.ownerName : ''))),
          el('span', {class: 'small subtle'}, fdt(c.createdAt))),
        el('div', {class: 'task-body'}, el('dl', {class: 'kv'},
          el('dt', null, 'ผู้ขอ'), el('dd', null, c.label || '-', ' ', pill(RELATION[c.relation] || c.relation || '-', '', true)),
          el('dt', null, 'โทรศัพท์ติดต่อ'), el('dd', null, phone),
          c.note ? [el('dt', null, 'หมายเหตุ'), el('dd', null, c.note)] : null), err),
        el('div', {class: 'task-foot'}, n, buttons));
    }) : el('div', {class: 'card'}, empty('inbox', 'ไม่มีคำขอรอดำเนินการ', 'คำขอใหม่จากประชาชนจะแสดงที่นี่')));
  }
  await load();
};
