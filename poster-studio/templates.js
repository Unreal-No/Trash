/* Poster Lab: the poster styles. Each draw() paints one poster and returns the main photo transform. */
"use strict";
const TEMPLATES = (() => {
  const { memo, place, shot, regions, rOf, crop, gray, duo, grade, blur, smear, halftone, tint,
    fit, text, vtext, sparkle, star, barcode, rect, clip, mix, setFont, track, width, cv, g, pt } = FX;

  const full = (W, H) => ({ x: 0, y: 0, w: W, h: H });
  const tf = (P, S, r, o) => place(P, r, { ...o, z: S.v.z, dx: S.v.dx, dy: S.v.dy });
  const lines = (s) => String(s).split("\n");
  // canvas-space centre of an image region
  const at = (t, q) => pt(t, q.cx, q.cy);

  /* ---------------- 1. Icon: halftone portrait + red reveal boxes ---------------- */
  const icon = {
    id: "icon", cat: "print", name: "Icon", th: "ฮาล์ฟโทนขาวดำ กรอบแดงเน้นตา-ปาก", a: "#d7262e",
    fields: [
      { k: "name", g: 1 },
      { k: "tag1", l: "ป้ายบรรทัด 1", d: "THE DENIM ISSUE" },
      { k: "tag2", l: "ป้ายบรรทัด 2", d: "HE OWNS THE FRAME" },
      { k: "foot", l: "ข้อความล่าง", d: "THE BLUE EFFECT" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      ctx.fillStyle = "#f2f0ec";
      ctx.fillRect(0, 0, W, H);
      const t = tf(P, S, full(W, H), { ty: 0.27, k: 1.06, face: 0.25 });
      const src = P.cut || P.img;
      ctx.drawImage(memo(K + "icon-ht", () =>
        halftone(gray(shot(src, t, W, H), 1.3, P.cut ? 18 : 40), { cell: 7.5 * u * S.dots, ink: "#141414", gamma: 0.95 })), 0, 0);
      const R = regions(P);
      const gl = memo(K + "icon-g", () => gray(shot(P.img, t, W, H), 1.1, 8));
      const pad = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });
      // reveal boxes on the right eye and the lips
      for (const q of [R.eyeR, R.lips]) {
        const r = pad(rOf(t, q), 6 * u);
        clip(ctx, r, () => ctx.drawImage(gl, 0, 0));
        rect(ctx, r, null, a, 3 * u);
        rect(ctx, { x: r.x + r.w - 9 * u, y: r.y - 9 * u, w: 18 * u, h: 18 * u }, a);
      }
      // red star over the other eye
      const [sx, sy] = at(t, R.eyeL);
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = a;
      ctx.globalAlpha = 0.88;
      star(ctx, sx, sy, R.fw * 0.36 * t.s, -0.15);
      ctx.fill();
      ctx.restore();
      // floating zoomed eyes, top left
      const fb = { x: 0.06 * W, y: 0.035 * H, w: 0.36 * W, h: 0.11 * W };
      rect(ctx, { x: fb.x + 10 * u, y: fb.y + 10 * u, w: fb.w, h: fb.h }, null, a, 3 * u);
      ctx.save();
      ctx.beginPath();
      ctx.rect(fb.x, fb.y, fb.w, fb.h);
      ctx.clip();
      crop(ctx, memo(K + "icon-gi", () => gray(P.img, 1.1, 8)), R.eyes, fb, 1.05);
      ctx.restore();
      rect(ctx, fb, null, "#141414", 2 * u);
      star(ctx, fb.x + fb.w + 4 * u, fb.y + 4 * u, 22 * u);
      ctx.fillStyle = a;
      ctx.fill();
      // name block, anchored above the barcode
      const X = W * 0.94;
      const ns = fit(ctx, T.name, "bodoni", 500, W * 0.4, 92 * u, true);
      const tags = [[T.tag1, 0], [T.tag2, 30 * u]].filter(([s]) => s).map(([s, off]) => [s, off, fit(ctx, s, "bodoni", 600, W * 0.45, 30 * u)]);
      const y0 = H * 0.885 - (ns * 1.25 + 14 * u + tags.reduce((n, [, , ts]) => n + ts * 1.45 + 10 * u, 0));
      let y = y0;
      setFont(ctx, "bodoni", ns, 500, true);
      const nw = width(ctx, T.name);
      rect(ctx, { x: X - nw - 36 * u, y, w: nw + 36 * u, h: ns * 1.25 }, a);
      text(ctx, T.name, X - 18 * u, y + ns * 1.0, { fam: "bodoni", size: ns, w: 500, it: true, color: "#fff", align: "right" });
      y += ns * 1.25 + 14 * u;
      tags.forEach(([s, off, ts]) => {
        setFont(ctx, "bodoni", ts, 600);
        const tw = width(ctx, s);
        rect(ctx, { x: X - off - tw - 22 * u, y, w: tw + 22 * u, h: ts * 1.45 }, "#fff", "#141414", 1.5 * u);
        text(ctx, s, X - off - 11 * u, y + ts * 1.08, { fam: "bodoni", size: ts, w: 600, color: a, align: "right" });
        y += ts * 1.45 + 10 * u;
      });
      star(ctx, X - nw - 50 * u, y0 + ns * 1.3, 14 * u);
      ctx.fillStyle = a;
      ctx.fill();
      // footer
      const fs = fit(ctx, T.foot, "anton", 400, W * 0.55, 60 * u);
      text(ctx, T.foot, W * 0.05, H * 0.965, { fam: "anton", size: fs, color: "#fff", stroke: "#141414", lw: 7 * u });
      rect(ctx, { x: W * 0.7, y: H * 0.905, w: W * 0.25, h: H * 0.065 }, "#fff");
      barcode(ctx, W * 0.715, H * 0.912, W * 0.22, H * 0.05, "#141414", 11);
      return t;
    },
  };

  /* ---------------- 2. Motion: giant word behind, motion smear ---------------- */
  const motion = {
    id: "motion", cat: "mag", name: "Motion", th: "คำยักษ์หลังตัว + เอฟเฟกต์ภาพไหว", a: "#4338ff",
    fields: [
      { k: "title", l: "คำใหญ่", d: "MOTION" },
      { k: "kick", l: "หัวเรื่องเล็ก", d: "SUBCULTURE / FASHION / CULTURE" },
      { k: "issue", l: "ฉบับ", d: "VOL. 04\nMMXXVI", m: 1 },
      { k: "body", l: "ข้อความแนวตั้ง", d: "NOTHING\nSTAYS\nSTILL.\nEVERYTHING\nCHANGES.", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const L = cv(W, H), x = g(L);
      x.fillStyle = "#f4f4f1";
      x.fillRect(0, 0, W, H);
      const ts = fit(x, T.title, "anton", 400, W * 1.12, H * 0.2);
      let t;
      if (P.cut) {
        t = tf(P, S, full(W, H), { tx: 0.64, ty: 0.42, k: 0.92, clamp: "bottom" });
        text(x, T.title, W * 0.055, H * 0.045 + ts * 0.9, { fam: "anton", size: ts, color: a });
        x.drawImage(memo(K + "mo-c", () => grade(shot(P.cut, t, W, H), 1.05, 1.08)), 0, 0);
      } else {
        const r = { x: W * 0.32, y: H * 0.17, w: W * 0.68, h: H * 0.83 };
        t = tf(P, S, r, { ty: 0.3 });
        clip(x, r, () => x.drawImage(memo(K + "mo-p", () => grade(shot(P.img, t, W, H), 1.05, 1.08)), 0, 0));
        text(x, T.title, W * 0.055, H * 0.045 + ts * 0.9, { fam: "anton", size: ts, color: a });
      }
      ctx.drawImage(L, 0, 0);
      // motion streak down the right side, with the head kept sharp
      const band = { x: W * 0.6, y: H * 0.03, w: W * 0.4, h: H * 0.7 };
      const hd = rOf(t, regions(P).head);
      const hx = Math.max(band.x, hd.x), hy = Math.max(band.y, hd.y);
      const hw = Math.min(band.x + band.w, hd.x + hd.w) - hx, hh = Math.min(band.y + band.h, hd.y + hd.h) - hy;
      const sm = smear(L, 26 * u);
      ctx.save();
      ctx.beginPath();
      ctx.rect(band.x, band.y, band.w, band.h);
      if (hw > 0 && hh > 0) ctx.rect(hx, hy, hw, hh);
      ctx.clip("evenodd");
      ctx.globalAlpha = 0.93;
      ctx.drawImage(sm, 0, 0);
      ctx.globalAlpha = 0.35;
      ctx.drawImage(sm, 18 * u, 0);
      ctx.restore();
      // left column
      let y = H * 0.3;
      const c = "#1b1b1b";
      y += text(ctx, T.kick, W * 0.055, y, { fam: "narrow", size: 21 * u, w: 700, color: c, maxW: W * 0.25, lh: 1.25 });
      y += text(ctx, T.issue, W * 0.055, y + 6 * u, { fam: "narrow", size: 21 * u, w: 700, color: c, lh: 1.25 }) + 46 * u;
      y += text(ctx, T.body, W * 0.055, y, { fam: "narrow", size: 22 * u, w: 700, color: a, lh: 1.35 });
      sparkle(ctx, W * 0.075, y + 40 * u, 24 * u, a);
      ctx.save();
      ctx.translate(W * 0.055, H * 0.95);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#fff";
      ctx.fillRect(-4 * u, -4 * u, H * 0.14, 70 * u);
      barcode(ctx, 0, 0, H * 0.13, 62 * u, "#111", 4);
      ctx.restore();
      return t;
    },
  };

  /* ---------------- 3. Repeat: repeated word + duotone halftone + eye strips ---------------- */
  const repeat = {
    id: "repeat", cat: "color", name: "Repeat", th: "คำซ้ำเต็มพื้น ตัวคนดูโอโทน แถบตา", a: "#f0213f",
    fields: [{ k: "title", l: "คำที่ซ้ำ", d: "DENIM" }],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      ctx.fillStyle = "#fbf8f4";
      ctx.fillRect(0, 0, W, H);
      const rows = Math.max(4, Math.round(H / (W * 0.21)));
      const rh = H / rows;
      const ts = Math.min(fit(ctx, T.title, "archivo", 400, W * 1.0, rh * 1.05), rh * 1.05);
      const words = (alphaMode) => {
        for (let i = 0; i < rows; i++) {
          const y = rh * (i + 0.5) + ts * 0.36;
          const xo = i % 2 ? -W * 0.06 : W * 0.0;
          const o = { fam: "archivo", size: ts, color: i % 2 ? "none" : a, stroke: i % 2 ? a : null, lw: 4 * u, tr: -ts * 0.02 };
          if (alphaMode) o.alpha = i % 2 ? 0.95 : 0.85;
          text(ctx, T.title, xo, y, o);
        }
      };
      const dark = "#2a0d8a", light = "#f7f0e6";
      const t = tf(P, S, full(W, H), { ty: 0.3, k: 1.05, clamp: P.cut ? "y" : true });
      if (P.cut) {
        words(false);
        const d = memo(K + "rp-d", () => {
          const s = shot(P.cut, t, W, H);
          const o = duo(s, dark, light, 1.3, -6);
          const h = halftone(gray(s, 1.2), { cell: 6 * u * S.dots, ink: dark, gamma: 1.4, min: 0.25 });
          const x = g(o);
          x.globalAlpha = 0.55;
          x.drawImage(h, 0, 0);
          x.globalAlpha = 1;
          x.globalCompositeOperation = "destination-in";
          x.drawImage(s, 0, 0);
          return o;
        });
        ctx.drawImage(d, 0, 0);
      } else {
        ctx.drawImage(memo(K + "rp-p", () => duo(shot(P.img, t, W, H), dark, light, 1.25, 10)), 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        words(true);
        ctx.restore();
      }
      // eye strips
      const R = regions(P);
      const gi = memo(K + "rp-g", () => gray(P.img, 1.2, 0));
      const strip = (r, q, z) => {
        rect(ctx, r, "#0c0c0c");
        const ir = { x: r.x + 4 * u, y: r.y + 4 * u, w: r.w - 8 * u, h: r.h - 8 * u };
        ctx.save();
        ctx.beginPath();
        ctx.rect(ir.x, ir.y, ir.w, ir.h);
        ctx.clip();
        crop(ctx, gi, q, ir, z);
        ctx.restore();
      };
      const on = rOf(t, R.eyes);
      strip({ x: on.x - 10 * u, y: on.y, w: on.w + 20 * u, h: on.h }, R.eyes, 1);
      const sw = W * 0.27, sh = W * 0.072;
      strip({ x: W * 0.06, y: H * 0.12, w: sw, h: sh }, R.eyeL, 1.1);
      strip({ x: W * 0.69, y: H * 0.08, w: sw, h: sh }, R.eyeR, 1.1);
      strip({ x: W * 0.07, y: H * 0.6, w: sw * 1.05, h: sh }, R.eyes, 1.3);
      strip({ x: W * 0.66, y: H * 0.7, w: sw, h: sh }, R.eyes, 1.6);
      sparkle(ctx, W * 0.16, H * 0.1, 30 * u, "#0c0c0c");
      sparkle(ctx, W * 0.93, H * 0.46, 26 * u, "#0c0c0c");
      sparkle(ctx, W * 0.3, H * 0.76, 22 * u, "#0c0c0c");
      return t;
    },
  };

  /* ---------------- 4. Frame: grey photo, tinted framed panel, vertical name ---------------- */
  const panel = {
    id: "panel", cat: "mag", name: "Frame", th: "พื้นเทา กรอบภาพโทนสี ชื่อแนวตั้ง", a: "#e2434f",
    fields: [
      { k: "name", g: 1 },
      { k: "title", l: "หัวเรื่อง", d: "NIGHT\nSHIFT", m: 1 },
      { k: "body", l: "คำบรรยาย", d: "Calm on the surface, loud in indigo. He never has to raise his voice to own the room.", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const F = { x: W * 0.12, y: H * 0.055, w: W * 0.42, h: H * 0.76 };
      const t = tf(P, S, full(W, H), { tx: (F.x + F.w / 2) / W, ty: 0.27, k: 1.18 });
      const sh = memo(K + "pa-s", () => shot(P.img, t, W, H));
      ctx.drawImage(memo(K + "pa-g", () => grade(sh, 0.12, 1.05, -26)), 0, 0);
      const hot = memo(K + "pa-h" + a, () => duo(sh, "#170f14", mix(a, "#ffffff", 0.42), 1.28, 4));
      clip(ctx, F, () => ctx.drawImage(hot, 0, 0));
      rect(ctx, F, null, "#fff", 3 * u);
      // vertical name
      const tw = W * 0.17, th = H * 0.15, ty = H * 0.6;
      const nl = ty - F.y - 30 * u;
      const ns = Math.min(fit(ctx, T.name, "bodoni", 700, nl, W * 0.15), W * 0.15);
      vtext(ctx, T.name, F.x + F.w + 30 * u, F.y, 1, { fam: "bodoni", size: ns, w: 700, color: "#fff", base: "alphabetic" });
      // thumbnails
      const R = regions(P);
      const hi = memo(K + "pa-hi" + a, () => duo(P.img, "#170f14", mix(a, "#ffffff", 0.42), 1.28, 4));
      [[R.face, W * 0.6], [R.body, W * 0.6 + tw + 16 * u]].forEach(([q, xx]) => {
        const r = { x: xx, y: ty, w: tw, h: th };
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();
        crop(ctx, hi, q, r, 1);
        ctx.restore();
        rect(ctx, r, null, "#fff", 2 * u);
      });
      // title + body
      const tl = lines(T.title);
      const ts = fit(ctx, tl, "archivo", 400, W * 0.5, 96 * u);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,.55)";
      ctx.shadowBlur = 18 * u;
      text(ctx, T.title, W * 0.06, H * 0.955 - ts * 0.95 * (tl.length - 1), { fam: "archivo", size: ts, color: "#fff", lh: 0.95 });
      ctx.restore();
      text(ctx, T.body, W * 0.6 + tw + 8 * u, ty + th + 44 * u, {
        fam: "bodoni", size: 23 * u, color: "#fff", align: "center", maxW: tw * 2 + 10 * u, lh: 1.3,
      });
      return t;
    },
  };

  /* ---------------- 5. Zine: side column, vertical name, halftone portrait ---------------- */
  const zine = {
    id: "zine", cat: "print", name: "Zine", th: "คอลัมน์ซ้าย ชื่อแนวตั้ง ภาพฮาล์ฟโทน", a: "#111111",
    fields: [
      { k: "title", l: "หัวคอลัมน์", d: "INDIGO" },
      { k: "name", g: 1 },
      { k: "body", l: "ข้อความเล็ก", d: "Model, stylist and night walker. Denim head to toe, silver on every finger, and a look that stays with you.", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const C = W * 0.27;
      ctx.fillStyle = "#f5f4f0";
      ctx.fillRect(0, 0, W, H);
      const M = { x: C, y: 0, w: W - C, h: H };
      const t = tf(P, S, M, { ty: 0.3, k: 1.04 });
      ctx.drawImage(memo(K + "zi-h", () => {
        const o = cv(W, H), x = g(o);
        x.fillStyle = "#e4e3df";
        x.fillRect(M.x, M.y, M.w, M.h);
        x.drawImage(halftone(gray(shot(P.cut || P.img, t, W, H), 1.25, P.cut ? 22 : 30), { cell: 6.5 * u * S.dots, ink: "#101010", gamma: 1 }), 0, 0);
        x.globalCompositeOperation = "destination-in";
        x.fillRect(M.x, M.y, M.w, M.h);
        return o;
      }), 0, 0);
      ctx.fillStyle = "#101010";
      ctx.fillRect(C - 2 * u, 0, 3 * u, H);
      // column
      const pad = W * 0.03, cw = C - pad * 2;
      const ts = fit(ctx, T.title, "anton", 400, cw, 110 * u);
      text(ctx, T.title, pad, pad + ts * 0.88, { fam: "anton", size: ts, color: a });
      const R = regions(P);
      const gi = memo(K + "zi-g", () => gray(P.img, 1.15, 6));
      let y = pad + ts * 1.02;
      for (const q of [R.face, R.body]) {
        const r = { x: pad, y, w: cw, h: H * 0.19 };
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();
        crop(ctx, gi, q, r, 1);
        ctx.restore();
        rect(ctx, r, null, "#101010", 2 * u);
        y += r.h + 12 * u;
      }
      const len = H - y - pad;
      const ns = Math.min(fit(ctx, T.name, "anton", 400, len, cw * 0.62), cw * 0.62);
      vtext(ctx, T.name, pad + ns * 0.8, H - pad, -1, { fam: "anton", size: ns, color: a });
      vtext(ctx, T.body, pad + ns * 0.8 + 18 * u, H - pad, -1, {
        fam: "narrow", size: 15 * u, w: 600, color: "#101010", maxW: len, base: "top", lh: 1.25,
      });
      return t;
    },
  };

  /* ---------------- 6. Street: colour block behind, serif masthead ---------------- */
  const street = {
    id: "street", cat: "mag", name: "Street", th: "บล็อกสีหลังตัว หัวนิตยสารเซอริฟ", a: "#3a2cff",
    fields: [
      { k: "title", l: "หัวนิตยสาร", d: "FASHION" },
      { k: "kick", l: "ใต้หัว", d: "Denim Edition" },
      { k: "t1", l: "ขวากลาง (ตัวหนา)", d: "GOT THE\nVIBE", m: 1 },
      { k: "t2", l: "ขวากลาง (เล็ก)", d: "NOW OWN\nTHE MOMENT", m: 1 },
      { k: "t3", l: "ซ้ายล่าง", d: "YOUR STYLE\nYOUR", m: 1 },
      { k: "t4", l: "ซ้ายล่าง (ตัวหนา)", d: "RULES" },
      { k: "t5", l: "ขวาล่าง", d: "BORN TO\nSTAND OUT", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const t = tf(P, S, full(W, H), { tx: 0.52, ty: 0.3, k: 1.1 });
      const sh = memo(K + "st-s", () => grade(shot(P.img, t, W, H), 0.85, 1.12, -14));
      ctx.drawImage(sh, 0, 0);
      const R = regions(P);
      const [fx, fy] = at(t, R.face);
      const B = { x: fx - W * 0.2, y: fy - H * 0.17, w: W * 0.36, h: H * 0.44 };
      if (P.cut) {
        rect(ctx, B, a);
        ctx.drawImage(memo(K + "st-c", () => grade(shot(P.cut, t, W, H), 0.85, 1.12, -14)), 0, 0);
      } else {
        ctx.save();
        ctx.globalCompositeOperation = "color";
        rect(ctx, B, a);
        ctx.globalCompositeOperation = "soft-light";
        rect(ctx, B, a);
        ctx.restore();
      }
      // halftone patch
      const hp = { x: 0, y: H * 0.36, w: W * 0.3, h: H * 0.2 };
      clip(ctx, hp, () => {
        ctx.fillStyle = "rgba(10,10,20,.55)";
        ctx.fillRect(hp.x, hp.y, hp.w, hp.h);
        ctx.drawImage(memo(K + "st-h", () => halftone(gray(sh, 1.2), { cell: 7 * u * S.dots, ink: "#fff", invert: true, gamma: 1.2 })), 0, 0);
      });
      const shade = (fn) => {
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.45)";
        ctx.shadowBlur = 16 * u;
        fn();
        ctx.restore();
      };
      // masthead
      const ms = fit(ctx, T.title, "bodoni", 400, W * 0.7, H * 0.13, false, -0.02);
      shade(() => text(ctx, T.title, W * 0.6, H * 0.03 + ms * 0.8, { fam: "bodoni", size: ms, color: "#fff", align: "center", tr: -ms * 0.02 }));
      setFont(ctx, "bodoni", ms, 400);
      track(ctx, -ms * 0.02);
      const mw = width(ctx, T.title);
      track(ctx, 0);
      text(ctx, T.kick, W * 0.6 + mw / 2, H * 0.03 + ms * 0.8 + 34 * u, { fam: "bodoni", size: 26 * u, it: true, color: "#fff", align: "right" });
      // right middle
      shade(() => {
        const s1 = fit(ctx, lines(T.t1), "archivo", 400, W * 0.34, 50 * u);
        let y = H * 0.6;
        y += text(ctx, T.t1, W * 0.95, y, { fam: "archivo", size: s1, color: "#fff", align: "right", lh: 1.0 });
        text(ctx, T.t2, W * 0.95, y + 4 * u, { fam: "bodoni", size: 25 * u, w: 600, color: "#fff", align: "right", lh: 1.05 });
        // bottom left
        const l3 = lines(T.t3).length;
        const s4 = fit(ctx, T.t4, "archivo", 400, W * 0.42, 70 * u);
        const by = H * 0.955 - s4;
        text(ctx, T.t3, W * 0.05, by - (l3 - 1) * 30 * u * 1.02, { fam: "bodoni", size: 30 * u, w: 500, color: "#fff", lh: 1.02 });
        text(ctx, T.t4, W * 0.05, by + s4 * 0.96, { fam: "archivo", size: s4, color: "#fff" });
        // bottom right
        const l5 = lines(T.t5);
        l5.forEach((s, i) => {
          const last = i === l5.length - 1;
          text(ctx, s, W * 0.95, H * 0.955 - (l5.length - 1 - i) * 31 * u, { fam: "bodoni", size: last ? 30 * u : 25 * u, w: last ? 800 : 500, color: "#fff", align: "right" });
        });
      });
      return t;
    },
  };

  /* ---------------- 7. Profile: character sheet with detail crops ---------------- */
  const sheet = {
    id: "sheet", cat: "mag", name: "Profile", th: "การ์ดโปรไฟล์ มีรูปขยายรายละเอียด", a: "#1f3cff",
    fields: [
      { k: "l1", l: "ชื่อบรรทัด 1", d: "MIDNIGHT" },
      { k: "l2", l: "ชื่อบรรทัด 2", d: "DENIM" },
      { k: "c1", l: "ป้ายรูปเล็ก 1", d: "EYES" },
      { k: "c2", l: "ป้ายรูปเล็ก 2", d: "LIPS" },
      { k: "c3", l: "ป้ายรูปเล็ก 3", d: "FIT" },
      { k: "title", l: "หัวข้อ", d: "THE COOLEST" },
      { k: "body", l: "รายละเอียด", d: "ONE LOOK.\nNO FILTER.\nALL BLUE.", m: 1 },
      { k: "foot", l: "ชื่อซีรีส์", d: "THE DENIM FILES" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      ctx.fillStyle = "#fbfbfa";
      ctx.fillRect(0, 0, W, H);
      const m = W * 0.028;
      rect(ctx, { x: m, y: m, w: W - 2 * m, h: H - 2 * m }, null, "#111", 2 * u);
      const IB = { x: W * 0.065, y: H * 0.17, w: W * 0.63, h: H * 0.66 };
      const t = tf(P, S, IB, { ty: 0.3, k: 1.05 });
      clip(ctx, IB, () => ctx.drawImage(memo(K + "sh-p", () => grade(shot(P.img, t, W, H), 1.15, 1.12, 0)), 0, 0));
      // titles
      const s1 = fit(ctx, T.l1, "anton", 400, W * 0.6, H * 0.09);
      text(ctx, T.l1, IB.x, H * 0.045 + s1 * 0.9, { fam: "anton", size: s1, color: a });
      const s2 = fit(ctx, T.l2, "anton", 400, W * 0.55, H * 0.1);
      text(ctx, T.l2, IB.x, H * 0.045 + s1 * 0.95 + s2 * 0.9, { fam: "anton", size: s2, color: a, stroke: "#fff", lw: 10 * u });
      // orb
      const ox = IB.x + IB.w - 30 * u, oy = IB.y + 20 * u, orr = W * 0.07;
      const gr = ctx.createRadialGradient(ox - orr * 0.35, oy - orr * 0.35, orr * 0.1, ox, oy, orr);
      gr.addColorStop(0, mix(a, "#ffffff", 0.7));
      gr.addColorStop(0.5, a);
      gr.addColorStop(1, mix(a, "#000000", 0.75));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(ox, oy, orr, 0, 7);
      ctx.fill();
      sparkle(ctx, ox + orr * 0.3, oy - orr * 0.25, orr * 0.32, "#fff");
      // detail crops
      const R = regions(P);
      const gi = memo(K + "sh-i", () => grade(P.img, 1.15, 1.12, 0));
      const cx0 = W * 0.73, cw = W * 0.2, ch = H * 0.11;
      let y = IB.y;
      [[T.c1, R.eyes], [T.c2, R.lips], [T.c3, R.body]].forEach(([lab, q]) => {
        text(ctx, lab, cx0, y + 20 * u, { fam: "bodoni", size: 19 * u, w: 600, color: "#111" });
        const r = { x: cx0, y: y + 28 * u, w: cw, h: ch };
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();
        crop(ctx, gi, q, r, 1);
        ctx.restore();
        rect(ctx, r, null, "#111", 2 * u);
        y += ch + 52 * u;
      });
      // lemniscate mark
      const lx = cx0 + cw * 0.5, ly = y + 30 * u, lw = cw * 0.36;
      ctx.save();
      ctx.strokeStyle = a;
      ctx.lineWidth = 7 * u;
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const th = (i / 64) * Math.PI * 2, d = 1 + Math.sin(th) ** 2;
        const px = lx + (lw * Math.cos(th)) / d, py = ly + (lw * Math.sin(th) * Math.cos(th)) / d;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      y += 90 * u;
      const tts = fit(ctx, T.title, "bodoni", 800, cw, 26 * u);
      text(ctx, T.title, cx0, y, { fam: "bodoni", size: tts, w: 800, color: "#111" });
      text(ctx, T.body, cx0, y + 30 * u, { fam: "bodoni", size: 19 * u, color: "#111", lh: 1.25, maxW: cw });
      const fs = fit(ctx, T.foot, "bodoni", 500, W * 0.6, 40 * u);
      text(ctx, T.foot, W - m - 26 * u, H - m - 30 * u, { fam: "bodoni", size: fs, w: 500, color: a, align: "right" });
      return t;
    },
  };

  /* ---------------- 8. Grid: sliced photo, tinted cells ---------------- */
  const grid = {
    id: "grid", cat: "color", name: "Grid", th: "ตาราง 3×3 สลับช่องสี คำบน-ล่าง", a: "#ff3d8b",
    fields: [
      { k: "t1", l: "คำบน", d: "COOL" },
      { k: "t2", l: "คำล่าง", d: "SAVAGE" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const t = tf(P, S, full(W, H), { ty: 0.34, k: 1.08 });
      const gl = memo(K + "gr-g", () => gray(shot(P.img, t, W, H), 1.18, 12));
      ctx.drawImage(gl, 0, 0);
      const pink = memo(K + "gr-p" + a, () => duo(gl, mix(a, "#000000", 0.62), mix(a, "#ffffff", 0.5), 1.15, 6));
      const on = [[1, 0, 0], [0, 0, 1], [0, 1, 1]];
      const cw = W / 3, ch = H / 3;
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++)
          if (on[r][c]) clip(ctx, { x: c * cw, y: r * ch, w: cw, h: ch }, () => ctx.drawImage(pink, 0, 0));
      ctx.strokeStyle = mix(a, "#ffffff", 0.3);
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      for (let i = 1; i < 3; i++) {
        ctx.moveTo(i * cw, 0);
        ctx.lineTo(i * cw, H);
        ctx.moveTo(0, i * ch);
        ctx.lineTo(W, i * ch);
      }
      ctx.stroke();
      const s1 = fit(ctx, T.t1, "bodoni", 400, W * 0.56, H * 0.15, false, -0.02);
      text(ctx, T.t1, W * 0.06, H * 0.035 + s1 * 0.8, { fam: "bodoni", size: s1, color: "#fff", tr: -s1 * 0.02 });
      const s2 = fit(ctx, T.t2, "bodoni", 400, W * 0.82, H * 0.14, false, -0.02);
      text(ctx, T.t2, W * 0.5, H * 0.965, { fam: "bodoni", size: s2, color: mix(a, "#000000", 0.08), stroke: "#fff", lw: 2.5 * u, align: "center", tr: -s2 * 0.02 });
      return t;
    },
  };

  /* ---------------- 9. Focus: blurred grey, sharp diamond window ---------------- */
  const focus = {
    id: "focus", cat: "film", name: "Focus", th: "พื้นเบลอขาวดำ หน้าชัดในกรอบเพชร", a: "#111111",
    fields: [
      { k: "title", l: "คำแนวตั้ง", d: "FOCUS" },
      { k: "kick", l: "มุมขวาบน", d: "MAKE ART OUT OF THE ORDINARY\nYOUR IMAGINATION HAS NO LIMITS", m: 1 },
      { k: "foot", l: "ใต้บาร์โค้ด", d: "CREATE  EXPLORE  REPEAT" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const t = tf(P, S, full(W, H), { tx: 0.56, ty: 0.36, k: 1.12 });
      const sh = memo(K + "fo-s", () => shot(P.img, t, W, H));
      ctx.drawImage(memo(K + "fo-b", () => blur(gray(sh, 1.05, 30), 14 * u)), 0, 0);
      ctx.fillStyle = "rgba(245,245,245,.42)";
      ctx.fillRect(0, 0, W, H);
      const R = regions(P);
      const [cx, cy] = at(t, R.face);
      const d = W * 0.24;
      const pts = [[cx, cy - d], [cx + d, cy], [cx, cy + d], [cx - d, cy]];
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.drawImage(memo(K + "fo-c", () => grade(sh, 1.05, 1.06, 6)), 0, 0);
      ctx.restore();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 4 * u;
      ctx.stroke();
      ctx.restore();
      const hs = 18 * u;
      pts.slice(0, 3).forEach(([x, y]) => rect(ctx, { x: x - hs / 2, y: y - hs / 2, w: hs, h: hs }, "#fff", "#111", 2 * u));
      const [lx, ly] = pts[3];
      rect(ctx, { x: lx - hs * 0.9, y: ly - hs * 0.9, w: hs * 1.2, h: hs * 1.2 }, "#fff", "#111", 2 * u);
      rect(ctx, { x: lx - hs * 0.35, y: ly - hs * 0.35, w: hs * 1.2, h: hs * 1.2 }, "#fff", "#111", 2 * u);
      // vertical word
      const len = H * 0.9;
      const vs = Math.min(fit(ctx, T.title, "thin", 300, len, W * 0.24), W * 0.24);
      vtext(ctx, T.title, W * 0.045, H * 0.05, 1, { fam: "thin", size: vs, w: 300, color: a });
      text(ctx, T.kick, W * 0.95, H * 0.045 + 18 * u, { fam: "narrow", size: 21 * u, w: 600, color: "#111", align: "right", lh: 1.3 });
      barcode(ctx, W * 0.58, H * 0.885, W * 0.37, H * 0.05, "#111", 21, false);
      text(ctx, T.foot, W * 0.765, H * 0.965, { fam: "narrow", size: 22 * u, w: 600, color: "#111", align: "center", tr: 5 * u });
      return t;
    },
  };

  /* ---------------- 10. Blend: colour blocks multiplied over the photo ---------------- */
  const blend = {
    id: "blend", cat: "color", name: "Blend", th: "บล็อกสีโปร่งทับภาพ คำใหญ่มุมขวา", a: "#7b3fe4",
    fields: [
      { k: "title", l: "คำใหญ่ขวาบน", d: "NOT\nMADE\nTO\nBLEND", m: 1 },
      { k: "kick", l: "ข้อความซ้ำ", d: "THE ART OF BEING DIFFERENT" },
      { k: "t1", l: "แถบกลาง", d: "A STUDY IN\nBEAUTY &\nCHAOS", m: 1 },
      { k: "t2", l: "ป้ายกล่อง", d: "UNFILTERED" },
      { k: "t3", l: "ข้อความขวาล่าง", d: "CREATIVE RESEARCH\nVISUAL EXPERIMENTS\nNEW PERSPECTIVES", m: 1 },
      { k: "foot", l: "ข้อความล่าง", d: "NO RULES. JUST VISION." },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const t = tf(P, S, full(W, H), { tx: 0.4, ty: 0.42, k: 1.08 });
      ctx.drawImage(memo(K + "bl-s", () => grade(shot(P.img, t, W, H), 0.7, 1.05, 6)), 0, 0);
      const R = regions(P);
      const [, ey] = at(t, R.eyes);
      const mul = (r, al) => {
        ctx.save();
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = al;
        rect(ctx, r, a);
        ctx.restore();
      };
      // repeated outline rows
      const ks = fit(ctx, T.kick, "bodoni", 700, W * 0.64, 44 * u);
      for (let i = 0; i < 4; i++)
        text(ctx, T.kick, W * 0.03, H * 0.02 + ks * (0.9 + i * 0.95), {
          fam: "bodoni", size: ks, w: 700, color: i ? "none" : "rgba(255,255,255,.8)", stroke: "rgba(255,255,255,.75)", lw: 1.3 * u, alpha: 1 - i * 0.22,
        });
      const EB = { x: 0, y: ey - H * 0.05, w: W * 0.7, h: H * 0.1 };
      mul(EB, 0.82);
      text(ctx, T.t1, W * 0.03, EB.y + 30 * u, { fam: "bodoni", size: 23 * u, color: "#fff", lh: 1.12 });
      const BB = { x: W * 0.1, y: H * 0.66, w: W * 0.3, h: H * 0.26 };
      mul(BB, 0.78);
      text(ctx, T.t2, BB.x + 6 * u, BB.y - 8 * u, { fam: "archivo", size: 26 * u, color: "none", stroke: "#fff", lw: 1.6 * u, tr: 2 * u });
      const RL = { x: W * 0.7, y: H * 0.55, w: W * 0.3, h: H * 0.45 };
      mul(RL, 0.6);
      text(ctx, T.t3, W * 0.73, H * 0.74, { fam: "bodoni", size: 19 * u, color: "#fff", lh: 1.2, maxW: W * 0.25 });
      barcode(ctx, W * 0.73, H * 0.9, W * 0.23, H * 0.05, "#fff", 31, false);
      // solid block, big words
      const RB = { x: W * 0.7, y: 0, w: W * 0.3, h: H * 0.4 };
      rect(ctx, RB, a);
      const tl = lines(T.title);
      const ts = Math.min(fit(ctx, tl, "anton", 400, RB.w * 0.82, 120 * u), (RB.h * 0.78) / (tl.length * 0.98));
      text(ctx, T.title, RB.x + RB.w * 0.09, RB.y + 30 * u + ts * 0.86, { fam: "anton", size: ts, color: "#fff", lh: 0.98 });
      const ry = RB.y + 30 * u + ts * 0.98 * tl.length + 10 * u;
      ctx.fillStyle = "#fff";
      ctx.fillRect(RB.x + RB.w * 0.09, ry, RB.w * 0.82, 3 * u);
      sparkle(ctx, RB.x + RB.w * 0.82, ry - ts * 1.2, 22 * u, "#fff");
      const fs = fit(ctx, T.foot, "anton", 400, W * 0.64, 50 * u);
      text(ctx, T.foot, W * 0.03, H * 0.975, { fam: "anton", size: fs, color: mix(a, "#ffffff", 0.25), stroke: "#fff", lw: 4 * u });
      return t;
    },
  };

  return [icon, motion, repeat, panel, zine, street, sheet, grid, focus, blend];
})();

// today as an old camera would print it: '26 12 18
const filmDate = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `'${p(d.getFullYear() % 100)} ${p(d.getMonth() + 1)} ${p(d.getDate())}`;
};

// draw one poster; returns the main photo transform (for face picking)
// S: {tpl, t (texts), a (accent), v (view), dots, font, fx: {grain, vig, leak, dust, spark, date, border}}
function renderPoster(ctx, W, H, P, S) {
  const tp = TEMPLATES.find((x) => x.id === S.tpl) || TEMPLATES[0];
  const f = P.face, fx = S.fx || {};
  const K = [P.id, P.ver, W, H, S.v.z, S.v.dx, S.v.dy, f.x, f.y, f.w, f.mx, f.my, S.dots, P.cut ? 1 : 0, tp.id].join("|") + "|";
  // a white print border: draw the poster on its own canvas, then shrink it onto the paper
  const bm = fx.border ? Math.round(W * 0.045) : 0;
  const off = bm ? FX.cv(W, H) : null;
  const c = off ? off.getContext("2d") : ctx;
  const seed = [...tp.id].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  let t;
  c.save();
  FX.useFont(S.font);
  try {
    t = tp.draw(c, W, H, P, { ...S, v: { z: S.v.z, dx: S.v.dx * W, dy: S.v.dy * W } }, K);
  } finally {
    FX.useFont(null);
    c.restore();
  }
  if (fx.vig) FX.vignette(c, W, H, fx.vig);
  if (fx.leak) FX.leak(c, W, H, fx.leak, seed);
  if (fx.dust) FX.dust(c, W, H, seed + 1);
  if (fx.spark) FX.sparkles(c, W, H, seed + 2);
  if (fx.date) FX.stamp(c, W, H, filmDate());
  if (off) {
    const k = (W - 2 * bm) / W;
    ctx.fillStyle = "#f8f6f1";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(off, bm, bm, W - 2 * bm, H * k);
    ctx.strokeStyle = "rgba(0,0,0,.08)";
    ctx.lineWidth = 1;
    ctx.strokeRect(bm - 0.5, bm - 0.5, W - 2 * bm + 1, H * k + 1);
    if (t) t = { x: bm + t.x * k, y: bm + t.y * k, s: t.s * k };
  }
  if (fx.grain) FX.grain(ctx, W, H, 0.14 * fx.grain);
  return t;
}
