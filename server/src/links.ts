// ผูกบ้านกับ LINE โดยไม่ต้องรู้เลขใบแจ้งหนี้: เบอร์โทร 4 ตัวท้าย / คำขอให้เจ้าหน้าที่อนุมัติ / QR ที่เคาน์เตอร์
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { decrypt, encrypt, sha256Hex } from './crypto.ts';
import { HttpError } from './houses.ts';
import { cleanText, formatAddress } from './util.ts';
import type { StaffUser } from './auth.ts';
import type { Config } from './config.ts';
import type { Db, Q } from './db.ts';
import type { LineClient } from './line.ts';

export const CONSENT_VERSION = '1.0';
export const MAX_LINKS = 20;
const RELATIONS = ['OWNER', 'FAMILY', 'TENANT', 'OTHER'] as const;
const PHONE_MAX_FAILS = 5; // ต่อบ้าน ต่อชั่วโมง
const TOKEN_MINUTES = 15;

const ADDR = `h.house_no AS "houseNo", h.moo, h.soi, h.road, h.community, h.subdistrict`;
const cleanLabel = (label: unknown, code: string) => String(label ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30) || `บ้าน ${code}`;

async function audit(q: Q, actor: string, action: string, target: string, meta?: unknown) {
  await q.query('INSERT INTO audit_logs(actor, action, target, meta) VALUES ($1,$2,$3,$4::jsonb)', [actor, action, target, meta === undefined ? null : JSON.stringify(meta)]);
}

/** บันทึกการผูก (ใช้ร่วมทุกวิธี) — จำกัดจำนวนบ้านต่อ LINE */
export async function linkHouse(q: Q, lineUserId: string, houseId: string, label: string, method: string) {
  const r = await q.query(`SELECT house_id FROM line_links WHERE line_user_id=$1`, [lineUserId]);
  if (!r.rows.some((x) => x.house_id === houseId) && r.rows.length >= MAX_LINKS) throw new HttpError(409, `ผูกได้สูงสุด ${MAX_LINKS} บ้าน`);
  await q.query(
    `INSERT INTO line_links(line_user_id, house_id, label, consent_version) VALUES ($1,$2,$3,$4)
     ON CONFLICT (line_user_id, house_id) DO UPDATE SET label=$3, consent_version=$4`,
    [lineUserId, houseId, label, CONSENT_VERSION],
  );
  const code = (await q.query('SELECT code FROM houses WHERE id=$1', [houseId])).rows[0]?.code ?? houseId;
  await audit(q, `line:${lineUserId}`, 'LINK', code, { method, consent: CONSENT_VERSION });
}

export class LinkService {
  private db: Db;
  private cfg: Config;
  private line: LineClient;
  constructor(db: Db, cfg: Config, line: LineClient) {
    this.db = db;
    this.cfg = cfg;
    this.line = line;
  }

  private async house(code: string) {
    const r = await this.db.query(`SELECT h.id, h.code, h.phone_enc, ${ADDR} FROM houses h WHERE h.code=$1 AND h.active`, [String(code ?? '').trim().toUpperCase()]);
    if (!r.rows[0]) throw new HttpError(404, 'ไม่พบบ้านนี้');
    return r.rows[0];
  }

  // ---------- 1. เบอร์โทร 4 ตัวท้าย ----------
  async verifyPhone(lineUserId: string, b: Record<string, unknown>) {
    if (b.consent !== true) throw new HttpError(400, 'ต้องยินยอมนโยบายความเป็นส่วนตัว');
    const h = await this.house(String(b.payerCode));
    const fails = (await this.db.query(`SELECT count(*)::int AS n FROM audit_logs WHERE action='LINK_PHONE_FAILED' AND target=$1 AND at > now() - interval '1 hour'`, [h.code])).rows[0].n;
    if (fails >= PHONE_MAX_FAILS) throw new HttpError(429, 'ยืนยันผิดหลายครั้ง กรุณาลองใหม่ใน 1 ชั่วโมง หรือส่งคำขอให้เจ้าหน้าที่');
    if (!h.phone_enc) throw new HttpError(400, 'บ้านนี้ยังไม่มีเบอร์โทรในระบบ กรุณาส่งคำขอให้เจ้าหน้าที่ตรวจสอบ');
    const last4 = String(b.phoneLast4 ?? '').replace(/\D/g, '');
    const phone = decrypt(h.phone_enc, this.cfg.dataKey).replace(/\D/g, '');
    if (last4.length !== 4 || !phone.endsWith(last4)) {
      await audit(this.db, `line:${lineUserId}`, 'LINK_PHONE_FAILED', h.code);
      throw new HttpError(400, 'เบอร์โทรไม่ตรงกับที่ลงทะเบียนไว้');
    }
    await linkHouse(this.db, lineUserId, h.id, cleanLabel(b.label, h.code), 'PHONE');
  }

