-- คำขอผูกบ้านกับ LINE (ประชาชนไม่มีเลขใบแจ้งหนี้ → เจ้าหน้าที่อนุมัติ)
CREATE TABLE link_requests (
  id            bigserial PRIMARY KEY,
  line_user_id  varchar(64) NOT NULL,
  house_id      uuid NOT NULL REFERENCES houses(id),
  label         varchar(30) NOT NULL,
  relation      varchar(10) NOT NULL CHECK (relation IN ('OWNER','FAMILY','TENANT','OTHER')),
  note          varchar(300),
  contact_phone_enc text,
  status        varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  reviewed_by   uuid,
  reviewed_at   timestamptz,
  review_note   varchar(300)
);
CREATE INDEX link_requests_pending ON link_requests(status) WHERE status = 'PENDING';
CREATE INDEX link_requests_user ON link_requests(line_user_id);

-- QR ผูกบ้านที่เคาน์เตอร์ (ใช้ครั้งเดียว อายุสั้น)
CREATE TABLE link_tokens (
  token_hash  char(64) PRIMARY KEY,
  house_id    uuid NOT NULL REFERENCES houses(id),
  created_by  uuid NOT NULL,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  used_by     varchar(64)
)
