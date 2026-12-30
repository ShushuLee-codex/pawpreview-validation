/* PawPreview "Try with your own pet photo" — Studio Mockup & Client-Side Segmentation Engine.
   - Default Corgi showcase uses pre-rendered studio AI mockups (images/tryon-ai/*.jpg).
   - User-uploaded photos and other samples run 100% in-browser background removal using
     u2netp.onnx (Apache-2.0) via onnxruntime-web (MIT), followed by alpha-preserving
     art stylization and per-product 3D/mesh warping + multiply lighting compositing.
   - Zero backend calls, zero paid APIs on user upload. */
(function () {
  "use strict";

  var STYLES = [
    { id: "watercolor", name: "Watercolor" },
    { id: "renaissance", name: "Renaissance" },
    { id: "line-art", name: "Line art" },
    { id: "pop-art", name: "Pop art" },
    { id: "oil", name: "Oil paint" },
    { id: "cartoon", name: "Cartoon" }
  ];

  var SAMPLES = [
    { id: "corgi", name: "Corgi" },
    { id: "golden", name: "Golden retriever" },
    { id: "pug", name: "Pug" }
  ];

  var PRODUCTS = [
    { id: "mug", name: "Mug" },
    { id: "tee", name: "T-shirt" },
    { id: "pillow", name: "Throw pillow" },
    { id: "hoodie", name: "Hoodie" },
    { id: "canvas", name: "Wall canvas" },
    { id: "phone", name: "Phone case" },
    { id: "ornament", name: "Holiday ornament" },
    { id: "blanket", name: "Fleece blanket" }
  ];

  /* Pre-rendered studio AI showcase mockups for default Corgi at zoom 1.0x */
  var AI_MOCKUPS = {
    "watercolor--mug": "images/tryon-ai/watercolor--mug.jpg",
    "watercolor--tee": "images/tryon-ai/watercolor--tee.jpg",
    "watercolor--pillow": "images/tryon-ai/watercolor--pillow.jpg",
    "watercolor--hoodie": "images/tryon-ai/watercolor--hoodie.jpg",
    "watercolor--canvas": "images/tryon-ai/watercolor--canvas.jpg",
    "watercolor--phone": "images/tryon-ai/watercolor--phone.jpg",
    "watercolor--ornament": "images/tryon-ai/watercolor--ornament.jpg",
    "watercolor--blanket": "images/tryon-ai/watercolor--blanket.jpg",
    "renaissance--pillow": "images/tryon-ai/renaissance--pillow.jpg",
    "line-art--pillow": "images/tryon-ai/line-art--pillow.jpg",
    "pop-art--pillow": "images/tryon-ai/pop-art--pillow.jpg",
    "oil--pillow": "images/tryon-ai/oil--pillow.jpg",
    "cartoon--pillow": "images/tryon-ai/cartoon--pillow.jpg",
    "renaissance--mug": "images/tryon-ai/renaissance--mug.jpg",
    "line-art--mug": "images/tryon-ai/line-art--mug.jpg",
    "pop-art--mug": "images/tryon-ai/pop-art--mug.jpg",
    "oil--mug": "images/tryon-ai/oil--mug.jpg",
    "cartoon--mug": "images/tryon-ai/cartoon--mug.jpg"
  };

  /* Calibrated normalized print geometry on our 1200x800 (3:2) studio blanks */
  var PRODUCT_SPEC = {
    mug: {
      type: "cylinder",
      x0: 0.275, x1: 0.645, y0: 0.175, y1: 0.835,
      arcY: 0.062, wrapAngle: 2.25, opacity: 1.0, gloss: true, shade: 1.0, spec: 0.55, blend: "print"
    },
    tee: {
      type: "rect",
      x0: 0.345, x1: 0.635, y0: 0.23, y1: 0.70,
      opacity: 1.0, foldDisplace: 3.5, shade: 1.15, spec: 0, blend: "print"
    },
    pillow: {
      type: "bulge",
      x0: 0.275, x1: 0.725, y0: 0.155, y1: 0.825,
      bulge: 0.07, opacity: 1.0, shade: 1.1, spec: 0, blend: "print"
    },
    hoodie: {
      type: "rect",
      x0: 0.375, x1: 0.625, y0: 0.355, y1: 0.635,
      opacity: 1.0, foldDisplace: 3.0, shade: 1.15, spec: 0, blend: "print"
    },
    canvas: {
      type: "rect",
      x0: 0.255, x1: 0.745, y0: 0.135, y1: 0.865,
      opacity: 1.0, foldDisplace: 0, shade: 0.9, spec: 0, blend: "print"
    },
    phone: {
      type: "phone",
      x0: 0.36, x1: 0.64, y0: 0.34, y1: 0.915,
      clip: { x: 0.345, y: 0.31, w: 0.31, h: 0.645, r: 0.03 },
      opacity: 1.0, shade: 0.8, spec: 0.35, blend: "print"
    },
    ornament: {
      type: "sphere",
      cx: 0.50, cy: 0.585, rx: 0.195, ry: 0.292,
      clipRx: 0.222, clipRy: 0.332, opacity: 1.0, gloss: true, shade: 1.0, spec: 0.7, blend: "print"
    },
    blanket: {
      type: "quad",
      quad: [[0.27, 0.18], [0.73, 0.18], [0.79, 0.84], [0.21, 0.84]],
      opacity: 1.0, shade: 1.1, spec: 0, blend: "print"
    }
  };

  var STYLE_FILES = {
    "watercolor": "images/styles/watercolor.png",
    "renaissance": "images/styles/renaissance.png",
    "line-art": "images/styles/line-art.png",
    "pop-art": "images/styles/pop-art.png",
    "oil": "images/styles/oil.png",
    "cartoon": "images/styles/cartoon.png"
  };

  var state = {
    source: "sample", // "sample" | "upload"
    sample: "corgi",
    uploadImg: null,
    uploadKey: null,
    style: "watercolor",
    product: "mug",
    zoom: 1.0,
    renderSeq: 0
  };

  var imgCache = {};
  var cutoutCache = {};
  var styledCache = {};
  var ortSessionPromise = null;

  var els = {};

  function $(id) { return document.getElementById(id); }

  function loadImage(src) {
    if (imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Failed to load " + src)); };
      img.src = src;
    });
    return imgCache[src];
  }

  function setStatus(msg, isError) {
    if (!els.status) return;
    els.status.textContent = msg || "";
    els.status.className = "tryon-status" + (isError ? " is-error" : "");
  }

  function setLoading(on, msg) {
    if (els.frame) els.frame.classList.toggle("is-loading", !!on);
    if (msg !== undefined) setStatus(msg, false);
  }

  function getOrtSession() {
    if (ortSessionPromise) return ortSessionPromise;
    ortSessionPromise = (async function () {
      if (typeof window.ort === "undefined") {
        throw new Error("ONNX Runtime Web not loaded");
      }
      var ort = window.ort;
      ort.env.wasm.wasmPaths = new URL("vendor/ort/", window.location.href).href;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      ort.env.logLevel = "error";
      return await ort.InferenceSession.create("models/u2netp.onnx", {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all"
      });
    })();
    return ortSessionPromise;
  }

  function smoothstep(edge0, edge1, x) {
    var t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  /* Fallback soft oval cutout if WASM fails */
  function fallbackCutout(img) {
    var maxSide = 768;
    var scale = Math.min(1, maxSide / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    var w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    var h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    var id = ctx.getImageData(0, 0, w, h);
    var d = id.data;
    var cx = w * 0.5, cy = h * 0.48;
    var rx = w * 0.44, ry = h * 0.45;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var dx = (x - cx) / rx;
        var dy = (y - cy) / ry;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var a = 1 - smoothstep(0.75, 1.0, dist);
        d[(y * w + x) * 4 + 3] = Math.round(a * 255);
      }
    }
    ctx.putImageData(id, 0, 0);
    return c;
  }


  /* ---------- Round 2: matte refinement (guided filter + erode + defringe) ---------- */
  function boxBlurF(src, w, h, r) {
    if (r < 1) return src.slice();
    var tmp = new Float32Array(w * h);
    var out = new Float32Array(w * h);
    var i, x, y, sum, cnt;
    for (y = 0; y < h; y++) {
      var row = y * w;
      sum = 0;
      for (x = 0; x <= r && x < w; x++) sum += src[row + x];
      cnt = Math.min(w, r + 1);
      for (x = 0; x < w; x++) {
        tmp[row + x] = sum / cnt;
        var add = x + r + 1, rem = x - r;
        if (add < w) { sum += src[row + add]; cnt++; }
        if (rem >= 0) { sum -= src[row + rem]; cnt--; }
      }
    }
    for (x = 0; x < w; x++) {
      sum = 0; cnt = 0;
      for (y = 0; y <= r && y < h; y++) { sum += tmp[y * w + x]; cnt++; }
      for (y = 0; y < h; y++) {
        out[y * w + x] = sum / cnt;
        var addY = y + r + 1, remY = y - r;
        if (addY < h) { sum += tmp[addY * w + x]; cnt++; }
        if (remY >= 0) { sum -= tmp[remY * w + x]; cnt--; }
      }
    }
    return out;
  }

  /* Guided filter (He et al.) — refines the coarse 320px mask against the photo's own edges */
  function guidedFilter(I, p, w, h, r, eps) {
    var n = w * h, i;
    var meanI = boxBlurF(I, w, h, r);
    var meanP = boxBlurF(p, w, h, r);
    var II = new Float32Array(n), IP = new Float32Array(n);
    for (i = 0; i < n; i++) { II[i] = I[i] * I[i]; IP[i] = I[i] * p[i]; }
    var corrI = boxBlurF(II, w, h, r);
    var corrIP = boxBlurF(IP, w, h, r);
    var a = new Float32Array(n), b = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var varI = corrI[i] - meanI[i] * meanI[i];
      var covIP = corrIP[i] - meanI[i] * meanP[i];
      a[i] = covIP / (varI + eps);
      b[i] = meanP[i] - a[i] * meanI[i];
    }
    var meanA = boxBlurF(a, w, h, r);
    var meanB = boxBlurF(b, w, h, r);
    var q = new Float32Array(n);
    for (i = 0; i < n; i++) q[i] = meanA[i] * I[i] + meanB[i];
    return q;
  }

  function minFilterF(src, w, h, r) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    var x, y, k, m;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        m = 1;
        for (k = -r; k <= r; k++) {
          var xx = x + k; if (xx < 0 || xx >= w) continue;
          var v = src[y * w + xx]; if (v < m) m = v;
        }
        tmp[y * w + x] = m;
      }
    }
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        m = 1;
        for (k = -r; k <= r; k++) {
          var yy = y + k; if (yy < 0 || yy >= h) continue;
          var v2 = tmp[yy * w + x]; if (v2 < m) m = v2;
        }
        out[y * w + x] = m;
      }
    }
    return out;
  }

  /* Normalized-convolution colour estimate: blur (colour*weight) / blur(weight) */
  function weightedColorBlur(rgba, weight, w, h, r) {
    var n = w * h;
    var wsum = boxBlurF(weight, w, h, r);
    var out = new Float32Array(n * 3);
    for (var c = 0; c < 3; c++) {
      var cw = new Float32Array(n);
      for (var i = 0; i < n; i++) cw[i] = rgba[i * 4 + c] * weight[i];
      var cb = boxBlurF(cw, w, h, r);
      for (var j = 0; j < n; j++) out[j * 3 + c] = wsum[j] > 1e-4 ? cb[j] / wsum[j] : -1;
    }
    return out;
  }

  function refineMatte(rgba, alpha, w, h) {
    var n = w * h, i;
    var guide = new Float32Array(n);
    for (i = 0; i < n; i++) guide[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    var q = guidedFilter(guide, alpha, w, h, 6, 1e-4);
    for (i = 0; i < n; i++) q[i] = Math.max(0, Math.min(1, q[i]));
    // Contract the matte ~1.5px to drop the contaminated outer rim, then feather ~1px
    var er = minFilterF(q, w, h, 3);
    var fe = boxBlurF(er, w, h, 1);
    fe = boxBlurF(fe, w, h, 1);
    var a = new Float32Array(n);
    for (i = 0; i < n; i++) a[i] = smoothstep(0.12, 0.88, fe[i]);

    // Colour decontamination: estimate local background + foreground colours
    var bgW = new Float32Array(n), fgW = new Float32Array(n);
    for (i = 0; i < n; i++) {
      bgW[i] = q[i] < 0.08 ? 1 : 0;
      fgW[i] = a[i] > 0.97 ? 1 : 0;
    }
    var BG = weightedColorBlur(rgba, bgW, w, h, 46);
    var FG = weightedColorBlur(rgba, fgW, w, h, 16);
    var FG2 = weightedColorBlur(rgba, fgW, w, h, 46);
    // global background fallback
    var gbg = [0, 0, 0], gcnt = 0;
    for (i = 0; i < n; i += 3) if (bgW[i]) { gbg[0] += rgba[i * 4]; gbg[1] += rgba[i * 4 + 1]; gbg[2] += rgba[i * 4 + 2]; gcnt++; }
    if (gcnt) { gbg[0] /= gcnt; gbg[1] /= gcnt; gbg[2] /= gcnt; } else { gbg = [255, 255, 255]; }

    var out = new Uint8ClampedArray(n * 4);
    for (i = 0; i < n; i++) {
      var al = a[i];
      var r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      if (al <= 0.002) { out[i * 4 + 3] = 0; continue; }
      var br = BG[i * 3] >= 0 ? BG[i * 3] : gbg[0];
      var bgc = BG[i * 3 + 1] >= 0 ? BG[i * 3 + 1] : gbg[1];
      var bb = BG[i * 3 + 2] >= 0 ? BG[i * 3 + 2] : gbg[2];
      var fr = FG[i * 3], fgc = FG[i * 3 + 1], fb = FG[i * 3 + 2];
      if (fr < 0 && FG2[i * 3] >= 0) { fr = FG2[i * 3]; fgc = FG2[i * 3 + 1]; fb = FG2[i * 3 + 2]; }
      var hasF = fr >= 0;
      if (al < 0.995) {
        // Un-premultiply against estimated background: F = (C - (1-a) B) / a
        var aa = Math.max(al, 0.25);
        var ur = (r - (1 - aa) * br) / aa;
        var ug = (g - (1 - aa) * bgc) / aa;
        var ub = (b - (1 - aa) * bb) / aa;
        r = ur; g = ug; b = ub;
      }
      // Edge band: pull residual spill toward interior fur colour
      var edge = hasF && (al < 0.995 || q[i] < 0.985);
      if (edge) {
        var t = al < 0.995 ? 1.0 : 0.8;
        r = r * (1 - t) + fr * t;
        g = g * (1 - t) + fgc * t;
        b = b * (1 - t) + fb * t;
      }
      // Green-spill suppression near the edge (dark grass backgrounds)
      if (hasF && al < 0.999) {
        var spill = g - Math.max(r, b);
        var fspill = fgc - Math.max(fr, fb);
        if (spill > fspill + 4) {
          var excess = spill - Math.max(0, fspill);
          g -= excess;
        }
      }
      out[i * 4] = Math.max(0, Math.min(255, r));
      out[i * 4 + 1] = Math.max(0, Math.min(255, g));
      out[i * 4 + 2] = Math.max(0, Math.min(255, b));
      out[i * 4 + 3] = Math.round(al * 255);
    }
    return out;
  }

  function distToBackground(alpha, w, h) {
    var n = w * h, i, x, y;
    var d = new Float32Array(n);
    for (i = 0; i < n; i++) d[i] = alpha[i] < 0.05 ? 0 : 1e6;
    var D1 = 1, D2 = 1.4142;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        i = y * w + x;
        var v = d[i];
        if (x > 0) v = Math.min(v, d[i - 1] + D1);
        if (y > 0) v = Math.min(v, d[i - w] + D1);
        if (x > 0 && y > 0) v = Math.min(v, d[i - w - 1] + D2);
        if (x < w - 1 && y > 0) v = Math.min(v, d[i - w + 1] + D2);
        d[i] = v;
      }
    }
    for (y = h - 1; y >= 0; y--) {
      for (x = w - 1; x >= 0; x--) {
        i = y * w + x;
        var v2 = d[i];
        if (x < w - 1) v2 = Math.min(v2, d[i + 1] + D1);
        if (y < h - 1) v2 = Math.min(v2, d[i + w] + D1);
        if (x < w - 1 && y < h - 1) v2 = Math.min(v2, d[i + w + 1] + D2);
        if (x > 0 && y < h - 1) v2 = Math.min(v2, d[i + w - 1] + D2);
        d[i] = v2;
      }
    }
    return d;
  }

  function suppressFringe(src, refined, w, h) {
    var n = w * h, i;
    var alpha = new Float32Array(n);
    for (i = 0; i < n; i++) alpha[i] = refined[i * 4 + 3] / 255;
    var dist = distToBackground(alpha, w, h);
    var bgW = new Float32Array(n), fgW = new Float32Array(n);
    for (i = 0; i < n; i++) {
      bgW[i] = alpha[i] < 0.04 ? 1 : 0;
      fgW[i] = alpha[i] > 0.97 ? 1 : 0;
    }
    var BG = weightedColorBlur(src, bgW, w, h, 46);
    var FG = weightedColorBlur(src, fgW, w, h, 18);
    var FG2 = weightedColorBlur(src, fgW, w, h, 48);
    var gbg = [0, 0, 0], gc = 0;
    for (i = 0; i < n; i += 2) if (bgW[i]) { gbg[0] += src[i * 4]; gbg[1] += src[i * 4 + 1]; gbg[2] += src[i * 4 + 2]; gc++; }
    if (gc) { gbg[0] /= gc; gbg[1] /= gc; gbg[2] /= gc; }
    var bgGreen = gbg[1] > gbg[0] + 3 && gbg[1] > gbg[2] + 8;
    for (i = 0; i < n; i++) {
      var al = alpha[i];
      if (al <= 0.002) continue;
      var r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2];
      var br = BG[i * 3] >= 0 ? BG[i * 3] : gbg[0];
      var bgc = BG[i * 3 + 1] >= 0 ? BG[i * 3 + 1] : gbg[1];
      var bb = BG[i * 3 + 2] >= 0 ? BG[i * 3 + 2] : gbg[2];
      var fr = FG[i * 3], fgc = FG[i * 3 + 1], fb = FG[i * 3 + 2];
      if (fr < 0 && FG2[i * 3] >= 0) { fr = FG2[i * 3]; fgc = FG2[i * 3 + 1]; fb = FG2[i * 3 + 2]; }
      var dB = Math.sqrt((r - br) * (r - br) + (g - bgc) * (g - bgc) + (b - bb) * (b - bb));
      var dF = fr < 0 ? 1e6 : Math.sqrt((r - fr) * (r - fr) + (g - fgc) * (g - fgc) + (b - fb) * (b - fb));
      var ratio = dB / Math.max(dF, 1);
      var near = 1 - smoothstep(18, 40, dist[i]);
      var like = 1 - smoothstep(0.55, 1.15, ratio);
      var sup = near * like;
      if (bgGreen) {
        var olive = (1 - smoothstep(10, 22, r - g)) * (1 - smoothstep(185, 215, r)) * (1 - smoothstep(24, 42, dist[i]));
        if (olive > sup) sup = olive;
      }
      if (sup > 0) {
        al = al * (1 - Math.min(1, sup));
        refined[i * 4 + 3] = Math.round(al * 255);
      }
      if (fr >= 0 && dist[i] < 16 && al > 0.02 && al < 0.995) {
        var t = 0.7;
        refined[i * 4] = Math.round(refined[i * 4] * (1 - t) + fr * t);
        refined[i * 4 + 1] = Math.round(refined[i * 4 + 1] * (1 - t) + fgc * t);
        refined[i * 4 + 2] = Math.round(refined[i * 4 + 2] * (1 - t) + fb * t);
      }
    }
    return refined;
  }

  /* Run u2netp.onnx in-browser background removal and crop tightly around whole pet with generous padding */
  async function segmentPet(img, cacheKey) {
    if (cutoutCache[cacheKey]) return cutoutCache[cacheKey];

    var srcW = img.naturalWidth || img.width;
    var srcH = img.naturalHeight || img.height;
    var maxSide = 768;
    var scale = Math.min(1, maxSide / Math.max(srcW, srcH));
    var w = Math.max(1, Math.round(srcW * scale));
    var h = Math.max(1, Math.round(srcH * scale));

    var cutout;
    try {
      var session = await getOrtSession();
      var S = 320;
      var prep = document.createElement("canvas");
      prep.width = S;
      prep.height = S;
      var pctx = prep.getContext("2d", { willReadFrequently: true });
      pctx.drawImage(img, 0, 0, S, S);
      var pdata = pctx.getImageData(0, 0, S, S).data;

      var mean = [0.485, 0.456, 0.406];
      var std = [0.229, 0.224, 0.225];
      var input = new Float32Array(3 * S * S);
      var hw = S * S;
      for (var i = 0; i < hw; i++) {
        var r = pdata[i * 4] / 255;
        var g = pdata[i * 4 + 1] / 255;
        var b = pdata[i * 4 + 2] / 255;
        input[i] = (r - mean[0]) / std[0];
        input[hw + i] = (g - mean[1]) / std[1];
        input[2 * hw + i] = (b - mean[2]) / std[2];
      }

      var tensor = new window.ort.Tensor("float32", input, [1, 3, S, S]);
      var feeds = {};
      feeds[session.inputNames[0]] = tensor;
      var results = await session.run(feeds);
      var out = results[session.outputNames[0]].data;

      var minV = Infinity, maxV = -Infinity;
      for (var k = 0; k < hw; k++) {
        if (out[k] < minV) minV = out[k];
        if (out[k] > maxV) maxV = out[k];
      }
      var range = maxV - minV || 1;

      var minV = Infinity, maxV = -Infinity;
      for (var k = 0; k < hw; k++) {
        if (out[k] < minV) minV = out[k];
        if (out[k] > maxV) maxV = out[k];
      }
      var range = maxV - minV || 1;
      var rawMask = new Float32Array(hw);
      for (var j = 0; j < hw; j++) rawMask[j] = (out[j] - minV) / range;

      // Upscale the coarse mask to working resolution (bilinear)
      var maskSmall = document.createElement("canvas");
      maskSmall.width = S;
      maskSmall.height = S;
      var msctx = maskSmall.getContext("2d", { willReadFrequently: true });
      var mid = msctx.createImageData(S, S);
      for (var j2 = 0; j2 < hw; j2++) {
        var mv = Math.round(rawMask[j2] * 255);
        mid.data[j2 * 4] = mv; mid.data[j2 * 4 + 1] = mv; mid.data[j2 * 4 + 2] = mv; mid.data[j2 * 4 + 3] = 255;
      }
      msctx.putImageData(mid, 0, 0);
      var maskFull = document.createElement("canvas");
      maskFull.width = w;
      maskFull.height = h;
      var mfctx = maskFull.getContext("2d", { willReadFrequently: true });
      mfctx.imageSmoothingEnabled = true;
      mfctx.imageSmoothingQuality = "high";
      mfctx.drawImage(maskSmall, 0, 0, w, h);
      var mfd = mfctx.getImageData(0, 0, w, h).data;
      var alpha0 = new Float32Array(w * h);
      for (var m = 0; m < w * h; m++) alpha0[m] = mfd[m * 4] / 255;
      var rawTouchL = false, rawTouchR = false, rawTouchT = false, rawTouchB = false;
      for (var t = 0; t < w * h; t++) {
        if (alpha0[t] > 0.5) {
          var tx = t % w, ty = (t / w) | 0;
          if (tx <= 3) rawTouchL = true;
          if (tx >= w - 4) rawTouchR = true;
          if (ty <= 3) rawTouchT = true;
          if (ty >= h - 4) rawTouchB = true;
        }
      }

      var work = document.createElement("canvas");
      work.width = w;
      work.height = h;
      var wctx = work.getContext("2d", { willReadFrequently: true });
      wctx.drawImage(img, 0, 0, w, h);
      var wid = wctx.getImageData(0, 0, w, h);

      // Guided-filter refinement + erosion + feather + colour decontamination
      var refined = refineMatte(wid.data, alpha0, w, h);
      refined = suppressFringe(wid.data, refined, w, h);
      var wd = refined;

      var minX = w, minY = h, maxX = 0, maxY = 0, count = 0;
      var touchL = false, touchR = false, touchT = false, touchB = false;
      for (var py = 0; py < h; py++) {
        for (var px = 0; px < w; px++) {
          var alpha = wd[(py * w + px) * 4 + 3];
          if (alpha > 32) {
            count++;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
            if (px <= 1) touchL = true;
            if (px >= w - 2) touchR = true;
            if (py <= 1) touchT = true;
            if (py >= h - 2) touchB = true;
          }
        }
      }

      if (count < w * h * 0.02) {
        cutout = fallbackCutout(img);
      } else {
        // Where the photo itself cuts the pet off at a border, dissolve that straight cut
        // with a soft inward fade so it never reads as a rectangular sticker edge.
        // Straight photo-crop borders read as a sticker. Fade inward from each
        // cropped border, and widen that fade toward the cropped corner so the
        // cut edge bows instead of staying a straight line. Uncropped sides,
        // including the top of the head, are left alone.
        if (rawTouchL || rawTouchR || rawTouchT || rawTouchB) {
          var spanY = Math.max(1, (h - 1) - minY);
          var spanX = Math.max(1, (w - 1) - minX);
          for (var fy = 0; fy < h; fy++) {
            var down = Math.max(0, Math.min(1, (fy - minY) / spanY));
            var bowY = smoothstep(0.18, 1.0, down);
            for (var fx = 0; fx < w; fx++) {
              var across = Math.max(0, Math.min(1, (fx - minX) / spanX));
              var bowX = smoothstep(0.18, 1.0, across);
              var f = 1;
              if (rawTouchR) {
                var bandR = w * (0.10 + 0.34 * bowY);
                f *= smoothstep(0, bandR, (w - 1) - fx);
              }
              if (rawTouchL) {
                var bandL = w * (0.10 + 0.34 * bowY);
                f *= smoothstep(0, bandL, fx);
              }
              if (rawTouchB) {
                var bandB = h * (0.10 + 0.28 * bowX);
                // stronger rounding only on the cropped side, keep the uncropped left chest
                if (!rawTouchR) bandB = h * (0.05 + 0.10 * bowX);
                f *= smoothstep(0, bandB, (h - 1) - fy);
              }
              if (rawTouchT) {
                var bandT = h * (0.08 + 0.22 * bowX);
                f *= smoothstep(0, bandT, fy);
              }
              if (f < 0.999) {
                var fidx = (fy * w + fx) * 4 + 3;
                wd[fidx] = Math.round(wd[fidx] * f);
              }
            }
          }
        }
        wid.data.set(wd);
        wctx.putImageData(wid, 0, 0);

        // Recompute bounds after fading, with padding so ears/head are never clipped
        minX = w; minY = h; maxX = 0; maxY = 0;
        for (var qy = 0; qy < h; qy++) {
          for (var qx = 0; qx < w; qx++) {
            if (wd[(qy * w + qx) * 4 + 3] > 8) {
              if (qx < minX) minX = qx;
              if (qx > maxX) maxX = qx;
              if (qy < minY) minY = qy;
              if (qy > maxY) maxY = qy;
            }
          }
        }
        var bw = maxX - minX + 1;
        var bh = maxY - minY + 1;
        var padX = Math.round(bw * 0.04) + 2;
        var padY = Math.round(bh * 0.04) + 2;
        var cx0 = Math.max(0, minX - padX);
        var cy0 = Math.max(0, minY - padY);
        var cx1 = Math.min(w, maxX + padX + 1);
        var cy1 = Math.min(h, maxY + padY + 1);

        cutout = document.createElement("canvas");
        cutout.width = cx1 - cx0;
        cutout.height = cy1 - cy0;
        cutout.getContext("2d").drawImage(work, cx0, cy0, cutout.width, cutout.height, 0, 0, cutout.width, cutout.height);
      }
    } catch (err) {
      cutout = fallbackCutout(img);
    }

    cutoutCache[cacheKey] = cutout;
    return cutout;
  }

  /* Alpha-preserving browser art styles (never fills transparent background!) */
  function applyArtStyle(cutoutCanvas, styleId, cacheKey) {
    var fullKey = cacheKey + "::" + styleId;
    if (styledCache[fullKey]) return styledCache[fullKey];

    var w = cutoutCanvas.width;
    var h = cutoutCanvas.height;
    var out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    var ctx = out.getContext("2d", { willReadFrequently: true });

    if (styleId === "watercolor") {
      ctx.filter = "saturate(1.22) contrast(1.06) brightness(1.06)";
      ctx.drawImage(cutoutCanvas, 0, 0);
      ctx.filter = "none";
      var id = ctx.getImageData(0, 0, w, h);
      var d = id.data;
      // Soft pastel watercolor lift + subtle organic pigment grain
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        var lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        d[i]     = Math.min(255, Math.round(d[i] * 0.94 + 22));
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * 0.93 + 20));
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * 0.92 + 18));
        // Soften deep blacks into warm watercolor umber
        if (lum < 45) {
          d[i] += 18; d[i + 1] += 12; d[i + 2] += 10;
        }
      }
      ctx.putImageData(id, 0, 0);
    } else if (styleId === "renaissance") {
      ctx.filter = "contrast(1.22) saturate(1.15) sepia(0.28) brightness(0.95)";
      ctx.drawImage(cutoutCanvas, 0, 0);
      ctx.filter = "none";
      var rid = ctx.getImageData(0, 0, w, h);
      var rd = rid.data;
      for (var r = 0; r < rd.length; r += 4) {
        if (rd[r + 3] === 0) continue;
        rd[r]     = Math.min(255, Math.round(rd[r] * 1.06 + 6));
        rd[r + 1] = Math.min(255, Math.round(rd[r + 1] * 0.98));
        rd[r + 2] = Math.max(0, Math.round(rd[r + 2] * 0.82));
      }
      ctx.putImageData(rid, 0, 0);
    } else if (styleId === "line-art") {
      // Crisp black-ink botanical/portrait line art with transparent exterior
      ctx.drawImage(cutoutCanvas, 0, 0);
      var src = ctx.getImageData(0, 0, w, h);
      var sd = src.data;
      var gray = new Float32Array(w * h);
      for (var gi = 0; gi < w * h; gi++) {
        gray[gi] = 0.299 * sd[gi * 4] + 0.587 * sd[gi * 4 + 1] + 0.114 * sd[gi * 4 + 2];
      }
      var lid = ctx.createImageData(w, h);
      var ld = lid.data;
      for (var y = 1; y < h - 1; y++) {
        for (var x = 1; x < w - 1; x++) {
          var p = y * w + x;
          var a = sd[p * 4 + 3];
          if (a < 10) continue;
          var gx = -gray[p - w - 1] + gray[p - w + 1] - 2 * gray[p - 1] + 2 * gray[p + 1] - gray[p + w - 1] + gray[p + w + 1];
          var gy = -gray[p - w - 1] - 2 * gray[p - w] - gray[p - w + 1] + gray[p + w - 1] + 2 * gray[p + w] + gray[p + w + 1];
          var mag = Math.sqrt(gx * gx + gy * gy);
          // Blend crisp ink lines with subtle shading on dark features (eyes/nose)
          var ink = Math.max(0, Math.min(255, 255 - mag * 1.45));
          if (gray[p] < 55) ink = Math.min(ink, gray[p] * 1.9);
          var v = ink < 185 ? Math.max(18, Math.round(ink * 0.72)) : 252;
          ld[p * 4] = v;
          ld[p * 4 + 1] = v;
          ld[p * 4 + 2] = v;
          // Make near-white interior slightly transparent so ink blends seamlessly onto product!
          ld[p * 4 + 3] = v > 235 ? Math.round(a * 0.15) : a;
        }
      }
      ctx.putImageData(lid, 0, 0);
    } else if (styleId === "pop-art") {
      ctx.filter = "saturate(1.9) contrast(1.38) brightness(1.04)";
      ctx.drawImage(cutoutCanvas, 0, 0);
      ctx.filter = "none";
      var pid = ctx.getImageData(0, 0, w, h);
      var pd = pid.data;
      for (var pi = 0; pi < pd.length; pi += 4) {
        if (pd[pi + 3] === 0) continue;
        pd[pi]     = Math.round(pd[pi] / 48) * 48;
        pd[pi + 1] = Math.round(pd[pi + 1] / 48) * 48;
        pd[pi + 2] = Math.round(pd[pi + 2] / 48) * 48;
      }
      ctx.putImageData(pid, 0, 0);
    } else if (styleId === "oil") {
      ctx.filter = "saturate(1.35) contrast(1.2) brightness(0.98)";
      ctx.drawImage(cutoutCanvas, 0, 0);
      ctx.filter = "none";
      var oid = ctx.getImageData(0, 0, w, h);
      var od = oid.data;
      for (var oi = 0; oi < od.length; oi += 4) {
        if (od[oi + 3] === 0) continue;
        od[oi]     = Math.min(255, Math.round(od[oi] / 24) * 24 + 6);
        od[oi + 1] = Math.min(255, Math.round(od[oi + 1] / 24) * 24 + 4);
        od[oi + 2] = Math.min(255, Math.round(od[oi + 2] / 24) * 24);
      }
      ctx.putImageData(oid, 0, 0);
    } else {
      // cartoon: clean cel-shaded vibrant look
      ctx.filter = "saturate(1.48) contrast(1.18) brightness(1.05)";
      ctx.drawImage(cutoutCanvas, 0, 0);
      ctx.filter = "none";
      var cid = ctx.getImageData(0, 0, w, h);
      var cd = cid.data;
      for (var ci = 0; ci < cd.length; ci += 4) {
        if (cd[ci + 3] === 0) continue;
        cd[ci]     = Math.round(cd[ci] / 36) * 36;
        cd[ci + 1] = Math.round(cd[ci + 1] / 36) * 36;
        cd[ci + 2] = Math.round(cd[ci + 2] / 36) * 36;
      }
      ctx.putImageData(cid, 0, 0);
    }

    styledCache[fullKey] = out;
    return out;
  }

  /* Fit artwork cleanly inside a target box with aspect preservation (contain) + zoom */
  function createFittedArt(artCanvas, targetW, targetH, zoom) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(targetW));
    c.height = Math.max(1, Math.round(targetH));
    var ctx = c.getContext("2d", { willReadFrequently: true });
    var ar = artCanvas.width / artCanvas.height;
    var tr = c.width / c.height;
    var dw, dh;
    if (ar > tr) {
      dw = c.width * 0.94 * zoom;
      dh = dw / ar;
    } else {
      dh = c.height * 0.94 * zoom;
      dw = dh * ar;
    }
    var dx = (c.width - dw) / 2;
    var dy = (c.height - dh) / 2;
    ctx.drawImage(artCanvas, dx, dy, dw, dh);
    return c;
  }

  /* Pixel-exact bilinear backward-mapping warp (ZERO triangle seams!) */
  function warpBackward(targetCtx, artCanvas, dstX, dstY, dstW, dstH, invMapFn) {
    var x0 = Math.max(0, Math.floor(dstX));
    var y0 = Math.max(0, Math.floor(dstY));
    var w = Math.min(targetCtx.canvas.width - x0, Math.ceil(dstW));
    var h = Math.min(targetCtx.canvas.height - y0, Math.ceil(dstH));
    if (w <= 0 || h <= 0) return;

    var aw = artCanvas.width, ah = artCanvas.height;
    var srcData = artCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, aw, ah).data;
    var outImg = targetCtx.createImageData(w, h);
    var od = outImg.data;

    for (var py = 0; py < h; py++) {
      var gy = y0 + py;
      for (var px = 0; px < w; px++) {
        var gx = x0 + px;
        var uv = invMapFn(gx, gy);
        if (!uv) continue;
        var u = uv[0], v = uv[1];
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;

        var sx = u * (aw - 1);
        var sy = v * (ah - 1);
        var ix = sx | 0, iy = sy | 0;
        var fx = sx - ix, fy = sy - iy;
        var ix1 = ix + 1 < aw ? ix + 1 : ix;
        var iy1 = iy + 1 < ah ? iy + 1 : iy;

        var i00 = (iy * aw + ix) * 4;
        var i10 = (iy * aw + ix1) * 4;
        var i01 = (iy1 * aw + ix) * 4;
        var i11 = (iy1 * aw + ix1) * 4;

        var w00 = (1 - fx) * (1 - fy);
        var w10 = fx * (1 - fy);
        var w01 = (1 - fx) * fy;
        var w11 = fx * fy;

        var a = srcData[i00 + 3] * w00 + srcData[i10 + 3] * w10 + srcData[i01 + 3] * w01 + srcData[i11 + 3] * w11;
        if (a < 1) continue;
        var oi = (py * w + px) * 4;
        od[oi]     = srcData[i00]     * w00 + srcData[i10]     * w10 + srcData[i01]     * w01 + srcData[i11]     * w11;
        od[oi + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
        od[oi + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
        od[oi + 3] = a;
      }
    }
    targetCtx.putImageData(outImg, x0, y0);
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Composite stylized transparent pet onto blank product with 3D warp + multiply lighting */
  function compositeOnProduct(ctx, blankImg, styledArt, productId, zoom) {
    var W = ctx.canvas.width;
    var H = ctx.canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(blankImg, 0, 0, W, H);

    var spec = PRODUCT_SPEC[productId];
    if (!spec) return;

    // Render warped artwork onto an isolated transparent layer first
    var layer = document.createElement("canvas");
    layer.width = W;
    layer.height = H;
    var lctx = layer.getContext("2d", { willReadFrequently: true });

    if (spec.type === "cylinder") {
      var bx0 = spec.x0 * W, bx1 = spec.x1 * W;
      var by0 = spec.y0 * H, by1 = spec.y1 * H;
      var bw = bx1 - bx0, bh = by1 - by0;
      var fitted = createFittedArt(styledArt, bw, bh, zoom);
      var halfAng = spec.wrapAngle / 2;
      var sinMax = Math.sin(halfAng);
      var cosHalf = Math.cos(halfAng);
      var arcPx = spec.arcY * H;
      // True cylindrical projection: horizontal position follows sin(theta) so the
      // artwork compresses toward the silhouette edges; horizontal lines bow with
      // the rim ellipse (front of the rim dips toward the viewer / downward).
      warpBackward(lctx, fitted, bx0, by0 - arcPx - 2, bw, bh + 2 * arcPx + 4, function (gx, gy) {
        var nx = ((gx + 0.5 - bx0) / bw) * 2 - 1;
        if (nx < -1 || nx > 1) return null;
        var theta = Math.asin(Math.max(-1, Math.min(1, nx * sinMax)));
        var u = theta / spec.wrapAngle + 0.5;
        var bow = (Math.cos(theta) - cosHalf) / Math.max(1e-6, 1 - cosHalf); // 1 at centre, 0 at edges
        var v = (gy + 0.5 - by0 - bow * arcPx) / bh;
        return [u, v];
      });
    } else if (spec.type === "bulge") {
      var px0 = spec.x0 * W, px1 = spec.x1 * W;
      var py0 = spec.y0 * H, py1 = spec.y1 * H;
      var pw = px1 - px0, ph = py1 - py0;
      var pfitted = createFittedArt(styledArt, pw, ph, zoom);
      warpBackward(lctx, pfitted, px0, py0, pw, ph, function (gx, gy) {
        var du = (gx - px0) / pw - 0.5;
        var dv = (gy - py0) / ph - 0.5;
        var r2 = du * du + dv * dv;
        var k = 1 - spec.bulge * (1 - 4 * r2);
        return [0.5 + du * k, 0.5 + dv * k];
      });
    } else if (spec.type === "sphere") {
      var cx = spec.cx * W, cy = spec.cy * H;
      var rx = spec.rx * W, ry = spec.ry * H;
      var sfitted = createFittedArt(styledArt, rx * 2, ry * 2, zoom);
      var clipRx = spec.clipRx * W, clipRy = spec.clipRy * H;
      // Spherical projection: surface angle = asin(r) so the design compresses
      // toward the silhouette; straight artwork edges bow around the ball.
      warpBackward(lctx, sfitted, cx - clipRx, cy - clipRy, clipRx * 2, clipRy * 2, function (gx, gy) {
        var dx = (gx + 0.5 - cx) / clipRx, dy = (gy + 0.5 - cy) / clipRy;
        if (dx * dx + dy * dy > 1) return null;
        var nx = (gx + 0.5 - cx) / rx, ny = (gy + 0.5 - cy) / ry;
        var r = Math.sqrt(nx * nx + ny * ny);
        if (r >= 1) return null;
        var k = 1.45;
        var angle = Math.asin(Math.min(1, r * Math.sin(k))) / k;
        var scale = r > 1e-4 ? angle / r : 1;
        return [0.5 + nx * scale * 0.5, 0.5 + ny * scale * 0.5];
      });
    } else if (spec.type === "quad") {
      var q = spec.quad.map(function (pt) { return [pt[0] * W, pt[1] * H]; });
      var topY = q[0][1], botY = q[3][1];
      var minX = Math.min(q[0][0], q[3][0]), maxX = Math.max(q[1][0], q[2][0]);
      var qw = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
      var qh = botY - topY;
      var qfitted = createFittedArt(styledArt, qw, qh, zoom);
      warpBackward(lctx, qfitted, minX, topY, maxX - minX, qh, function (gx, gy) {
        var v = (gy - topY) / qh;
        if (v < 0 || v > 1) return null;
        var lx = q[0][0] + (q[3][0] - q[0][0]) * v;
        var rx2 = q[1][0] + (q[2][0] - q[1][0]) * v;
        var u = (gx - lx) / (rx2 - lx);
        return [u, v];
      });
    } else if (spec.type === "phone") {
      var fx0 = spec.x0 * W, fx1 = spec.x1 * W;
      var fy0 = spec.y0 * H, fy1 = spec.y1 * H;
      var ffitted = createFittedArt(styledArt, fx1 - fx0, fy1 - fy0, zoom);
      lctx.save();
      var cl = spec.clip;
      roundedRectPath(lctx, cl.x * W, cl.y * H, cl.w * W, cl.h * H, cl.r * W);
      lctx.clip();
      lctx.drawImage(ffitted, fx0, fy0);
      lctx.restore();
    } else {
      // rect (tee, hoodie, canvas)
      var rx0 = spec.x0 * W, rx1 = spec.x1 * W;
      var ry0 = spec.y0 * H, ry1 = spec.y1 * H;
      var rfitted = createFittedArt(styledArt, rx1 - rx0, ry1 - ry0, zoom);
      lctx.save();
      lctx.beginPath();
      lctx.rect(rx0, ry0, rx1 - rx0, ry1 - ry0);
      lctx.clip();
      lctx.drawImage(rfitted, rx0, ry0);
      lctx.restore();
    }

    // Printed-on look: lay the art over the blank, then modulate it with the
    // product photo's own luminance (shading + texture), normalized so the
    // product's mid-tone maps to 1.0, and screen back the specular highlights.
    ctx.save();
    ctx.globalAlpha = spec.opacity == null ? 1 : spec.opacity;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
    applyPrintShading(ctx, blankImg, layer, spec);
  }

  var shadeCache = {};
  function applyPrintShading(ctx, blankImg, layer, spec) {
    var W = ctx.canvas.width, H = ctx.canvas.height;
    var key = blankImg.src + "|" + W + "x" + H;
    var shade = shadeCache[key];
    if (!shade) {
      var bc = document.createElement("canvas");
      bc.width = W; bc.height = H;
      var bctx = bc.getContext("2d", { willReadFrequently: true });
      bctx.drawImage(blankImg, 0, 0, W, H);
      var bd = bctx.getImageData(0, 0, W, H).data;
      var n = W * H;
      var lum = new Float32Array(n);
      for (var i = 0; i < n; i++) lum[i] = 0.299 * bd[i * 4] + 0.587 * bd[i * 4 + 1] + 0.114 * bd[i * 4 + 2];
      var smooth = boxBlurF(lum, W, H, 6);
      smooth = boxBlurF(smooth, W, H, 6);
      shade = { lum: lum, smooth: smooth };
      shadeCache[key] = shade;
    }
    var ld = layer.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    var img = ctx.getImageData(0, 0, W, H);
    var d = img.data;
    var n2 = W * H;
    var vals = [];
    for (var j = 0; j < n2; j += 7) if (ld[j * 4 + 3] > 200) vals.push(shade.smooth[j]);
    if (!vals.length) return;
    vals.sort(function (a, b) { return a - b; });
    var mid = vals[Math.floor(vals.length / 2)] || 1;
    var shadeK = spec.shade == null ? 1 : spec.shade;
    var specK = spec.spec || 0;
    var hiCut = vals[Math.floor(vals.length * 0.97)];
    for (var p = 0; p < n2; p++) {
      var a = ld[p * 4 + 3] / 255;
      if (a <= 0.003) continue;
      var lighting = shade.smooth[p] / mid;
      var texture = shade.lum[p] / Math.max(1, shade.smooth[p]);
      var f = 1 + (lighting - 1) * shadeK * 1.45;
      f *= 1 + (texture - 1) * Math.min(1.2, shadeK);
      f = Math.max(0.38, Math.min(1.32, f));
      var o = p * 4;
      for (var c = 0; c < 3; c++) {
        var base = d[o + c];
        var v = base * f;
        if (specK > 0 && shade.smooth[p] > hiCut) {
          var hl = Math.min(1, (shade.smooth[p] - hiCut) / Math.max(4, 255 - hiCut)) * specK;
          v = 255 - (255 - v) * (1 - hl);
        }
        // Weight by artwork alpha so a soft fringe cannot darken the bare product.
        v = base * (1 - a) + v * a;
        d[o + c] = Math.max(0, Math.min(255, v));
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function styleName(id) {
    for (var i = 0; i < STYLES.length; i++) if (STYLES[i].id === id) return STYLES[i].name;
    return id;
  }

  function productName(id) {
    for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i].name;
    return id;
  }

  async function render() {
    var seq = ++state.renderSeq;
    var ctx = els.canvas.getContext("2d", { willReadFrequently: true });

    if (els.caption) {
      els.caption.textContent = styleName(state.style) + " × " + productName(state.product);
    }

    var aiKey = state.style + "--" + state.product;
    if (state.source === "sample" && state.sample === "corgi" && Math.abs(state.zoom - 1.0) < 0.01 && AI_MOCKUPS[aiKey]) {
      setLoading(false, "");
      try {
        var aiImg = await loadImage(AI_MOCKUPS[aiKey]);
        if (seq !== state.renderSeq) return;
        ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
        ctx.drawImage(aiImg, 0, 0, els.canvas.width, els.canvas.height);
        return;
      } catch (e) {
        // Fall through to live compositing
      }
    }

    try {
      var blankImg = await loadImage("images/tryon/" + state.product + ".jpg");
      if (seq !== state.renderSeq) return;

      var artCanvas;
      if (state.source === "sample" && state.sample === "corgi") {
        var styleSrc = STYLE_FILES[state.style] || "images/samples/corgi.jpg";
        var cacheKey = "corgi-style::" + state.style;
        if (!cutoutCache[cacheKey]) setLoading(true, "Preparing cutout in your browser…");
        var styleImg = await loadImage(styleSrc);
        if (seq !== state.renderSeq) return;
        artCanvas = await segmentPet(styleImg, cacheKey);
      } else {
        var srcImg, srcKey;
        if (state.source === "upload" && state.uploadImg) {
          srcImg = state.uploadImg;
          srcKey = state.uploadKey;
        } else {
          srcImg = await loadImage("images/samples/" + state.sample + ".jpg");
          srcKey = "sample::" + state.sample;
        }
        if (seq !== state.renderSeq) return;
        if (!cutoutCache[srcKey]) {
          setLoading(true, "Removing background in your browser…");
        }
        var cutout = await segmentPet(srcImg, srcKey);
        if (seq !== state.renderSeq) return;
        artCanvas = applyArtStyle(cutout, state.style, srcKey);
      }

      if (seq !== state.renderSeq) return;
      compositeOnProduct(ctx, blankImg, artCanvas, state.product, state.zoom);
      setLoading(false, state.source === "upload" ? "Background removed locally — ready to preview." : "");
    } catch (err) {
      if (seq !== state.renderSeq) return;
      setLoading(false, "");
      setStatus("Could not render preview. Please try another photo.", true);
    }
  }

  function buildButtons(container, items, getActive, onSelect) {
    container.innerHTML = "";
    items.forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (getActive() === item.id ? " is-active" : "");
      btn.dataset.id = item.id;
      btn.textContent = item.name;
      btn.setAttribute("aria-pressed", getActive() === item.id ? "true" : "false");
      btn.addEventListener("click", function () {
        onSelect(item.id);
        syncActive(container, getActive());
      });
      container.appendChild(btn);
    });
  }

  function syncActive(container, activeId) {
    Array.prototype.forEach.call(container.querySelectorAll("button"), function (btn) {
      var on = btn.dataset.id === activeId;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function handleFile(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name || "")) {
      setStatus("Please choose a JPG, PNG, or WebP photo.", true);
      return;
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      state.source = "upload";
      state.uploadImg = img;
      state.uploadKey = "upload::" + Date.now() + "::" + (file.name || "pet");
      syncActive(els.samples, "__none__");
      render();
    };
    img.onerror = function () {
      setStatus("Could not read that image file.", true);
    };
    img.src = url;
  }

  function init() {
    els.canvas = $("tryon-canvas");
    if (!els.canvas) return;
    els.frame = els.canvas.parentElement;
    els.drop = $("tryon-drop");
    els.file = $("tryon-file");
    els.samples = $("tryon-samples");
    els.styles = $("tryon-styles");
    els.products = $("tryon-products");
    els.zoom = $("tryon-zoom");
    els.zoomVal = $("tryon-zoom-value");
    els.reset = $("tryon-reset");
    els.download = $("tryon-download");
    els.status = $("tryon-status");
    els.caption = $("tryon-caption");

    buildButtons(els.samples, SAMPLES, function () { return state.source === "sample" ? state.sample : "__none__"; }, function (id) {
      state.source = "sample";
      state.sample = id;
      render();
    });
    buildButtons(els.styles, STYLES, function () { return state.style; }, function (id) {
      state.style = id;
      render();
    });
    buildButtons(els.products, PRODUCTS, function () { return state.product; }, function (id) {
      state.product = id;
      render();
    });

    if (els.drop && els.file) {
      els.drop.addEventListener("click", function () { els.file.click(); });
      els.drop.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.file.click(); }
      });
      els.file.addEventListener("change", function () {
        if (els.file.files && els.file.files[0]) handleFile(els.file.files[0]);
      });
      ["dragenter", "dragover"].forEach(function (ev) {
        els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.add("is-drag"); });
      });
      ["dragleave", "drop"].forEach(function (ev) {
        els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.remove("is-drag"); });
      });
      els.drop.addEventListener("drop", function (e) {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleFile(e.dataTransfer.files[0]);
        }
      });
    }

    if (els.zoom) {
      els.zoom.addEventListener("input", function () {
        state.zoom = parseFloat(els.zoom.value) || 1;
        if (els.zoomVal) els.zoomVal.textContent = state.zoom.toFixed(1) + "×";
        render();
      });
    }

    if (els.reset) {
      els.reset.addEventListener("click", function () {
        state.source = "sample";
        state.sample = "corgi";
        state.style = "watercolor";
        state.product = "mug";
        state.zoom = 1.0;
        if (els.zoom) els.zoom.value = "1";
        if (els.zoomVal) els.zoomVal.textContent = "1.0×";
        if (els.file) els.file.value = "";
        syncActive(els.samples, state.sample);
        syncActive(els.styles, state.style);
        syncActive(els.products, state.product);
        render();
      });
    }

    if (els.download) {
      els.download.addEventListener("click", function () {
        var a = document.createElement("a");
        a.download = "pawpreview-" + state.style + "-" + state.product + ".png";
        a.href = els.canvas.toDataURL("image/png");
        a.click();
      });
    }

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