  // ---------- 2. คำขอให้เจ้าหน้าที่อนุมัติ ----------
  async createRequest(lineUserId: string, b: Record<string, unknown>) {
    if (b.consent !== true) throw new HttpError(400, 'ต้องยินยอมนโยบายความเป็นส่วนตัว');
    const h = await this.house(String(b.payerCode));
    const relation = RELATIONS.includes(b.relation as any) ? (b.relation as string) : 'OTHER';
    const pending = (await this.db.query(`SELECT count(*)::int AS n FROM link_requests WHERE line_user_id=$1 AND status='PENDING'`, [lineUserId])).rows[0].n;
    if (pending >= 5) throw new HttpError(429, 'มีคำขอรอตรวจสอบหลายรายการแล้ว');
    const dup = await this.db.query(`SELECT 1 FROM link_requests WHERE line_user_id=$1 AND house_id=$2 AND status='PENDING'`, [lineUserId, h.id]);
    if (dup.rowCount) throw new HttpError(409, 'ส่งคำขอสำหรับบ้านนี้แล้ว กำลังรอเจ้าหน้าที่ตรวจสอบ');
    const phone = cleanText(b.contactPhone, 20);
    const r = await this.db.query(
      `INSERT INTO link_requests(line_user_id, house_id, label, relation, note, contact_phone_enc) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, created_at`,
      [lineUserId, h.id, cleanLabel(b.label, h.code), relation, cleanText(b.note, 300), phone ? encrypt(phone, this.cfg.dataKey) : null]);
    await audit(this.db, `line:${lineUserId}`, 'LINK_REQUEST', h.code);
    return { request: { id: Number(r.rows[0].id), payerCode: h.code, address: formatAddress(h), status: 'PENDING', createdAt: new Date(r.rows[0].created_at).toISOString() } };
  }

  async myRequests(lineUserId: string) {
    const r = await this.db.query(
      `SELECT l.id, h.code, ${ADDR}, l.label, l.relation, l.status, l.created_at, l.review_note
       FROM link_requests l JOIN houses h ON h.id=l.house_id WHERE l.line_user_id=$1 ORDER BY l.created_at DESC LIMIT 20`, [lineUserId]);
    return { items: r.rows.map((x) => ({ id: Number(x.id), payerCode: x.code, address: formatAddress(x), label: x.label, relation: x.relation, status: x.status, createdAt: new Date(x.created_at).toISOString(), reviewNote: x.review_note })) };
  }

  async staffRequests(status: unknown) {
    const s = ['PENDING', 'APPROVED', 'REJECTED'].includes(String(status)) ? String(status) : 'PENDING';
    const r = await this.db.query(
      `SELECT l.id, h.id AS house_id, h.code, ${ADDR}, h.owner_name_enc, l.label, l.relation, l.note, l.contact_phone_enc, l.status, l.created_at
       FROM link_requests l JOIN houses h ON h.id=l.house_id WHERE l.status=$1 ORDER BY l.created_at ${s === 'PENDING' ? 'ASC' : 'DESC'} LIMIT 200`, [s]);
    const dec = (v: string | null) => (v ? decrypt(v, this.cfg.dataKey) : '');
    return {
      items: r.rows.map((x) => ({
        id: Number(x.id), payerCode: x.code, houseId: x.house_id, address: formatAddress(x), ownerName: dec(x.owner_name_enc), label: x.label,
        relation: x.relation, note: x.note, contactPhone: dec(x.contact_phone_enc), status: x.status, createdAt: new Date(x.created_at).toISOString(),
      })),
    };
  }

