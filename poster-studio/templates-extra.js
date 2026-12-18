/* Poster Lab: twelve more poster styles, appended to TEMPLATES. Each draw() paints one poster and returns the main photo transform. */
"use strict";
TEMPLATES.push(...(() => {
  const { memo, place, shot, regions, rOf, crop, gray, duo, grade, blur, halftone, fit, text, vtext, sparkle, star, barcode,
    rect, clip, mix, rgba, setFont, track, width, wrap, cv, g, pt, rng, hsl, toHsl, fromHsl, posterize, splitTone, adjust,
    solid, dilate, rgbSplit, glow, rrect, torn, burst, dots, graphemes } = FX;

  const full = (W, H) => ({ x: 0, y: 0, w: W, h: H });
  const tf = (P, S, r, o) => place(P, r, { ...o, z: S.v.z, dx: S.v.dx, dy: S.v.dy });
  const lines = (s) => String(s).split("\n");
  const at = (t, q) => pt(t, q.cx, q.cy);
  const fill = (ctx, W, H, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, W, H);
  };
  // cache key for layers made from the whole photo (they don't change when the photo is moved)
  const IK = (P) => P.id + "|" + P.ver + "|";
  // photo under transform t, drawn into a canvas the size of rect r
  const shotR = (src, t, r) => {
    const c = cv(r.w, r.h), x = g(c);
    x.imageSmoothingQuality = "high";
    x.drawImage(src, t.x - r.x, t.y - r.y, src.width * t.s, src.height * t.s);
    return c;
  };
  const blend = (ctx, mode, fn) => {
    ctx.save();
    ctx.globalCompositeOperation = mode;
    fn();
    ctx.restore();
  };
  const cropIn = (ctx, src, q, r, z = 1) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    crop(ctx, src, q, r, z);
    ctx.restore();
  };
  // neon: paint(x, colour) once into a layer for the glow, then once more as a pale core
  const neonText = (ctx, W, H, u, col, paint) => {
    const L = cv(W, H);
    paint(g(L), col);
    // cheap blur: shrink in two steps, then stretch back while drawing
    const shrink = (src, k) => {
      const s = cv(src.width / k, src.height / k), x = g(s);
      x.imageSmoothingQuality = "high";
      x.drawImage(src, 0, 0, s.width, s.height);
      return s;
    };
    const k = Math.max(1.2, 4 * Math.sqrt(u));
    const s1 = shrink(L, k), s2 = shrink(s1, k);
    blend(ctx, "lighter", () => {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(s2, 0, 0, W, H);
      ctx.drawImage(s2, 0, 0, W, H);
      ctx.drawImage(s1, 0, 0, W, H);
    });
    paint(ctx, mix(col, "#ffffff", 0.7));
  };
  const heart = (ctx, x, y, s) => {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s * 1.1, y - s * 0.35, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
    ctx.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.35, x, y + s * 0.35);
    ctx.closePath();
  };
  // label with a solid box behind it
  const tag = (ctx, s, x, y, o, bg, pad) => {
    setFont(ctx, o.fam, o.size, o.w || 400);
    track(ctx, o.tr || 0);
    const w = width(ctx, s);
    track(ctx, 0);
    const bx = o.align === "right" ? x - w - pad : x - pad;
    ctx.fillStyle = bg;
    ctx.fillRect(bx, y - o.size * 0.95 - pad * 0.6, w + pad * 2, o.size * 1.25 + pad * 1.2);
    text(ctx, s, x, y, o);
  };

  /* ---------------- 11. Pop: four pop-art panels ---------------- */
  const pop = {
    id: "pop", cat: "color", name: "Pop", th: "ป๊อปอาร์ต 4 ช่อง สีตัดกันสด", a: "#ff2e88",
    fields: [
      { k: "title", l: "คำใหญ่ล่าง", d: "POP IDOL" },
      { k: "kick", l: "บรรทัดเล็ก", d: "LIMITED EDITION PRINT" },
      { k: "num", l: "ป้ายดาว", d: "No.\n05", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      fill(ctx, W, H, "#111111");
      const gap = Math.round(12 * u), band = Math.max(H * 0.14, 150 * u);
      const pw = Math.round((W - gap * 3) / 2), ph = Math.round((H - band - gap * 3) / 2);
      const rs = [0, 1, 2, 3].map((i) => ({ x: gap + (i % 2) * (pw + gap), y: gap + ((i / 2) | 0) * (ph + gap), w: pw, h: ph }));
      let [h0, s0] = toHsl(a);
      if (s0 < 0.2) h0 = 330;
      const pal = [0, 75, 180, 255].map((d) => ({
        bg: fromHsl(h0 + d, 0.95, 0.56), dark: fromHsl(h0 + d + 190, 0.75, 0.16),
        mid: fromHsl(h0 + d + 35, 0.9, 0.52), light: fromHsl(h0 + d + 120, 0.95, 0.84),
      }));
      const src = P.cut || P.img;
      const t = tf(P, S, rs[0], { ty: 0.42, face: 0.42 });
      const sh = memo(K + "po-s", () => shotR(src, t, rs[0]));
      rs.forEach((r, i) => {
        const p = pal[i];
        ctx.fillStyle = p.bg;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        if (P.cut) dots(ctx, r, mix(p.bg, p.dark, 0.22), 16 * u);
        const cols = P.cut ? [p.dark, p.mid, p.light] : [p.dark, p.bg, p.mid, p.light];
        ctx.drawImage(memo(K + "po-" + i + a, () => posterize(sh, cols, 1.3, 6)), r.x, r.y);
      });
      // bottom band
      const by = H - band;
      const ts = fit(ctx, T.title, "anton", 400, W * 0.6, band * 0.72);
      text(ctx, T.title, gap + 10 * u, by + band / 2 + ts * 0.36, { fam: "anton", size: ts, color: "#fff" });
      text(ctx, T.kick, W - gap - 10 * u, by + band * 0.34, { fam: "narrow", size: 20 * u, w: 700, color: pal[0].bg, align: "right", tr: 2 * u });
      barcode(ctx, W - gap - 10 * u - W * 0.24, by + band * 0.46, W * 0.24, band * 0.36, "#fff", 8, false);
      // starburst between the panels
      const bx = W / 2, bY = gap + ph + gap / 2, BR = Math.min(W, H) * 0.1;
      ctx.save();
      ctx.fillStyle = "#ffe14d";
      burst(ctx, bx, bY, BR, 14, 0.74, 0.1);
      ctx.fill();
      ctx.lineWidth = 4 * u;
      ctx.strokeStyle = "#111";
      ctx.stroke();
      ctx.restore();
      const nl = lines(T.num);
      const ns = Math.min(fit(ctx, nl, "anton", 400, BR * 1.05, BR * 0.6), (BR * 1.2) / nl.length);
      text(ctx, T.num, bx, bY - ((nl.length - 1) * ns * 0.95) / 2 + ns * 0.36, { fam: "anton", size: ns, color: "#111", align: "center", lh: 0.95 });
      return t;
    },
  };

  /* ---------------- 12. Neon: night colours, glowing outline and script ---------------- */
  const neon = {
    id: "neon", cat: "film", name: "Neon", th: "ไฟนีออนกลางคืน เส้นเรืองแสงรอบตัว", a: "#ff2bd6",
    fields: [
      { k: "title", l: "คำนีออน", d: "After\nDark", m: 1 },
      { k: "kick", l: "บรรทัดบน", d: "LIVE TONIGHT · 11 PM" },
      { k: "sign", l: "ป้ายไฟ", d: "CLUB INDIGO" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const b = hsl(a, { h: 165, s: 1, l: 0.62 });
      fill(ctx, W, H, "#07060f");
      const t = tf(P, S, full(W, H), { tx: 0.56, ty: 0.36, k: 1.04 });
      const look = (c) => splitTone(grade(c, 1.05, 1.12, -30), a, b, 0.55);
      if (P.cut) {
        ctx.drawImage(memo(K + "ne-b" + a, () => duo(blur(shot(P.img, t, W, H), 9 * u), "#04030a", mix(a, "#000000", 0.5), 1.15, -18)), 0, 0);
        const cs = memo(K + "ne-c", () => shot(P.cut, t, W, H));
        const ring = memo(K + "ne-r" + b, () => {
          const o = dilate(cs, 15 * u, b), x = g(o);
          x.globalCompositeOperation = "destination-out";
          x.drawImage(dilate(cs, 8 * u, "#000"), 0, 0);
          return glow(o, 12 * u);
        });
        blend(ctx, "lighter", () => ctx.drawImage(ring, 18 * u, -14 * u));
        ctx.drawImage(memo(K + "ne-l" + a, () => look(cs)), 0, 0);
      } else {
        ctx.drawImage(memo(K + "ne-p" + a, () => look(shot(P.img, t, W, H))), 0, 0);
        const fr = memo(K + "ne-f" + b, () => {
          const o = cv(W, H), x = g(o);
          x.strokeStyle = b;
          x.lineWidth = 8 * u;
          rrect(x, W * 0.06, H * 0.045, W * 0.88, H * 0.91, 44 * u);
          x.stroke();
          return glow(o, 12 * u);
        });
        blend(ctx, "lighter", () => ctx.drawImage(fr, 0, 0));
      }
      // sign, top right
      const ss = fit(ctx, T.sign, "thin", 800, W * 0.42, 44 * u, false, 0.15);
      setFont(ctx, "thin", ss, 800);
      track(ctx, ss * 0.15);
      const sw = width(ctx, T.sign);
      track(ctx, 0);
      const sx = W * 0.92 - sw - 36 * u, sy = H * 0.07;
      const tl = lines(T.title);
      const ts = Math.min(fit(ctx, tl, "script", 400, W * 0.78, 200 * u), (H * 0.3) / (tl.length * 1.05));
      const y0 = H * 0.86 - ts * 1.02 * (tl.length - 1);
      // sign (top right) and script title (bottom left) in the main colour
      neonText(ctx, W, H, u, a, (x, col) => {
        x.strokeStyle = col;
        x.lineWidth = 4 * u;
        rrect(x, sx, sy, sw + 36 * u, ss * 1.6, 14 * u);
        x.stroke();
        text(x, T.sign, sx + 18 * u, sy + ss * 1.18, { fam: "thin", size: ss, w: 800, color: col, tr: ss * 0.15 });
        x.save();
        x.translate(W * 0.09, y0);
        x.rotate(-0.1);
        text(x, T.title, 0, 0, { fam: "script", size: ts, color: col, lh: 1.02 });
        x.restore();
      });
      // kick (top left) and stars in the second colour
      neonText(ctx, W, H, u, b, (x, col) => {
        text(x, T.kick, W * 0.08, sy + 30 * u, { fam: "narrow", size: 24 * u, w: 700, color: col, tr: 4 * u, maxW: Math.max(W * 0.25, sx - W * 0.14), lh: 1.3 });
        x.strokeStyle = col;
        x.lineWidth = 3.5 * u;
        star(x, W * 0.88, H * 0.8, 28 * u, 0.2);
        x.stroke();
        star(x, W * 0.81, H * 0.88, 16 * u, -0.3);
        x.stroke();
      });
      return t;
    },
  };

  /* ---------------- 13. Snapshot: instant prints, tape and handwriting ---------------- */
  const snap = {
    id: "snap", cat: "fun", name: "Snapshot", th: "รูปโพลารอยด์ เทปกาว ลายมือ", a: "#ffb3c7",
    fields: [
      { k: "caption", l: "คำใต้รูป", d: "NIGHT OUT!" },
      { k: "note", l: "โน้ตลายมือ", d: "best fit\never!!", m: 1 },
      { k: "date", l: "วันที่มุมรูป", d: "18.12.26" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const ink = mix(a, "#000000", 0.7);
      fill(ctx, W, H, a);
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.38)";
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      const gs = 54 * u;
      for (let x = gs / 2; x < W; x += gs) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = gs / 2; y < H; y += gs) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      ctx.restore();
      const film = memo(IK(P) + "sn-f", () => adjust(P.img, { b: 0.05, c: -0.08, s: -0.12, w: 0.22, f: 0.22 }));
      const bw = memo(IK(P) + "sn-g", () => gray(film, 1.1, 6));
      const R = regions(P);
      const card = (cx, cy, w, h, rot, inner) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.28)";
        ctx.shadowBlur = 30 * u;
        ctx.shadowOffsetY = 12 * u;
        ctx.fillStyle = "#fbfaf6";
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        inner(-w / 2, -h / 2);
        ctx.restore();
      };
      const tape = (x, y, rot, len) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(255,246,214,.82)";
        ctx.shadowColor = "rgba(0,0,0,.12)";
        ctx.shadowBlur = 4 * u;
        ctx.fillRect(-len / 2, -17 * u, len, 34 * u);
        ctx.restore();
      };
      let fw = W * (H / W > 1.5 ? 0.82 : 0.7), side = fw * 0.06, pw = fw - 2 * side, ph = pw * 1.1, bot = fw * 0.22;
      let fh = side + ph + bot;
      const k = Math.min(1, (H * 0.78) / fh);
      [fw, side, pw, ph, bot, fh] = [fw, side, pw, ph, bot, fh].map((v) => v * k);
      const cx = W * 0.5, cy = H * 0.47;
      // two smaller prints behind
      const w2 = fw * 0.5, s2 = w2 * 0.07, h2 = w2 * 1.18;
      card(W * 0.8, cy - fh * 0.36, w2, h2, 0.17, (x0, y0) => cropIn(ctx, bw, R.face, { x: x0 + s2, y: y0 + s2, w: w2 - 2 * s2, h: w2 - 2 * s2 }, 1.05));
      card(W * 0.18, cy + fh * 0.32, w2, h2, -0.2, (x0, y0) => cropIn(ctx, film, R.body, { x: x0 + s2, y: y0 + s2, w: w2 - 2 * s2, h: w2 - 2 * s2 }));
      // main print
      const pr = { x: cx - fw / 2 + side, y: cy - fh / 2 + side, w: pw, h: ph };
      const t = tf(P, S, pr, { ty: 0.32, face: 0.3 });
      card(cx, cy, fw, fh, -0.045, (x0, y0) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0 + side, y0 + side, pw, ph);
        ctx.clip();
        ctx.drawImage(film, t.x - cx, t.y - cy, film.width * t.s, film.height * t.s);
        ctx.restore();
        const cs = fit(ctx, T.caption, "hand", 400, fw * 0.8, 64 * u);
        text(ctx, T.caption, 0, y0 + side + ph + bot * 0.62, { fam: "hand", size: cs, color: "#1c1c1c", align: "center" });
        text(ctx, T.date, x0 + fw - side, y0 + fh - 14 * u, { fam: "hand", size: 22 * u, color: "#8a8a8a", align: "right" });
        tape(x0 + 34 * u, y0 + 6 * u, -0.75, 130 * u);
        tape(x0 + fw - 34 * u, y0 + 6 * u, 0.75, 130 * u);
      });
      // handwritten note with an arrow to the print
      const nl = lines(T.note);
      const ns = Math.min(fit(ctx, nl, "hand", 400, W * 0.32, 54 * u), 54 * u);
      const nx = W * 0.63, ny = H - 44 * u - (nl.length - 1) * ns * 1.1;
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(-0.06);
      text(ctx, T.note, 0, 0, { fam: "hand", size: ns, color: ink, lh: 1.1 });
      ctx.restore();
      const ex = cx + fw * 0.22, ey = cy + fh / 2 + 22 * u, sx0 = nx - 18 * u, sy0 = ny - ns * 0.5;
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5 * u;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(ex - 10 * u, sy0 + 6 * u, ex, ey);
      ctx.moveTo(ex - 16 * u, ey + 20 * u);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex + 20 * u, ey + 14 * u);
      ctx.stroke();
      // doodles
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 5 * u;
      heart(ctx, W * 0.1, H * 0.09, 34 * u);
      ctx.stroke();
      heart(ctx, W * 0.92, H * 0.6, 24 * u);
      ctx.stroke();
      ctx.restore();
      sparkle(ctx, W * 0.36, H * 0.05, 26 * u, "#fff");
      return t;
    },
  };

  /* ---------------- 14. Glitch: split channels, torn scanlines ---------------- */
  const glitch = {
    id: "glitch", cat: "fun", name: "Glitch", th: "สัญญาณเพี้ยน แยกสี RGB เส้นสแกน", a: "#00ff9c",
    fields: [
      { k: "title", l: "คำใหญ่", d: "SIGNAL\nLOST", m: 1 },
      { k: "code", l: "ข้อความโค้ด", d: "ERR_0x2A // RECONNECTING...\nSTATUS: ONLINE", m: 1 },
      { k: "foot", l: "แถบล่าง", d: "CH.04   PLAY   00:21:46" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      fill(ctx, W, H, "#050507");
      const t = tf(P, S, full(W, H), { ty: 0.33, k: 1.06 });
      const eye = rOf(t, regions(P).eyes);
      ctx.drawImage(memo(K + "gl", () => {
        const sp = rgbSplit(grade(shot(P.img, t, W, H), 0.85, 1.22, -10), 8 * u);
        const o = cv(W, H), x = g(o);
        x.drawImage(sp, 0, 0);
        const r = rng(5);
        for (let i = 0; i < 16; i++) {
          const y = r() * H, h = (4 + r() * 70) * u;
          let dx = (r() - 0.5) * 160 * u;
          if (y < eye.y + eye.h + 30 * u && y + h > eye.y - 30 * u) dx *= 0.12;
          x.drawImage(sp, 0, y, W, h, dx, y, W, h);
        }
        return o;
      }), 0, 0);
      const r = rng(9);
      blend(ctx, "screen", () => {
        for (let i = 0; i < 6; i++) {
          const y = r() * H, h = (3 + r() * 26) * u;
          if (y < eye.y + eye.h && y + h > eye.y) continue;
          ctx.fillStyle = rgba(a, 0.25 + r() * 0.3);
          ctx.fillRect(0, y, W, h);
        }
      });
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = r() < 0.5 ? a : "#ffffff";
        ctx.globalAlpha = 0.7;
        ctx.fillRect(r() * W, r() * H, (10 + r() * 80) * u, (4 + r() * 10) * u);
      }
      ctx.globalAlpha = 1;
      // scanlines
      const lh = Math.max(2, Math.round(4 * u));
      const tile = cv(2, lh * 2);
      g(tile).fillStyle = "rgba(0,0,0,.38)";
      g(tile).fillRect(0, 0, 2, lh);
      ctx.fillStyle = ctx.createPattern(tile, "repeat");
      ctx.fillRect(0, 0, W, H);
      // title: split colours, then cut into shifted slices
      const tl = lines(T.title);
      const ts = Math.min(fit(ctx, tl, "archivo", 400, W * 0.9, H * 0.15), (H * 0.32) / (tl.length * 0.92));
      const ty = H * 0.86 - ts * 0.92 * (tl.length - 1);
      const L = cv(W, H), lx = g(L);
      const o = { fam: "archivo", size: ts, lh: 0.92 };
      lx.globalCompositeOperation = "lighter";
      text(lx, T.title, W * 0.05 - 7 * u, ty, { ...o, color: "#ff0044" });
      text(lx, T.title, W * 0.05 + 7 * u, ty, { ...o, color: "#00e5ff" });
      lx.globalCompositeOperation = "source-over";
      text(lx, T.title, W * 0.05, ty, { ...o, color: "#ffffff" });
      const rr = rng(13);
      for (let y = ty - ts; y < ty + ts * 0.92 * (tl.length - 1) + ts * 0.25;) {
        const h = (8 + rr() * 30) * u, dx = rr() < 0.35 ? (rr() - 0.5) * 44 * u : 0;
        ctx.drawImage(L, 0, y, W, h, dx, y, W, h);
        y += h;
      }
      // terminal text
      let cy = H * 0.07;
      for (const l of lines(T.code)) {
        tag(ctx, l, W * 0.05, cy, { fam: "mono", size: 24 * u, w: 700, color: a }, "rgba(0,0,0,.72)", 8 * u);
        cy += 44 * u;
      }
      ctx.fillStyle = "#ff2a2a";
      ctx.beginPath();
      ctx.arc(W * 0.81, H * 0.07 - 9 * u, 11 * u, 0, 7);
      ctx.fill();
      text(ctx, "REC", W * 0.81 + 22 * u, H * 0.07, { fam: "mono", size: 28 * u, w: 700, color: "#fff" });
      // playback bar
      const by = H * 0.955;
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.fillRect(W * 0.05, by, W * 0.9, 4 * u);
      ctx.fillStyle = a;
      ctx.fillRect(W * 0.05, by, W * 0.9 * 0.62, 4 * u);
      ctx.fillRect(W * 0.05 + W * 0.9 * 0.62 - 7 * u, by - 7 * u, 14 * u, 18 * u);
      text(ctx, T.foot, W * 0.05, by - 18 * u, { fam: "mono", size: 22 * u, w: 700, color: "#fff", tr: 2 * u });
      return t;
    },
  };

  /* ---------------- 15. Cinema: film still with bars, subtitle and credits ---------------- */
  const cinema = {
    id: "cinema", cat: "film", name: "Cinema", th: "ภาพนิ่งหนัง แถบดำ ซับไตเติล", a: "#ffd23f",
    fields: [
      { k: "name", g: 1 },
      { k: "title", l: "ชื่อเรื่อง", d: "THE BLUE HOUR" },
      { k: "sub", l: "ซับไตเติล", d: "I never planned to stay this long.", m: 1 },
      { k: "credits", l: "เครดิต", d: "WRITTEN BY THE NIGHT · MUSIC BY THE RAIN · SHOT ON LOCATION IN THE CITY", m: 1 },
      { k: "date", l: "วันฉาย", d: "ONLY IN CINEMAS · 12.26" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      fill(ctx, W, H, "#000");
      const top = H * 0.085, bot = Math.max(H * 0.24, 250 * u);
      const pic = { x: 0, y: top, w: W, h: H - top - bot };
      const t = tf(P, S, pic, { ty: 0.34, k: 1.02 });
      clip(ctx, pic, () => ctx.drawImage(memo(K + "ci", () => splitTone(grade(shot(P.img, t, W, H), 0.92, 1.1, -8), "#0d6b78", "#ff9440", 0.5)), 0, 0));
      // lens flare streak
      const fy = pic.y + pic.h * 0.16, fx = W * 0.76;
      blend(ctx, "screen", () => {
        const gr = ctx.createLinearGradient(0, 0, W, 0);
        gr.addColorStop(0, "rgba(120,200,255,0)");
        gr.addColorStop(fx / W, "rgba(175,228,255,.8)");
        gr.addColorStop(1, "rgba(120,200,255,0)");
        ctx.fillStyle = gr;
        ctx.fillRect(0, fy - 1.5 * u, W, 3 * u);
        const rg = ctx.createRadialGradient(fx, fy, 0, fx, fy, 70 * u);
        rg.addColorStop(0, "rgba(190,230,255,.7)");
        rg.addColorStop(1, "rgba(190,230,255,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(fx - 70 * u, fy - 70 * u, 140 * u, 140 * u);
      });
      // subtitle, anchored to the bottom of the picture
      setFont(ctx, "sans", 34 * u, 600);
      const sl = wrap(ctx, T.sub, W * 0.84);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,.95)";
      ctx.shadowBlur = 8 * u;
      ctx.shadowOffsetY = 2 * u;
      sl.forEach((l, i) => text(ctx, l, W / 2, pic.y + pic.h - 40 * u - (sl.length - 1 - i) * 46 * u, { fam: "sans", size: 34 * u, w: 600, color: a, align: "center" }));
      ctx.restore();
      text(ctx, `${T.name} PRESENTS`, W / 2, top * 0.62, { fam: "narrow", size: 20 * u, w: 600, color: "#d6d6d6", align: "center", tr: 8 * u });
      const by = H - bot;
      const ts = fit(ctx, T.title, "bodoni", 500, W * 0.86, 92 * u, false, 0.08);
      text(ctx, T.title, W / 2, by + bot * 0.34, { fam: "bodoni", size: ts, w: 500, color: "#fff", align: "center", tr: ts * 0.08 });
      text(ctx, T.credits, W / 2, by + bot * 0.34 + 44 * u, { fam: "narrow", size: 17 * u, w: 600, color: "#a9a9a9", align: "center", tr: 2 * u, maxW: W * 0.8, lh: 1.4 });
      text(ctx, T.date, W / 2, H - bot * 0.11, { fam: "narrow", size: 22 * u, w: 700, color: a, align: "center", tr: 6 * u });
      return t;
    },
  };

  /* ---------------- 16. Riso: two inks, misregistered halftone ---------------- */
  const riso = {
    id: "riso", cat: "print", name: "Riso", th: "พิมพ์ริโซสองสี จุดเหลื่อมกัน", a: "#ff48b0",
    fields: [
      { k: "title", l: "คำใหญ่", d: "RISO\nCLUB", m: 1 },
      { k: "kick", l: "บรรทัดบน", d: "PRINT No. 017 — EDITION OF 50" },
      { k: "foot", l: "บรรทัดล่าง", d: "TWO INKS.\nONE FACE.", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const [hh] = toHsl(a);
      const b = hh > 170 && hh < 265 ? "#ff5a36" : "#1f4fd1";
      fill(ctx, W, H, "#f3eee2");
      const src = P.cut || P.img;
      const win = { x: W * 0.3, y: H * 0.17, w: W * 0.64, h: H * 0.68 };
      const t = P.cut ? tf(P, S, full(W, H), { tx: 0.64, ty: 0.5, k: 0.86 * Math.min(1, Math.sqrt(1.25 / (H / W))), clamp: "bottom" }) : tf(P, S, win, { ty: 0.3 });
      const [hx, hy] = at(t, regions(P).head);
      const mul = (fn) => blend(ctx, "multiply", fn);
      mul(() => {
        ctx.fillStyle = a;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(hx + W * 0.05, hy - H * 0.02, Math.min(W, H) * 0.3, 0, 7);
        ctx.fill();
      });
      const tl = lines(T.title);
      const ts = Math.min(fit(ctx, tl, "anton", 400, W * 0.9, H * 0.2), (H * 0.5) / (tl.length * 0.9));
      mul(() => text(ctx, T.title, W * 0.05, H * 0.04 + ts * 0.88, { fam: "anton", size: ts, color: a, lh: 0.9 }));
      const sh = memo(K + "ri-s", () => {
        const s = shot(src, t, W, H);
        if (P.cut) return s;
        const o = cv(W, H), x = g(o);
        x.beginPath();
        x.rect(win.x, win.y, win.w, win.h);
        x.clip();
        x.drawImage(s, 0, 0);
        return o;
      });
      const cell = 9 * u * S.dots;
      const h2 = memo(K + "ri-2" + b, () => halftone(gray(sh, 1.25, 12), { cell, ink: b, angle: 15, gamma: 1.2 }));
      const h1 = memo(K + "ri-1" + a, () => halftone(gray(sh, 1, -40), { cell, ink: a, angle: 75, gamma: 0.7, min: 0.18 }));
      mul(() => {
        ctx.drawImage(h1, 6 * u, -5 * u);
        ctx.drawImage(h2, 0, 0);
      });
      mul(() => {
        text(ctx, T.kick, W * 0.95, H * 0.045 + 20 * u, { fam: "narrow", size: 20 * u, w: 700, color: b, align: "right", tr: 2 * u });
        vtext(ctx, "RISOGRAPH · 2 COLOUR · HAND PULLED", W * 0.975, H * 0.5, 1, { fam: "narrow", size: 16 * u, w: 600, color: b, align: "center", tr: 3 * u });
        // registration marks
        ctx.strokeStyle = b;
        ctx.lineWidth = 2 * u;
        for (const [x, y] of [[W * 0.025, H * 0.02], [W * 0.975, H * 0.98]]) {
          ctx.beginPath();
          ctx.arc(x, y, 9 * u, 0, 7);
          ctx.moveTo(x - 16 * u, y);
          ctx.lineTo(x + 16 * u, y);
          ctx.moveTo(x, y - 16 * u);
          ctx.lineTo(x, y + 16 * u);
          ctx.stroke();
        }
      });
      const fl = lines(T.foot);
      fl.forEach((l, i) => tag(ctx, l, W * 0.05, H * 0.95 - (fl.length - 1 - i) * 50 * u, { fam: "archivo", size: 36 * u, color: b }, "#f3eee2", 8 * u));
      return t;
    },
  };

  /* ---------------- 17. Collage: torn paper, sticker cutout, mixed letters ---------------- */
  const collage = {
    id: "collage", cat: "fun", name: "Collage", th: "ตัดแปะ ตัวอักษรคละแบบ สติกเกอร์", a: "#ff4b1f",
    fields: [
      { k: "title", l: "คำตัดแปะ", d: "BE LOUD" },
      { k: "sub", l: "ลายมือ", d: "cut. paste. repeat." },
      { k: "tag", l: "สติกเกอร์วงกลม", d: "VOL.\n02", m: 1 },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      fill(ctx, W, H, "#ece3d1");
      const scrap = (cx, cy, w, h, rot, color, seed, news) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.shadowColor = "rgba(0,0,0,.18)";
        ctx.shadowBlur = 14 * u;
        ctx.shadowOffsetY = 5 * u;
        ctx.fillStyle = color;
        torn(ctx, { x: -w / 2, y: -h / 2, w, h }, seed, 7 * u);
        ctx.fill();
        ctx.shadowColor = "transparent";
        if (news) {
          ctx.clip();
          const r = rng(seed);
          ctx.fillStyle = "rgba(20,20,20,.28)";
          for (let y = -h / 2 + 24 * u; y < h / 2; y += 15 * u) ctx.fillRect(-w / 2 + 18 * u, y, (w - 36 * u) * (0.6 + r() * 0.4), 6 * u);
        }
        ctx.restore();
      };
      scrap(W * 0.56, H * 0.42, W * 0.8, H * 0.6, -0.05, a, 3);
      scrap(W * 0.2, H * 0.12, W * 0.4, H * 0.16, 0.1, "#ffd84d", 5);
      scrap(W * 0.86, H * 0.7, W * 0.32, H * 0.28, -0.12, "#f8f6ef", 9, true);
      let t;
      if (P.cut) {
        t = tf(P, S, full(W, H), { tx: 0.55, ty: 0.3, k: 0.9, clamp: "bottom" });
        const cs = memo(K + "co-c", () => grade(shot(P.cut, t, W, H), 1.1, 1.15, 0));
        ctx.drawImage(memo(K + "co-o", () => {
          const o = cv(W, H), x = g(o);
          x.shadowColor = "rgba(0,0,0,.32)";
          x.shadowBlur = 18 * u;
          x.shadowOffsetY = 8 * u;
          x.drawImage(dilate(cs, 14 * u, "#ffffff"), 0, 0);
          return o;
        }), 0, 0);
        ctx.drawImage(cs, 0, 0);
      } else {
        const pr = { x: W * 0.15, y: H * 0.1, w: W * 0.7, h: H * 0.6 };
        t = tf(P, S, pr, { ty: 0.32 });
        ctx.save();
        ctx.translate(W / 2, pr.y + pr.h / 2);
        ctx.rotate(-0.035);
        ctx.translate(-W / 2, -(pr.y + pr.h / 2));
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.25)";
        ctx.shadowBlur = 20 * u;
        ctx.shadowOffsetY = 8 * u;
        ctx.fillStyle = "#fff";
        torn(ctx, { x: pr.x - 18 * u, y: pr.y - 18 * u, w: pr.w + 36 * u, h: pr.h + 36 * u }, 7, 5 * u);
        ctx.fill();
        ctx.restore();
        clip(ctx, pr, () => ctx.drawImage(memo(K + "co-p", () => grade(shot(P.img, t, W, H), 1.1, 1.15, 0)), 0, 0));
        for (const [x, rot] of [[pr.x + 20 * u, -0.6], [pr.x + pr.w - 20 * u, 0.6]]) {
          ctx.save();
          ctx.translate(x, pr.y - 6 * u);
          ctx.rotate(rot);
          ctx.fillStyle = "rgba(255,246,214,.85)";
          ctx.fillRect(-60 * u, -16 * u, 120 * u, 32 * u);
          ctx.restore();
        }
        ctx.restore();
      }
      // ransom-note letters: each one in its own box, font and colour
      const ransom = (s, cx, cy, maxW, maxH) => {
        let ls = lines(s.trim() || " ");
        if (ls.length === 1 && graphemes(ls[0]).length > 9 && ls[0].includes(" ")) {
          const w = ls[0].split(" "), half = ls[0].length / 2;
          let best = 1, bd = 1e9, acc = 0;
          for (let i = 1; i < w.length; i++) {
            acc += w[i - 1].length + 1;
            if (Math.abs(acc - half) < bd) {
              bd = Math.abs(acc - half);
              best = i;
            }
          }
          ls = [w.slice(0, best).join(" "), w.slice(best).join(" ")];
        }
        const POOL = [["anton", 400, false], ["bodoni", 800, false], ["archivo", 400, false], ["mono", 700, false], ["hand", 400, false], ["bodoni", 700, true]];
        const BG = ["#ffffff", "#141414", a, "#ffd84d", "#efe9dc", "#9fd3ff"];
        const s0 = 100;
        const rows = ls.map((l, li) => graphemes(l).map((ch, i) => {
          const r = rng(1000 + li * 97 + i * 13);
          const f = POOL[(r() * POOL.length) | 0], bg = BG[(r() * BG.length) | 0], sc = 0.86 + r() * 0.28;
          setFont(ctx, f[0], s0 * sc, f[1], f[2]);
          const sp = !ch.trim();
          return {
            ch, f, bg, sc, sp, w: sp ? s0 * 0.35 : width(ctx, ch) + s0 * sc * 0.28, rot: (r() - 0.5) * 0.2, dy: (r() - 0.5) * 0.12,
            fg: bg === "#141414" || bg === a ? "#ffffff" : r() < 0.3 ? a : "#141414",
          };
        }));
        const gap = s0 * 0.05;
        const lw = rows.map((row) => row.reduce((n, c) => n + c.w + gap, -gap));
        const k = Math.min(maxW / Math.max(1, ...lw), maxH / (rows.length * s0 * 1.3));
        rows.forEach((row, li) => {
          let x = cx - (lw[li] * k) / 2;
          const y = cy - ((rows.length - 1) * s0 * 1.3 * k) / 2 + li * s0 * 1.3 * k;
          for (const c of row) {
            const w = c.w * k, sz = s0 * c.sc * k;
            if (!c.sp) {
              ctx.save();
              ctx.translate(x + w / 2, y + c.dy * s0 * k);
              ctx.rotate(c.rot);
              ctx.shadowColor = "rgba(0,0,0,.25)";
              ctx.shadowBlur = 6 * u;
              ctx.shadowOffsetY = 3 * u;
              ctx.fillStyle = c.bg;
              ctx.fillRect(-w / 2, -sz * 0.62, w, sz * 1.24);
              ctx.shadowColor = "transparent";
              text(ctx, c.ch, 0, sz * 0.04, { fam: c.f[0], size: sz, w: c.f[1], it: c.f[2], color: c.fg, align: "center", base: "middle" });
              ctx.restore();
            }
            x += w + gap * k;
          }
        });
      };
      ransom(T.title, W / 2, H * 0.86, W * 0.9, H * 0.2);
      const ss = fit(ctx, T.sub, "hand", 400, W * 0.5, 46 * u);
      ctx.save();
      ctx.translate(W * 0.06, H * 0.1);
      ctx.rotate(-0.06);
      text(ctx, T.sub, 0, 0, { fam: "hand", size: ss, color: "#141414" });
      ctx.restore();
      const tr = Math.min(W, H) * 0.075, tx = W * 0.87, ty = H * 0.1;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(0.2);
      ctx.fillStyle = "#141414";
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, 7);
      ctx.fill();
      const tl = lines(T.tag);
      const tsz = Math.min(fit(ctx, tl, "anton", 400, tr * 1.3, tr * 0.6), (tr * 1.3) / tl.length);
      text(ctx, T.tag, 0, -((tl.length - 1) * tsz * 0.95) / 2 + tsz * 0.36, { fam: "anton", size: tsz, color: "#ffd84d", align: "center", lh: 0.95 });
      ctx.restore();
      return t;
    },
  };

  /* ---------------- 18. Chrome: Y2K gradient, chrome letters, bubble frame ---------------- */
  const chromeText = (ctx, tl, x, y, size, lh = 0.95) => {
    tl.forEach((l, i) => {
      const yy = y + i * size * lh;
      const gr = ctx.createLinearGradient(0, yy - size * 0.8, 0, yy + size * 0.05);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.42, "#b9c4dc");
      gr.addColorStop(0.5, "#4a5370");
      gr.addColorStop(0.58, "#c3cde2");
      gr.addColorStop(0.85, "#ffffff");
      gr.addColorStop(1, "#8f9ab4");
      const o = { fam: "archivo", size, align: "center" };
      text(ctx, l, x, yy + size * 0.03, { ...o, color: "#262b45", stroke: "#262b45", lw: size * 0.1 });
      text(ctx, l, x, yy, { ...o, color: gr, stroke: "#ffffff", lw: size * 0.025 });
    });
  };
  const chrome = {
    id: "chrome", cat: "fun", name: "Chrome", th: "Y2K ไล่สีพาสเทล ตัวอักษรโครเมียม", a: "#7a5cff",
    fields: [
      { k: "title", l: "คำโครเมียม", d: "HYPER\nBLUE", m: 1 },
      { k: "kick", l: "ป้ายแคปซูล", d: "2026 COLLECTION" },
      { k: "foot", l: "บรรทัดล่าง", d: "DIGITAL DREAMS ONLY" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      const gr = ctx.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, mix(a, "#ffffff", 0.1));
      gr.addColorStop(0.55, mix(a, "#ffc4ec", 0.55));
      gr.addColorStop(1, "#eef6ff");
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
      const orb = (x, y, R, c) => {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, R);
        rg.addColorStop(0, rgba(c, 0.85));
        rg.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = rg;
        ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
      };
      orb(W * 0.12, H * 0.3, W * 0.45, "#ffffff");
      orb(W * 0.9, H * 0.6, W * 0.5, hsl(a, { h: -50, l: 0.75, s: 1 }));
      orb(W * 0.25, H * 0.86, W * 0.4, hsl(a, { h: 60, l: 0.82, s: 1 }));
      // perspective grid floor
      const hz = H * 0.64;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, hz, W, H - hz);
      ctx.clip();
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      for (let i = -12; i <= 12; i++) {
        ctx.moveTo(W / 2, hz);
        ctx.lineTo(W / 2 + i * W * 0.16, H);
      }
      for (let i = 1; i < 12; i++) {
        const y = hz + (H - hz) * Math.pow(i / 11, 1.8);
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      ctx.restore();
      const tl = lines(T.title);
      const ts = Math.min(fit(ctx, tl, "archivo", 400, W * 0.92, H * 0.17), (H * 0.38) / (tl.length * 0.95));
      let t;
      if (P.cut) {
        chromeText(ctx, tl, W / 2, H * 0.05 + ts * 0.85, ts);
        t = tf(P, S, full(W, H), { tx: 0.5, ty: 0.05 + (ts * 0.95 * tl.length) / H + 0.14, k: 0.9, clamp: "bottom" });
        const cs = memo(K + "ch-c", () => grade(shot(P.cut, t, W, H), 1.2, 1.08, 6));
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.drawImage(memo(K + "ch-g", () => glow(dilate(cs, 5 * u, "#ffffff"), 14 * u)), 0, 0);
        ctx.restore();
        ctx.drawImage(cs, 0, 0);
      } else {
        const b = { x: W * 0.1, y: H * 0.08, w: W * 0.8, h: H * 0.66 };
        t = tf(P, S, b, { ty: 0.32 });
        ctx.save();
        ctx.shadowColor = rgba(mix(a, "#000000", 0.5), 0.35);
        ctx.shadowBlur = 40 * u;
        ctx.shadowOffsetY = 16 * u;
        ctx.fillStyle = "#fff";
        rrect(ctx, b.x - 12 * u, b.y - 12 * u, b.w + 24 * u, b.h + 24 * u, 72 * u);
        ctx.fill();
        ctx.restore();
        ctx.save();
        rrect(ctx, b.x, b.y, b.w, b.h, 60 * u);
        ctx.clip();
        ctx.drawImage(memo(K + "ch-p", () => grade(shot(P.img, t, W, H), 1.2, 1.08, 6)), 0, 0);
        const gl = ctx.createLinearGradient(b.x, b.y, b.x + b.w * 0.6, b.y + b.h * 0.5);
        gl.addColorStop(0, "rgba(255,255,255,.55)");
        gl.addColorStop(0.35, "rgba(255,255,255,.08)");
        gl.addColorStop(0.36, "rgba(255,255,255,0)");
        ctx.fillStyle = gl;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.restore();
        chromeText(ctx, tl, W / 2, H * 0.83 - ts * 0.95 * (tl.length - 1), ts);
      }
      // capsule label and footer
      setFont(ctx, "narrow", 24 * u, 700);
      track(ctx, 4 * u);
      const kw = width(ctx, T.kick);
      track(ctx, 0);
      const py = H * 0.885;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,.15)";
      ctx.shadowBlur = 12 * u;
      ctx.fillStyle = "#fff";
      rrect(ctx, W / 2 - kw / 2 - 26 * u, py - 30 * u, kw + 52 * u, 50 * u, 25 * u);
      ctx.fill();
      ctx.restore();
      text(ctx, T.kick, W / 2, py + 4 * u, { fam: "narrow", size: 24 * u, w: 700, color: a, align: "center", tr: 4 * u });
      ctx.save();
      if (P.cut) {
        ctx.shadowColor = "rgba(0,0,0,.6)";
        ctx.shadowBlur = 8 * u;
      }
      text(ctx, T.foot, W / 2, H * 0.965, { fam: "narrow", size: 18 * u, w: 700, color: P.cut ? "#ffffff" : mix(a, "#000000", 0.55), align: "center", tr: 6 * u });
      ctx.restore();
      ctx.save();
      ctx.shadowColor = "rgba(255,255,255,.95)";
      ctx.shadowBlur = 14 * u;
      const r = rng(31);
      for (const [x, y] of [[0.1, 0.42], [0.9, 0.3], [0.85, 0.72], [0.14, 0.7], [0.62, 0.05]]) sparkle(ctx, W * x, H * y, (16 + r() * 22) * u, "#fff");
      ctx.restore();
      return t;
    },
  };

  /* ---------------- 19. Slice: photo cut in shifted strips ---------------- */
  const slice = {
    id: "slice", cat: "color", name: "Slice", th: "ภาพหั่นเป็นแถบ เลื่อนขึ้นลง", a: "#ff5a1f",
    fields: [
      { k: "title", l: "คำใหญ่", d: "SHIFT" },
      { k: "kick", l: "ป้ายซ้ายบน", d: "MOVE THE LINE" },
      { k: "foot", l: "ป้ายขวาบน", d: "VISUAL STUDY No. 07" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      fill(ctx, W, H, a);
      const t = tf(P, S, full(W, H), { ty: 0.36, k: 1.12 });
      const sh = memo(K + "sl-s", () => grade(shot(P.img, t, W, H), 0.95, 1.1, 0));
      const du = memo(K + "sl-d" + a, () => duo(sh, mix(a, "#000000", 0.75), mix(a, "#ffffff", 0.6), 1.25, 4));
      const n = 7, sw = W / n, r = rng(23);
      const fr = rOf(t, regions(P).face);
      for (let i = 0; i < n; i++) {
        let dy = (i % 2 ? 1 : -1) * (0.025 + r() * 0.05) * H;
        if (fr.x < (i + 1) * sw && fr.x + fr.w > i * sw) dy *= 0.35;
        ctx.drawImage(i % 3 === 1 ? du : sh, i * sw, 0, sw, H, i * sw, dy, sw, H);
      }
      ctx.fillStyle = a;
      for (let i = 1; i < n; i++) ctx.fillRect(i * sw - 2 * u, 0, 4 * u, H);
      const ts = fit(ctx, T.title, "archivo", 400, W * 0.92, H * 0.2);
      blend(ctx, "difference", () => text(ctx, T.title, W / 2, H * 0.94, { fam: "archivo", size: ts, color: "#ffffff", align: "center" }));
      tag(ctx, T.kick, W * 0.05, H * 0.05 + 22 * u, { fam: "narrow", size: 22 * u, w: 700, color: "#fff", tr: 3 * u }, "#111", 10 * u);
      tag(ctx, T.foot, W * 0.95, H * 0.05 + 22 * u, { fam: "narrow", size: 22 * u, w: 700, color: "#111", tr: 3 * u, align: "right" }, "#fff", 10 * u);
      return t;
    },
  };

  /* ---------------- 20. Echo: stacked after-images ---------------- */
  const echo = {
    id: "echo", cat: "color", name: "Echo", th: "เงาซ้อนหลายชั้น ตัวอักษรเส้นโปร่ง", a: "#2f5bff",
    fields: [
      { k: "title", l: "คำใหญ่", d: "ECHO" },
      { k: "kick", l: "หัวข้อเล็ก", d: "REPEAT AFTER ME" },
      { k: "foot", l: "บรรทัดล่าง", d: "SOUND / VISION / MOTION" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t;
      fill(ctx, W, H, mix(a, "#ffffff", 0.9));
      const ts = fit(ctx, T.title, "anton", 400, W * 0.92, H * 0.24);
      for (let i = 0; i < 3; i++)
        text(ctx, T.title, W / 2, H * 0.04 + ts * 0.88 + i * ts * 0.82, { fam: "anton", size: ts, color: i ? "none" : a, stroke: a, lw: 3 * u, align: "center", alpha: 1 - i * 0.3 });
      let t;
      const steps = 4;
      if (P.cut) {
        t = tf(P, S, full(W, H), { tx: 0.62, ty: H / W < 1.2 ? 0.54 : 0.42, k: 0.92, clamp: "bottom" });
        const cs = memo(K + "ec-c", () => shot(P.cut, t, W, H));
        ctx.drawImage(memo(K + "ec-e" + a, () => {
          const o = cv(W, H), x = g(o);
          for (let i = steps; i >= 1; i--) {
            x.globalAlpha = 1 - i * 0.15;
            x.drawImage(solid(cs, mix(a, "#ffffff", (i - 1) * 0.2)), -i * W * 0.075, -i * H * 0.012);
          }
          return o;
        }), 0, 0);
        ctx.drawImage(memo(K + "ec-g", () => grade(cs, 1.05, 1.1, 0)), 0, 0);
      } else {
        const r = { x: W * 0.34, y: H * 0.3, w: W * 0.58, h: H * 0.6 };
        t = tf(P, S, r, { ty: 0.32 });
        const sh = memo(K + "ec-s", () => grade(shot(P.img, t, W, H), 1.05, 1.1, 0));
        const du = memo(K + "ec-d" + a, () => duo(sh, mix(a, "#000000", 0.6), mix(a, "#ffffff", 0.7), 1.2, 0));
        for (let i = steps; i >= 1; i--) {
          const dx = -i * W * 0.065, dy = -i * H * 0.03;
          const rr = { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h };
          ctx.save();
          ctx.globalAlpha = 1 - i * 0.17;
          clip(ctx, rr, () => ctx.drawImage(du, dx, dy));
          ctx.restore();
          rect(ctx, rr, null, "#fff", 3 * u);
        }
        clip(ctx, r, () => ctx.drawImage(sh, 0, 0));
        rect(ctx, r, null, "#fff", 4 * u);
      }
      tag(ctx, T.kick, W * 0.05, H * 0.9, { fam: "archivo", size: 30 * u, color: "#fff", tr: 1 * u }, a, 12 * u);
      tag(ctx, T.foot, W * 0.05, H * 0.9 + 50 * u, { fam: "narrow", size: 19 * u, w: 700, color: "#111", tr: 3 * u }, "#fff", 10 * u);
      return t;
    },
  };

  /* ---------------- 21. Swiss: grid, big number, colour disc ---------------- */
  const swiss = {
    id: "swiss", cat: "mag", name: "Swiss", th: "กริดสวิส ตัวเลขใหญ่ วงกลมสี", a: "#e63312",
    fields: [
      { k: "num", l: "ตัวเลขใหญ่", d: "04" },
      { k: "title", l: "หัวเรื่อง", d: "form\nfollows\nfeeling", m: 1 },
      { k: "body", l: "คำบรรยาย", d: "An exhibition of quiet confidence: denim, silver and the space between.", m: 1 },
      { k: "foot", l: "บรรทัดล่าง", d: "GALLERY BLUE · 18.12.26 – 31.01.27" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t, ink = "#141414";
      fill(ctx, W, H, "#f3f1ec");
      const m = W * 0.06, cw = (W - 2 * m) / 6;
      const ph = { x: m + cw * 2, y: m, w: cw * 4, h: H * 0.58 - m };
      const t = tf(P, S, ph, { ty: 0.32, face: 0.34 });
      clip(ctx, ph, () => ctx.drawImage(memo(K + "sw-p", () => gray(shot(P.img, t, W, H), 1.3, 4)), 0, 0));
      blend(ctx, "multiply", () => {
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.arc(ph.x, ph.y + ph.h, cw * 1.45, 0, 7);
        ctx.fill();
      });
      const ns = fit(ctx, T.num, "archivo", 400, cw * 2 - 16 * u, 260 * u, false, -0.04);
      text(ctx, T.num, m, m + ns * 0.74, { fam: "archivo", size: ns, color: a, tr: -ns * 0.04 });
      vtext(ctx, "EXHIBITION / " + new Date().getFullYear(), m + 8 * u, m + ns + 30 * u, 1, { fam: "narrow", size: 18 * u, w: 700, color: ink, tr: 4 * u, base: "top" });
      const ry = H * 0.62;
      ctx.fillStyle = ink;
      ctx.fillRect(m, ry, W - 2 * m, 2 * u);
      const tl = lines(T.title);
      const ts = Math.min(fit(ctx, tl, "archivo", 400, cw * 4 - 20 * u, 120 * u), (H * 0.3 - 40 * u) / (tl.length * 0.92));
      text(ctx, T.title, m, ry + 26 * u + ts * 0.78, { fam: "archivo", size: ts, color: ink, lh: 0.92, tr: -ts * 0.02 });
      text(ctx, T.body, m + cw * 4 + 10 * u, ry + 46 * u, { fam: "narrow", size: 22 * u, w: 500, color: ink, maxW: cw * 2 - 10 * u, lh: 1.3 });
      ctx.fillStyle = a;
      ctx.fillRect(m + cw * 4 + 10 * u, ry + 14 * u, 40 * u, 8 * u);
      text(ctx, T.foot, m, H - m * 0.55, { fam: "narrow", size: 17 * u, w: 700, color: ink, tr: 3 * u });
      return t;
    },
  };

  /* ---------------- 22. Gazette: newspaper front page ---------------- */
  const FILLER = [
    "Witnesses describe a calm figure moving through the evening crowd, dressed entirely in indigo denim, silver rings catching the street lights.",
    "Shop owners on the avenue reported a sudden rise in requests for wide-leg jumpsuits within hours of the first sighting.",
    "Stylists across the city are now asking the same question: who is he, and where did he find that jacket?",
    "Rain did nothing to slow him down. By midnight, photographs had spread to every corner of the internet.",
    "Fashion editors say the look is simple: one colour, clean lines and confidence that cannot be bought.",
    "Our reporter followed him for three blocks before losing sight of him near the river.",
    "Experts now predict that denim will dominate the coming season, from the runway to the night market.",
  ];
  const gazette = {
    id: "gazette", cat: "print", name: "Gazette", th: "หน้าหนึ่งหนังสือพิมพ์ ภาพฮาล์ฟโทน", a: "#c8102e",
    fields: [
      { k: "title", l: "หัวหนังสือพิมพ์", d: "The Daily Denim" },
      { k: "head", l: "พาดหัวข่าว", d: "MAN IN BLUE TAKES OVER THE CITY", m: 1 },
      { k: "date", l: "บรรทัดวันที่", d: "FRIDAY 18 DECEMBER 2026 · No. 4,102 · 20 BAHT" },
      { k: "cap", l: "คำบรรยายภาพ", d: "Seen downtown in head-to-toe indigo. He declined to comment and simply walked on.", m: 1 },
      { k: "stamp", l: "ตราประทับ", d: "EXCLUSIVE" },
    ],
    draw(ctx, W, H, P, S, K) {
      const u = W / 1080, a = S.a, T = S.t, ink = "#161514", paper = "#eeeae0";
      fill(ctx, W, H, paper);
      const m = W * 0.05;
      const rule = (y, h) => {
        ctx.fillStyle = ink;
        ctx.fillRect(m, y, W - 2 * m, h);
      };
      const ms = fit(ctx, T.title, "bodoni", 800, W - 2 * m, 130 * u);
      let y = m + ms * 0.78;
      text(ctx, T.title, W / 2, y, { fam: "bodoni", size: ms, w: 800, color: ink, align: "center" });
      y += ms * 0.24;
      rule(y, 3 * u);
      rule(y + 7 * u, 1 * u);
      y += 34 * u;
      text(ctx, T.date, W / 2, y, { fam: "narrow", size: 18 * u, w: 600, color: ink, align: "center", tr: 2 * u });
      y += 14 * u;
      rule(y, 1 * u);
      rule(y + 5 * u, 3 * u);
      y += 14 * u;
      let hs = 96 * u, hl = [];
      for (; hs > 36 * u; hs -= 4 * u) {
        setFont(ctx, "bodoni", hs, 800);
        hl = wrap(ctx, T.head, W - 2 * m);
        if (hl.length <= 3) break;
      }
      for (const l of hl) {
        y += hs * 0.95;
        text(ctx, l, W / 2, y, { fam: "bodoni", size: hs, w: 800, color: ink, align: "center" });
      }
      y += hs * 0.32;
      const gap = 30 * u, colW = (W - 2 * m - gap) * 0.36;
      const ph = { x: m, y, w: W - 2 * m - colW - gap, h: Math.max(120 * u, H - y - m - 70 * u) };
      const t = tf(P, S, ph, { ty: 0.3, face: 0.28 });
      clip(ctx, ph, () => ctx.drawImage(memo(K + "ga-h", () => halftone(gray(shot(P.img, t, W, H), 1.2, 16), { cell: 5.5 * u * S.dots, ink, paper, gamma: 1 })), 0, 0));
      rect(ctx, ph, null, ink, 1.5 * u);
      text(ctx, T.cap, ph.x, ph.y + ph.h + 26 * u, { fam: "bodoni", size: 19 * u, it: true, color: ink, maxW: ph.w, lh: 1.25 });
      // text column
      const cx0 = ph.x + ph.w + gap;
      ctx.fillStyle = ink;
      ctx.fillRect(cx0 - gap / 2, ph.y, 1 * u, H - m - ph.y);
      let ty = ph.y + 22 * u;
      text(ctx, "CITY / STYLE", cx0, ty, { fam: "narrow", size: 17 * u, w: 700, color: a, tr: 3 * u });
      ty += 32 * u;
      const fs = 17 * u, lh = fs * 1.34;
      setFont(ctx, "bodoni", fs, 400);
      outer: for (let n = 0; ; n++) {
        const para = wrap(ctx, FILLER[n % FILLER.length], colW);
        for (const l of para) {
          if (ty > H - m) break outer;
          text(ctx, l, cx0, ty, { fam: "bodoni", size: fs, color: ink });
          ty += lh;
          setFont(ctx, "bodoni", fs, 400);
        }
        ty += lh * 0.45;
      }
      // red stamp over the photo
      if (T.stamp.trim()) {
        const ss = fit(ctx, T.stamp, "archivo", 400, ph.w * 0.5, 40 * u, false, 0.06);
        setFont(ctx, "archivo", ss, 400);
        track(ctx, ss * 0.06);
        const sw = width(ctx, T.stamp);
        track(ctx, 0);
        ctx.save();
        ctx.translate(ph.x + ph.w - sw / 2 - 50 * u, ph.y + 70 * u);
        ctx.rotate(-0.12);
        ctx.globalCompositeOperation = "multiply";
        ctx.strokeStyle = a;
        ctx.lineWidth = 4 * u;
        ctx.strokeRect(-sw / 2 - 18 * u, -ss * 0.95, sw + 36 * u, ss * 1.5);
        ctx.lineWidth = 1.5 * u;
        ctx.strokeRect(-sw / 2 - 11 * u, -ss * 0.95 + 7 * u, sw + 22 * u, ss * 1.5 - 14 * u);
        text(ctx, T.stamp, 0, ss * 0.36, { fam: "archivo", size: ss, color: a, align: "center", tr: ss * 0.06 });
        ctx.restore();
      }
      return t;
    },
  };

  return [pop, neon, snap, glitch, cinema, riso, collage, chrome, slice, echo, swiss, gazette];
})());
