// ผูกบ้านโดยไม่ต้องรู้เลขใบแจ้งหนี้ + เคาน์เตอร์ QR/สแกน
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createApp } from '../src/app.ts';
import { AuthService } from '../src/auth.ts';
import { encrypt } from '../src/crypto.ts';
import { migrate, openPglite, type Db } from '../src/db.ts';
import { currentPeriod, dueDateOf } from '../src/util.ts';
import type { Config } from '../src/config.ts';

const cfg: Config = {
  port: 0, baseUrl: 'http://t', demo: true, dataDir: 'memory://', dataKey: Buffer.alloc(32, 2), receiptSecret: 'rs',
  billerId: '099400016550100', qrTtlMinutes: 15, bank: { callbackSecret: 'bs', allowedIps: [] },
  line: { channelSecret: 'ls', channelAccessToken: 'x', loginChannelId: 'x', liffId: 'liff' },
};
let db: Db;
let server: Server;
let base = '';
const pushed: { to: string; msg: any }[] = [];
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};

before(async () => {
  db = await openPglite('memory://');
  await migrate(db);
  for (const [code, no, phone] of [['A0001', '3', '0812345678'], ['A0002', '5', null]] as const) {
    const r = await db.query(
      `INSERT INTO houses(code, house_no, subdistrict, owner_name_enc, phone_enc, rate_satang) VALUES ($1,$2,'เมืองพล',$3,$4,4000) RETURNING id`,
      [code, no, encrypt('นายทดสอบ ระบบ', cfg.dataKey), phone && encrypt(phone, cfg.dataKey)]);
    ids[code] = r.rows[0].id;
    await db.query(`INSERT INTO invoices(invoice_no, house_id, period, amount_satang, due_date) VALUES ($1,$2,$3,4000,$4)`, ['INV' + code, r.rows[0].id, currentPeriod(), dueDateOf(currentPeriod())]);
  }
  const auth = new AuthService(db);
  for (const [u, role] of [['cashier', 'CASHIER'], ['survey', 'SURVEYOR']] as const) await auth.createUser({ username: u, name: u, role, password: 'password-' + u });
  const app = createApp({ cfg, db, line: { push: async (to, m) => void pushed.push({ to, msg: m[0] }), reply: async () => {} }, verifyIdToken: async (t) => (t.startsWith('ok-') ? t.slice(3) : null) });
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  base = `http://127.0.0.1:${(server.address() as any).port}`;
  for (const u of ['cashier', 'survey']) tok[u] = (await (await fetch(base + '/api/staff/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: 'password-' + u }) })).json()).token;
});
after(async () => {
  server.close();
  await db.close();
});

const call = (method: string, path: string, body?: object, auth?: string) =>
  fetch(base + path, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) } });
const liff = (path: string, body?: object, user = 'U1') => call(body ? 'POST' : 'GET', path, body, `ok-${user}`);
const staff = (who: string, path: string, body?: object) => call(body ? 'POST' : 'GET', path, body, tok[who]);
const json = async (r: Response | Promise<Response>) => (await r).json();

test('search shows whether phone verification is possible', async () => {
  const r = await json(liff('/api/liff/houses/search?houseNo=3'));
  assert.equal(r.items[0].hasPhone, true);
  assert.equal((await json(liff('/api/liff/houses/search?houseNo=5'))).items[0].hasPhone, false);
});

test('link with last 4 phone digits; wrong digits limited', async () => {
  const body = { payerCode: 'A0001', phoneLast4: '0000', label: 'บ้านฉัน', consent: true };
  assert.equal((await liff('/api/liff/accounts/verify-phone', body)).status, 400);
  assert.equal((await liff('/api/liff/accounts/verify-phone', { ...body, phoneLast4: '5678', consent: false })).status, 400);
  assert.equal((await liff('/api/liff/accounts/verify-phone', { payerCode: 'A0002', phoneLast4: '5678', label: 'x', consent: true })).status, 400); // ไม่มีเบอร์
  const ok = await json(liff('/api/liff/accounts/verify-phone', { ...body, phoneLast4: '5678' }));
  assert.deepEqual(ok.accounts.map((a: any) => a.code), ['A0001']);
  for (let i = 0; i < 4; i++) await liff('/api/liff/accounts/verify-phone', body, 'U9');
  assert.equal((await liff('/api/liff/accounts/verify-phone', { ...body, phoneLast4: '5678' }, 'U9')).status, 429);
});

