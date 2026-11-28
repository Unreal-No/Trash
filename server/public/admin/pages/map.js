'use strict';
/* แผนที่ */
App.pages.map = async root => {
  root.classList.add('page-flush');
  const o = await App.opts();
  let data = null, status = '', first = true;
  const comm = sel([['', 'ทุกชุมชน']].concat((o.communities || []).map(c => [c, c])), '', {'aria-label': 'ชุมชน', onchange: () => load()});
  const segOpts = [['', 'ทั้งหมด'], ['PAID', 'ชำระแล้ว'], ['DUE', 'รอชำระ'], ['OVERDUE', 'ค้างชำระ'], ['NONE', 'ยังไม่ออก']];
  const seg = el('div', {class: 'segmented', role: 'group', 'aria-label': 'สถานะการชำระ'});
  const paintSeg = () => put(seg, segOpts.map(([k, t]) => el('button', {type: 'button', 'aria-selected': String(status === k), onclick: () => { status = k; paintSeg(); draw(false); }}, t)));
  paintSeg();
  const mapDiv = el('div', {class: 'bigmap'}), legend = el('div', {class: 'map-legend', hidden: ''}), top = el('div', {class: 'map-alert'});
  const panel = el('div', {class: 'map-panel'}, field('ชุมชน', comm), el('div', {class: 'field'}, el('div', {class: 'label'}, 'สถานะการชำระ'), seg));
  put(root, el('div', {class: 'card map-card'}, mapDiv, panel, top, legend));

  const map = L.map(mapDiv, {zoomControl: false}).setView([16, 102.6], 13);
  L.control.zoom({position: 'topright'}).addTo(map);
  App.osm(map);
  const layer = L.layerGroup().addTo(map);
  setTimeout(() => map.invalidateSize(), 100);
  const colorOf = (p, show) => show ? cssVar((PAY[p.payStatus] || PAY.NONE).cssVar) : cssVar('--info');

  function draw(fit) {
    if (!data) return;
    const d = data, all = d.points || [], counts = {};
    layer.clearLayers();
    all.forEach(p => { counts[p.payStatus] = (counts[p.payStatus] || 0) + 1; });
    const pts = status && d.showStatus ? all.filter(p => p.payStatus === status) : all;
    const ring = cssVar('--surface');
    pts.forEach(p => {
      const pop = el('div', {class: 'pop'}, el('b', null, p.address), el('div', {class: 'muted'}, (CAT[p.category] || '') + (p.community ? ' · ' + p.community : '')),
        d.showStatus ? el('div', null, payPill(p.payStatus)) : null, d.showStatus ? el('div', {class: 'small'}, 'ยอดค้าง ' + baht(p.outstandingSatang)) : null,
        el('a', {href: '#house/' + p.id}, 'เปิดข้อมูลบ้าน'));
      L.circleMarker([p.lat, p.lng], {radius: 7, color: ring, weight: 2, fillColor: colorOf(p, d.showStatus), fillOpacity: .95}).bindPopup(pop).addTo(layer);
    });
    legend.hidden = false;
    put(legend, el('span', {class: 'it strong'}, num(all.length) + ' หลัง'), d.showStatus ? Object.keys(PAY).map(k => el('span', {class: 'it'}, el('i', {class: 'sw', style: 'background:var(' + PAY[k].cssVar + ')'}), PAY[k].label + ' ' + num(counts[k] || 0))) : null);
    if (fit && pts.length) map.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lng])), {padding: [40, 40], maxZoom: 18});
  }
  async function load() {
    const r = await App.call(null, 'GET', '/api/staff/map?' + qs({community: comm.value}));
    if (!r) { put(top, errAlert('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')); return; }
    if (r.status === 403) { put(top, infoAlert('ผู้ดูแลระบบปิดการแสดงแผนที่อยู่', 'warning', 'circle-alert')); return; }
    if (!r.ok) { put(top, errAlert(errMsg(r.data))); return; }
    put(top); data = r.data;
    if (first && data.center) map.setView([data.center.lat, data.center.lng], data.center.zoom || 13);
    first = false; draw(true);
  }
  const off = App.onTheme(() => draw(false));
  await load();
  return () => { off(); map.remove(); };
};
