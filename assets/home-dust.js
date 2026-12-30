/* The homepage's dust, worked out away from the page (a worker of assets/home.js) so that nothing stops while it is done.
   In: a small picture of a figure (ImageBitmap) and how many points to make. Out: where each point sits, its colour and how bright the lot is. */
"use strict";
var pm = null;
/* the points are stored shuffled, so a slower machine can draw a fair share of them and stay smooth. One order for every figure */
function order(N) {
  if (pm && pm.length === N) return pm;
  pm = new Uint32Array(N);
  for (var i = 0; i < N; i++) pm[i] = i;
  for (i = N - 1; i > 0; i--) {
    var z = (Math.random() * (i + 1)) | 0,
      y = pm[i];
    pm[i] = pm[z];
    pm[z] = y;
  }
  return pm;
}
/* equal shares of light: the picture is cut into columns of the same weight and each column into steps of the same weight,
   so neighbours stay neighbours when the figure changes. w, h: the screen the picture covers; W, H: the picture */
function dust(D, W, H, C, R, w, h, dpr) {
  var N = C * R,
    P = W * H,
    pm = order(N),
    wt = new Float32Array(P),
    cs = new Float64Array(W + 1),
    x,
    y,
    o,
    l,
    cnt = 0;
  for (y = 0, o = 0; y < H; y++)
    for (x = 0; x < W; x++, o++) {
      l = (D[o * 4] * 0.3 + D[o * 4 + 1] * 0.55 + D[o * 4 + 2] * 0.15) / 255 - 0.035;
      if (l > 0) {
        l = Math.pow(l, 0.72);
        wt[o] = l;
        cs[x + 1] += l;
        if (l > 0.12) cnt++;
      }
    }
  for (x = 0; x < W; x++) cs[x + 1] += cs[x];
  var area = cnt * (w / W) * (h / H),
    size = Math.max(1.1, Math.min(3.2, Math.sqrt(area / N) * 1.45)),
    b = Math.max(0.16, Math.min(1, Math.pow((area * dpr * dpr) / (N * 1.6 * Math.max(1, dpr * 0.8)), 0.8))),
    tot = cs[W] || 1,
    jx = size > 1.7 ? 2.6 : 1,
    ps = new Float32Array(N * 2),
    co = new Uint8Array(N * 4),
    yc = new Float64Array(H + 1),
    x0 = 0,
    n = 0;
  for (var c = 0; c < C; c++) {
    var hi = (tot * (c + 1)) / C,
      x1 = x0;
    while (x1 < W - 1 && cs[x1 + 1] < hi) x1++;
    for (y = 0; y < H; y++) {
      l = 0;
      for (x = x0; x <= x1; x++) l += wt[y * W + x];
      yc[y + 1] = yc[y] + l;
    }
    var Y = yc[H] || 1;
    y = 0;
    for (var r = 0; r < R; r++, n++) {
      var u = (Y * (r + Math.random())) / R;
      while (y < H - 1 && yc[y + 1] < u) y++;
      var v = Math.random() * (yc[y + 1] - yc[y]);
      x = x0;
      while (x < x1 && (v -= wt[y * W + x]) > 0) x++;
      o = (y * W + x) * 4;
      var m = pm[n];
      ps[m * 2] = (x + 0.5 + (Math.random() - 0.5) * jx) / W;
      ps[m * 2 + 1] = (y + Math.random()) / H;
      co[m * 4] = Math.min(255, D[o] * 1.02 + 2);
      co[m * 4 + 1] = Math.min(255, D[o + 1] * 1.02 + 2);
      co[m * 4 + 2] = Math.min(255, D[o + 2] * 1.02 + 2);
      co[m * 4 + 3] = 255;
    }
    x0 = x1;
  }
  return { p: ps, c: co, b: b };
}
onmessage = function (e) {
  var m = e.data,
    W = m.im.width,
    H = m.im.height,
    r;
  try {
    var q = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
    q.drawImage(m.im, 0, 0);
    m.im.close();
    r = dust(q.getImageData(0, 0, W, H).data, W, H, m.C, m.R, m.w, m.h, m.dpr);
    postMessage({ id: m.id, p: r.p, c: r.c, b: r.b }, [r.p.buffer, r.c.buffer]);
  } catch (err) {
    postMessage({ id: m.id });
  }
};
