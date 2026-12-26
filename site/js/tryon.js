/* PawPreview "Try with your own pet photo" — pure client-side Canvas engine.
   No API calls, no backend. Styles are browser filter approximations, not AI renders. */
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

  /* Print areas come from scripts/build_mockups.py, normalized by the original
     blank size so they map onto the resized images/tryon/*.jpg files.
     quad = TL, TR, BR, BL. */
  var PRODUCTS = [
    { id: "mug", name: "Mug", fit: "contain", mode: "multiply", mask: "rounded",
      mug: { src: [2000, 1333], y0: 720, y1: 1095, deg: 72,
        profile: [[670, 285, 710], [700, 268, 718], [740, 255, 728], [800, 250, 732],
                  [880, 252, 730], [980, 258, 724], [1060, 272, 714], [1120, 305, 675], [1160, 375, 625]] } },
    { id: "canvas", name: "Canvas", fit: "cover", mode: "multiply", mask: "none",
      quad: nq([[500, 760], [1470, 760], [1470, 1900], [500, 1900]], 2000, 3000) },
    { id: "pillow", name: "Pillow", fit: "cover", mode: "multiply", mask: "rounded",
      quad: nq([[560, 1180], [1480, 1140], [1520, 2000], [600, 2050]], 2000, 3000) },
    { id: "tee", name: "T-shirt", fit: "cover", mode: "screen", mask: "rounded",
      quad: nq([[800, 350], [1230, 345], [1250, 980], [780, 1000]], 2000, 1333) },
    { id: "hoodie", name: "Hoodie", fit: "cover", mode: "multiply", mask: "rounded",
      quad: nq([[1280, 680], [1960, 720], [2020, 1580], [1220, 1580]], 2400, 1601) },
    { id: "ornament", name: "Ornament", fit: "cover", mode: "multiply", mask: "circle",
      circle: { cx: 1020 / 2000, cy: 1480 / 3000, r: 275 / 2000 } },
    { id: "phone", name: "Phone case", fit: "contain", mode: "multiply", mask: "rounded",
      quad: nq([[1008, 318], [1470, 316], [1476, 1200], [1006, 1202]], 2400, 1600),
      camera: { rect: [1008 / 2400, 290 / 1600, 1288 / 2400, 545 / 1600], cx: 1148 / 2400, cy: 418 / 1600, r: 155 / 2400 } },
    { id: "blanket", name: "Blanket", fit: "contain", mode: "multiply", mask: "rounded",
      quad: nq([[400, 2230], [1620, 2245], [1700, 2510], [320, 2495]], 2000, 3066) }
  ];

  function nq(q, w, h) {
    return q.map(function (p) { return [p[0] / w, p[1] / h]; });
  }

  var PORTRAIT = 640; // working resolution of the styled portrait
  var state = { style: "watercolor", product: "mug", zoom: 1, sample: "corgi", sourceName: "Corgi sample" };
  var sourceImg = null;      // HTMLImageElement / ImageBitmap of the pet photo
  var styledCache = {};      // style id -> canvas
  var productCache = {};     // product id -> HTMLImageElement
  var objectUrl = null;
  var renderQueued = false;
  var els = {};

  /* ---------- image loading ---------- */

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Could not load " + src)); };
      img.src = src;
    });
  }

  function loadProduct(id) {
    if (productCache[id]) return Promise.resolve(productCache[id]);
    return loadImage("images/tryon/" + id + ".jpg").then(function (img) {
      productCache[id] = img;
      return img;
    });
  }

  /* ---------- style pipelines ---------- */

  function makeCanvas(w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  // Locate the pet's head so an off-center subject stays inside the print.
  // Square samples cannot be panned, so the crop shrinks around the head when needed.
  function subjectFocus(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var aw = 120, ah = Math.max(8, Math.round(120 * h / w));
    var c = makeCanvas(aw, ah);
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, aw, ah);
    var d = ctx.getImageData(0, 0, aw, ah).data;
    function rgb(x, y) {
      var i = (y * aw + x) * 4;
      return [d[i], d[i + 1], d[i + 2]];
    }
    var samples = [];
    for (var x = 0; x < aw; x += 3) {
      samples.push(rgb(x, 1));
      samples.push(rgb(x, 2));
    }
    var bg = [0, 1, 2].map(function (k) {
      var vals = samples.map(function (p) { return p[k]; }).sort(function (a, b) { return a - b; });
      return vals[(vals.length / 2) | 0];
    });
    var mask = new Uint8Array(aw * ah);
    var minY = ah, maxY = 0, count = 0;
    for (var y = 0; y < ah; y++) {
      for (var x2 = 0; x2 < aw; x2++) {
        var p = rgb(x2, y);
        var dist = Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]);
        if (dist > 48) {
          mask[y * aw + x2] = 1;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          count++;
        }
      }
    }
    if (count < aw * ah * 0.02) return { x: 0.5, y: 0.45, span: 1 };
    var cut = minY + 0.46 * (maxY - minY);
    var sum = 0, sx = 0, sy = 0, hx0 = aw, hx1 = 0;
    for (var y2 = minY; y2 <= cut; y2++) {
      for (var x3 = 0; x3 < aw; x3++) {
        if (!mask[y2 * aw + x3]) continue;
        sum++;
        sx += x3;
        sy += y2;
        if (x3 < hx0) hx0 = x3;
        if (x3 > hx1) hx1 = x3;
      }
    }
    if (!sum) return { x: 0.5, y: 0.45, span: 1 };
    return {
      x: (sx / sum + 0.5) / aw,
      y: (sy / sum + 0.5) / ah,
      span: Math.max(0.35, (hx1 - hx0 + 1) / aw)
    };
  }

  function squarePortrait(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var focus = subjectFocus(img);
    var side = Math.min(w, h);
    var cx = focus.x * w, cy = focus.y * h;
    // Keep the head centered. Shrink the crop if a full-size square cannot do that.
    // Only horizontal centering may shrink the crop. Using the vertical gap
    // pulled portrait photos (golden) up onto the top of the head.
    var fit = 2 * Math.min(cx, w - cx);
    side = Math.min(side, Math.max(side * 0.72, fit));
    side = Math.min(side, w, h);
    var sx = Math.min(Math.max(cx - side / 2, 0), w - side);
    var sy = Math.min(Math.max(cy - side * 0.46, 0), h - side);
    var c = makeCanvas(PORTRAIT, PORTRAIT);
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PORTRAIT, PORTRAIT);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, PORTRAIT, PORTRAIT);
    return c;
  }

  function filtered(src, filter) {
    var c = makeCanvas(src.width, src.height);
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.filter = filter;
    ctx.drawImage(src, 0, 0);
    ctx.filter = "none";
    return c;
  }

  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

  function lum(d, i) { return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }

  function boxBlurGray(g, w, h, r) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    var x, y, k, sum, n;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        sum = 0; n = 0;
        for (k = -r; k <= r; k++) { var xx = x + k; if (xx >= 0 && xx < w) { sum += g[y * w + xx]; n++; } }
        tmp[y * w + x] = sum / n;
      }
    }
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        sum = 0; n = 0;
        for (k = -r; k <= r; k++) { var yy = y + k; if (yy >= 0 && yy < h) { sum += tmp[yy * w + x]; n++; } }
        out[y * w + x] = sum / n;
      }
    }
    return out;
  }

  function sobel(g, w, h) {
    var out = new Float32Array(w * h);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        var gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
        var gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
        out[i] = Math.sqrt(gx * gx + gy * gy);
      }
    }
    return out;
  }

  function grayOf(d, w, h) {
    var g = new Float32Array(w * h);
    for (var i = 0, p = 0; i < d.length; i += 4, p++) g[p] = lum(d, i);
    return g;
  }

  function vignette(d, w, h, strength, tint) {
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var nx = (x / w - 0.5) * 2, ny = (y / h - 0.5) * 2;
        var r = Math.sqrt(nx * nx + ny * ny) / 1.414;
        var f = 1 - strength * Math.pow(Math.max(0, r - 0.35) / 0.65, 1.6);
        var i = (y * w + x) * 4;
        d[i] = clamp(d[i] * f * tint[0]);
        d[i + 1] = clamp(d[i + 1] * f * tint[1]);
        d[i + 2] = clamp(d[i + 2] * f * tint[2]);
      }
    }
  }

  // deterministic paper / canvas grain
  function grain(x, y) {
    var n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }

  var PIPES = {
    watercolor: function (base) {
      var c = filtered(base, "blur(1.4px) saturate(1.05) contrast(1.08) brightness(1.02)");
      var ctx = c.getContext("2d", { willReadFrequently: true });
      var im = ctx.getImageData(0, 0, c.width, c.height), d = im.data, w = c.width;
      for (var i = 0, p = 0; i < d.length; i += 4, p++) {
        var x = p % w, y = (p / w) | 0;
        var paper = 0.94 + 0.06 * grain(x >> 1, y >> 1);
        // lift toward warm paper, keep darks readable
        d[i] = clamp((d[i] * 0.86 + 250 * 0.14) * paper);
        d[i + 1] = clamp((d[i + 1] * 0.86 + 244 * 0.14) * paper);
        d[i + 2] = clamp((d[i + 2] * 0.86 + 228 * 0.14) * paper * 0.99);
      }
      ctx.putImageData(im, 0, 0);
      return c;
    },
    renaissance: function (base) {
      var c = filtered(base, "contrast(1.22) saturate(0.9) sepia(0.38) brightness(0.96)");
      var ctx = c.getContext("2d", { willReadFrequently: true });
      var im = ctx.getImageData(0, 0, c.width, c.height);
      vignette(im.data, c.width, c.height, 0.72, [1.03, 0.98, 0.9]);
      var d = im.data;
      for (var i = 0; i < d.length; i += 4) {
        d[i] = clamp(d[i] * 1.04 + 6);
        d[i + 2] = clamp(d[i + 2] * 0.94);
      }
      ctx.putImageData(im, 0, 0);
      return c;
    },
    "line-art": function (base) {
      var c = filtered(base, "grayscale(1) contrast(1.1)");
      var ctx = c.getContext("2d", { willReadFrequently: true });
      var w = c.width, h = c.height;
      var im = ctx.getImageData(0, 0, w, h), d = im.data;
      var g = boxBlurGray(grayOf(d, w, h), w, h, 1);
      var e = sobel(g, w, h);
      for (var p = 0, i = 0; p < g.length; p++, i += 4) {
        var x = p % w, y = (p / w) | 0;
        var ink = e[p] > 46 || (g[p] < 58 && e[p] > 18);
        var paper = 246 - 8 * grain(x, y);
        var v = ink ? 28 : paper;
        // soft tone for very dark areas keeps the pet readable
        if (!ink && g[p] < 95) v = paper - (95 - g[p]) * 0.35;
        d[i] = clamp(v + 4); d[i + 1] = clamp(v); d[i + 2] = clamp(v - 6);
      }
      ctx.putImageData(im, 0, 0);
      return c;
    },
    "pop-art": function (base) {
      var c = filtered(base, "saturate(1.9) contrast(1.25)");
      var ctx = c.getContext("2d", { willReadFrequently: true });
      var w = c.width, h = c.height;
      var im = ctx.getImageData(0, 0, w, h), d = im.data;
      var levels = 4, step = 255 / (levels - 1);
      var g = grayOf(d, w, h);
      var e = sobel(boxBlurGray(g, w, h, 1), w, h);
      for (var p = 0, i = 0; p < g.length; p++, i += 4) {
        for (var k = 0; k < 3; k++) d[i + k] = Math.round(Math.round(d[i + k] / step) * step);
        // punch the palette toward poster colors
        var avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
        d[i] = clamp(avg + (d[i] - avg) * 1.25);
        d[i + 1] = clamp(avg + (d[i + 1] - avg) * 1.25);
        d[i + 2] = clamp(avg + (d[i + 2] - avg) * 1.25);
        if (e[p] > 70) { d[i] *= 0.25; d[i + 1] *= 0.22; d[i + 2] *= 0.3; }
      }
      ctx.putImageData(im, 0, 0);
      return c;
    },
    oil: function (base) {
      var c = filtered(base, "blur(1.1px) saturate(1.35) contrast(1.18)");
      var ctx = c.getContext("2d", { willReadFrequently: true });
      var w = c.width, h = c.height;
      var im = ctx.getImageData(0, 0, w, h), d = im.data;
      for (var p = 0, i = 0; p < w * h; p++, i += 4) {
        var x = p % w, y = (p / w) | 0;
        // canvas weave + short brush strokes
        var weave = Math.sin(x * 1.7) * Math.sin(y * 1.7) * 5;
        var stroke = Math.sin((x * 0.35 + y * 0.12)) * 4 + (grain(x >> 2, y >> 1) - 0.5) * 8;
        var t = weave + stroke;
        d[i] = clamp(d[i] + t + 4);
        d[i + 1] = clamp(d[i + 1] + t);
        d[i + 2] = clamp(d[i + 2] + t - 4);
      }
      vignette(d, w, h, 0.3, [1, 1, 1]);
      ctx.putImageData(im, 0, 0);
      return c;
    },
    cartoon: function (base) {
      var c = filtered(base, "blur(2.2px) saturate(1.45) contrast(1.08)");
      var ctx = c.getContext("2d", { willReadFrequently: true });
      var w = c.width, h = c.height;
      var im = ctx.getImageData(0, 0, w, h), d = im.data;
      var g = grayOf(d, w, h);
      var e = sobel(boxBlurGray(g, w, h, 2), w, h);
      var step = 255 / 6;
      for (var p = 0, i = 0; p < g.length; p++, i += 4) {
        var lumv = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        var ql = Math.round(lumv / step) * step;
        var scale = lumv > 1 ? (lumv * 0.35 + ql * 0.65) / lumv : 1;
        for (var k = 0; k < 3; k++) d[i + k] = clamp(d[i + k] * scale);
        var edge = Math.min(1, Math.max(0, (e[p] - 38) / 40));
        if (edge > 0) {
          d[i] = d[i] * (1 - edge) + 32 * edge;
          d[i + 1] = d[i + 1] * (1 - edge) + 26 * edge;
          d[i + 2] = d[i + 2] * (1 - edge) + 24 * edge;
        }
      }
      ctx.putImageData(im, 0, 0);
      return c;
    }
  };

  function styledPortrait() {
    if (!styledCache[state.style]) {
      styledCache[state.style] = PIPES[state.style](squarePortrait(sourceImg));
    }
    return styledCache[state.style];
  }

  /* ---------- geometry ---------- */

  // Homography mapping unit square (0,0)(1,0)(1,1)(0,1) to quad TL,TR,BR,BL.
  function squareToQuad(q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1];
    var x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    var dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    var a, b, c, d, e, f, g, h;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
      a = x1 - x0; b = x2 - x1; c = x0;
      d = y1 - y0; e = y2 - y1; f = y0;
      g = 0; h = 0;
    } else {
      var den = dx1 * dy2 - dx2 * dy1;
      g = (dx3 * dy2 - dx2 * dy3) / den;
      h = (dx1 * dy3 - dx3 * dy1) / den;
      a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0;
      d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
    }
    return [a, b, c, d, e, f, g, h, 1];
  }

  function invert3(m) {
    var a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8];
    var A = e * i - f * h, B = c * h - b * i, C = b * f - c * e;
    var D = f * g - d * i, E = a * i - c * g, F = c * d - a * f;
    var G = d * h - e * g, H = b * g - a * h, I = a * e - b * d;
    var det = a * A + b * D + c * G;
    return [A / det, B / det, C / det, D / det, E / det, F / det, G / det, H / det, I / det];
  }

  function applyH(m, x, y) {
    var w = m[6] * x + m[7] * y + m[8];
    return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
  }

  /* Map a point in the print area (u,v in 0..1) to the portrait pixel,
     honoring fit (cover/contain) and zoom. Returns null outside the portrait. */
  function frameSource(u, v, areaAspect, fit, zoom, size) {
    // areaAspect = width / height of the print area
    var sw = 1, sh = 1; // portion of portrait used, in portrait units
    if (fit === "cover") {
      if (areaAspect > 1) sh = 1 / areaAspect; else sw = areaAspect;
    } else {
      if (areaAspect > 1) sw = areaAspect; else sh = 1 / areaAspect;
    }
    sw /= zoom; sh /= zoom;
    var pu = 0.5 + (u - 0.5) * sw;
    var pv = 0.5 + (v - 0.5) * sh - 0.04 * sh; // bias slightly upward toward the face
    if (pu < 0 || pu > 1 || pv < 0 || pv > 1) return null;
    return [pu * (size - 1), pv * (size - 1)];
  }

  function sample(data, size, x, y, out) {
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var x1 = Math.min(size - 1, x0 + 1), y1 = Math.min(size - 1, y0 + 1);
    var fx = x - x0, fy = y - y0;
    var i00 = (y0 * size + x0) * 4, i10 = (y0 * size + x1) * 4;
    var i01 = (y1 * size + x0) * 4, i11 = (y1 * size + x1) * 4;
    for (var k = 0; k < 3; k++) {
      var top = data[i00 + k] * (1 - fx) + data[i10 + k] * fx;
      var bot = data[i01 + k] * (1 - fx) + data[i11 + k] * fx;
      out[k] = top * (1 - fy) + bot * fy;
    }
  }

  function roundedMask(u, v, radius, feather) {
    // distance outside a rounded rectangle in uv space
    var dx = Math.abs(u - 0.5) - (0.5 - radius);
    var dy = Math.abs(v - 0.5) - (0.5 - radius);
    var outside = Math.sqrt(Math.max(dx, 0) * Math.max(dx, 0) + Math.max(dy, 0) * Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
    // fade near the outer edge as well
    var edge = Math.min(u, v, 1 - u, 1 - v);
    var a = Math.min(1, Math.max(0, -outside / feather + 1), Math.max(0, edge / feather));
    return a;
  }

  /* ---------- compositing ---------- */

  function blend(mode, base, src) {
    if (mode === "screen") return 255 - ((255 - base) * (255 - src)) / 255;
    return (base * src) / 255;
  }

  function renderProduct(product, baseImg, portrait) {
    var W = baseImg.naturalWidth, H = baseImg.naturalHeight;
    var out = makeCanvas(W, H);
    var ctx = out.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(baseImg, 0, 0, W, H);
    var img = ctx.getImageData(0, 0, W, H), d = img.data;
    var pctx = portrait.getContext("2d", { willReadFrequently: true });
    var pd = pctx.getImageData(0, 0, portrait.width, portrait.height).data;
    var size = portrait.width;
    var px = [0, 0, 0];
    var zoom = state.zoom;

    function put(x, y, alpha, shade) {
      if (alpha <= 0) return;
      var i = (y * W + x) * 4;
      for (var k = 0; k < 3; k++) {
        var b = blend(product.mode, d[i + k], px[k] * shade);
        d[i + k] = d[i + k] * (1 - alpha) + b * alpha;
      }
    }

    if (product.mug) {
      var m = product.mug;
      var prof = m.profile;
      var y0 = m.y0 / m.src[1] * H, y1 = m.y1 / m.src[1] * H;
      var amax = m.deg * Math.PI / 180;
      var xa = Math.max(0, Math.floor(Math.min.apply(null, prof.map(function (p) { return p[1]; })) / m.src[0] * W) - 2);
      var xb = Math.min(W - 1, Math.ceil(Math.max.apply(null, prof.map(function (p) { return p[2]; })) / m.src[0] * W) + 2);
      var aspect = ((prof[4][2] - prof[4][1]) / m.src[0] * W) / (y1 - y0);
      for (var y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
        var yo = y / H * m.src[1];
        var left = interp(prof, yo, 1) / m.src[0] * W, right = interp(prof, yo, 2) / m.src[0] * W;
        var cx = (left + right) / 2, radius = Math.max((right - left) / 2, 1);
        var v = (y - y0) / (y1 - y0);
        if (v < 0 || v > 1) continue;
        for (var x = xa; x <= xb; x++) {
          var nx = (x - cx) / radius;
          if (Math.abs(nx) > 1) continue;
          var theta = Math.asin(nx);
          if (Math.abs(theta) > amax) continue;
          var u = (theta / amax + 1) / 2;
          var s = frameSource(u, v, aspect, product.fit, zoom, size);
          if (!s) continue;
          sample(pd, size, s[0], s[1], px);
          var alpha = Math.min(1, (1 - Math.abs(nx)) * radius / 2) * roundedMask(u, v, 0.06, 0.03);
          var lambert = 0.9 + 0.1 * Math.cos(theta);
          put(x, y, alpha, lambert);
        }
      }
    } else if (product.circle) {
      var cc = product.circle;
      var cxp = cc.cx * W, cyp = cc.cy * H, rp = cc.r * W;
      var top = Math.max(0, Math.floor(cyp - rp)), bot = Math.min(H - 1, Math.ceil(cyp + rp));
      var l = Math.max(0, Math.floor(cxp - rp)), r = Math.min(W - 1, Math.ceil(cxp + rp));
      for (var yy = top; yy <= bot; yy++) {
        for (var xx = l; xx <= r; xx++) {
          var ddx = (xx - cxp) / rp, ddy = (yy - cyp) / rp;
          var rr = Math.sqrt(ddx * ddx + ddy * ddy);
          if (rr > 1) continue;
          var uu = ddx / 1.15 * 0.5 + 0.5, vv = ddy / 1.15 * 0.5 + 0.5;
          var ss = frameSource(uu, vv, 1, "cover", zoom, size);
          if (!ss) continue;
          sample(pd, size, ss[0], ss[1], px);
          var aa = Math.min(1, (1 - rr) * rp / 2);
          var shade = 0.78 + 0.22 * Math.sqrt(Math.max(0, 1 - rr * rr));
          put(xx, yy, aa, shade);
        }
      }
    } else {
      var quad = product.quad.map(function (p) { return [p[0] * W, p[1] * H]; });
      var inv = invert3(squareToQuad(quad));
      var xs = quad.map(function (p) { return p[0]; }), ys = quad.map(function (p) { return p[1]; });
      var minX = Math.max(0, Math.floor(Math.min.apply(null, xs))), maxX = Math.min(W - 1, Math.ceil(Math.max.apply(null, xs)));
      var minY = Math.max(0, Math.floor(Math.min.apply(null, ys))), maxY = Math.min(H - 1, Math.ceil(Math.max.apply(null, ys)));
      var wTop = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]);
      var hLeft = Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]);
      var asp = product.frameAspect || (wTop / Math.max(1, hLeft));
      var cam = product.camera;
      for (var yq = minY; yq <= maxY; yq++) {
        for (var xq = minX; xq <= maxX; xq++) {
          var uv = applyH(inv, xq + 0.5, yq + 0.5);
          var u2 = uv[0], v2 = uv[1];
          if (u2 < 0 || u2 > 1 || v2 < 0 || v2 > 1) continue;
          var src = frameSource(u2, v2, asp, product.fit, zoom, size);
          if (!src) continue;
          var al = product.mask === "rounded" ? roundedMask(u2, v2, 0.07, 0.025) : 1;
          if (cam) {
            var fx = (xq + 0.5) / W, fy = (yq + 0.5) / H;
            var inRect = fx >= cam.rect[0] && fx <= cam.rect[2] && fy >= cam.rect[1] && fy <= cam.rect[3];
            var inCirc = Math.hypot((fx - cam.cx) * W, (fy - cam.cy) * H) <= cam.r * W;
            if (inRect || inCirc) al = 0;
          }
          if (al <= 0) continue;
          sample(pd, size, src[0], src[1], px);
          put(xq, yq, al, 1);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  function interp(prof, y, col) {
    if (y <= prof[0][0]) return prof[0][col];
    for (var i = 1; i < prof.length; i++) {
      if (y <= prof[i][0]) {
        var t = (y - prof[i - 1][0]) / (prof[i][0] - prof[i - 1][0]);
        return prof[i - 1][col] * (1 - t) + prof[i][col] * t;
      }
    }
    return prof[prof.length - 1][col];
  }

  /* ---------- UI ---------- */

  function productById(id) {
    for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i];
    return PRODUCTS[0];
  }

  function setStatus(text) { if (els.status) els.status.textContent = text; }

  function render() {
    renderQueued = false;
    if (!sourceImg) return Promise.resolve();
    var product = productById(state.product);
    var t0 = performance.now();
    return loadProduct(product.id).then(function (base) {
      var portrait = styledPortrait();
      var t1 = performance.now();
      var out = renderProduct(product, base, portrait);
      var canvas = els.canvas;
      canvas.width = out.width;
      canvas.height = out.height;
      canvas.getContext("2d").drawImage(out, 0, 0);
      var styleName = STYLES.filter(function (s) { return s.id === state.style; })[0].name;
      els.caption.textContent = styleName + " × " + product.name;
      canvas.setAttribute("aria-label", "Preview of " + state.sourceName + " in " + styleName + " style on a " + product.name.toLowerCase());
      var ms = performance.now() - t0;
      canvas.dataset.renderMs = ms.toFixed(1);
      canvas.dataset.styleMs = (t1 - t0).toFixed(1);
      setStatus("");
    }).catch(function (err) {
      setStatus("The preview could not be drawn. Please try another photo.");
      console.error(err);
    });
  }

  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(function () { render(); });
  }

  function markPressed(container, attr, value) {
    var buttons = container.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute(attr) === value ? "true" : "false");
    }
  }

  function useSample(id) {
    setStatus("Loading sample…");
    return loadImage("images/samples/" + id + ".jpg").then(function (img) {
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
      sourceImg = img;
      styledCache = {};
      state.sample = id;
      state.sourceName = SAMPLES.filter(function (s) { return s.id === id; })[0].name + " sample";
      markPressed(els.samples, "data-sample", id);
      return render();
    });
  }

  function useFile(file) {
    if (!file) return;
    var ok = /^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!ok) { setStatus("Please choose a JPG, PNG, or WebP photo."); return; }
    if (file.size > 25 * 1024 * 1024) { setStatus("That photo is larger than 25 MB. Please choose a smaller one."); return; }
    setStatus("Reading photo…");
    var url = URL.createObjectURL(file);
    loadImage(url).then(function (img) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = url;
      sourceImg = img;
      styledCache = {};
      state.sample = null;
      state.sourceName = "Your photo";
      markPressed(els.samples, "data-sample", "");
      return render();
    }).catch(function () {
      URL.revokeObjectURL(url);
      setStatus("That photo could not be opened. Please try a JPG, PNG, or WebP file.");
    });
  }

  function pill(label, attrs) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = label;
    Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    b.setAttribute("aria-pressed", "false");
    return b;
  }

  function download() {
    var canvas = els.canvas;
    var name = "pawpreview-" + state.style + "-" + state.product + ".png";
    function save(url, revoke) {
      var a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) { if (blob) save(URL.createObjectURL(blob), true); }, "image/png");
    } else {
      save(canvas.toDataURL("image/png"), false);
    }
  }

  function init() {
    var root = document.getElementById("try-it");
    if (!root) return;
    els = {
      root: root,
      drop: document.getElementById("tryon-drop"),
      input: document.getElementById("tryon-file"),
      samples: document.getElementById("tryon-samples"),
      styles: document.getElementById("tryon-styles"),
      products: document.getElementById("tryon-products"),
      zoom: document.getElementById("tryon-zoom"),
      zoomOut: document.getElementById("tryon-zoom-value"),
      reset: document.getElementById("tryon-reset"),
      download: document.getElementById("tryon-download"),
      canvas: document.getElementById("tryon-canvas"),
      caption: document.getElementById("tryon-caption"),
      status: document.getElementById("tryon-status")
    };

    SAMPLES.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "tryon-sample";
      b.setAttribute("data-sample", s.id);
      b.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-label", "Use the " + s.name + " sample photo");
      var img = document.createElement("img");
      img.src = "images/samples/" + s.id + ".jpg";
      img.alt = "";
      img.width = 72;
      img.height = 72;
      img.loading = "lazy";
      var cap = document.createElement("span");
      cap.textContent = s.name;
      b.appendChild(img);
      b.appendChild(cap);
      b.addEventListener("click", function () { useSample(s.id); });
      els.samples.appendChild(b);
    });

    STYLES.forEach(function (s) {
      var b = pill(s.name, { "data-style": s.id });
      b.addEventListener("click", function () {
        state.style = s.id;
        markPressed(els.styles, "data-style", s.id);
        scheduleRender();
      });
      els.styles.appendChild(b);
    });

    PRODUCTS.forEach(function (p) {
      var b = pill(p.name, { "data-product": p.id });
      b.addEventListener("click", function () {
        state.product = p.id;
        markPressed(els.products, "data-product", p.id);
        scheduleRender();
      });
      els.products.appendChild(b);
    });

    els.drop.addEventListener("click", function () { els.input.click(); });
    els.drop.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.input.click(); }
    });
    els.input.addEventListener("change", function () {
      useFile(els.input.files && els.input.files[0]);
      els.input.value = "";
    });
    ["dragenter", "dragover"].forEach(function (ev) {
      els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.add("is-over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.remove("is-over"); });
    });
    els.drop.addEventListener("drop", function (e) {
      var files = e.dataTransfer && e.dataTransfer.files;
      if (files && files[0]) useFile(files[0]);
    });

    els.zoom.addEventListener("input", function () {
      state.zoom = parseFloat(els.zoom.value) || 1;
      els.zoomOut.textContent = state.zoom.toFixed(1) + "×";
      scheduleRender();
    });
    els.reset.addEventListener("click", function () {
      state.zoom = 1;
      els.zoom.value = "1";
      els.zoomOut.textContent = "1.0×";
      scheduleRender();
    });
    els.download.addEventListener("click", download);

    markPressed(els.styles, "data-style", state.style);
    markPressed(els.products, "data-product", state.product);

    // Preload product blanks so switching is instant.
    PRODUCTS.forEach(function (p) { loadProduct(p.id).catch(function () {}); });
    useSample("corgi");

    window.PawPreviewTryOn = {
      state: state,
      render: render,
      useSample: useSample,

    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
