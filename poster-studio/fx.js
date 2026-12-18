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

  /* LRU of heavy layers (halftone, duotone, blur), capped by total pixels */
  const store = new Map();
  let px = 0;
  const BUDGET = 26e6;
  const area = (v) => (v && v.width ? v.width * v.height : 0);
  const memo = (key, fn) => {
    if (store.has(key)) {
      const v = store.get(key);
      store.delete(key);
      store.set(key, v);
      return v;
    }
    const v = fn();
    store.set(key, v);
    px += area(v);
    while ((px > BUDGET || store.size > 260) && store.size > 1) {
      const k = store.keys().next().value;
      px -= area(store.get(k));
      store.delete(k);
    }
    return v;
  };
  const clearMemo = () => {
    store.clear();
    px = 0;
  };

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
  // hue 0..360, saturation and lightness 0..1
  const toHsl = (h) => {
    const [r, gg, b] = hex(h).map((v) => v / 255);
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    const hh = mx === r ? (gg - b) / d + (gg < b ? 6 : 0) : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    return [hh * 60, s, l];
  };
  const fromHsl = (h, s, l) => {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, gg, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return "#" + [r, gg, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
  };
  // shift a colour: o.h adds to the hue, o.s / o.l replace saturation / lightness
  const hsl = (h, o = {}) => {
    const [hh, s, l] = toHsl(h);
    return fromHsl(hh + (o.h || 0), o.s ?? s, o.l ?? l);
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
  // flat colour bands by brightness (pop art); keeps alpha
  const posterize = (c, cols, con = 1.2, br = 0) => {
    const C = cols.map(hex), n = C.length;
    return pix(c, (p) => {
      for (let i = 0; i < p.length; i += 4) {
        const v = ((lum(p[i], p[i + 1], p[i + 2]) - 128) * con + 128 + br) / 256;
        const q = C[v <= 0 ? 0 : v >= 1 ? n - 1 : (v * n) | 0];
        p[i] = q[0];
        p[i + 1] = q[1];
        p[i + 2] = q[2];
      }
    });
  };
  // overlay one colour into the shadows and another into the highlights
  const splitTone = (c, sh, hi, amt = 0.5) => {
    const A = hex(sh).map((v) => v / 255), B = hex(hi).map((v) => v / 255);
    return pix(c, (p) => {
      for (let i = 0; i < p.length; i += 4) {
        const l = lum(p[i], p[i + 1], p[i + 2]) / 255;
        const T = l < 0.5 ? A : B, w = amt * Math.min(1, Math.abs(l - 0.5) * 2.2 + 0.25);
        for (let k = 0; k < 3; k++) {
          const v = p[i + k] / 255, t = T[k];
          const o = v < 0.5 ? 2 * v * t : 1 - 2 * (1 - v) * (1 - t);
          p[i + k] = (v + (o - v) * w) * 255;
        }
      }
    });
  };
  // photo adjustments; o: b brightness, c contrast, s saturation, w warmth (-1..1), f fade (0..1)
  const adjust = (c, o) => {
    const br = (o.b || 0) * 70, con = Math.max(0.2, 1 + (o.c || 0) * 0.7), sat = Math.max(0, 1 + (o.s || 0));
    const wr = (o.w || 0) * 26, fd = (o.f || 0) * 80;
    return pix(c, (p) => {
      for (let i = 0; i < p.length; i += 4) {
        const l = lum(p[i], p[i + 1], p[i + 2]);
        for (let k = 0; k < 3; k++) {
          let v = l + (p[i + k] - l) * sat;
          v = (v - 128) * con + 128 + br;
          v += k === 0 ? wr : k === 2 ? -wr : wr * 0.2;
          p[i + k] = fd + v * (1 - fd / 255);
        }
      }
    });
  };
  // the shape of c (its alpha) filled with one colour
  const solid = (c, color) => {
    const o = cv(c.width, c.height), x = g(o);
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color;
    x.fillRect(0, 0, o.width, o.height);
    return o;
  };
  // the shape of c grown by r px, filled with one colour (sticker outlines, neon rings)
  // (worked out at half size: outlines don't need full detail, and it is 4x cheaper)
  const dilate = (c, r, color) => {
    const q = 0.5, w = Math.max(1, Math.round(c.width * q)), h = Math.max(1, Math.round(c.height * q));
    const o = cv(w, h), x = g(o);
    for (const [rr, off] of [[r * q, 0], [r * q * 0.55, 0.2]])
      for (let i = 0; i < 16; i++) {
        const an = (i / 16) * Math.PI * 2 + off;
        x.drawImage(c, Math.cos(an) * rr, Math.sin(an) * rr, w, h);
      }
    x.drawImage(c, 0, 0, w, h);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
    const f = cv(c.width, c.height), fx = g(f);
    fx.imageSmoothingQuality = "high";
    fx.drawImage(o, 0, 0, c.width, c.height);
    return f;
  };
  // red / green / blue channels pulled apart sideways
  const rgbSplit = (c, d) => {
    const W = c.width, H = c.height, o = cv(W, H), x = g(o);
    x.fillStyle = "#000";
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "lighter";
    [["#ff0000", -d], ["#00ff00", 0], ["#0000ff", d]].forEach(([col, dx]) => {
      const t = cv(W, H), tx = g(t);
      tx.drawImage(c, 0, 0);
      tx.globalCompositeOperation = "multiply";
      tx.fillStyle = col;
      tx.fillRect(0, 0, W, H);
      x.drawImage(t, dx, 0);
    });
    return o;
  };
  // soft glow: blurred copies added under the original
  const glow = (c, amt) => {
    const o = cv(c.width, c.height), x = g(o);
    const b1 = blur(c, Math.max(1.3, amt)), b2 = blur(c, Math.max(1.2, amt * 0.35));
    x.globalCompositeOperation = "lighter";
    x.drawImage(b1, 0, 0);
    x.drawImage(b1, 0, 0);
    x.drawImage(b2, 0, 0);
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

  /* ---------- whole-poster looks (drawn over any style) ---------- */
  const vignette = (ctx, W, H, a) => {
    const r = Math.hypot(W, H) / 2;
    const gr = ctx.createRadialGradient(W / 2, H * 0.45, r * 0.32, W / 2, H / 2, r);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, `rgba(0,0,0,${0.85 * a})`);
    ctx.save();
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };
  const leak = (ctx, W, H, a, seed = 3) => {
    const r = rng(seed);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const spots = [[r() < 0.5 ? 0 : W, r() * H * 0.35, "#ff5a1f"], [W * (0.65 + r() * 0.35), H * (0.72 + r() * 0.28), "#ffc533"], [0, H * (0.35 + r() * 0.35), "#ff2d75"]];
    for (const [x, y, c] of spots) {
      const R = W * (0.5 + r() * 0.3);
      const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, rgba(c, 0.8 * a));
      gr.addColorStop(0.5, rgba(c, 0.28 * a));
      gr.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  };
  const dust = (ctx, W, H, seed = 9) => {
    const r = rng(seed), u = W / 1080;
    ctx.save();
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = r() < 0.6 ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.4)";
      const s = (0.6 + r() * 2.2) * u;
      ctx.beginPath();
      ctx.ellipse(r() * W, r() * H, s, s * (0.4 + r()), r() * 3, 0, 7);
      ctx.fill();
    }
    ctx.lineWidth = 1.3 * u;
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = r() < 0.5 ? "rgba(255,255,255,.45)" : "rgba(0,0,0,.35)";
      const x = r() * W, y = r() * H, j = () => (r() - 0.5) * 90 * u;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + j(), y + j(), x + j(), y + j(), x + j(), y + j());
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = r() * W;
      ctx.strokeStyle = "rgba(255,255,255,.22)";
      ctx.lineWidth = (0.8 + r()) * u;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (r() - 0.5) * 24 * u, H);
      ctx.stroke();
    }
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
    hand: "'Permanent Marker', Mali, 'Comic Sans MS', cursive",
    mono: "'Space Mono', 'IBM Plex Sans Thai', 'Courier New', monospace",
    script: "Pacifico, Mali, 'Brush Script MT', cursive",
  };
  // the person can swap every display face for one of their choice; body faces stay
  const DISPLAY = new Set(["anton", "bodoni", "archivo", "thin", "hand", "mono", "script"]);
  let over = null;
  const useFont = (f) => {
    over = f && F[f] ? f : null;
  };
  const hasLS = "letterSpacing" in CanvasRenderingContext2D.prototype;
  const setFont = (ctx, fam, size, w = 400, it = false) => {
    const k = over && DISPLAY.has(fam) ? over : fam;
    ctx.font = `${it ? "italic " : ""}${w} ${Math.max(1, size)}px ${F[k] || k}`;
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
  // user-perceived characters (keeps Thai vowels and tone marks with their consonant)
  const gseg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "grapheme" }) : null;
  const graphemes = (s) => (gseg ? [...gseg.segment(s)].map((x) => x.segment) : Array.from(s));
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
  // rounded rectangle path
  const rrect = (ctx, x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  // rectangle path with ragged, torn-paper edges
  const torn = (ctx, r, seed, amp) => {
    const rr = rng(seed), step = Math.max(4, amp * 2.8), pts = [];
    const edge = (x0, y0, x1, y1) => {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step));
      const nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
      for (let i = 0; i < n; i++) {
        const t = i / n, j = (rr() - 0.5) * amp * 2;
        pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
      }
    };
    edge(r.x, r.y, r.x + r.w, r.y);
    edge(r.x + r.w, r.y, r.x + r.w, r.y + r.h);
    edge(r.x + r.w, r.y + r.h, r.x, r.y + r.h);
    edge(r.x, r.y + r.h, r.x, r.y);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
  };
  // starburst path with n points; k = inner radius share
  const burst = (ctx, cx, cy, R, n, k = 0.72, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? R * k : R, a = rot + (i * Math.PI) / n;
      const p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      i ? ctx.lineTo(...p) : ctx.moveTo(...p);
    }
    ctx.closePath();
  };
  // tiled dot pattern over a rect
  const dots = (ctx, r, color, step) => {
    step = Math.max(3, Math.round(step));
    const t = cv(step, step), x = g(t);
    x.fillStyle = color;
    x.beginPath();
    x.arc(step / 2, step / 2, step * 0.28, 0, 7);
    x.fill();
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.fillStyle = ctx.createPattern(t, "repeat");
    ctx.fillRect(0, 0, r.w, r.h);
    ctx.restore();
  };
  // sparkles near the edges, kept off the middle of the poster
  const sparkles = (ctx, W, H, seed = 5) => {
    const r = rng(seed), u = W / 1080;
    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,.95)";
    ctx.shadowBlur = 16 * u;
    for (const [fx, fy] of [[0.1, 0.1], [0.88, 0.14], [0.07, 0.5], [0.93, 0.58], [0.18, 0.88], [0.84, 0.9], [0.5, 0.05], [0.3, 0.2]]) {
      if (r() < 0.22) continue;
      sparkle(ctx, W * (fx + (r() - 0.5) * 0.06), H * (fy + (r() - 0.5) * 0.04), (14 + r() * 30) * u, "#fff");
    }
    ctx.restore();
  };
  // orange date imprint, like an old point-and-shoot
  const stamp = (ctx, W, H, s) => {
    const u = W / 1080;
    ctx.save();
    ctx.shadowColor = "rgba(255,110,20,.9)";
    ctx.shadowBlur = 12 * u;
    text(ctx, s, W - 46 * u, H - 42 * u, { fam: "mono", size: 40 * u, w: 700, color: "#ff8f2e", align: "right", tr: 2 * u });
    ctx.restore();
  };

  return {
    cv, g, memo, clearMemo, rng, hex, rgba, mix, toHsl, fromHsl, hsl, place, pt, shot, regions, rOf, crop,
    gray, duo, grade, blur, smear, halftone, tint, grain, posterize, splitTone, adjust, solid, dilate, rgbSplit, glow,
    vignette, leak, dust, sparkles, stamp,
    F, useFont, setFont, track, width, fit, wrap, graphemes, text, vtext, sparkle, star, barcode, rect, clip,
    rrect, torn, burst, dots,
  };
})();
