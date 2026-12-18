/* Poster Lab: drawing and photo effects shared by every template. */
"use strict";
const FX = (() => {
  const cv = (w, h) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  const g = (c) => c.getContext("2d", { willReadFrequently: false });

  /* small LRU of heavy layers (halftone, duotone, blur) */
  const store = new Map();
  const memo = (key, fn) => {
    if (store.has(key)) {
      const v = store.get(key);
      store.delete(key);
      store.set(key, v);
      return v;
    }
    const v = fn();
    store.set(key, v);
    while (store.size > 60) store.delete(store.keys().next().value);
    return v;
  };
  const clearMemo = () => store.clear();

  /* seeded random */
  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const hex = (h) => {
    h = h.replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgba = (h, a) => {
    const [r, gg, b] = hex(h);
    return `rgba(${r},${gg},${b},${a})`;
  };
  const mix = (h1, h2, t) => {
    const a = hex(h1), b = hex(h2);
    return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
  };

  /* ---------- placing the photo ---------- */
  // Cover-fit image P into rect r, putting the eye line at (tx,ty) of the rect.
  const place = (P, r, o = {}) => {
    const z = o.z || 1;
    let s = Math.max(r.w / P.w, r.h / P.h) * (o.k || 1);
    // o.face: make the face at least this share of the rect width (up to 2.2x cover)
    if (o.face) s = Math.max(s, Math.min(s * 2.2, (o.face * r.w) / (P.face.w * P.w)));
    s *= z;
    const fx = P.face.x * P.w, fy = P.face.y * P.h;
    let x = r.x + r.w * (o.tx ?? 0.5) - fx * s;
    let y = r.y + r.h * (o.ty ?? 0.3) - fy * s;
    // clamp: true = cover the rect, "y" = cover vertically, "bottom" = only keep the photo's bottom edge off-canvas
    const c = o.clamp ?? true;
    if (c === true) x = Math.min(r.x, Math.max(r.x + r.w - P.w * s, x));
    if (c === true || c === "y") y = Math.min(r.y, Math.max(r.y + r.h - P.h * s, y));
    if (c === "bottom") y = Math.max(r.y + r.h - P.h * s, y);
    x += o.dx || 0;
    y += o.dy || 0;
    return { x, y, s };
  };
  // image-space point -> canvas
  const pt = (t, ix, iy) => [t.x + ix * t.s, t.y + iy * t.s];

  // Render the source (image or cutout) under transform t into a canvas of size W x H.
  const shot = (src, t, W, H) => {
    const c = cv(W, H);
    const x = g(c);
    x.imageSmoothingQuality = "high";
    x.drawImage(src, t.x, t.y, src.width * t.s, src.height * t.s);
    return c;
  };

  /* face regions in image pixels */
  const regions = (P) => {
    const f = P.face, fw = f.w * P.w;
    const ex = f.x * P.w, ey = f.y * P.h, my = (f.my ?? f.y + (0.62 * fw) / P.h) * P.h, mx = (f.mx ?? f.x) * P.w;
    return {
      fw,
      eyes: { cx: ex, cy: ey, w: fw * 1.05, h: fw * 0.3 },
      eyeL: { cx: ex - fw * 0.21, cy: ey, w: fw * 0.42, h: fw * 0.22 },
      eyeR: { cx: ex + fw * 0.21, cy: ey, w: fw * 0.42, h: fw * 0.22 },
      lips: { cx: mx, cy: my, w: fw * 0.62, h: fw * 0.26 },
      face: { cx: (ex + mx) / 2, cy: (ey + my) / 2, w: fw * 1.45, h: fw * 1.45 },
      head: { cx: ex, cy: ey - fw * 0.05, w: fw * 2.1, h: fw * 2.4 },
      body: { cx: ex, cy: Math.min(P.h - fw * 1.6, ey + fw * 2.4), w: fw * 3, h: fw * 3.2 },
    };
  };
  // canvas rect of an image region under transform t
  const rOf = (t, q) => ({ x: t.x + (q.cx - q.w / 2) * t.s, y: t.y + (q.cy - q.h / 2) * t.s, w: q.w * t.s, h: q.h * t.s });

  // draw an image region q (image px) cover-fitted into dest rect d
  const crop = (ctx, src, q, d, zoom = 1) => {
    const ar = d.w / d.h;
    let w = q.w / zoom, h = q.h / zoom;
    if (w / h > ar) w = h * ar; else h = w / ar;
    let sx = q.cx - w / 2, sy = q.cy - h / 2;
    sx = Math.max(0, Math.min(src.width - w, sx));
    sy = Math.max(0, Math.min(src.height - h, sy));
    ctx.drawImage(src, sx, sy, w, h, d.x, d.y, d.w, d.h);
  };

  /* ---------- pixel effects ---------- */
  const pix = (c, f) => {
    const o = cv(c.width, c.height);
    const x = g(o);
    x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, o.width, o.height);
    f(d.data);
    x.putImageData(d, 0, 0);
    return o;
  };
  const lum = (r, gg, b) => 0.299 * r + 0.587 * gg + 0.114 * b;
  const gray = (c, con = 1.15, br = 0) =>
    pix(c, (p) => {
      for (let i = 0; i < p.length; i += 4) {
        let v = (lum(p[i], p[i + 1], p[i + 2]) - 128) * con + 128 + br;
        v = v < 0 ? 0 : v > 255 ? 255 : v;
        p[i] = p[i + 1] = p[i + 2] = v;
      }
    });
  // map luminance onto a dark -> light colour ramp
  const duo = (c, dark, light, con = 1.2, br = 0) => {
    const a = hex(dark), b = hex(light);
    return pix(c, (p) => {
      for (let i = 0; i < p.length; i += 4) {
        let v = ((lum(p[i], p[i + 1], p[i + 2]) - 128) * con + 128 + br) / 255;
        v = v < 0 ? 0 : v > 1 ? 1 : v;
        p[i] = a[0] + (b[0] - a[0]) * v;
        p[i + 1] = a[1] + (b[1] - a[1]) * v;
        p[i + 2] = a[2] + (b[2] - a[2]) * v;
      }
    });
  };
  const grade = (c, sat = 1, con = 1, br = 0, tint = null, ta = 0) => {
    const t = tint ? hex(tint) : null;
    return pix(c, (p) => {
      for (let i = 0; i < p.length; i += 4) {
        const l = lum(p[i], p[i + 1], p[i + 2]);
        for (let k = 0; k < 3; k++) {
          let v = l + (p[i + k] - l) * sat;
          v = (v - 128) * con + 128 + br;
          if (t) v = v * (1 - ta) + t[k] * ta * (v / 255) * 1.6;
          p[i + k] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    });
  };
  // fast blur: shrink and grow twice
  const blur = (c, amt) => {
    let cur = c;
    for (let i = 0; i < 2; i++) {
      const s = cv(c.width / amt, c.height / amt);
      const sx = g(s);
      sx.imageSmoothingQuality = "high";
      sx.drawImage(cur, 0, 0, s.width, s.height);
      const o = cv(c.width, c.height);
      const ox = g(o);
      ox.imageSmoothingQuality = "high";
      ox.drawImage(s, 0, 0, o.width, o.height);
      cur = o;
    }
    return cur;
  };
  // horizontal smear for motion streaks
  const smear = (c, amt) => {
    const s = cv(c.width / amt, c.height);
    const sx = g(s);
    sx.imageSmoothingQuality = "high";
    sx.drawImage(c, 0, 0, s.width, s.height);
    const o = cv(c.width, c.height);
    const ox = g(o);
    ox.imageSmoothingQuality = "high";
    ox.drawImage(s, 0, 0, o.width, o.height);
    return o;
  };
  // halftone dots; transparent areas of the source get no dots
  const halftone = (c, o = {}) => {
    const cell = Math.max(2, o.cell || 8);
    const ang = ((o.angle ?? 45) * Math.PI) / 180;
    const W = c.width, H = c.height;
    const sw = Math.max(2, Math.ceil(W / (cell / 2))), sh = Math.max(2, Math.ceil(H / (cell / 2)));
    const s = cv(sw, sh);
    const sx = g(s);
    sx.imageSmoothingQuality = "high";
    sx.drawImage(c, 0, 0, sw, sh);
    const d = sx.getImageData(0, 0, sw, sh).data;
    const out = cv(W, H);
    const x = g(out);
    if (o.paper) {
      x.fillStyle = o.paper;
      x.fillRect(0, 0, W, H);
    }
    x.fillStyle = o.ink || "#111";
    const con = o.con ?? 1.15, gam = o.gamma ?? 1, inv = !!o.invert, mn = o.min ?? 0.04;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const R = Math.hypot(W, H) / 2 + cell, cx = W / 2, cy = H / 2;
    const rx = sw / W, ry = sh / H;
    x.beginPath();
    for (let v = -R; v <= R; v += cell) {
      for (let u = -R; u <= R; u += cell) {
        const px = cx + u * ca - v * sa, py = cy + u * sa + v * ca;
        if (px < -cell || py < -cell || px > W + cell || py > H + cell) continue;
        const ix = Math.min(sw - 1, Math.max(0, (px * rx) | 0)), iy = Math.min(sh - 1, Math.max(0, (py * ry) | 0));
        const k = (iy * sw + ix) * 4;
        const al = d[k + 3] / 255;
        if (al < 0.05) continue;
        let l = lum(d[k], d[k + 1], d[k + 2]) / 255;
        l = (l - 0.5) * con + 0.5;
        l = l < 0 ? 0 : l > 1 ? 1 : l;
        let dark = inv ? l : 1 - l;
        dark = Math.pow(dark, gam) * al;
        if (dark < mn) continue;
        const r = cell * 0.5 * Math.sqrt(dark) * 1.32;
        x.moveTo(px + r, py);
        x.arc(px, py, r, 0, 6.2832);
      }
    }
    x.fill();
    return out;
  };
  // fill shape keeping only where the source has alpha
  const tint = (c, color, mode = "multiply", a = 1) => {
    const o = cv(c.width, c.height);
    const x = g(o);
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = mode;
    x.globalAlpha = a;
    x.fillStyle = color;
    x.fillRect(0, 0, o.width, o.height);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "destination-in";
    x.drawImage(c, 0, 0);
    return o;
  };
  // grain overlay
  let grainTile = null;
  const grain = (ctx, W, H, a = 0.07) => {
    if (!grainTile) {
      grainTile = cv(180, 180);
      const x = g(grainTile);
      const d = x.createImageData(180, 180);
      const r = rng(7);
      for (let i = 0; i < d.data.length; i += 4) {
        const v = 128 + (r() - 0.5) * 200;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
        d.data[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = "overlay";
    const sc = Math.max(1, W / 1080);
    ctx.scale(sc, sc);
    ctx.fillStyle = ctx.createPattern(grainTile, "repeat");
    ctx.fillRect(0, 0, W / sc, H / sc);
    ctx.restore();
  };

  /* ---------- type ---------- */
  const F = {
    anton: "Anton, Kanit, 'Arial Narrow', sans-serif",
    bodoni: "'Bodoni Moda', 'Noto Serif Thai', Didot, Georgia, serif",
    archivo: "'Archivo Black', Kanit, 'Arial Black', sans-serif",
    narrow: "'Archivo Narrow', 'IBM Plex Sans Thai', 'Arial Narrow', sans-serif",
    thin: "'Big Shoulders Display', Kanit, 'Arial Narrow', sans-serif",
    sans: "'IBM Plex Sans Thai', Kanit, Arial, sans-serif",
  };
  const hasLS = "letterSpacing" in CanvasRenderingContext2D.prototype;
  const setFont = (ctx, fam, size, w = 400, it = false) => {
    ctx.font = `${it ? "italic " : ""}${w} ${Math.max(1, size)}px ${F[fam] || fam}`;
  };
  const track = (ctx, px) => {
    if (hasLS) ctx.letterSpacing = `${px}px`;
  };
  const width = (ctx, s) => ctx.measureText(s).width;
  // largest size (<= max) at which every line fits maxW
  const fit = (ctx, lines, fam, w, maxW, max, it = false, tr = 0) => {
    lines = [].concat(lines);
    setFont(ctx, fam, 100, w, it);
    track(ctx, tr * 100);
    const m = Math.max(1, ...lines.map((l) => width(ctx, l)));
    track(ctx, 0);
    return Math.min(max, (100 * maxW) / m);
  };
  const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
  const words = (s) => (seg ? [...seg.segment(s)].map((x) => x.segment) : s.split(/(\s+)/));
  // wrap text into lines no wider than maxW (keeps explicit line breaks)
  const wrap = (ctx, text, maxW) => {
    const out = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const w of words(para)) {
        const t = line + w;
        if (line.trim() && width(ctx, t.trimEnd()) > maxW) {
          out.push(line.trimEnd());
          line = w.trimStart();
        } else line = t;
      }
      out.push(line.trimEnd());
    }
    return out;
  };
  // draw text; o: {fam,size,w,it,color,align,base,tr,stroke,lw,lh,maxW,alpha}
  const text = (ctx, s, x, y, o = {}) => {
    ctx.save();
    setFont(ctx, o.fam || "sans", o.size || 24, o.w || 400, o.it);
    track(ctx, o.tr || 0);
    ctx.textAlign = o.align || "left";
    ctx.textBaseline = o.base || "alphabetic";
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    const lines = o.maxW ? wrap(ctx, s, o.maxW) : String(s).split("\n");
    const lh = (o.lh || 1.1) * (o.size || 24);
    lines.forEach((l, i) => {
      const yy = y + i * lh;
      if (o.stroke) {
        ctx.lineJoin = "round";
        ctx.strokeStyle = o.stroke;
        ctx.lineWidth = o.lw || 2;
        ctx.strokeText(l, x, yy);
      }
      if (o.color !== "none") {
        ctx.fillStyle = o.color || "#111";
        ctx.fillText(l, x, yy);
      }
    });
    ctx.restore();
    return lines.length * lh;
  };
  // text rotated: dir 1 = reads top->bottom, -1 = bottom->top
  const vtext = (ctx, s, x, y, dir, o) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((dir * Math.PI) / 2);
    text(ctx, s, 0, 0, o);
    ctx.restore();
  };

  /* ---------- shapes ---------- */
  const sparkle = (ctx, cx, cy, R, color, k = 0.18) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      const b = a + Math.PI / 4;
      const p = [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
      const q = [cx + Math.cos(b) * R * k, cy + Math.sin(b) * R * k];
      if (i === 0) ctx.moveTo(...p);
      else ctx.lineTo(...p);
      ctx.quadraticCurveTo(cx + Math.cos(b) * R * k * 0.4, cy + Math.sin(b) * R * k * 0.4, ...q);
      const a2 = a + Math.PI / 2;
      ctx.quadraticCurveTo(cx + Math.cos(b) * R * k * 0.4, cy + Math.sin(b) * R * k * 0.4, cx + Math.cos(a2) * R, cy + Math.sin(a2) * R);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  const star = (ctx, cx, cy, R, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? R * 0.42 : R;
      const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
      const p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      i ? ctx.lineTo(...p) : ctx.moveTo(...p);
    }
    ctx.closePath();
  };
  const barcode = (ctx, x, y, w, h, color = "#111", seed = 3, digits = true) => {
    const r = rng(seed);
    ctx.save();
    ctx.fillStyle = color;
    const bh = digits ? h * 0.78 : h;
    let cx = x;
    while (cx < x + w) {
      const bw = Math.max(1, (w / 95) * (1 + Math.floor(r() * 3)));
      if (r() > 0.42) ctx.fillRect(cx, y, Math.min(bw, x + w - cx), bh);
      cx += bw + Math.max(1, w / 95);
    }
    if (digits) {
      const n = Array.from({ length: 12 }, () => Math.floor(r() * 10)).join("");
      text(ctx, `${n[0]} ${n.slice(1, 6)} ${n.slice(6, 11)} ${n[11]}`, x + w / 2, y + h, {
        fam: "narrow", size: h * 0.18, color, align: "center", base: "bottom", tr: h * 0.02,
      });
    }
    ctx.restore();
  };
  const rect = (ctx, r, fill, stroke, lw = 2) => {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.strokeRect(r.x + lw / 2, r.y + lw / 2, r.w - lw, r.h - lw);
    }
  };
  const clip = (ctx, r, fn) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    fn();
    ctx.restore();
  };

  return {
    cv, g, memo, clearMemo, rng, hex, rgba, mix, place, pt, shot, regions, rOf, crop,
    gray, duo, grade, blur, smear, halftone, tint, grain,
    F, setFont, track, width, fit, wrap, text, vtext, sparkle, star, barcode, rect, clip,
  };
})();