test('link request → staff approves → linked + LINE notified', async () => {
  const r = await json(liff('/api/liff/link-requests', { payerCode: 'A0002', label: 'บ้านแม่', relation: 'FAMILY', contactPhone: '0899999999', note: 'จ่ายแทนแม่', consent: true }, 'U2'));
  assert.equal(r.request.status, 'PENDING');
  assert.equal((await liff('/api/liff/link-requests', { payerCode: 'A0002', label: 'x', consent: true }, 'U2')).status, 409);
  assert.equal((await staff('survey', '/api/staff/link-requests')).status, 403);
  const list = await json(staff('cashier', '/api/staff/link-requests'));
  assert.equal(list.items[0].contactPhone, '0899999999');
  assert.equal(list.items[0].ownerName, 'นายทดสอบ ระบบ');
  await json(staff('cashier', `/api/staff/link-requests/${list.items[0].id}`, { decision: 'APPROVE' }));
  assert.deepEqual((await json(liff('/api/liff/accounts', undefined, 'U2'))).accounts.map((a: any) => a.label), ['บ้านแม่']);
  assert.equal((await json(liff('/api/liff/link-requests', undefined, 'U2'))).items[0].status, 'APPROVED');
  assert.match(pushed.find((p) => p.to === 'U2')!.msg.text, /เรียบร้อย/);
});

test('counter link QR: one-time token', async () => {
  const t = await json(staff('cashier', `/api/staff/houses/${ids.A0002}/link-token`, {}));
  assert.match(t.url, /\/liff\/\?link=/);
  assert.match(t.qrDataUrl, /^data:image\/png/);
  assert.equal((await json(liff(`/api/liff/link-token/${t.token}`, undefined, 'U3'))).payerCode, 'A0002');
  const a = await json(liff('/api/liff/accounts/by-token', { token: t.token, label: 'ร้าน', consent: true }, 'U3'));
  assert.deepEqual(a.accounts.map((x: any) => x.code), ['A0002']);
  assert.equal((await liff('/api/liff/accounts/by-token', { token: t.token, label: 'x', consent: true }, 'U4')).status, 410);
  assert.equal((await liff('/api/liff/link-token/nope', undefined, 'U4')).status, 410);
});

test('payer card QR + staff resolve scanned text', async () => {
  const c = await json(liff('/api/liff/accounts/A0001/card'));
  assert.equal(c.text, 'TRASHPAY:A0001');
  assert.equal((await liff('/api/liff/accounts/A0002/card')).status, 404); // ไม่ได้ผูก
  for (const text of ['TRASHPAY:A0001', 'a0001', 'INVA0001', 'https://x/?code=A0001'])
    assert.equal((await json(staff('cashier', '/api/staff/resolve?text=' + encodeURIComponent(text)))).payerCode, 'A0001', text);
  assert.equal((await staff('cashier', '/api/staff/resolve?text=ZZZZ')).status, 404);
});

test('counter PromptPay QR → paid via bank (demo) → receipts', async () => {
  const look = await json(staff('cashier', '/api/staff/payers/A0001'));
  const q = await json(staff('cashier', '/api/staff/counter/qr', { invoiceIds: [look.invoices[0].id], years: [] }));
  assert.match(q.orderNo, /^K/);
  assert.equal((await json(staff('cashier', `/api/staff/orders/${q.orderNo}`))).status, 'OPEN');
  assert.equal((await json(call('POST', '/api/demo/pay', { orderNo: q.orderNo }))).result, 'PAID');
  const o = await json(staff('cashier', `/api/staff/orders/${q.orderNo}`));
  assert.equal(o.status, 'PAID');
  assert.equal(o.receipts[0].payerCode, 'A0001');
  assert.ok(pushed.some((p) => p.to === 'U1' && p.msg.type === 'flex')); // ผู้ที่ผูกไว้ได้ใบเสร็จใน LINE
});
