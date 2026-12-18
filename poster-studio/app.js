/* Poster Lab: editor UI, photos, face finding, background removal, history, export. */
"use strict";
{
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    return e;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const ASPECT = { "4:5": 1350, "3:4": 1440, "2:3": 1620, "9:16": 1920, "1:1": 1080 };
  const SWATCH = ["#d7262e", "#ff3d8b", "#ff6a1a", "#f2b705", "#0f8f6e", "#00b3c7", "#1f3cff", "#4338ff", "#7b3fe4", "#111111"];
  const CATS = [["all", "ทั้งหมด"], ["mag", "นิตยสาร"], ["print", "งานพิมพ์"], ["color", "สีจัด"], ["film", "ฟิล์มและแสง"], ["fun", "สนุก"]];
  // headline font choices: key into FX.F, Thai label
  const FONT_CHOICES = [["", "ตามสไตล์"], ["anton", "หนาแคบ"], ["archivo", "หนาเต็ม"], ["bodoni", "เซอริฟ"], ["thin", "สูงบาง"],
    ["hand", "ปากกาเมจิก"], ["mono", "พิมพ์ดีด"], ["script", "ตัวเขียน"]];
  // photo filters: preset values for the adjustment sliders
  const LOOKS = [
    { id: "none", n: "ปกติ", v: { b: 0, c: 0, s: 0, w: 0, f: 0 } },
    { id: "vivid", n: "สดใส", v: { b: 0.02, c: 0.15, s: 0.45, w: 0.05, f: 0 } },
    { id: "warm", n: "อบอุ่น", v: { b: 0.03, c: 0.05, s: 0.1, w: 0.55, f: 0 } },
    { id: "cool", n: "โทนเย็น", v: { b: 0, c: 0.08, s: -0.05, w: -0.55, f: 0 } },
    { id: "fade", n: "ฟิล์มเก่า", v: { b: 0.04, c: -0.2, s: -0.25, w: 0.25, f: 0.35 } },
    { id: "bw", n: "ขาวดำ", v: { b: 0, c: 0.15, s: -1, w: 0, f: 0 } },
    { id: "noir", n: "นัวร์", v: { b: -0.08, c: 0.55, s: -1, w: 0, f: 0 } },
    { id: "pop", n: "ป๊อป", v: { b: 0.05, c: 0.35, s: 0.8, w: 0, f: 0 } },
  ];
  const ADJ0 = { b: 0, c: 0, s: 0, w: 0, f: 0, flip: 0 };
  const FX0 = { grain: 0.5, vig: 0, leak: 0, dust: 0, spark: 0, date: 0, border: 0 };
  const EXP0 = { hd: 0, jpg: 0 };
  const DEF_NAME = "MR. BLUE";
  // sample photos of the model; face = eye-line centre (x,y), face width w, mouth (mx,my); all 0..1 of the image
  const DEMOS = [
    { id: "d1", src: "demo/1.jpg", mask: "demo/1-mask.png", face: { x: 0.551, y: 0.181, w: 0.155, mx: 0.571, my: 0.252 } },
    { id: "d2", src: "demo/2.jpg", mask: "demo/2-mask.png", face: { x: 0.369, y: 0.274, w: 0.278, mx: 0.447, my: 0.35 } },
    { id: "d3", src: "demo/3.jpg", mask: "demo/3-mask.png", face: { x: 0.401, y: 0.26, w: 0.211, mx: 0.44, my: 0.329 } },
    { id: "d4", src: "demo/4.jpg", mask: "demo/4-mask.png", face: { x: 0.444, y: 0.185, w: 0.24, mx: 0.508, my: 0.257 } },
  ];

  /* ---------- state (everything but the images; saved and undoable) ---------- */
  const fresh = () => ({
    tpl: "icon", aspect: "4:5", photo: "d1", texts: { _g: { name: DEF_NAME } }, accent: {}, fonts: {}, views: {}, faces: {}, nocut: {}, adj: {},
    dots: 1, fx: { ...FX0 }, exp: { ...EXP0 },
  });
  let S = fresh();
  const KEY = "posterlab.v1";
  const merge = (d) => {
    const b = fresh();
    if (!d || typeof d !== "object") return b;
    for (const k of Object.keys(b)) if (d[k] != null && typeof d[k] === typeof b[k]) b[k] = d[k];
    const nums = (o, v) => {
      const r = { ...o };
      if (v && typeof v === "object") for (const k of Object.keys(o)) if (typeof v[k] === "number" && isFinite(v[k])) r[k] = v[k];
      return r;
    };
    b.fx = nums(FX0, d.fx);
    if (!d.fx && d.grain === false) b.fx.grain = 0;
    b.exp = nums(EXP0, d.exp);
    if (!ASPECT[b.aspect]) b.aspect = "4:5";
    if (!TEMPLATES.some((t) => t.id === b.tpl)) b.tpl = "icon";
    return b;
  };
  try {
    S = merge(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch (e) {}
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
    } catch (e) {}
  };

  const photos = [];
  let pick = false;

  const tpl = () => TEMPLATES.find((t) => t.id === S.tpl) || TEMPLATES[0];
  const cur = () => photos.find((p) => p.id === S.photo) || photos[0] || null;
  const faceOf = (P) => S.faces[P.id] || P.face;
  const viewKey = (P, t = tpl()) => P.id + ":" + t.id;
  const viewOf = (P, t) => S.views[viewKey(P, t)] || { z: 1, dx: 0, dy: 0 };
  const getText = (t, f) => (f.g ? S.texts._g?.[f.k] ?? DEF_NAME : S.texts[t.id]?.[f.k] ?? f.d);
  const setText = (t, f, v) => {
    const k = f.g ? "_g" : t.id;
    (S.texts[k] ||= {})[f.k] = v;
  };
  const accentOf = (t) => S.accent[t.id] || t.a;
  const adjOf = (P) => ({ ...ADJ0, ...(S.adj[P.id] || {}) });
  // the photo with its filter / adjustments / mirror applied, cached per photo
  const look = (P) => {
    const a = adjOf(P), key = [a.b, a.c, a.s, a.w, a.f, a.flip].join(",");
    if (P._look && P._look.key === key && P._look.ver === P.ver) return P._look;
    const plain = !a.b && !a.c && !a.s && !a.w && !a.f;
    const fix = (c) => {
      if (!c) return c;
      let o = plain ? c : FX.adjust(c, a);
      if (a.flip) {
        const m = FX.cv(o.width, o.height), x = m.getContext("2d");
        x.translate(o.width, 0);
        x.scale(-1, 1);
        x.drawImage(o, 0, 0);
        o = m;
      }
      return o;
    };
    P._look = { key, ver: P.ver, img: fix(P.img), cut: fix(P.cut) };
    return P._look;
  };
  // face as the poster sees it (mirrored with the photo)
  const shownFace = (P) => {
    const f = faceOf(P);
    return adjOf(P).flip ? { ...f, x: 1 - f.x, mx: 1 - (f.mx ?? f.x) } : f;
  };
  const pv = (P) => {
    const L = look(P);
    return { ...P, img: L.img, cut: S.nocut[P.id] ? null : L.cut, face: shownFace(P), ver: P.ver + "~" + L.key };
  };
  const opts = (P, t) => {
    const tx = {};
    for (const f of t.fields) tx[f.k] = getText(t, f);
    return { tpl: t.id, t: tx, a: accentOf(t), v: viewOf(P, t), dots: S.dots, font: S.fonts[t.id] || "", fx: S.fx };
  };

  /* ---------- history ---------- */
  const past = [], next = [];
  let snap = JSON.stringify(S);
  const updUndo = () => {
    $("undo").disabled = !past.length;
    $("redo").disabled = !next.length;
  };
  const commit = () => {
    const s = JSON.stringify(S);
    if (s === snap) return;
    past.push(snap);
    if (past.length > 80) past.shift();
    next.length = 0;
    snap = s;
    persist();
    updUndo();
  };
  let ct = 0;
  const commitSoon = () => {
    clearTimeout(ct);
    ct = setTimeout(commit, 450);
  };
  const travel = (from, to) => {
    commit();
    if (!from.length) return;
    to.push(snap);
    snap = from.pop();
    S = merge(JSON.parse(snap));
    persist();
    updUndo();
    syncAll();
  };

  /* ---------- drawing ---------- */
  const cv = $("cv"), cx = cv.getContext("2d");
  let lastT = null, queued = false;
  const draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      drawNow();
    });
  };
  const drawNow = () => {
    const H = ASPECT[S.aspect];
    if (cv.width !== 1080) cv.width = 1080;
    if (cv.height !== H) cv.height = H;
    const P = cur();
    if (!P) {
      cx.fillStyle = "#e9e8e4";
      cx.fillRect(0, 0, 1080, H);
      FX.text(cx, "กำลังโหลดรูป…", 540, H / 2, { fam: "sans", size: 44, w: 600, color: "#777", align: "center" });
      return;
    }
    try {
      lastT = renderPoster(cx, 1080, H, pv(P), { ...opts(P, tpl()), tpl: S.tpl });
    } catch (e) {
      console.error(e);
    }
    if (pick && lastT) {
      const R = FX.regions(pv(P));
      cx.save();
      cx.setLineDash([14, 10]);
      cx.lineWidth = 5;
      cx.strokeStyle = "#ff3b3b";
      for (const q of [R.eyes, R.lips]) {
        const r = FX.rOf(lastT, q);
        cx.strokeRect(r.x, r.y, r.w, r.h);
      }
      cx.restore();
    }
  };

  // style thumbnails
  const thumbs = {};
  let tt = 0;
  const drawThumb = (t) => {
    const P = cur(), c = thumbs[t.id];
    if (!P || !c) return;
    const W = 240, H = Math.round((W * ASPECT[S.aspect]) / 1080);
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    try {
      renderPoster(c.getContext("2d"), W, H, pv(P), { ...opts(P, t), tpl: t.id });
    } catch (e) {
      console.error(e);
    }
  };
  const thumbsSoon = (only) => {
    clearTimeout(tt);
    tt = setTimeout(async () => {
      for (const t of only ? [only] : TEMPLATES) {
        drawThumb(t);
        await new Promise((r) => setTimeout(r, 0));
      }
    }, only ? 300 : 120);
  };

  /* ---------- UI builders ---------- */
  const toastEl = $("toast");
  let toT = 0;
  const toast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.add("on");
    clearTimeout(toT);
    toT = setTimeout(() => toastEl.classList.remove("on"), 2600);
  };
  const status = (html) => {
    $("status").textContent = "";
    if (typeof html === "string") $("status").textContent = html;
    else $("status").append(...html);
  };
  const prog = (frac) => {
    const p = $("prog");
    p.hidden = frac == null;
    if (frac != null) p.firstElementChild.style.width = Math.round(frac * 100) + "%";
  };

  let cat = "all";
  const renderCats = () => {
    const box = $("cats");
    box.textContent = "";
    for (const [id, label] of CATS) {
      const n = id === "all" ? TEMPLATES.length : TEMPLATES.filter((t) => t.cat === id).length;
      const b = el("button", "pill");
      b.textContent = `${label} ${n}`;
      b.setAttribute("aria-pressed", String(id === cat));
      b.addEventListener("click", () => {
        cat = id;
        renderCats();
        for (const t of TEMPLATES) $("st-" + t.id).hidden = cat !== "all" && t.cat !== cat;
      });
      box.append(b);
    }
  };
  const renderStyles = () => {
    const box = $("styles");
    box.textContent = "";
    $("tplCount").textContent = TEMPLATES.length + " แบบ";
    for (const t of TEMPLATES) {
      const b = el("button", "st");
      b.id = "st-" + t.id;
      b.title = t.th;
      b.setAttribute("aria-pressed", String(t.id === S.tpl));
      const c = el("canvas");
      c.width = 240;
      c.height = 300;
      thumbs[t.id] = c;
      const s = el("span");
      s.textContent = t.name;
      b.append(c, s);
      b.addEventListener("click", () => {
        S.tpl = t.id;
        commit();
        syncAll(false);
      });
      box.append(b);
    }
    renderCats();
  };
  const renderFonts = () => {
    const t = tpl(), on = S.fonts[t.id] || "";
    const box = $("fonts");
    box.textContent = "";
    for (const [k, label] of FONT_CHOICES) {
      const b = el("button", "pill");
      if (k) {
        const aa = el("span", "aa");
        aa.textContent = "Aa";
        aa.style.fontFamily = FX.F[k];
        b.append(aa);
      }
      b.append(label);
      b.setAttribute("aria-pressed", String(k === on));
      b.addEventListener("click", () => {
        if (k) S.fonts[t.id] = k;
        else delete S.fonts[t.id];
        commit();
        renderFonts();
        draw();
        thumbsSoon(t);
      });
      box.append(b);
    }
  };
  const ADJ_KEYS = ["b", "c", "s", "w", "f"];
  const renderLooks = () => {
    const P = cur(), a = P ? adjOf(P) : ADJ0;
    const box = $("looks");
    box.textContent = "";
    for (const L of LOOKS) {
      const b = el("button", "pill");
      b.textContent = L.n;
      b.disabled = !P;
      b.setAttribute("aria-pressed", String(ADJ_KEYS.every((k) => Math.abs(a[k] - L.v[k]) < 0.005)));
      b.addEventListener("click", () => {
        const Q = cur();
        if (!Q) return;
        S.adj[Q.id] = { ...L.v, flip: adjOf(Q).flip };
        commit();
        syncAdj();
        draw();
        thumbsSoon();
      });
      box.append(b);
    }
  };
  const syncAdj = () => {
    const P = cur(), a = P ? adjOf(P) : ADJ0;
    for (const k of ADJ_KEYS) $("adj-" + k).value = a[k];
    $("flip").checked = !!a.flip;
    if (P) $("faceSize").value = faceOf(P).w;
    renderLooks();
  };
  const syncFx = () => {
    for (const k of ["grain", "vig", "leak"]) $("fx-" + k).value = S.fx[k];
    for (const b of $("fxToggles").children) b.setAttribute("aria-pressed", String(!!S.fx[b.dataset.fx]));
    for (const b of $("expSize").children) b.setAttribute("aria-pressed", String(+b.dataset.hd === S.exp.hd));
    for (const b of $("expFmt").children) b.setAttribute("aria-pressed", String(+b.dataset.jpg === S.exp.jpg));
  };
  const renderDesc = () => {
    const t = tpl(), d = $("tplDesc");
    d.textContent = "";
    const b = el("b");
    b.textContent = t.name;
    d.append(b, t.th);
  };

  const renderFields = () => {
    const t = tpl();
    $("tplName").textContent = t.name;
    const box = $("fields");
    box.textContent = "";
    for (const f of t.fields) {
      const lab = el("label", "f");
      const sp = el("span");
      sp.textContent = f.g ? "ชื่อ (ใช้ร่วมทุกสไตล์)" : f.l;
      const inp = el(f.m ? "textarea" : "input");
      inp.id = "f-" + (f.g ? "g" : t.id) + "-" + f.k;
      inp.value = getText(t, f);
      inp.maxLength = 220;
      inp.spellcheck = false;
      if (f.m) inp.rows = Math.max(2, inp.value.split("\n").length);
      inp.addEventListener("input", () => {
        setText(t, f, inp.value);
        draw();
        commitSoon();
        thumbsSoon(f.g ? null : t);
      });
      lab.append(sp, inp);
      box.append(lab);
    }
  };

  const renderSwatches = () => {
    const t = tpl(), a = accentOf(t);
    const box = $("swatches");
    box.textContent = "";
    const list = [t.a, ...SWATCH.filter((c) => c.toLowerCase() !== t.a.toLowerCase())];
    for (const c of list) {
      const b = el("button");
      b.style.background = c;
      b.title = c === t.a ? "สีเริ่มต้นของสไตล์นี้" : c;
      b.setAttribute("aria-label", b.title);
      b.setAttribute("aria-pressed", String(c.toLowerCase() === a.toLowerCase()));
      b.addEventListener("click", () => {
        if (c === t.a) delete S.accent[t.id];
        else S.accent[t.id] = c;
        commit();
        renderSwatches();
        draw();
        thumbsSoon(t);
      });
      box.append(b);
    }
    const lab = el("label");
    lab.title = "เลือกสีเอง";
    const inp = el("input");
    inp.type = "color";
    inp.id = "customColor";
    inp.value = a;
    inp.setAttribute("aria-label", "เลือกสีเอง");
    inp.addEventListener("input", () => {
      S.accent[t.id] = inp.value;
      draw();
      commitSoon();
      thumbsSoon(t);
    });
    inp.addEventListener("change", renderSwatches);
    lab.append(inp);
    box.append(lab);
  };

  const renderPhotos = () => {
    const box = $("photos");
    box.textContent = "";
    const P0 = cur();
    for (const P of photos) {
      const b = el("button", "ph");
      b.setAttribute("aria-pressed", String(P0 && P.id === P0.id));
      b.setAttribute("aria-label", P.label);
      const im = el("img");
      im.src = P.thumb;
      im.alt = "";
      b.append(im);
      b.addEventListener("click", () => {
        S.photo = P.id;
        commit();
        syncAll();
      });
      if (!P.demo) {
        const x = el("span", "x");
        x.textContent = "×";
        x.title = "เอารูปนี้ออก";
        x.setAttribute("role", "button");
        x.addEventListener("click", (e) => {
          e.stopPropagation();
          photos.splice(photos.indexOf(P), 1);
          for (const m of [S.adj, S.faces, S.nocut]) delete m[P.id];
          for (const k of Object.keys(S.views)) if (k.startsWith(P.id + ":")) delete S.views[k];
          if (S.photo === P.id) S.photo = photos[0]?.id || "";
          commit();
          syncAll();
        });
        b.append(x);
      }
      box.append(b);
    }
    const add = el("button", "ph add");
    add.id = "addPhoto";
    add.innerHTML = "<b>+</b>เพิ่มรูป";
    add.addEventListener("click", () => $("file").click());
    box.append(add);
  };

  const syncPhotoControls = () => {
    const P = cur();
    $("useCut").checked = !!P && !S.nocut[P.id];
    $("useCut").disabled = !P?.cut;
    const cb = $("cutBtn");
    cb.disabled = !P || !!P.cut || busy || mpBroken;
    cb.textContent = P?.cut ? "ตัดพื้นหลังแล้ว" : mpBroken ? "ตัดพื้นหลังอัตโนมัติไม่ได้ในหน้านี้" : "ตัดพื้นหลังอัตโนมัติ";
    syncAdj();
  };

  const syncAll = (photosToo = true) => {
    if (photosToo) renderPhotos();
    else for (const b of $("photos").querySelectorAll(".ph:not(.add)")) b.setAttribute("aria-pressed", String(b.getAttribute("aria-label") === cur()?.label));
    for (const t of TEMPLATES) $("st-" + t.id)?.setAttribute("aria-pressed", String(t.id === S.tpl));
    for (const b of $("aspect").children) b.setAttribute("aria-pressed", String(b.dataset.a === S.aspect));
    const P = cur();
    $("zoom").value = P ? viewOf(P, tpl()).z : 1;
    $("dots").value = S.dots;
    renderFields();
    renderFonts();
    renderSwatches();
    renderDesc();
    syncFx();
    syncPhotoControls();
    draw();
    if (photosToo) thumbsSoon();
  };

  /* ---------- loading images ---------- */
  const toCanvas = async (blob, max = 1600) => {
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const c = FX.cv(im.naturalWidth * s, im.naturalHeight * s);
      const x = c.getContext("2d");
      x.imageSmoothingQuality = "high";
      x.drawImage(im, 0, 0, c.width, c.height);
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const fetchCanvas = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    return toCanvas(await r.blob());
  };
  // cutout = image with alpha taken from a grey mask
  const applyMask = (img, mask) => {
    const c = FX.cv(img.width, img.height), x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(mask, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    const s = img.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < p.length; i += 4) {
      const a = p[i];
      p[i] = s[i];
      p[i + 1] = s[i + 1];
      p[i + 2] = s[i + 2];
      p[i + 3] = a;
    }
    x.putImageData(d, 0, 0);
    return c;
  };
  const thumbOf = (c) => {
    const t = FX.cv(120, (120 * c.height) / c.width);
    t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
    return t.toDataURL("image/jpeg", 0.75);
  };
  let uid = 0;
  const makePhoto = (img, o = {}) => ({
    id: o.id || "u" + Date.now().toString(36) + ++uid,
    label: o.label || "รูปที่อัปโหลด " + ++uid,
    img, cut: o.cut || null, w: img.width, h: img.height,
    face: o.face || { x: 0.5, y: 0.3, w: 0.22, my: 0.3 + (0.62 * 0.22 * img.width) / img.height },
    ver: 0, demo: !!o.demo, thumb: thumbOf(img),
  });

  // stand-in photo when no sample photos ship with the page
  const placeholder = () => {
    const W = 900, H = 1200, c = FX.cv(W, H), x = c.getContext("2d");
    const gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "#3d4a9c");
    gr.addColorStop(1, "#12163d");
    x.fillStyle = gr;
    x.fillRect(0, 0, W, H);
    const cut = FX.cv(W, H), k = cut.getContext("2d");
    k.fillStyle = "#1a1d2e";
    k.beginPath();
    k.ellipse(450, 330, 120, 150, 0, 0, 7);
    k.fill();
    k.beginPath();
    k.moveTo(170, H);
    k.bezierCurveTo(190, 640, 300, 540, 450, 530);
    k.bezierCurveTo(600, 540, 710, 640, 730, H);
    k.fill();
    x.drawImage(cut, 0, 0);
    return makePhoto(c, { id: "ph", label: "รูปตัวอย่าง", cut, demo: true, face: { x: 0.5, y: 0.26, w: 0.27, my: 0.36 } });
  };

  const loadDemos = async () => {
    const got = await Promise.all(DEMOS.map(async (d, i) => {
      try {
        const img = await fetchCanvas(d.src);
        let cut = null;
        try {
          cut = applyMask(img, await fetchCanvas(d.mask));
        } catch (e) {}
        return makePhoto(img, { id: d.id, label: "รูปนายแบบ " + (i + 1), cut, demo: true, face: d.face });
      } catch (e) {
        return null;
      }
    }));
    const ok = got.filter(Boolean);
    photos.unshift(...(ok.length ? ok : [placeholder()]));
    syncAll();
  };

  /* ---------- face finding and background removal (MediaPipe, in the browser) ---------- */
  const MP_VER = "0.10.21";
  const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/`;
  const MODELS = {
    face: ["mp/models/blaze_face_short_range.tflite", "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite"],
    seg: ["mp/models/selfie_multiclass_256x256.tflite", "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"],
  };
  let mp = null, fd = null, sg = null, busy = false, mpBroken = false;
  const vision = () => {
    mp ||= (async () => {
      let err;
      for (const base of [new URL("mp/", location.href).href, CDN]) {
        try {
          const v = await import(base + "vision_bundle.mjs");
          const w = base + "wasm/";
          return { v, files: { wasmLoaderPath: w + "vision_wasm_internal.js", wasmBinaryPath: w + "vision_wasm_internal.wasm" } };
        } catch (e) {
          err = e;
        }
      }
      throw err;
    })().catch((e) => {
      mp = null;
      throw e;
    });
    return mp;
  };
  const fetchBytes = async (urls, onProg) => {
    let err;
    for (const u of urls) {
      try {
        const r = await fetch(u);
        if (!r.ok) throw new Error(r.status);
        const total = +r.headers.get("content-length") || 0;
        if (!r.body || !total) return new Uint8Array(await r.arrayBuffer());
        const rd = r.body.getReader(), parts = [];
        let got = 0;
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          parts.push(value);
          got += value.length;
          onProg?.(got, total);
        }
        const out = new Uint8Array(got);
        let o = 0;
        for (const p of parts) {
          out.set(p, o);
          o += p.length;
        }
        return out;
      } catch (e) {
        err = e;
      }
    }
    throw err;
  };
  const mb = (n) => (n / 1048576).toFixed(1);
  const faceDetector = async () => {
    if (fd) return fd;
    const { v, files } = await vision();
    const buf = await fetchBytes(MODELS.face);
    fd = await v.FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: buf, delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: 0.45,
    });
    return fd;
  };
  // the browser's own face detector, where it exists (some Chrome builds)
  const nativeFace = async (P) => {
    if (!("FaceDetector" in window)) return null;
    const fs = await new window.FaceDetector({ maxDetectedFaces: 1 }).detect(P.img);
    const f = fs?.[0];
    if (!f) return null;
    const lm = (t) => f.landmarks?.find((l) => l.type === t)?.locations?.[0];
    const b = f.boundingBox, eyes = (f.landmarks || []).filter((l) => l.type === "eye").map((l) => l.locations[0]);
    const mouth = lm("mouth");
    const ex = eyes.length === 2 ? (eyes[0].x + eyes[1].x) / 2 : b.x + b.width / 2;
    const ey = eyes.length === 2 ? (eyes[0].y + eyes[1].y) / 2 : b.y + b.height * 0.4;
    return { x: ex / P.w, y: ey / P.h, w: (b.width * 0.95) / P.w, mx: (mouth?.x ?? ex) / P.w, my: (mouth?.y ?? ey + b.height * 0.33) / P.h };
  };
  const findFace = async (P) => {
    try {
      const n = await nativeFace(P);
      if (n) return n;
    } catch (e) {}
    if (mpBroken) throw new Error("no detector");
    let det;
    try {
      det = await faceDetector();
    } catch (e) {
      mpBroken = true;
      throw e;
    }
    // try the whole photo, then the upper part (small faces in full-body shots)
    const tries = [[0, 0, 1, 1], [0, 0, 1, 0.55], [0.15, 0, 0.7, 0.4]];
    for (const [rx, ry, rw, rh] of tries) {
      const c = FX.cv(P.w * rw, P.h * rh);
      c.getContext("2d").drawImage(P.img, P.w * rx, P.h * ry, c.width, c.height, 0, 0, c.width, c.height);
      const res = det.detect(c);
      const best = (res.detections || []).sort((a, b) => b.boundingBox.width - a.boundingBox.width)[0];
      if (!best || (best.keypoints || []).length < 4) continue;
      const k = best.keypoints;
      const X = (v) => rx + v * rw, Y = (v) => ry + v * rh;
      // face width from the distance between the eyes (steadier than the box)
      const ied = Math.hypot((k[0].x - k[1].x) * c.width, (k[0].y - k[1].y) * c.height) / P.w;
      return {
        x: X((k[0].x + k[1].x) / 2), y: Y((k[0].y + k[1].y) / 2),
        w: clamp(2.4 * ied, 0.04, 0.9), mx: X(k[3].x), my: Y(k[3].y),
      };
    }
    return null;
  };
  const segmenter = async () => {
    if (sg) return sg;
    const { v, files } = await vision();
    status("กำลังโหลดตัวตัดพื้นหลัง (ครั้งแรกประมาณ 16 MB)…");
    const buf = await fetchBytes(MODELS.seg, (g, t) => {
      prog(g / t);
      status(`กำลังโหลดตัวตัดพื้นหลัง ${mb(g)} / ${mb(t)} MB`);
    });
    prog(null);
    sg = await v.ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: buf, delegate: "CPU" }, runningMode: "IMAGE", outputCategoryMask: false, outputConfidenceMasks: true,
    });
    return sg;
  };
  const cutOut = async (P) => {
    const seg = await segmenter();
    status("กำลังตัดพื้นหลัง…");
    await new Promise((r) => setTimeout(r, 30));
    const res = seg.segment(P.img);
    const m = res.confidenceMasks[0];
    const w = m.width, h = m.height, f = m.getAsFloat32Array();
    const mc = FX.cv(w, h), mx = mc.getContext("2d"), id = mx.createImageData(w, h);
    for (let i = 0; i < f.length; i++) {
      let a = (1 - f[i] - 0.3) / 0.4;
      a = a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a);
      const v = a * 255;
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v;
      id.data[i * 4 + 3] = 255;
    }
    mx.putImageData(id, 0, 0);
    res.close?.();
    return applyMask(P.img, FX.blur(mc, 1.6));
  };
  const runCut = async () => {
    const P = cur();
    if (!P || P.cut || busy) return;
    busy = true;
    syncPhotoControls();
    try {
      P.cut = await cutOut(P);
      P.ver++;
      delete S.nocut[P.id];
      status("ตัดพื้นหลังเสร็จแล้ว ถ้าขอบไม่สวย ปิด “ใช้ภาพที่ตัดพื้นหลัง” ได้");
      toast("ตัดพื้นหลังแล้ว");
    } catch (e) {
      console.error(e);
      mpBroken = true;
      status("หน้านี้ตัดพื้นหลังเองไม่ได้ ให้ตัดพื้นหลังในมือถือก่อน (iPhone: กดค้างที่ตัวคนในรูปแล้วแชร์/บันทึก, Android: เครื่องมือตัดวัตถุในแกลเลอรี) แล้วอัปโหลดไฟล์ PNG นั้นแทน");
    }
    prog(null);
    busy = false;
    syncAll();
  };
  $("cutBtn").addEventListener("click", runCut);

  /* ---------- adding photos ---------- */
  const hasAlpha = (c) => {
    const s = FX.cv(64, 64), x = s.getContext("2d");
    x.drawImage(c, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 200) n++;
    return n > 64 * 64 * 0.04;
  };
  const addFiles = async (files) => {
    const list = [...files].filter((f) => /^image\//.test(f.type));
    if (!list.length) return;
    let last = null;
    for (const f of list) {
      try {
        let img = await toCanvas(f);
        let cut = null;
        if (hasAlpha(img)) {
          cut = img;
          img = FX.cv(cut.width, cut.height);
          const x = img.getContext("2d");
          x.fillStyle = "#e6e5e1";
          x.fillRect(0, 0, img.width, img.height);
          x.drawImage(cut, 0, 0);
        }
        last = makePhoto(img, { cut, label: f.name || "รูปที่อัปโหลด" });
        photos.push(last);
      } catch (e) {
        toast("เปิดไฟล์นี้ไม่ได้ ลองใช้ JPG หรือ PNG");
      }
    }
    if (!last) return;
    S.photo = last.id;
    commit();
    syncAll();
    status("กำลังหาใบหน้า…");
    try {
      const f = await findFace(last);
      if (f) {
        last.face = f;
        status("เจอใบหน้าแล้ว ลากที่ภาพเพื่อจัดตำแหน่ง หรือกด “ตัดพื้นหลังอัตโนมัติ”");
      } else status("ไม่เจอใบหน้า กด “ตั้งจุดใบหน้า” แล้วแตะตรงกลางระหว่างดวงตา");
    } catch (e) {
      console.error(e);
      status("หาใบหน้าอัตโนมัติไม่ได้ กด “ตั้งจุดใบหน้า” แล้วแตะตรงกลางระหว่างดวงตา");
    }
    syncPhotoControls();
    draw();
    thumbsSoon();
  };
  $("file").addEventListener("change", (e) => {
    addFiles(e.target.files);
    e.target.value = "";
  });
  let dragN = 0;
  addEventListener("dragenter", (e) => {
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    dragN++;
    $("drop").classList.add("on");
  });
  addEventListener("dragleave", () => {
    if (--dragN <= 0) {
      dragN = 0;
      $("drop").classList.remove("on");
    }
  });
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => {
    e.preventDefault();
    dragN = 0;
    $("drop").classList.remove("on");
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  });
  addEventListener("paste", (e) => {
    const fs = [...(e.clipboardData?.items || [])].filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter(Boolean);
    if (fs.length) addFiles(fs);
  });

  /* ---------- canvas: drag to move, pinch / wheel to zoom, tap to set the face ---------- */
  const ptrs = new Map();
  let drag = null, pinch = null;
  const scale = () => cv.width / cv.getBoundingClientRect().width;
  const setView = (v) => {
    const P = cur();
    if (!P) return;
    S.views[viewKey(P)] = { z: +clamp(v.z, 1, 2.6).toFixed(3), dx: +clamp(v.dx, -0.6, 0.6).toFixed(4), dy: +clamp(v.dy, -0.8, 0.8).toFixed(4) };
    $("zoom").value = S.views[viewKey(P)].z;
    draw();
  };
  const dist = () => {
    const [a, b] = [...ptrs.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };
  const setFaceAt = (e) => {
    const P = cur();
    if (!P || !lastT) return;
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * scale(), y = (e.clientY - r.top) * scale();
    const f = shownFace(P), flip = adjOf(P).flip;
    const ix = clamp((x - lastT.x) / lastT.s / P.w, 0, 1), iy = clamp((y - lastT.y) / lastT.s / P.h, 0, 1);
    const mx = clamp(ix + (f.mx ?? f.x) - f.x, 0, 1), my = clamp(iy + (f.my - f.y), 0, 1);
    // store in the photo's own (unmirrored) coordinates
    S.faces[P.id] = { x: +(flip ? 1 - ix : ix).toFixed(4), y: +iy.toFixed(4), w: f.w, mx: +(flip ? 1 - mx : mx).toFixed(4), my: +my.toFixed(4) };
    setPick(false);
    commit();
    draw();
    thumbsSoon();
    toast("ตั้งจุดใบหน้าแล้ว");
  };
  cv.addEventListener("pointerdown", (e) => {
    if (pick) {
      setFaceAt(e);
      return;
    }
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const P = cur();
    if (!P) return;
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, v: { ...viewOf(P, tpl()) } };
    if (ptrs.size === 2) {
      drag = null;
      pinch = { d: dist(), v: { ...viewOf(P, tpl()) } };
    }
    cv.classList.add("drag");
  });
  cv.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) setView({ ...pinch.v, z: (pinch.v.z * dist()) / pinch.d });
    else if (drag) {
      const k = scale() / 1080;
      setView({ ...drag.v, dx: drag.v.dx + (e.clientX - drag.x) * k, dy: drag.v.dy + (e.clientY - drag.y) * k });
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (!ptrs.size) {
      drag = null;
      cv.classList.remove("drag");
      commit();
      thumbsSoon(tpl());
    }
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  let wt = 0;
  cv.addEventListener("wheel", (e) => {
    const P = cur();
    if (!P) return;
    e.preventDefault();
    const v = viewOf(P, tpl());
    setView({ ...v, z: v.z * (1 - e.deltaY * 0.0015) });
    clearTimeout(wt);
    wt = setTimeout(() => {
      commit();
      thumbsSoon(tpl());
    }, 400);
  }, { passive: false });

  const HINT = "ลากที่ภาพเพื่อเลื่อน ซูมด้วยล้อเมาส์หรือสองนิ้ว";
  const setPick = (on) => {
    pick = on;
    $("pick").setAttribute("aria-pressed", String(on));
    cv.classList.toggle("pick", on);
    $("hint").textContent = on ? "แตะตรงกลางระหว่างดวงตาบนภาพ (กด Esc เพื่อยกเลิก)" : HINT;
    $("hint").classList.toggle("on", on);
    draw();
  };
  $("hint").textContent = HINT;

  /* ---------- controls ---------- */
  $("pick").addEventListener("click", () => setPick(!pick));
  $("reset").addEventListener("click", () => {
    const P = cur();
    if (!P) return;
    delete S.views[viewKey(P)];
    commit();
    syncAll(false);
    thumbsSoon(tpl());
  });
  $("zoom").addEventListener("input", (e) => {
    const P = cur();
    if (!P) return;
    setView({ ...viewOf(P, tpl()), z: +e.target.value });
    commitSoon();
  });
  $("aspect").addEventListener("click", (e) => {
    const a = e.target.closest("button")?.dataset.a;
    if (!a) return;
    S.aspect = a;
    commit();
    syncAll(false);
    thumbsSoon();
  });
  $("dots").addEventListener("input", (e) => {
    S.dots = +e.target.value;
    draw();
    commitSoon();
    thumbsSoon();
  });
  $("faceSize").addEventListener("input", (e) => {
    const P = cur();
    if (!P) return;
    const f = faceOf(P), w = +e.target.value;
    const k = w / f.w;
    S.faces[P.id] = { ...f, w, mx: f.x + ((f.mx ?? f.x) - f.x) * k, my: f.y + (f.my - f.y) * k };
    draw();
    commitSoon();
    thumbsSoon();
  });
  for (const k of ADJ_KEYS)
    $("adj-" + k).addEventListener("input", (e) => {
      const P = cur();
      if (!P) return;
      S.adj[P.id] = { ...adjOf(P), [k]: +e.target.value };
      renderLooks();
      draw();
      commitSoon();
      thumbsSoon();
    });
  $("flip").addEventListener("change", (e) => {
    const P = cur();
    if (!P) return;
    S.adj[P.id] = { ...adjOf(P), flip: e.target.checked ? 1 : 0 };
    commit();
    draw();
    thumbsSoon();
  });
  $("resetAdj").addEventListener("click", () => {
    const P = cur();
    if (!P) return;
    delete S.adj[P.id];
    commit();
    syncAdj();
    draw();
    thumbsSoon();
  });
  for (const k of ["grain", "vig", "leak"])
    $("fx-" + k).addEventListener("input", (e) => {
      S.fx[k] = +e.target.value;
      draw();
      commitSoon();
      thumbsSoon();
    });
  $("fxToggles").addEventListener("click", (e) => {
    const k = e.target.closest("button")?.dataset.fx;
    if (!k) return;
    S.fx[k] = S.fx[k] ? 0 : 1;
    commit();
    syncFx();
    draw();
    thumbsSoon();
  });
  $("expSize").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    S.exp.hd = +b.dataset.hd;
    commit();
    syncFx();
  });
  $("expFmt").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    S.exp.jpg = +b.dataset.jpg;
    commit();
    syncFx();
  });
  // shuffle: another style, often a new colour, sometimes a new headline font
  const any = (a) => a[(Math.random() * a.length) | 0];
  $("shuffle").addEventListener("click", () => {
    const pool = TEMPLATES.filter((t) => t.id !== S.tpl && (cat === "all" || t.cat === cat));
    const t = any(pool.length ? pool : TEMPLATES);
    S.tpl = t.id;
    if (Math.random() < 0.6) S.accent[t.id] = any(SWATCH.filter((c) => c !== t.a));
    else delete S.accent[t.id];
    if (Math.random() < 0.3) S.fonts[t.id] = any(FONT_CHOICES.slice(1))[0];
    else delete S.fonts[t.id];
    commit();
    syncAll(false);
    thumbsSoon(t);
    $("st-" + t.id)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    toast("สุ่มได้สไตล์ " + t.name + " (กดย้อนกลับได้)");
  });
  $("useCut").addEventListener("change", (e) => {
    const P = cur();
    if (!P) return;
    if (e.target.checked) delete S.nocut[P.id];
    else S.nocut[P.id] = true;
    commit();
    draw();
    thumbsSoon();
  });
  $("resetText").addEventListener("click", () => {
    delete S.texts[tpl().id];
    commit();
    renderFields();
    draw();
    thumbsSoon(tpl());
  });
  $("undo").addEventListener("click", () => travel(past, next));
  $("redo").addEventListener("click", () => travel(next, past));
  addEventListener("keydown", (e) => {
    if (e.target.closest?.("input,textarea")) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? travel(next, past) : travel(past, next);
    } else if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      travel(next, past);
    } else if (e.key === "Escape") {
      setPick(false);
      $("sheet").hidden = true;
    }
  });

  /* ---------- export ---------- */
  const claudeUse = (name) => (window.claude?.use ? window.claude.use(name).catch(() => null) : Promise.resolve(null));
  const dlP = claudeUse("downloads");
  let sheetURL = null;
  $("sheetClose").addEventListener("click", () => ($("sheet").hidden = true));
  $("sheet").addEventListener("click", (e) => {
    if (e.target === $("sheet")) $("sheet").hidden = true;
  });
  $("save").addEventListener("click", async () => {
    const P = cur();
    if (!P) return;
    const btn = $("save");
    btn.disabled = true;
    try {
      const k = S.exp.hd ? 2 : 1, jpg = !!S.exp.jpg;
      const W = 1080 * k, H = ASPECT[S.aspect] * k;
      const c = FX.cv(W, H);
      renderPoster(c.getContext("2d"), W, H, pv(P), { ...opts(P, tpl()), tpl: S.tpl });
      const blob = await new Promise((r) => c.toBlob(r, jpg ? "image/jpeg" : "image/png", 0.92));
      if (!blob) throw new Error("toBlob");
      const name = `poster-${tpl().name.toLowerCase()}-${S.aspect.replace(":", "x")}${k > 1 ? "-hd" : ""}.${jpg ? "jpg" : "png"}`;
      const dl = await Promise.race([dlP, new Promise((r) => setTimeout(() => r(null), 1500))]);
      if (dl) {
        try {
          await dl.save({ filename: name, data: blob });
          toast("บันทึกแล้ว");
          return;
        } catch (e) {
          if (e?.code === "declined") {
            toast("ยกเลิกการบันทึก");
            return;
          }
        }
      }
      if (!window.claude) {
        const a = el("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        return;
      }
      if (sheetURL) URL.revokeObjectURL(sheetURL);
      sheetURL = URL.createObjectURL(blob);
      $("sheetImg").src = sheetURL;
      $("sheet").hidden = false;
    } catch (e) {
      console.error(e);
      toast("บันทึกไม่สำเร็จ ลองขนาด 1080 px หรือไฟล์ JPG");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Claude writes the copy ---------- */
  let sample = null, aiCtl = null;
  (async () => {
    const s = await claudeUse("sample");
    if (!s) return;
    const lim = await s.limits().catch(() => null);
    if (!lim?.images) return;
    sample = s;
    $("ai").hidden = false;
  })();
  const aiCopy = {
    rate_limited: "ใช้บ่อยเกินไป ลองใหม่อีกสักครู่",
    refused: "Claude ไม่เขียนให้สำหรับคำขอนี้ ลองเปลี่ยนแนวทาง",
    image_rejected: "ส่งรูปนี้ไม่ได้ ลองรูปอื่น",
    session_expired: "ต้องเข้าสู่ระบบใหม่ก่อน",
    invalid_json: "ได้คำตอบที่อ่านไม่ได้ ลองกดอีกครั้ง",
  };
  $("aiBtn").addEventListener("click", async () => {
    const P = cur(), t = tpl();
    if (!sample || !P) return;
    if (aiCtl) {
      aiCtl.abort();
      return;
    }
    const fields = t.fields.filter((f) => !f.g);
    const c = FX.cv(560, (560 * P.h) / P.w);
    c.getContext("2d").drawImage(P.img, 0, 0, c.width, c.height);
    const img = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    const note = $("aiNote").value.trim().slice(0, 300);
    const prompt = [
      "You write the text for a fashion-magazine style poster made from the attached photo of a model.",
      `Poster style: "${t.name}" (${t.th}).`,
      "Write fresh, punchy copy that fits what you see: outfit, colours, setting, attitude.",
      "Rules: English in capital letters unless the note below asks for another language or case; keep each field about as long as its current text; keep the same number of lines, separated by \\n; no emoji, no hashtags, no quotation marks; do not invent the person's real name.",
      note ? `Note from the person: ${note}` : "",
      "Fields (key: what it is, current text):",
      ...fields.map((f) => `- ${f.k}: ${f.l}. Current: ${JSON.stringify(getText(t, f))}`),
      `Reply with only a JSON object whose keys are ${fields.map((f) => f.k).join(", ")} and whose values are the new texts.`,
    ].filter(Boolean).join("\n");
    aiCtl = new AbortController();
    $("aiBtn").textContent = "หยุด";
    $("aiStatus").textContent = "Claude กำลังคิด…";
    try {
      const out = await sample.json(prompt, { images: [img], modelTier: "quick", cache: false, signal: aiCtl.signal });
      let n = 0;
      for (const f of fields)
        if (typeof out?.[f.k] === "string" && out[f.k].trim()) {
          setText(t, f, out[f.k].slice(0, 220));
          n++;
        }
      commit();
      renderFields();
      draw();
      thumbsSoon(t);
      $("aiStatus").textContent = n ? "ใส่ข้อความใหม่แล้ว กดย้อนกลับได้ถ้าไม่ชอบ" : "ไม่ได้ข้อความใหม่ ลองอีกครั้ง";
    } catch (e) {
      const code = e?.code;
      if (["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed", "images_unavailable"].includes(code)) {
        $("ai").hidden = true;
      } else $("aiStatus").textContent = code === "cancelled" ? "" : aiCopy[code] || "ยังคิดคำไม่ได้ ลองใหม่อีกครั้ง";
    } finally {
      aiCtl = null;
      $("aiBtn").textContent = "คิดคำให้";
    }
  });

  /* ---------- boot ---------- */
  const FONTS = ["400 40px Anton", "400 40px 'Archivo Black'", "600 40px 'Archivo Narrow'", "700 40px 'Archivo Narrow'",
    "300 40px 'Big Shoulders Display'", "400 40px 'Bodoni Moda'", "italic 500 40px 'Bodoni Moda'", "500 40px 'Bodoni Moda'",
    "600 40px 'Bodoni Moda'", "700 40px 'Bodoni Moda'", "800 40px 'Bodoni Moda'", "500 40px Kanit", "400 40px 'Noto Serif Thai'", "600 40px 'IBM Plex Sans Thai'",
    "400 40px 'Permanent Marker'", "400 40px Pacifico", "400 40px 'Space Mono'", "700 40px 'Space Mono'", "500 40px Mali", "800 40px 'Big Shoulders Display'"];
  const fontsReady = Promise.race([
    Promise.all(FONTS.map((f) => document.fonts.load(f, "AZกข").catch(() => null))),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
  document.fonts?.addEventListener?.("loadingdone", () => {
    FX.clearMemo();
    draw();
    thumbsSoon();
  });

  const start = (data) => {
    if (data && data.tpl) S = merge(data);
    snap = JSON.stringify(S);
    window.claude?.hot?.snapshot?.(() => S);
    renderStyles();
    syncAll();
    fontsReady.then(() => {
      draw();
      thumbsSoon();
    });
    loadDemos();
  };
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