  async review(id: number, decision: unknown, note: unknown, staff: StaffUser) {
    if (decision !== 'APPROVE' && decision !== 'REJECT') throw new HttpError(400, 'decision ต้องเป็น APPROVE หรือ REJECT');
    const req = await this.db.tx(async (q) => {
      const r = (await q.query(`SELECT l.*, ${ADDR} FROM link_requests l JOIN houses h ON h.id=l.house_id WHERE l.id=$1 AND l.status='PENDING' FOR UPDATE OF l`, [id])).rows[0];
      if (!r) throw new HttpError(404, 'ไม่พบคำขอที่รอตรวจสอบ');
      await q.query(`UPDATE link_requests SET status=$2, reviewed_by=$3, reviewed_at=now(), review_note=$4 WHERE id=$1`, [id, decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', staff.id, cleanText(note, 300)]);
      if (decision === 'APPROVE') await linkHouse(q, r.line_user_id, r.house_id, r.label, 'STAFF_APPROVED');
      await audit(q, `staff:${staff.id}`, `LINK_REQUEST_${decision}`, String(id));
      return r;
    });
    const address = formatAddress(req);
    const text = decision === 'APPROVE'
      ? `เชื่อมบ้าน ${address} กับ LINE ของคุณเรียบร้อยแล้ว ตรวจสอบยอดและชำระได้ที่เมนูชำระค่าขยะ`
      : `คำขอเชื่อมบ้าน ${address} ไม่ได้รับการอนุมัติ${cleanText(note, 300) ? `: ${cleanText(note, 300)}` : ''} ติดต่อเคาน์เตอร์เทศบาลเพื่อสอบถาม`;
    await this.line.push(req.line_user_id, [{ type: 'text', text }]).catch((e) => console.error('LINE push failed', e));
    return { ok: true };
  }

  // ---------- 3. QR ที่เคาน์เตอร์ ----------
  async createToken(houseId: string, staff: StaffUser) {
    if (!/^[0-9a-f-]{36}$/i.test(houseId)) throw new HttpError(404, 'ไม่พบบ้าน');
    const h = (await this.db.query('SELECT code FROM houses WHERE id=$1 AND active', [houseId])).rows[0];
    if (!h) throw new HttpError(404, 'ไม่พบบ้าน');
    const token = randomBytes(18).toString('base64url');
    const expiresAt = new Date(Date.now() + TOKEN_MINUTES * 60_000).toISOString();
    await this.db.query(`INSERT INTO link_tokens(token_hash, house_id, created_by, expires_at) VALUES ($1,$2,$3,$4)`, [sha256Hex(token), houseId, staff.id, expiresAt]);
    await this.db.query(`DELETE FROM link_tokens WHERE expires_at < now() - interval '1 day'`);
    await audit(this.db, `staff:${staff.id}`, 'CREATE_LINK_QR', h.code);
    const url = this.cfg.demo ? `${this.cfg.baseUrl}/liff/?link=${token}` : `https://liff.line.me/${this.cfg.line.liffId}?link=${token}`;
    return { token, url, expiresAt, qrDataUrl: await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 360 }) };
  }

  private async tokenRow(token: string, q: Q = this.db, lock = false) {
    const r = await q.query(
      `SELECT t.house_id, t.expires_at, t.used_at, h.code, ${ADDR} FROM link_tokens t JOIN houses h ON h.id=t.house_id
       WHERE t.token_hash=$1${lock ? ' FOR UPDATE OF t' : ''}`, [sha256Hex(String(token ?? ''))]);
    const t = r.rows[0];
    if (!t || t.used_at || new Date(t.expires_at) < new Date()) throw new HttpError(410, 'QR นี้หมดอายุหรือถูกใช้แล้ว กรุณาขอ QR ใหม่ที่เคาน์เตอร์');
    return t;
  }

  async previewToken(token: string) {
    const t = await this.tokenRow(token);
    return { payerCode: t.code, address: formatAddress(t), expiresAt: new Date(t.expires_at).toISOString() };
  }

  async linkByToken(lineUserId: string, b: Record<string, unknown>) {
    if (b.consent !== true) throw new HttpError(400, 'ต้องยินยอมนโยบายความเป็นส่วนตัว');
    await this.db.tx(async (q) => {
      const t = await this.tokenRow(String(b.token), q, true);
      await q.query(`UPDATE link_tokens SET used_at=now(), used_by=$2 WHERE token_hash=$1`, [sha256Hex(String(b.token)), lineUserId]);
      await linkHouse(q, lineUserId, t.house_id, cleanLabel(b.label, t.code), 'COUNTER_QR');
    });
  }

  // ---------- บัตรผู้ชำระ (ให้เจ้าหน้าที่สแกน) ----------
  async card(lineUserId: string, code: string) {
    const r = await this.db.query(`SELECT h.code FROM line_links l JOIN houses h ON h.id=l.house_id WHERE l.line_user_id=$1 AND h.code=$2`, [lineUserId, String(code).toUpperCase()]);
    if (!r.rows[0]) throw new HttpError(404, 'ไม่พบบ้าน');
    const text = `TRASHPAY:${r.rows[0].code}`;
    return { text, qrDataUrl: await QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 320 }) };
  }

  /** ข้อความจากเครื่องสแกน/กล้อง → รหัสผู้ชำระ */
  async resolve(text: unknown) {
    const s = String(text ?? '').trim().slice(0, 300);
    const m = /TRASHPAY:([A-Z0-9]{3,20})/i.exec(s) ?? /[?&]code=([A-Z0-9]{3,20})/i.exec(s);
    const cand = (m?.[1] ?? s).toUpperCase();
    if (!/^[A-Z0-9]{3,20}$/.test(cand)) throw new HttpError(404, 'ไม่พบข้อมูลจากรหัสนี้');
    const h = await this.db.query(`SELECT code FROM houses WHERE code=$1 AND active`, [cand]);
    if (h.rows[0]) return { payerCode: h.rows[0].code };
    const i = await this.db.query(`SELECT h.code FROM invoices i JOIN houses h ON h.id=i.house_id WHERE i.invoice_no=$1`, [cand]);
    if (i.rows[0]) return { payerCode: i.rows[0].code };
    throw new HttpError(404, 'ไม่พบข้อมูลจากรหัสนี้');
  }
}
