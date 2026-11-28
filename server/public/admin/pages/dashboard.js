'use strict';
/* ภาพรวม */
App.pages.dashboard = async root => {
  const cur = App.currentFY();
  let charts = [], sort = {k: 'outstandingSatang', d: -1}, data = null, fyVal = cur;
  const body = el('div');
  const fy = sel([cur, cur - 1, cur - 2].map(y => [y, 'ปีงบประมาณ ' + y]), cur, {style: 'width:auto', 'aria-label': 'ปีงบประมาณ', onchange: () => { fyVal = +fy.value; load(); }});
  const desc = el('span', null, 'สรุปการจัดเก็บค่าธรรมเนียมขยะ');
  put(root, pageHead('ภาพรวม', desc, fy), body);

  const stat = (label, value, meta, extra) => el('div', {class: 'stat'}, el('div', {class: 'stat-label'}, label), el('div', {class: 'stat-value'}, value), meta ? el('div', {class: 'stat-meta'}, meta) : null, extra);
  const small = (v, u) => [v, ' ', el('small', null, u)];
  const mini = (route, ic, label, value) => {
    const inner = [icon(ic, 'icon-lg'), el('div', {class: 'ms-body'}, el('div', {class: 'ms-label'}, label), el('div', {class: 'ms-value'}, value)), allowed(route) ? icon('chevron-right') : null];
    return allowed(route) ? el('a', {class: 'mini-stat', href: '#' + route}, inner) : el('div', {class: 'mini-stat'}, inner);
  };

  function chartBase() {
    Chart.defaults.font.family = cssVar('--font') || 'sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = cssVar('--text-3');
    return {
      grid: cssVar('--border'),
      tip: {backgroundColor: cssVar('--text'), titleColor: cssVar('--bg'), bodyColor: cssVar('--bg'), padding: 10, cornerRadius: 8, boxPadding: 4, displayColors: true, borderWidth: 0},
    };
  }
  function buildCharts() {
    charts.forEach(c => c.destroy()); charts = [];
    const bar = body.querySelector('#c-bar'), pie = body.querySelector('#c-pie');
    if (!data || !bar || !pie) return;
    const b = chartBase(), m = data.monthly || [];
    const bahtTip = {callbacks: {label: c => ' ' + c.dataset.label + ': ' + (c.parsed.y != null ? c.parsed.y : c.parsed).toLocaleString('th-TH', {minimumFractionDigits: 2}) + ' บาท'}};
    charts.push(new Chart(bar, {type: 'bar', data: {labels: m.map(x => fper(x.period)), datasets: [
      {label: 'ออกใบแจ้งหนี้', data: m.map(x => x.invoicedSatang / 100), backgroundColor: cssVar('--border-strong'), borderRadius: 6, borderSkipped: false, maxBarThickness: 14},
      {label: 'ชำระแล้ว', data: m.map(x => x.paidSatang / 100), backgroundColor: cssVar('--brand'), borderRadius: 6, borderSkipped: false, maxBarThickness: 14}]},
    options: {responsive: true, maintainAspectRatio: false, interaction: {mode: 'index', intersect: false}, categoryPercentage: .7, barPercentage: .9,
      plugins: {legend: {align: 'end', labels: {usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 8, boxHeight: 8, padding: 14, color: cssVar('--text-2')}}, tooltip: Object.assign({}, b.tip, bahtTip)},
      scales: {x: {grid: {display: false}, border: {display: false}, ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 12, callback: function (v) { return fper(m[v] && m[v].period).split(' ')[0]; }}}, y: {beginAtZero: true, border: {display: false}, grid: {color: b.grid}, ticks: {maxTicksLimit: 5, callback: v => v >= 1000 ? (v / 1000).toLocaleString('th-TH') + 'k' : v}}}}}));
    const ks = Object.keys(PAY);
    charts.push(new Chart(pie, {type: 'doughnut', data: {labels: ks.map(k => PAY[k].label), datasets: [{data: ks.map(k => (data.payStatus || {})[k] || 0), backgroundColor: ks.map(k => cssVar(PAY[k].cssVar)), borderWidth: 2, borderColor: cssVar('--surface'), hoverBorderColor: cssVar('--surface')}]},
      options: {responsive: true, maintainAspectRatio: false, cutout: '72%', plugins: {legend: {display: false}, tooltip: Object.assign({}, b.tip, {callbacks: {label: c => ' ' + c.label + ': ' + num(c.parsed) + ' หลัง'}})}}}));
  }

  function render() {
    const d = data, h = d.houses, b = d.billing;
    const rate = (b.collectionRate <= 1 ? b.collectionRate * 100 : b.collectionRate) || 0;
    const ps = d.payStatus || {}, tot = ks().reduce((s, k) => s + (ps[k] || 0), 0);
    function ks() { return Object.keys(PAY); }
    const comm = [...(d.byCommunity || [])].sort((a, c) => (a[sort.k] > c[sort.k] ? 1 : a[sort.k] < c[sort.k] ? -1 : 0) * sort.d);
    const nav = h => () => { location.hash = '#house/' + h.id; };
    put(body,
      el('div', {class: 'card'}, el('div', {class: 'stat-strip'},
        stat('เก็บได้', baht(b.paidSatang), 'จากยอดออกใบแจ้งหนี้ ' + baht(b.invoicedSatang)),
        stat('ค้างชำระ', baht(b.outstandingSatang), num(ps.OVERDUE) + ' หลังเลยกำหนดชำระ'),
        stat('อัตราการจัดเก็บ', small(rate.toFixed(1), '%'), null, el('div', {class: 'progress', role: 'progressbar', 'aria-valuenow': rate.toFixed(0), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'อัตราการจัดเก็บ'}, el('span', {style: 'width:' + Math.min(100, rate) + '%'}))),
        stat('บ้านทั้งหมด', small(num(h.total), 'หลัง'), 'ที่อยู่อาศัย ' + num(h.residential) + ' · ร้านค้า/กิจการ ' + num(h.commercial)))),
      el('div', {class: 'mini-stats'},
        mini('reviews', 'list-checks', 'รอตรวจสอบข้อมูล', num(h.pendingReview)),
        mini('links', 'link', 'คำขอผูก LINE', num(d.pendingLinkRequests)),
        mini('map', 'map-pin', 'ปักหมุดแล้ว', num(h.withLocation) + ' / ' + num(h.total))),
      el('div', {class: 'cols-main section-gap'},
        el('div', {class: 'card'}, el('div', {class: 'card-header'}, el('div', null, el('div', {class: 'card-title'}, 'ออกใบแจ้งหนี้และรับชำระรายเดือน'), el('div', {class: 'card-desc'}, 'ปีงบประมาณ ' + d.fy))),
          el('div', {class: 'chart-box'}, el('canvas', {id: 'c-bar', role: 'img', 'aria-label': 'กราฟแท่งยอดออกใบแจ้งหนี้และยอดชำระรายเดือน'}))),
        el('div', {class: 'card'}, el('div', {class: 'card-header'}, el('div', {class: 'card-title'}, 'สถานะบ้าน')),
          el('div', {class: 'donut-wrap'},
            el('div', {class: 'donut'}, el('canvas', {id: 'c-pie', role: 'img', 'aria-label': 'กราฟโดนัทสถานะการชำระของบ้าน'}), el('div', {class: 'donut-center'}, el('b', null, num(tot)), el('span', null, 'หลัง'))),
            el('div', {class: 'legend-list'}, ks().map(k => el('div', {class: 'legend-row'}, el('i', {class: 'sw', style: 'background:var(' + PAY[k].cssVar + ')'}), el('span', {class: 'grow'}, PAY[k].label), el('b', null, num(ps[k])), el('span', {class: 'pc'}, tot ? Math.round((ps[k] || 0) / tot * 100) + '%' : '-')))))),
      ),
      el('div', {class: 'card section-gap'}, el('div', {class: 'card-header'}, el('div', {class: 'card-title'}, 'รายชุมชน')), App.table([
        {h: 'ชุมชน', k: 'community', f: r => el('span', {class: 'strong'}, r.community || 'ไม่ระบุชุมชน')},
        {h: 'บ้าน', k: 'houses', n: 1, f: r => num(r.houses)},
        {h: 'ชำระแล้ว', k: 'paid', n: 1, f: r => num(r.paid)}, {h: 'รอชำระ', k: 'due', n: 1, f: r => num(r.due)}, {h: 'ค้างชำระ', k: 'overdue', n: 1, f: r => num(r.overdue)},
        {h: 'สัดส่วนชำระแล้ว', f: r => { const p = r.houses ? Math.round(r.paid / r.houses * 100) : 0; return el('div', {class: 'cell-bar'}, el('div', {class: 'progress'}, el('span', {style: 'width:' + p + '%'})), el('span', {class: 'num'}, p + '%')); }},
        {h: 'ยอดค้าง (บาท)', k: 'outstandingSatang', n: 1, f: r => money(r.outstandingSatang)},
      ], comm, {sortKey: sort.k, sortDir: sort.d, onSort: k => { sort = {k, d: sort.k === k ? -sort.d : -1}; render(); }, emptyText: 'ยังไม่มีข้อมูลชุมชน'})),
      el('div', {class: 'cols-2 section-gap'},
        el('div', {class: 'card'}, el('div', {class: 'card-header'}, el('div', {class: 'card-title'}, 'ค้างชำระสูงสุด')), App.table([
          {h: 'บ้าน', f: r => [el('a', {href: '#house/' + r.id, class: 'strong'}, r.address || r.code), el('span', {class: 'sub'}, r.code)]},
          {h: 'เลยกำหนด', n: 1, f: r => num(r.overdueCount) + ' งวด'}, {h: 'ยอดค้าง (บาท)', n: 1, f: r => money(r.outstandingSatang)}],
        d.topDebtors || [], {onRow: r => nav(r)(), emptyText: 'ไม่มีผู้ค้างชำระ'})),
        el('div', {class: 'card'}, el('div', {class: 'card-header'}, el('div', {class: 'card-title'}, 'รับชำระล่าสุด')), App.table([
          {h: 'บ้าน', f: r => [el('span', {class: 'strong'}, r.address || r.code), el('span', {class: 'sub'}, fdt(r.paidAt))]},
          {h: 'ช่องทาง', f: r => methodPill(r.method)}, {h: 'จำนวน (บาท)', n: 1, f: r => money(r.amountSatang)}],
        d.recentPayments || [], {emptyText: 'ยังไม่มีการรับชำระ'}))));
    desc.textContent = 'สรุปการจัดเก็บค่าธรรมเนียมขยะ ปีงบประมาณ ' + d.fy;
    buildCharts();
  }
  async function load() {
    put(body, el('div', {class: 'card'}, el('div', {class: 'stat-strip'}, [1, 2, 3, 4].map(() => el('div', {class: 'stat'}, skel(2, 18))))), el('div', {class: 'section-gap'}, skel(5, 20)));
    const r = await App.call(body, 'GET', '/api/staff/dashboard?fy=' + fyVal);
    if (r && r.ok) { data = r.data; render(); }
  }
  const off = App.onTheme(() => buildCharts());
  await load();
  return () => { off(); charts.forEach(c => c.destroy()); };
};
