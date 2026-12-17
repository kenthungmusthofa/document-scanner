/* ==========================================================================
   PINDAIKACA — MESIN PEMINDAI DOKUMEN OPTIK, FILTER BAYANGAN, & GENERATOR PDF
   100% Lokal di Browser · Selaras dengan Ekosistem Liquid Glass Portofolio
   ========================================================================== */

// ===========================================================================
// MESIN COMPUTER VISION MULTI-STRATEGI DETEKSI KERTAS, NOTA, STRUK & KARTU
// ===========================================================================
const PindaiKacaCV = (() => {
  const clampNum = (v, min, max) => (v < min ? min : v > max ? max : v);

  // Separable 1D prefix-sum box dilation: O(w*h) untuk radius berapa pun
  const dilateBox = (src, w, h, r) => {
    if (r <= 0) return new Uint8Array(src);
    const total = w * h;
    const tmp = new Uint8Array(total);
    const dst = new Uint8Array(total);
    const rowPref = new Int32Array(w + 1);
    for (let y = 0; y < h; y++) {
      const off = y * w;
      rowPref[0] = 0;
      for (let x = 0; x < w; x++) rowPref[x + 1] = rowPref[x] + src[off + x];
      for (let x = 0; x < w; x++) {
        const x0 = x - r < 0 ? 0 : x - r;
        const x1 = x + r + 1 > w ? w : x + r + 1;
        tmp[off + x] = rowPref[x1] - rowPref[x0] > 0 ? 1 : 0;
      }
    }
    const colPref = new Int32Array(h + 1);
    for (let x = 0; x < w; x++) {
      colPref[0] = 0;
      for (let y = 0; y < h; y++) colPref[y + 1] = colPref[y] + tmp[y * w + x];
      for (let y = 0; y < h; y++) {
        const y0 = y - r < 0 ? 0 : y - r;
        const y1 = y + r + 1 > h ? h : y + r + 1;
        dst[y * w + x] = colPref[y1] - colPref[y0] > 0 ? 1 : 0;
      }
    }
    return dst;
  };

  // Separable 1D prefix-sum box erosion: O(w*h)
  const erodeBox = (src, w, h, r) => {
    if (r <= 0) return new Uint8Array(src);
    const total = w * h;
    const tmp = new Uint8Array(total);
    const dst = new Uint8Array(total);
    const rowPref = new Int32Array(w + 1);
    for (let y = 0; y < h; y++) {
      const off = y * w;
      rowPref[0] = 0;
      for (let x = 0; x < w; x++) rowPref[x + 1] = rowPref[x] + src[off + x];
      for (let x = 0; x < w; x++) {
        const x0 = x - r < 0 ? 0 : x - r;
        const x1 = x + r + 1 > w ? w : x + r + 1;
        tmp[off + x] = rowPref[x1] - rowPref[x0] === x1 - x0 ? 1 : 0;
      }
    }
    const colPref = new Int32Array(h + 1);
    for (let x = 0; x < w; x++) {
      colPref[0] = 0;
      for (let y = 0; y < h; y++) colPref[y + 1] = colPref[y] + tmp[y * w + x];
      for (let y = 0; y < h; y++) {
        const y0 = y - r < 0 ? 0 : y - r;
        const y1 = y + r + 1 > h ? h : y + r + 1;
        dst[y * w + x] = colPref[y1] - colPref[y0] === y1 - y0 ? 1 : 0;
      }
    }
    return dst;
  };

  const morphClose = (src, w, h, r) => erodeBox(dilateBox(src, w, h, r), w, h, r);
  const morphOpen = (src, w, h, r) => dilateBox(erodeBox(src, w, h, r), w, h, r);

  // Tutup seluruh lubang teks/tabel/logo di dalam poligon dokumen
  const fillInteriorHoles = (mask, w, h) => {
    const total = w * h;
    const ext = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const trySeed = (idx) => {
      if (!mask[idx] && !ext[idx]) {
        ext[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x);
      trySeed((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      trySeed(y * w);
      trySeed(y * w + (w - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx / w) | 0;
      if (x > 0) {
        const n = idx - 1;
        if (!mask[n] && !ext[n]) { ext[n] = 1; queue[tail++] = n; }
      }
      if (x < w - 1) {
        const n = idx + 1;
        if (!mask[n] && !ext[n]) { ext[n] = 1; queue[tail++] = n; }
      }
      if (y > 0) {
        const n = idx - w;
        if (!mask[n] && !ext[n]) { ext[n] = 1; queue[tail++] = n; }
      }
      if (y < h - 1) {
        const n = idx + w;
        if (!mask[n] && !ext[n]) { ext[n] = 1; queue[tail++] = n; }
      }
    }

    const filled = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      filled[i] = ext[i] ? 0 : 1;
    }
    return filled;
  };

  // Otsu threshold pada Float32Array terkuantisasi 256 bin
  const computeOtsu = (arr, minVal, maxVal) => {
    const span = maxVal - minVal;
    if (span <= 1e-4) return minVal;
    const hist = new Int32Array(256);
    const len = arr.length;
    const invSpan = 255 / span;
    for (let i = 0; i < len; i++) {
      let b = ((arr[i] - minVal) * invSpan) | 0;
      if (b < 0) b = 0;
      else if (b > 255) b = 255;
      hist[b]++;
    }

    let sumAll = 0;
    for (let i = 0; i < 256; i++) sumAll += i * hist[i];

    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    let bestBin = 128;

    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = len - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sumAll - sumB) / wF;
      const diff = mB - mF;
      const between = wB * wF * diff * diff;
      if (between > maxVar) {
        maxVar = between;
        bestBin = t;
      }
    }
    return minVal + (bestBin / 255) * span;
  };

  const percentileFloat = (arr, q) => {
    let minV = Infinity;
    let maxV = -Infinity;
    const n = arr.length;
    if (n === 0) return 0;
    for (let i = 0; i < n; i++) {
      const v = arr[i];
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (maxV - minV <= 1e-5) return minV;
    const hist = new Int32Array(256);
    const inv = 255 / (maxV - minV);
    for (let i = 0; i < n; i++) {
      let b = ((arr[i] - minV) * inv) | 0;
      if (b < 0) b = 0;
      else if (b > 255) b = 255;
      hist[b]++;
    }
    const target = Math.max(1, Math.round(n * q));
    let acc = 0;
    for (let b = 0; b < 256; b++) {
      acc += hist[b];
      if (acc >= target) return minV + (b / 255) * (maxV - minV);
    }
    return maxV;
  };

  // Connected Component Labeling cepat (4-connected BFS) -> kembalikan top 2 komponen layak
  const extractTopComponents = (mask, w, h) => {
    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    const minArea = Math.max(20, Math.round(total * 0.022));
    const maxArea = Math.round(total * 0.972);
    const candidates = [];

    for (let start = 0; start < total; start++) {
      if (!mask[start] || visited[start]) continue;
      let head = 0;
      let tail = 0;
      visited[start] = 1;
      queue[tail++] = start;

      let minX = w, maxX = 0, minY = h, maxY = 0;
      let sumX = 0, sumY = 0;
      let topTouch = 0, botTouch = 0, leftTouch = 0, rightTouch = 0;

      while (head < tail) {
        const idx = queue[head++];
        const x = idx % w;
        const y = (idx / w) | 0;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (y <= 1) topTouch++;
        if (y >= h - 2) botTouch++;
        if (x <= 1) leftTouch++;
        if (x >= w - 2) rightTouch++;

        if (x > 0) {
          const n = idx - 1;
          if (mask[n] && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
        if (x < w - 1) {
          const n = idx + 1;
          if (mask[n] && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
        if (y > 0) {
          const n = idx - w;
          if (mask[n] && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
        if (y < h - 1) {
          const n = idx + w;
          if (mask[n] && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
      }

      const area = tail;
      if (area < minArea || area > maxArea) continue;

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < Math.max(8, w * 0.06) || bh < Math.max(8, h * 0.06)) continue;

      // Tolak komponen cincin latar belakang yang menyentuh ke-4 sisi tepi luar sekaligus tetapi berlubang di tengah
      const sidesTouched =
        (topTouch > w * 0.25 ? 1 : 0) +
        (botTouch > w * 0.25 ? 1 : 0) +
        (leftTouch > h * 0.25 ? 1 : 0) +
        (rightTouch > h * 0.25 ? 1 : 0);
      const centerIdx = ((h >> 1) * w) + (w >> 1);
      if (sidesTouched >= 4 && area > total * 0.88) continue;

      const cx = sumX / area;
      const cy = sumY / area;
      const normDistCenter = Math.hypot((cx - w * 0.5) / w, (cy - h * 0.5) / h);
      const centralWeight = clampNum(1.25 - normDistCenter * 1.15, 0.35, 1.25);
      const bboxFill = area / Math.max(1, bw * bh);
      if (bboxFill < 0.22) continue;

      const compPixels = new Int32Array(area);
      for (let k = 0; k < area; k++) compPixels[k] = queue[k];

      const rankScore =
        Math.pow(area / total, 0.65) *
        centralWeight *
        Math.min(1, bboxFill * 1.35) *
        (sidesTouched >= 3 && !mask[centerIdx] ? 0.3 : 1.0);

      candidates.push({
        pixels: compPixels,
        area,
        minX,
        maxX,
        minY,
        maxY,
        cx,
        cy,
        rankScore,
      });
    }

    candidates.sort((a, b) => b.rankScore - a.rankScore);
    return candidates.slice(0, 2);
  };

  // Monotone Chain Convex Hull dari kolom minY/maxY terurut: O(w) super cepat
  const computeComponentHullAndBoundary = (comp, w, h) => {
    const compMask = new Uint8Array(w * h);
    const px = comp.pixels;
    const minYCol = new Int32Array(w).fill(h + 1);
    const maxYCol = new Int32Array(w).fill(-1);

    for (let i = 0; i < px.length; i++) {
      const idx = px[i];
      compMask[idx] = 1;
      const x = idx % w;
      const y = (idx / w) | 0;
      if (y < minYCol[x]) minYCol[x] = y;
      if (y > maxYCol[x]) maxYCol[x] = y;
    }

    const boundary = [];
    for (let i = 0; i < px.length; i++) {
      const idx = px[i];
      const x = idx % w;
      const y = (idx / w) | 0;
      if (
        x === 0 || x === w - 1 || y === 0 || y === h - 1 ||
        !compMask[idx - 1] || !compMask[idx + 1] || !compMask[idx - w] || !compMask[idx + w]
      ) {
        boundary.push({ x, y });
      }
    }

    const sortedPts = [];
    for (let x = comp.minX; x <= comp.maxX; x++) {
      if (maxYCol[x] < 0) continue;
      sortedPts.push({ x, y: minYCol[x] });
      if (maxYCol[x] !== minYCol[x]) {
        sortedPts.push({ x, y: maxYCol[x] });
      }
    }

    if (sortedPts.length < 4) return { hull: sortedPts, boundary, compMask };

    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (let i = 0; i < sortedPts.length; i++) {
      const p = sortedPts[i];
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }
    const upper = [];
    for (let i = sortedPts.length - 1; i >= 0; i--) {
      const p = sortedPts[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }
    lower.pop();
    upper.pop();
    const hull = lower.concat(upper); // searah jarum jam di koordinat layar (y ke bawah)
    return { hull, boundary, compMask };
  };

  const polygonArea = (pts) => {
    const n = pts.length;
    if (n < 3) return 0;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      s += a.x * b.y - b.x * a.y;
    }
    return Math.abs(s) * 0.5;
  };

  const polygonPerimeter = (pts) => {
    let p = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      p += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return p;
  };

  // Ramer-Douglas-Peucker pada poligon tertutup
  const simplifyClosedHull = (hull, targetMaxVerts = 12) => {
    if (hull.length <= 4) return hull.slice();
    const perim = polygonPerimeter(hull);

    const rdpOpen = (pts, eps) => {
      if (pts.length <= 2) return pts.slice();
      const first = pts[0];
      const last = pts[pts.length - 1];
      const dx = last.x - first.x;
      const dy = last.y - first.y;
      const len = Math.hypot(dx, dy);
      let maxDist = -1;
      let idx = -1;
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i];
        const d =
          len > 1e-6
            ? Math.abs(dy * p.x - dx * p.y + last.x * first.y - last.y * first.x) / len
            : Math.hypot(p.x - first.x, p.y - first.y);
        if (d > maxDist) {
          maxDist = d;
          idx = i;
        }
      }
      if (maxDist > eps && idx > 0) {
        const left = rdpOpen(pts.slice(0, idx + 1), eps);
        const right = rdpOpen(pts.slice(idx), eps);
        return left.slice(0, -1).concat(right);
      }
      return [first, last];
    };

    // Cari pasangan titik terjauh sebagai jangkar pembelah poligon tertutup
    let iA = 0;
    let maxD0 = -1;
    for (let i = 1; i < hull.length; i++) {
      const d = (hull[i].x - hull[0].x) ** 2 + (hull[i].y - hull[0].y) ** 2;
      if (d > maxD0) { maxD0 = d; iA = i; }
    }
    let iB = 0;
    let maxD1 = -1;
    for (let i = 0; i < hull.length; i++) {
      const d = (hull[i].x - hull[iA].x) ** 2 + (hull[i].y - hull[iA].y) ** 2;
      if (d > maxD1) { maxD1 = d; iB = i; }
    }

    const buildChain = (from, to) => {
      const arr = [];
      let cur = from;
      while (true) {
        arr.push(hull[cur]);
        if (cur === to) break;
        cur = (cur + 1) % hull.length;
      }
      return arr;
    };

    const chain1 = buildChain(iA, iB);
    const chain2 = buildChain(iB, iA);

    let eps = Math.max(1.1, perim * 0.008);
    let best = hull.slice();
    for (let step = 0; step < 9; step++) {
      const s1 = rdpOpen(chain1, eps);
      const s2 = rdpOpen(chain2, eps);
      const merged = s1.slice(0, -1).concat(s2.slice(0, -1));
      if (merged.length >= 4) {
        best = merged;
        if (merged.length <= targetMaxVerts) break;
      } else {
        break;
      }
      eps *= 1.38;
    }
    return best;
  };

  const intersectTwoLines = (L1, L2) => {
    const det = L1.a * L2.b - L2.a * L1.b;
    if (Math.abs(det) < 1e-6) return null;
    return {
      x: (L1.b * L2.c - L2.b * L1.c) / det,
      y: (L2.a * L1.c - L1.a * L2.c) / det,
    };
  };

  const lineFromPts = (p1, p2) => {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-5) return null;
    const a = -dy / len;
    const b = dx / len;
    const c = -(a * p1.x + b * p1.y);
    return { a, b, c, len, p1, p2 };
  };

  // Urutkan 4 sudut searah jarum jam [TL, TR, BR, BL] secara invarian terhadap rotasi & rasio aspek struk/KTP
  const orderQuadClockwise = (pts) => {
    const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) * 0.25;
    const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) * 0.25;
    const withAng = pts.map((p) => ({
      x: p.x,
      y: p.y,
      ang: Math.atan2(p.y - cy, p.x - cx),
    }));
    // Di koordinat layar (x kanan, y bawah), atan2 meningkat searah jarum jam!
    withAng.sort((a, b) => a.ang - b.ang);

    // Pilih pergeseran siklik di mana sisi pertama (TL -> TR) mengarah paling ke +X (sudut di (-45°, +45°])
    let bestStart = 0;
    let bestDirScore = -Infinity;
    for (let i = 0; i < 4; i++) {
      const a = withAng[i];
      const b = withAng[(i + 1) % 4];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const tx = dx / len;
      const ty = dy / len;
      // Tie-break halus di tepat ±45° agar memilih sisi yang lebih di atas
      const dirScore = tx - 0.04 * ty;
      if (dirScore > bestDirScore) {
        bestDirScore = dirScore;
        bestStart = i;
      }
    }

    return [
      { x: withAng[bestStart].x, y: withAng[bestStart].y },
      { x: withAng[(bestStart + 1) % 4].x, y: withAng[(bestStart + 1) % 4].y },
      { x: withAng[(bestStart + 2) % 4].x, y: withAng[(bestStart + 2) % 4].y },
      { x: withAng[(bestStart + 3) % 4].x, y: withAng[(bestStart + 3) % 4].y },
    ];
  };

  // Evaluasi geometri kuadrilateral konveks (sudut dalam, keseimbangan sisi berhadapan, rasio aspek)
  const evaluateQuadGeometry = (q, w, h) => {
    const minSideFloor = Math.min(w, h) * 0.065;
    const lens = [0, 0, 0, 0];
    let sign = 0;

    for (let i = 0; i < 4; i++) {
      const p0 = q[i];
      const p1 = q[(i + 1) % 4];
      const p2 = q[(i + 2) % 4];
      lens[i] = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (lens[i] < minSideFloor) return null;

      const cr = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
      if (Math.abs(cr) < 1e-3) return null;
      const s = cr > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return null;
    }

    let anglePenaltySum = 0;
    for (let i = 0; i < 4; i++) {
      const prev = q[(i + 3) % 4];
      const cur = q[i];
      const next = q[(i + 1) % 4];
      const ux = prev.x - cur.x;
      const uy = prev.y - cur.y;
      const vx = next.x - cur.x;
      const vy = next.y - cur.y;
      const lu = Math.hypot(ux, uy);
      const lv = Math.hypot(vx, vy);
      const cosA = clampNum((ux * vx + uy * vy) / (lu * lv), -1, 1);
      const deg = (Math.acos(cosA) * 180) / Math.PI;
      if (deg < 36 || deg > 146) return null;
      anglePenaltySum += Math.abs(deg - 90);
    }

    const oppW = Math.min(lens[0], lens[2]) / Math.max(lens[0], lens[2]);
    const oppH = Math.min(lens[1], lens[3]) / Math.max(lens[1], lens[3]);
    if (oppW < 0.30 || oppH < 0.30) return null;

    const avgW = (lens[0] + lens[2]) * 0.5;
    const avgH = (lens[1] + lens[3]) * 0.5;
    const aspect = Math.max(avgW, avgH) / Math.max(1, Math.min(avgW, avgH));
    if (aspect > 6.8) return null;

    const area = polygonArea(q);
    const areaFrac = area / (w * h);
    if (areaFrac < 0.022 || areaFrac > 0.972) return null;

    const angleScore = clampNum(1 - anglePenaltySum / 150, 0.15, 1);
    const parallelScore = Math.sqrt(oppW * oppH);
    const rectScore = angleScore * 0.62 + parallelScore * 0.38;
    return { area, areaFrac, rectScore, lens, aspect };
  };

  const distPointToSeg = (px, py, ax, ay, bx, by) => {
    const vx = bx - ax;
    const vy = by - ay;
    const l2 = vx * vx + vy * vy;
    if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = clampNum(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1);
    return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
  };

  // Cari kuadrilateral terbaik dari Convex Hull (gabungan 4-Edge Line Intersection & 4-Vertex Hull Subset)
  const fitQuadToComponent = (comp, w, h) => {
    const { hull, boundary, compMask } = computeComponentHullAndBoundary(comp, w, h);
    if (hull.length < 3 || boundary.length < 16) return [];

    const hullArea = Math.max(1, polygonArea(hull));
    const simp = simplifyClosedHull(hull, 12);
    if (simp.length < 3) return [];

    // Sampel titik batas luar komponen secara merata untuk mengukur kecocokan kontur
    const sampleStep = Math.max(1, Math.floor(boundary.length / 84));
    const bSample = [];
    for (let i = 0; i < boundary.length; i += sampleStep) {
      bSample.push(boundary[i]);
    }

    const scoreGeometricFit = (rawQuad, isExtrapolated) => {
      const padX = w * 0.09;
      const padY = h * 0.09;
      for (let i = 0; i < 4; i++) {
        if (
          rawQuad[i].x < -padX || rawQuad[i].x > w - 1 + padX ||
          rawQuad[i].y < -padY || rawQuad[i].y > h - 1 + padY
        ) {
          return -1;
        }
      }
      const q = orderQuadClockwise(rawQuad);
      const geom = evaluateQuadGeometry(q, w, h);
      if (!geom) return -1;

      const areaRatio = geom.area / hullArea;
      const maxRatio = isExtrapolated ? 1.38 : 1.06;
      if (areaRatio < 0.72 || areaRatio > maxRatio) return -1;

      // Hitung dukungan kontur batas pada ke-4 sisi kuadrilateral
      let nearCount = 0;
      const sideHits = [0, 0, 0, 0];
      for (let k = 0; k < bSample.length; k++) {
        const bp = bSample[k];
        let bestD = Infinity;
        let bestS = 0;
        for (let s = 0; s < 4; s++) {
          const a = q[s];
          const b = q[(s + 1) % 4];
          const d = distPointToSeg(bp.x, bp.y, a.x, a.y, b.x, b.y);
          if (d < bestD) {
            bestD = d;
            bestS = s;
          }
        }
        if (bestD <= 2.8) {
          nearCount++;
          sideHits[bestS]++;
        }
      }

      const boundarySupport = nearCount / Math.max(1, bSample.length);
      let activeSides = 0;
      for (let s = 0; s < 4; s++) if (sideHits[s] >= 2) activeSides++;
      if (activeSides < 4) return -1;

      // Penalti lembut hanya jika area hasil ekstrapolasi jauh melebihi luas komponen
      const areaHarmony =
        areaRatio <= 1.04
          ? areaRatio
          : Math.max(0.55, 1.0 - (areaRatio - 1.04) * 0.85);

      return boundarySupport * 0.52 + geom.rectScore * 0.30 + areaHarmony * 0.18;
    };

    let bestEdgeQuad = null;
    let bestEdgeScore = -1;

    // 1) 4-Edge Line Intersection: memulihkan sudut yang tumpul / bulat / tertutup jempol!
    const edges = [];
    for (let i = 0; i < simp.length; i++) {
      const ln = lineFromPts(simp[i], simp[(i + 1) % simp.length]);
      if (ln && ln.len >= 4) edges.push({ ...ln, idx: i });
    }
    if (edges.length >= 4) {
      const topEdges = edges
        .slice()
        .sort((a, b) => b.len - a.len)
        .slice(0, 10)
        .sort((a, b) => a.idx - b.idx);

      const m = topEdges.length;
      for (let i = 0; i < m - 3; i++) {
        for (let j = i + 1; j < m - 2; j++) {
          const p01 = intersectTwoLines(topEdges[i], topEdges[j]);
          if (!p01) continue;
          for (let k = j + 1; k < m - 1; k++) {
            const p12 = intersectTwoLines(topEdges[j], topEdges[k]);
            if (!p12) continue;
            for (let l = k + 1; l < m; l++) {
              const p23 = intersectTwoLines(topEdges[k], topEdges[l]);
              if (!p23) continue;
              const p30 = intersectTwoLines(topEdges[l], topEdges[i]);
              if (!p30) continue;
              const cand = [p01, p12, p23, p30];
              const sc = scoreGeometricFit(cand, true);
              if (sc > bestEdgeScore) {
                bestEdgeScore = sc;
                bestEdgeQuad = orderQuadClockwise(cand);
              }
            }
          }
        }
      }
    }

    // 2) 4-Vertex Subset pada Hull yang disederhanakan
    let bestVertQuad = null;
    let bestVertScore = -1;
    if (simp.length >= 4) {
      const m = simp.length;
      for (let i = 0; i < m - 3; i++) {
        for (let j = i + 1; j < m - 2; j++) {
          for (let k = j + 1; k < m - 1; k++) {
            for (let l = k + 1; l < m; l++) {
              const cand = [simp[i], simp[j], simp[k], simp[l]];
              const sc = scoreGeometricFit(cand, false);
              if (sc > bestVertScore) {
                bestVertScore = sc;
                bestVertQuad = orderQuadClockwise(cand);
              }
            }
          }
        }
      }
    }

    const out = [];
    if (bestEdgeQuad) out.push({ quad: bestEdgeQuad, compMask });
    if (bestVertQuad) out.push({ quad: bestVertQuad, compMask });
    return out;
  };

  // Bilinear sample pada Float32Array
  const sampleBilinear = (arr, w, h, x, y) => {
    const cx = clampNum(x, 0, w - 1.001);
    const cy = clampNum(y, 0, h - 1.001);
    const x0 = cx | 0;
    const y0 = cy | 0;
    const fx = cx - x0;
    const fy = cy - y0;
    const i00 = y0 * w + x0;
    const v0 = arr[i00] * (1 - fx) + arr[i00 + 1] * fx;
    const v1 = arr[i00 + w] * (1 - fx) + arr[i00 + w + 1] * fx;
    return v0 * (1 - fy) + v1 * fy;
  };

  // Mini-RANSAC + Total Least Squares Sobel Edge Snapping (kebal jempol/bayangan lokal, presisi sub-piksel)
  const refineQuadWithSobel = (quad, gx, gy, mag, w, h, gradFloor) => {
    const refinedLines = [];
    const borderEps = 2.2;

    for (let s = 0; s < 4; s++) {
      const p1 = quad[s];
      const p2 = quad[(s + 1) % 4];
      const baseLine = lineFromPts(p1, p2);
      if (!baseLine) return quad;

      // Jika sisi ini menempel tepat pada tepi bingkai luar gambar (mis. nota menyentuh tepi bawah), pertahankan!
      const onFrameBorder =
        (p1.x <= borderEps && p2.x <= borderEps) ||
        (p1.x >= w - 1 - borderEps && p2.x >= w - 1 - borderEps) ||
        (p1.y <= borderEps && p2.y <= borderEps) ||
        (p1.y >= h - 1 - borderEps && p2.y >= h - 1 - borderEps);

      if (onFrameBorder || baseLine.len < 12) {
        refinedLines.push(baseLine);
        continue;
      }

      const len = baseLine.len;
      const tx = (p2.x - p1.x) / len;
      const ty = (p2.y - p1.y) / len;
      // Untuk poligon searah jarum jam, normal keluar adalah (ty, -tx)
      const nx = ty;
      const ny = -tx;

      const stations = Math.min(48, Math.max(14, Math.round(len * 0.72)));
      const snappedPts = [];

      // Hanya sampel 14%..86% bagian tengah sisi agar sudut bulat / jempol di ujung sudut tidak mengganggu
      for (let k = 0; k < stations; k++) {
        const t = 0.14 + (0.72 * k) / Math.max(1, stations - 1);
        const bx = p1.x + (p2.x - p1.x) * t;
        const by = p1.y + (p2.y - p1.y) * t;
        if (bx < 2 || bx > w - 3 || by < 2 || by > h - 3) continue;

        let bestResp = 0;
        let bestD = 0;
        let bestMag = 0;

        for (let d = -4.5; d <= 4.5; d += 0.5) {
          const sx = bx + nx * d;
          const sy = by + ny * d;
          if (sx < 1 || sx >= w - 2 || sy < 1 || sy >= h - 2) continue;
          const m = sampleBilinear(mag, w, h, sx, sy);
          if (m < gradFloor) continue;
          const ix = Math.round(sx);
          const iy = Math.round(sy);
          const gIdx = iy * w + ix;
          const gNorm = Math.hypot(gx[gIdx], gy[gIdx]) + 1e-4;
          const align = Math.abs(gx[gIdx] * nx + gy[gIdx] * ny) / gNorm;
          if (align < 0.55) continue;
          const resp = m * (0.4 + 0.6 * align) * (1 - 0.045 * Math.abs(d));
          if (resp > bestResp) {
            bestResp = resp;
            bestD = d;
            bestMag = m;
          }
        }

        if (bestResp > 0 && bestMag >= gradFloor) {
          // Interpolasi puncak parabolik sub-piksel ±0.5px sepanjang normal
          const mMinus = sampleBilinear(mag, w, h, bx + nx * (bestD - 0.5), by + ny * (bestD - 0.5));
          const mCenter = bestMag;
          const mPlus = sampleBilinear(mag, w, h, bx + nx * (bestD + 0.5), by + ny * (bestD + 0.5));
          const denom = 2 * (mMinus - 2 * mCenter + mPlus);
          let subShift = 0;
          if (Math.abs(denom) > 1e-4 && mCenter >= mMinus && mCenter >= mPlus) {
            subShift = clampNum((0.5 * (mMinus - mPlus)) / denom, -0.45, 0.45);
          }
          const finalD = bestD + subShift;
          snappedPts.push({
            x: bx + nx * finalD,
            y: by + ny * finalD,
            w: Math.sqrt(bestResp),
          });
        }
      }

      if (snappedPts.length < 7) {
        refinedLines.push(baseLine);
        continue;
      }

      // Mini-RANSAC deterministik: ambil pasangan titik berjauhan untuk mengabaikan outlier jempol/bayangan
      const nPts = snappedPts.length;
      let bestInliers = null;
      let bestInlierWeight = -1;

      for (let pairIdx = 0; pairIdx < 16; pairIdx++) {
        const i1 = Math.floor(((pairIdx % 4) * 0.12 + 0.02) * (nPts - 1));
        const i2 = Math.min(
          nPts - 1,
          Math.max(i1 + 2, Math.floor((0.62 + ((pairIdx >> 2) * 0.11)) * (nPts - 1)))
        );
        const candLn = lineFromPts(snappedPts[i1], snappedPts[i2]);
        if (!candLn) continue;

        let wSum = 0;
        const inliers = [];
        for (let m = 0; m < nPts; m++) {
          const sp = snappedPts[m];
          const dist = Math.abs(candLn.a * sp.x + candLn.b * sp.y + candLn.c);
          if (dist <= 1.25) {
            wSum += sp.w * (1.35 - dist * 0.4);
            inliers.push(sp);
          }
        }
        if (inliers.length >= 6 && wSum > bestInlierWeight) {
          bestInlierWeight = wSum;
          bestInliers = inliers;
        }
      }

      if (!bestInliers || bestInliers.length < Math.max(6, Math.floor(stations * 0.28))) {
        refinedLines.push(baseLine);
        continue;
      }

      // Total Least Squares (eigenvector kovariansi 2x2 berbobot) pada himpunan inlier
      let sw = 0, mx = 0, my = 0;
      for (let m = 0; m < bestInliers.length; m++) {
        const p = bestInliers[m];
        sw += p.w;
        mx += p.x * p.w;
        my += p.y * p.w;
      }
      mx /= sw;
      my /= sw;

      let sxx = 0, syy = 0, sxy = 0;
      for (let m = 0; m < bestInliers.length; m++) {
        const p = bestInliers[m];
        const dx = p.x - mx;
        const dy = p.y - my;
        sxx += p.w * dx * dx;
        syy += p.w * dy * dy;
        sxy += p.w * dx * dy;
      }
      const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const fitA = -Math.sin(theta);
      const fitB = Math.cos(theta);
      const fitC = -(fitA * mx + fitB * my);

      // Pastikan garis hasil penyempurnaan tidak melenceng jauh dari garis poligon awal
      const cosDiff = Math.abs(fitA * baseLine.a + fitB * baseLine.b);
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;
      const midShift = Math.abs(fitA * midX + fitB * midY + fitC);

      if (cosDiff >= Math.cos((8.5 * Math.PI) / 180) && midShift <= 5.2) {
        refinedLines.push({ a: fitA, b: fitB, c: fitC });
      } else {
        refinedLines.push(baseLine);
      }
    }

    const r30 = intersectTwoLines(refinedLines[3], refinedLines[0]);
    const r01 = intersectTwoLines(refinedLines[0], refinedLines[1]);
    const r12 = intersectTwoLines(refinedLines[1], refinedLines[2]);
    const r23 = intersectTwoLines(refinedLines[2], refinedLines[3]);
    if (!r30 || !r01 || !r12 || !r23) return quad;

    const refined = [r30, r01, r12, r23];
    const maxCornerDrift = Math.max(w, h) * 0.16;
    for (let i = 0; i < 4; i++) {
      if (Math.hypot(refined[i].x - quad[i].x, refined[i].y - quad[i].y) > maxCornerDrift) {
        return quad;
      }
    }
    const ordered = orderQuadClockwise(refined);
    return evaluateQuadGeometry(ordered, w, h) ? ordered : quad;
  };

  // Skor Bukti Terpadu (Sobel Edge Support + Kontras Dalam-vs-Luar + Konsistensi Warna Margin + Geometri)
  const scoreCandidateQuadUnified = (quad, ctxData) => {
    const {
      w, h, smR, smG, smB, smL, gx, gy, mag,
      bgGradNoise, bgColorNoise,
    } = ctxData;

    const geom = evaluateQuadGeometry(quad, w, h);
    if (!geom) return -1;

    const borderEps = 2.4;
    const stepIO = clampNum(Math.round(Math.min(w, h) * 0.02), 2.5, 6.0);
    const refGrad = Math.max(15, bgGradNoise * 2.8);
    const edgeFloor = Math.max(7.5, bgGradNoise * 1.45);
    const refContrast = Math.max(16, bgColorNoise * 2.3);

    let internalSides = 0;
    let internalPerim = 0;
    const totalPerim = geom.lens[0] + geom.lens[1] + geom.lens[2] + geom.lens[3];

    let sumEdgeScore = 0;
    let sumContrastScore = 0;
    let minSideEvidence = 1.0;

    const insideColors = [];
    const outsideColors = [];

    for (let s = 0; s < 4; s++) {
      const p1 = quad[s];
      const p2 = quad[(s + 1) % 4];
      const len = geom.lens[s];

      const onBorder =
        (p1.x <= borderEps && p2.x <= borderEps) ||
        (p1.x >= w - 1 - borderEps && p2.x >= w - 1 - borderEps) ||
        (p1.y <= borderEps && p2.y <= borderEps) ||
        (p1.y >= h - 1 - borderEps && p2.y >= h - 1 - borderEps);

      if (onBorder) continue;
      internalSides++;
      internalPerim += len;

      const tx = (p2.x - p1.x) / len;
      const ty = (p2.y - p1.y) / len;
      const nx = ty;  // normal mengarah keluar dari poligon searah jarum jam
      const ny = -tx;

      const samples = Math.min(44, Math.max(14, Math.round(len * 0.55)));
      let edgeHits = 0;
      let edgeMagAcc = 0;
      let contrastAcc = 0;
      let validStations = 0;

      for (let k = 0; k < samples; k++) {
        const t = 0.08 + (0.84 * k) / Math.max(1, samples - 1);
        const px = p1.x + (p2.x - p1.x) * t;
        const py = p1.y + (p2.y - p1.y) * t;
        if (px < 1 || px >= w - 2 || py < 1 || py >= h - 2) continue;
        validStations++;

        // Peak gradien Sobel terarah dalam ±1.2px tegak lurus sisi
        let bestAligned = 0;
        for (let d = -1; d <= 1; d++) {
          const sx = clampNum(Math.round(px + nx * d), 1, w - 2);
          const sy = clampNum(Math.round(py + ny * d), 1, h - 2);
          const idx = sy * w + sx;
          const m = mag[idx];
          if (m <= 0.5) continue;
          const align = Math.abs(gx[idx] * nx + gy[idx] * ny) / (m + 1e-4);
          const val = m * (0.32 + 0.68 * align);
          if (val > bestAligned) bestAligned = val;
        }

        if (bestAligned >= edgeFloor) edgeHits++;
        edgeMagAcc += Math.min(1.25, bestAligned / refGrad);

        // Perbedaan warna & luminansi tepat di DALAM tepi vs tepat di LUAR tepi
        const inX = clampNum(Math.round(px - nx * stepIO), 0, w - 1);
        const inY = clampNum(Math.round(py - ny * stepIO), 0, h - 1);
        const outX = clampNum(Math.round(px + nx * stepIO), 0, w - 1);
        const outY = clampNum(Math.round(py + ny * stepIO), 0, h - 1);
        const iIn = inY * w + inX;
        const iOut = outY * w + outX;

        const dr = smR[iIn] - smR[iOut];
        const dg = smG[iIn] - smG[iOut];
        const db = smB[iIn] - smB[iOut];
        const dl = smL[iIn] - smL[iOut];
        const distIO = Math.sqrt(dr * dr + dg * dg + db * db + 0.65 * dl * dl);
        contrastAcc += Math.min(1.25, distIO / refContrast);

        if ((k & 1) === 0) {
          insideColors.push({ r: smR[iIn], g: smG[iIn], b: smB[iIn] });
          outsideColors.push({ r: smR[iOut], g: smG[iOut], b: smB[iOut] });
        }
      }

      if (validStations < 5) return -1;
      const cov = edgeHits / validStations;
      const str = Math.min(1, edgeMagAcc / validStations);
      const sideEdge = cov * 0.58 + str * 0.42;
      const sideContrast = Math.min(1, contrastAcc / validStations);
      const sideEv = Math.max(sideEdge, sideContrast * 0.88);

      if (sideEv < minSideEvidence) minSideEvidence = sideEv;
      sumEdgeScore += sideEdge;
      sumContrastScore += sideContrast;
    }

    // Minimal 2 sisi internal (dan >= 50% keliling) harus berada di dalam gambar agar bingkai foto penuh tidak menang palsu
    if (internalSides < 2 || internalPerim < totalPerim * 0.48) return -1;
    if (minSideEvidence < 0.14) return -1;

    const meanEdge = sumEdgeScore / internalSides;
    const meanContrast = sumContrastScore / internalSides;

    // Konsistensi warna kertas di sisi dalam ke-4 margin dibandingkan latar luar
    let marginCoherence = 0.5;
    if (insideColors.length >= 6) {
      const rs = insideColors.map((c) => c.r).sort((a, b) => a - b);
      const gs = insideColors.map((c) => c.g).sort((a, b) => a - b);
      const bs = insideColors.map((c) => c.b).sort((a, b) => a - b);
      const mid = rs.length >> 1;
      const mr = rs[mid], mg = gs[mid], mb = bs[mid];

      let inErr = 0;
      let outErr = 0;
      for (let i = 0; i < insideColors.length; i++) {
        const ci = insideColors[i];
        const co = outsideColors[i];
        inErr += Math.hypot(ci.r - mr, ci.g - mg, ci.b - mb);
        outErr += Math.hypot(co.r - mr, co.g - mg, co.b - mb);
      }
      inErr /= insideColors.length;
      outErr /= outsideColors.length;
      marginCoherence = clampNum((outErr - inErr * 0.85) / Math.max(14, outErr + 6), 0, 1);
    }

    // Bonus lembut untuk ukuran dokumen wajar (tanpa mendiskriminasi KTP 5% atau struk sempit 7%)
    const areaBonus =
      geom.areaFrac >= 0.045
        ? Math.min(1, 0.72 + Math.pow(geom.areaFrac, 0.35) * 0.34)
        : 0.52 + (geom.areaFrac / 0.045) * 0.2;

    const weakestSideGate = clampNum((minSideEvidence - 0.10) / 0.32, 0.35, 1.0);

    return (
      (meanEdge * 0.42 +
        meanContrast * 0.28 +
        marginCoherence * 0.12 +
        geom.rectScore * 0.11 +
        areaBonus * 0.07) *
      weakestSideGate
    );
  };

  /**
   * Fungsi inti deteksi 4 sudut dokumen/nota/kartu dari piksel RGBA (w x h)
   * dan memetakannya kembali ke dimensi sumber penuh (sw x sh).
   */
  const detectDocumentFromRgba = (rgba, w, h, sw = w, sh = h) => {
    const fallbackInset = 0.075;
    const defaultQuad = [
      { x: sw * fallbackInset, y: sh * fallbackInset },
      { x: sw * (1 - fallbackInset), y: sh * fallbackInset },
      { x: sw * (1 - fallbackInset), y: sh * (1 - fallbackInset) },
      { x: sw * fallbackInset, y: sh * (1 - fallbackInset) },
    ];

    const total = w * h;
    if (w < 24 || h < 24 || rgba.length < total * 4) {
      return { corners: defaultQuad, confidence: 0, detected: false, strategy: "fallback" };
    }

    // 1. Prekomputasi kanal RGB, Luminansi, Gaussian smoothing, Saturasi, & Gradien Sobel Warna+Luminansi
    const rawR = new Float32Array(total);
    const rawG = new Float32Array(total);
    const rawB = new Float32Array(total);
    const rawL = new Float32Array(total);

    for (let i = 0, p = 0; i < total; i++, p += 4) {
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      rawR[i] = r;
      rawG[i] = g;
      rawB[i] = b;
      rawL[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }

    // Blur 3-tap cepat [1, 2, 1]/4 pada RGB & 5-tap [1, 4, 6, 4, 1]/16 pada Luminansi
    const blur3 = (src) => {
      const tmp = new Float32Array(total);
      const dst = new Float32Array(total);
      for (let y = 0; y < h; y++) {
        const off = y * w;
        tmp[off] = (src[off] * 3 + src[off + 1]) * 0.25;
        for (let x = 1; x < w - 1; x++) {
          tmp[off + x] = (src[off + x - 1] + src[off + x] * 2 + src[off + x + 1]) * 0.25;
        }
        tmp[off + w - 1] = (src[off + w - 2] + src[off + w - 1] * 3) * 0.25;
      }
      for (let x = 0; x < w; x++) {
        dst[x] = (tmp[x] * 3 + tmp[w + x]) * 0.25;
        for (let y = 1; y < h - 1; y++) {
          dst[y * w + x] = (tmp[(y - 1) * w + x] + tmp[y * w + x] * 2 + tmp[(y + 1) * w + x]) * 0.25;
        }
        dst[(h - 1) * w + x] = (tmp[(h - 2) * w + x] + tmp[(h - 1) * w + x] * 3) * 0.25;
      }
      return dst;
    };

    const smR = blur3(rawR);
    const smG = blur3(rawG);
    const smB = blur3(rawB);
    const smL = blur3(blur3(rawL)); // ekuivalen kernel Gaussian 5x5 halus

    const sat = new Float32Array(total);
    let minL = 255, maxL = 0;
    for (let i = 0; i < total; i++) {
      const r = smR[i], g = smG[i], b = smB[i];
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      sat[i] = mx > 10 ? ((mx - mn) * 255) / mx : 0;
      const l = smL[i];
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }

    // Sobel Gradient gabungan Luminansi + Kromatik (menangkap tepi kertas putih maupun nota berwarna iso-luminan)
    const gx = new Float32Array(total);
    const gy = new Float32Array(total);
    const mag = new Float32Array(total);

    for (let y = 1; y < h - 1; y++) {
      const r0 = (y - 1) * w;
      const r1 = y * w;
      const r2 = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        const i = r1 + x;
        const sobelXY = (ch) => {
          const sx =
            (ch[r0 + x + 1] + 2 * ch[r1 + x + 1] + ch[r2 + x + 1] -
              (ch[r0 + x - 1] + 2 * ch[r1 + x - 1] + ch[r2 + x - 1])) * 0.25;
          const sy =
            (ch[r2 + x - 1] + 2 * ch[r2 + x] + ch[r2 + x + 1] -
              (ch[r0 + x - 1] + 2 * ch[r0 + x] + ch[r0 + x + 1])) * 0.25;
          return [sx, sy];
        };

        const [lx, ly] = sobelXY(smL);
        let bestDx = lx;
        let bestDy = ly;
        let bestSq = lx * lx + ly * ly;

        const [rx, ry] = sobelXY(smR);
        const sqR = (rx * rx + ry * ry) * 0.62;
        if (sqR > bestSq) { bestSq = sqR; bestDx = rx * 0.787; bestDy = ry * 0.787; }

        const [gxC, gyC] = sobelXY(smG);
        const sqG = (gxC * gxC + gyC * gyC) * 0.62;
        if (sqG > bestSq) { bestSq = sqG; bestDx = gxC * 0.787; bestDy = gyC * 0.787; }

        const [bx, by] = sobelXY(smB);
        const sqB = (bx * bx + by * by) * 0.62;
        if (sqB > bestSq) { bestSq = sqB; bestDx = bx * 0.787; bestDy = by * 0.787; }

        gx[i] = bestDx;
        gy[i] = bestDy;
        mag[i] = Math.sqrt(bestSq);
      }
    }

    // 2. Analisis 16 Segmen Tepi Bingkai & Klasterisasi Latar Belakang (membuang tepi tempat kertas/nota/tangan keluar bingkai)
    const bThick = Math.max(3, Math.round(Math.min(w, h) * 0.045));
    const segs = Array.from({ length: 16 }, () => ({
      r: 0, g: 0, b: 0, l: 0, sat: 0, count: 0, pixels: [],
    }));

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let segId = -1;
        if (y < bThick) segId = Math.min(3, Math.floor((x / w) * 4));
        else if (y >= h - bThick) segId = 8 + Math.min(3, Math.floor((x / w) * 4));
        else if (x < bThick) segId = 12 + Math.min(3, Math.floor((y / h) * 4));
        else if (x >= w - bThick) segId = 4 + Math.min(3, Math.floor((y / h) * 4));

        if (segId >= 0) {
          const idx = y * w + x;
          const sg = segs[segId];
          sg.r += smR[idx];
          sg.g += smG[idx];
          sg.b += smB[idx];
          sg.l += smL[idx];
          sg.sat += sat[idx];
          sg.count++;
          if ((sg.count & 1) === 1) sg.pixels.push(idx);
        }
      }
    }

    segs.forEach((sg) => {
      const c = Math.max(1, sg.count);
      sg.r /= c; sg.g /= c; sg.b /= c; sg.l /= c; sg.sat /= c;
    });

    // Jarak konsensus tiap segmen ke tetangga terdekat ke-6 dari 16 segmen tepi
    const d6 = new Float32Array(16);
    for (let i = 0; i < 16; i++) {
      const dists = [];
      for (let j = 0; j < 16; j++) {
        if (i === j) continue;
        dists.push(
          Math.hypot(
            segs[i].r - segs[j].r,
            segs[i].g - segs[j].g,
            segs[i].b - segs[j].b,
            (segs[i].l - segs[j].l) * 0.5
          )
        );
      }
      dists.sort((a, b) => a - b);
      d6[i] = dists[5];
    }
    const sortedD6 = Array.from(d6).sort((a, b) => a - b);
    const medD6 = sortedD6[7];
    const segLums = segs.map((s) => s.l).sort((a, b) => a - b);
    const segSats = segs.map((s) => s.sat).sort((a, b) => a - b);
    const medBorderL = segLums[7];
    const medBorderSat = segSats[7];

    const bgSegFlags = new Uint8Array(16);
    let keptSegs = 0;
    for (let i = 0; i < 16; i++) {
      const looksLikePaperEdge =
        segs[i].l > medBorderL + 24 && segs[i].sat < 36 && medBorderL < 205;
      if (d6[i] <= Math.max(24, medD6 * 1.75) && !looksLikePaperEdge) {
        bgSegFlags[i] = 1;
        keptSegs++;
      }
    }
    if (keptSegs < 8) {
      const order = Array.from({ length: 16 }, (_, i) => i).sort((a, b) => d6[a] - d6[b]);
      for (let k = 0; k < 10; k++) bgSegFlags[order[k]] = 1;
    }

    const bgSampleIndices = [];
    for (let i = 0; i < 16; i++) {
      if (!bgSegFlags[i]) continue;
      const pArr = segs[i].pixels;
      const step = Math.max(1, Math.floor(pArr.length / 20));
      for (let k = 0; k < pArr.length; k += step) bgSampleIndices.push(pArr[k]);
    }

    // K-Means cepat (K = 3, farthest-first initialization) pada piksel latar tepi
    const kClusters = 3;
    const centroids = [];
    if (bgSampleIndices.length > 0) {
      const firstIdx = bgSampleIndices[0];
      centroids.push({ r: smR[firstIdx], g: smG[firstIdx], b: smB[firstIdx], l: smL[firstIdx] });
      while (centroids.length < kClusters) {
        let bestIdx = bgSampleIndices[0];
        let bestMinD = -1;
        for (let i = 0; i < bgSampleIndices.length; i++) {
          const idx = bgSampleIndices[i];
          let minD = Infinity;
          for (let c = 0; c < centroids.length; c++) {
            const d =
              (smR[idx] - centroids[c].r) ** 2 +
              (smG[idx] - centroids[c].g) ** 2 +
              (smB[idx] - centroids[c].b) ** 2;
            if (d < minD) minD = d;
          }
          if (minD > bestMinD) {
            bestMinD = minD;
            bestIdx = idx;
          }
        }
        if (bestMinD < 36) break; // latar sudah homogen, tidak perlu klaster ekstra
        centroids.push({ r: smR[bestIdx], g: smG[bestIdx], b: smB[bestIdx], l: smL[bestIdx] });
      }

      for (let iter = 0; iter < 5; iter++) {
        const acc = centroids.map(() => ({ r: 0, g: 0, b: 0, l: 0, n: 0 }));
        for (let i = 0; i < bgSampleIndices.length; i++) {
          const idx = bgSampleIndices[i];
          let bestC = 0;
          let bestD = Infinity;
          for (let c = 0; c < centroids.length; c++) {
            const d =
              (smR[idx] - centroids[c].r) ** 2 +
              (smG[idx] - centroids[c].g) ** 2 +
              (smB[idx] - centroids[c].b) ** 2;
            if (d < bestD) { bestD = d; bestC = c; }
          }
          acc[bestC].r += smR[idx];
          acc[bestC].g += smG[idx];
          acc[bestC].b += smB[idx];
          acc[bestC].l += smL[idx];
          acc[bestC].n++;
        }
        for (let c = 0; c < centroids.length; c++) {
          if (acc[c].n > 0) {
            centroids[c].r = acc[c].r / acc[c].n;
            centroids[c].g = acc[c].g / acc[c].n;
            centroids[c].b = acc[c].b / acc[c].n;
            centroids[c].l = acc[c].l / acc[c].n;
          }
        }
      }
    } else {
      centroids.push({ r: medBorderL, g: medBorderL, b: medBorderL, l: medBorderL });
    }

    // Hitung jarak tiap piksel ke klaster latar terdekat
    const bgDist = new Float32Array(total);
    let maxBgDist = 1;
    for (let i = 0; i < total; i++) {
      let minD = Infinity;
      const r = smR[i], g = smG[i], b = smB[i], l = smL[i];
      for (let c = 0; c < centroids.length; c++) {
        const ct = centroids[c];
        const dr = r - ct.r;
        const dg = g - ct.g;
        const db = b - ct.b;
        const dl = l - ct.l;
        const d = dr * dr + dg * dg + db * db + 0.55 * dl * dl;
        if (d < minD) minD = d;
      }
      const dist = Math.sqrt(minD);
      bgDist[i] = dist;
      if (dist > maxBgDist) maxBgDist = dist;
    }

    // Ukur tingkat noise alami warna & gradien pada piksel latar belakang
    const bgBorderDists = new Float32Array(Math.max(1, bgSampleIndices.length));
    const bgBorderGrads = new Float32Array(Math.max(1, bgSampleIndices.length));
    for (let i = 0; i < bgSampleIndices.length; i++) {
      const idx = bgSampleIndices[i];
      bgBorderDists[i] = bgDist[idx];
      bgBorderGrads[i] = mag[idx];
    }
    const bgColorNoise = Math.max(4.5, percentileFloat(bgBorderDists, 0.90));
    const bgGradNoise = Math.max(3.2, percentileFloat(bgBorderGrads, 0.90));

    // Jika seluruh gambar benar-benar datar/kosong tanpa objek apa pun, langsung fallback
    const p95Mag = percentileFloat(mag, 0.95);
    if (maxBgDist < 12 && p95Mag < 9 && maxL - minL < 16) {
      return { corners: defaultQuad, confidence: 0, detected: false, strategy: "blank" };
    }

    // 3. Bangun Kumpulan Masker Biner Komplementer
    const closeRad = Math.max(2, Math.round(Math.min(w, h) * 0.011));
    const openRad = Math.max(1, Math.round(Math.min(w, h) * 0.005));
    const maskEntries = [];

    // Strategi A1: Multi-Cluster Background Subtraction + Otsu (Kertas, Nota Kuning/Pink/Biru, KTP, Amplop)
    const otsuBg = computeOtsu(bgDist, 0, maxBgDist);
    const threshBgOtsu = Math.max(16, otsuBg, bgColorNoise * 1.35);
    if (maxBgDist >= threshBgOtsu) {
      const m = new Uint8Array(total);
      for (let i = 0; i < total; i++) if (bgDist[i] >= threshBgOtsu) m[i] = 1;
      maskEntries.push({ name: "bg_otsu", mask: m, allowColorPrune: true, morph: true });
    }

    // Strategi A2: High-Saliency Background Noise Floor Threshold (unggul untuk KTP 5% & struk kecil 6% di meja luas)
    const threshBgSalient = Math.max(18, bgColorNoise * 2.05);
    if (maxBgDist >= threshBgSalient && Math.abs(threshBgSalient - threshBgOtsu) > 4) {
      const m = new Uint8Array(total);
      for (let i = 0; i < total; i++) if (bgDist[i] >= threshBgSalient) m[i] = 1;
      maskEntries.push({ name: "bg_salient", mask: m, allowColorPrune: true, morph: true });
    }

    // Strategi B: Paper / Thermal Receipt Whiteness & Low-Saturation Cue (Kertas Putih & Struk Belanja)
    const whiteScore = new Float32Array(total);
    let maxWhite = 0;
    for (let i = 0; i < total; i++) {
      const ws =
        (smL[i] - medBorderL) +
        0.72 * Math.max(0, medBorderSat - sat[i]) -
        0.42 * Math.max(0, sat[i] - 36);
      whiteScore[i] = ws > 0 ? ws : 0;
      if (ws > maxWhite) maxWhite = ws;
    }
    if (maxWhite > 16) {
      const otsuW = Math.max(15, computeOtsu(whiteScore, 0, maxWhite));
      const mW1 = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        if (whiteScore[i] >= otsuW && sat[i] < 95 && smL[i] > 95) mW1[i] = 1;
      }
      maskEntries.push({ name: "paper_white_otsu", mask: mW1, allowColorPrune: false, morph: true });

      const p78L = percentileFloat(smL, 0.78);
      const brightCut = Math.max(medBorderL + 18, p78L);
      const satCut = Math.min(72, Math.max(38, medBorderSat + 12));
      const mW2 = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        if (smL[i] >= brightCut && sat[i] <= satCut) mW2[i] = 1;
      }
      maskEntries.push({ name: "paper_white_crisp", mask: mW2, allowColorPrune: false, morph: true });
    }

    // Strategi C: Kontras Iluminasi Lokal Adaptif (Dokumen Berbayang Kuat) & Polaritas Gelap-di-Atas-Terang
    const stride = w + 1;
    const integ = new Float64Array(stride * (h + 1));
    for (let y = 1; y <= h; y++) {
      let rSum = 0;
      const sOff = (y - 1) * w;
      const cOff = y * stride;
      const pOff = (y - 1) * stride;
      for (let x = 1; x <= w; x++) {
        rSum += smL[sOff + x - 1];
        integ[cOff + x] = integ[pOff + x] + rSum;
      }
    }
    const locRad = Math.max(18, Math.round(Math.min(w, h) * 0.22));
    const localDiff = new Float32Array(total);
    let maxLoc = 0;
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - locRad);
      const y1 = Math.min(h, y + locRad + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - locRad);
        const x1 = Math.min(w, x + locRad + 1);
        const meanLoc =
          (integ[y1 * stride + x1] - integ[y0 * stride + x1] - integ[y1 * stride + x0] + integ[y0 * stride + x0]) /
          ((x1 - x0) * (y1 - y0));
        const d = smL[y * w + x] - meanLoc - 0.25 * Math.max(0, sat[y * w + x] - 45);
        localDiff[y * w + x] = d > 0 ? d : 0;
        if (d > maxLoc) maxLoc = d;
      }
    }
    if (maxLoc > 14) {
      const tLoc = Math.max(13, computeOtsu(localDiff, 0, maxLoc));
      const mLoc = new Uint8Array(total);
      for (let i = 0; i < total; i++) if (localDiff[i] >= tLoc) mLoc[i] = 1;
      maskEntries.push({ name: "local_illum", mask: mLoc, allowColorPrune: false, morph: true });
    }

    if (medBorderL > 145) {
      const darkScore = new Float32Array(total);
      let maxDark = 0;
      for (let i = 0; i < total; i++) {
        const ds = medBorderL - smL[i];
        darkScore[i] = ds > 0 ? ds : 0;
        if (ds > maxDark) maxDark = ds;
      }
      if (maxDark > 24) {
        const tDark = Math.max(22, computeOtsu(darkScore, 0, maxDark));
        const mDark = new Uint8Array(total);
        for (let i = 0; i < total; i++) if (darkScore[i] >= tDark) mDark[i] = 1;
        maskEntries.push({ name: "dark_on_bright", mask: mDark, allowColorPrune: true, morph: true });
      }
    }

    // Strategi D: Edge-Enclosed Region Mask (Kertas Putih di Atas Meja Putih Tulang / Abu Terang Kontras Rendah!)
    const buildEdgeEnclosedMask = (edgeThresh) => {
      const eBin = new Uint8Array(total);
      for (let i = 0; i < total; i++) if (mag[i] >= edgeThresh) eBin[i] = 1;

      // Jembatani celah kecil sepanjang tepi kertas (dilasi r=2 lalu erosi r=1 -> net dilasi 1px)
      const barrier = erodeBox(dilateBox(eBin, w, h, 2), w, h, 1);

      // Flood-fill bagian luar dimulai dari piksel tepi bingkai yang termasuk segmen latar belakang
      const ext = new Uint8Array(total);
      const q = new Int32Array(total);
      let head = 0;
      let tail = 0;

      const trySeedBorder = (x, y, segId) => {
        const idx = y * w + x;
        if (barrier[idx] || ext[idx]) return;
        if (bgSegFlags[segId] || bgDist[idx] <= Math.max(20, bgColorNoise * 1.8)) {
          ext[idx] = 1;
          q[tail++] = idx;
        }
      };

      for (let x = 0; x < w; x++) {
        trySeedBorder(x, 0, Math.min(3, Math.floor((x / w) * 4)));
        trySeedBorder(x, h - 1, 8 + Math.min(3, Math.floor((x / w) * 4)));
      }
      for (let y = 1; y < h - 1; y++) {
        trySeedBorder(0, y, 12 + Math.min(3, Math.floor((y / h) * 4)));
        trySeedBorder(w - 1, y, 4 + Math.min(3, Math.floor((y / h) * 4)));
      }

      while (head < tail) {
        const idx = q[head++];
        const x = idx % w;
        const y = (idx / w) | 0;
        if (x > 0 && !barrier[idx - 1] && !ext[idx - 1]) { ext[idx - 1] = 1; q[tail++] = idx - 1; }
        if (x < w - 1 && !barrier[idx + 1] && !ext[idx + 1]) { ext[idx + 1] = 1; q[tail++] = idx + 1; }
        if (y > 0 && !barrier[idx - w] && !ext[idx - w]) { ext[idx - w] = 1; q[tail++] = idx - w; }
        if (y < h - 1 && !barrier[idx + w] && !ext[idx + w]) { ext[idx + w] = 1; q[tail++] = idx + w; }
      }

      const enclosed = new Uint8Array(total);
      for (let i = 0; i < total; i++) enclosed[i] = ext[i] ? 0 : 1;
      // Kompensasi erosi r=1 agar batas poligon kembali tepat ke punggung gradien Sobel + buka r=1
      return morphOpen(erodeBox(enclosed, w, h, 1), w, h, 1);
    };

    const lowEdgeT = clampNum(Math.max(bgGradNoise * 2.05, 9.0), 9.0, 26.0);
    const highEdgeT = Math.max(lowEdgeT + 5, percentileFloat(mag, 0.86));
    maskEntries.push({
      name: "edge_enclosed_low",
      mask: buildEdgeEnclosedMask(lowEdgeT),
      allowColorPrune: false,
      morph: false,
    });
    maskEntries.push({
      name: "edge_enclosed_high",
      mask: buildEdgeEnclosedMask(highEdgeT),
      allowColorPrune: false,
      morph: false,
    });

    // 4. Ekstraksi Komponen, Pemangkasan Jempol/Tangan di Sudut Nota, Fitting Poligon & Skor Terpadu
    const ctxData = {
      w, h, smR, smG, smB, smL, gx, gy, mag,
      bgGradNoise, bgColorNoise,
    };
    const refineGradFloor = Math.max(8.0, bgGradNoise * 1.6);

    let bestQuadWork = null;
    let bestScore = -1;
    let bestStrategy = "fallback";

    const evaluateComponentQuads = (comp, strategyName) => {
      const fittedList = fitQuadToComponent(comp, w, h);
      for (let i = 0; i < fittedList.length; i++) {
        const rawQ = fittedList[i].quad;
        const refinedQ = refineQuadWithSobel(rawQ, gx, gy, mag, w, h, refineGradFloor);

        // Evaluasi baik poligon hasil Sobel-RANSAC maupun poligon hull murni, ambil bukti terkuat
        const sRef = scoreCandidateQuadUnified(refinedQ, ctxData);
        if (sRef > bestScore) {
          bestScore = sRef;
          bestQuadWork = refinedQ;
          bestStrategy = strategyName;
        }
        if (refinedQ !== rawQ) {
          const sRaw = scoreCandidateQuadUnified(rawQ, ctxData);
          if (sRaw > bestScore) {
            bestScore = sRaw;
            bestQuadWork = rawQ;
            bestStrategy = strategyName;
          }
        }
      }
    };

    for (let mIdx = 0; mIdx < maskEntries.length; mIdx++) {
      const entry = maskEntries[mIdx];
      let cleanMask = entry.mask;
      if (entry.morph) {
        cleanMask = morphClose(cleanMask, w, h, closeRad);
        cleanMask = fillInteriorHoles(cleanMask, w, h);
        cleanMask = morphOpen(cleanMask, w, h, openRad);
      }

      const comps = extractTopComponents(cleanMask, w, h);
      for (let cIdx = 0; cIdx < comps.length; cIdx++) {
        const comp = comps[cIdx];
        evaluateComponentQuads(comp, entry.name);

        // Pemangkasan Tonjolan Jempol / Jari Berbeda Warna pada Sudut Nota / Kertas:
        // Bila jari/jempol memegang sudut nota berwarna atau putih, warna kulit berbeda jauh dari warna dasar nota.
        if (entry.allowColorPrune && comp.area >= total * 0.035) {
          const step = Math.max(1, Math.floor(comp.pixels.length / 220));
          const rs = [], gs = [], bs = [];
          for (let k = 0; k < comp.pixels.length; k += step) {
            const p = comp.pixels[k];
            rs.push(smR[p]);
            gs.push(smG[p]);
            bs.push(smB[p]);
          }
          rs.sort((a, b) => a - b);
          gs.sort((a, b) => a - b);
          bs.sort((a, b) => a - b);
          const mid = rs.length >> 1;
          const medR = rs[mid], medG = gs[mid], medB = bs[mid];

          const dists = [];
          for (let k = 0; k < comp.pixels.length; k += step) {
            const p = comp.pixels[k];
            dists.push(Math.hypot(smR[p] - medR, smG[p] - medG, smB[p] - medB));
          }
          dists.sort((a, b) => a - b);
          const p65Color = dists[Math.floor(dists.length * 0.65)] || 12;
          const colorTol = Math.max(34, p65Color * 2.35);

          const pruned = new Uint8Array(total);
          let keptCount = 0;
          for (let k = 0; k < comp.pixels.length; k++) {
            const p = comp.pixels[k];
            if (Math.hypot(smR[p] - medR, smG[p] - medG, smB[p] - medB) <= colorTol) {
              pruned[p] = 1;
              keptCount++;
            }
          }

          const removedFrac = 1 - keptCount / comp.area;
          if (removedFrac >= 0.015 && removedFrac <= 0.45) {
            let pClean = morphClose(pruned, w, h, Math.max(2, closeRad));
            pClean = fillInteriorHoles(pClean, w, h); // isi kembali teks/tabel di dalam nota!
            pClean = morphOpen(pClean, w, h, 1);
            const pComps = extractTopComponents(pClean, w, h);
            if (pComps.length > 0) {
              evaluateComponentQuads(pComps[0], `${entry.name}_dehand`);
            }
          }
        }
      }
    }

    if (!bestQuadWork || bestScore < 0.24) {
      return {
        corners: defaultQuad,
        confidence: Math.max(0, bestScore),
        detected: false,
        strategy: "fallback",
      };
    }

    // 5. Petakan koordinat sub-piksel kerja (w x h) kembali ke kanvas sumber penuh (sw x sh) tanpa bias setengah piksel
    const scaleX = sw / w;
    const scaleY = sh / h;
    const snapBorderEps = 1.1;

    const finalCorners = bestQuadWork.map((pt) => {
      let sx = (pt.x + 0.5) * scaleX;
      let sy = (pt.y + 0.5) * scaleY;
      if (pt.x <= snapBorderEps) sx = 0;
      else if (pt.x >= w - 1 - snapBorderEps) sx = sw;
      if (pt.y <= snapBorderEps) sy = 0;
      else if (pt.y >= h - 1 - snapBorderEps) sy = sh;
      return {
        x: clampNum(sx, 0, sw),
        y: clampNum(sy, 0, sh),
      };
    });

    const confidence = clampNum(bestScore, 0, 1);
    return {
      corners: finalCorners,
      confidence,
      detected: confidence >= 0.27,
      strategy: bestStrategy,
    };
  };

  return {
    detectDocumentFromRgba,
    orderQuadClockwise,
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = PindaiKacaCV;
}

if (typeof document !== "undefined") {
document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const STORAGE_KEY = "hf-tampilan";
  const mediaDark = window.matchMedia("(prefers-color-scheme: dark)");
  const mediaReduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mediaFinePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  const yearEl = document.getElementById("yearNow");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // =========================================================================
  // 1. TOAST NOTIFIKASI KAPSUL
  // =========================================================================
  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  const showToast = (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  };

  // =========================================================================
  // 2. MESIN TAMPILAN LIQUID GLASS (SINKRON DENGAN PORTOFOLIO)
  // =========================================================================
  const dukungRefraksi = () => {
    if (typeof CSS === "undefined" || !CSS.supports?.("backdrop-filter", "url(#refraksi)")) {
      return false;
    }
    const ua = navigator.userAgent || "";
    if (/Firefox\/|FxiOS\//.test(ua)) return false;
    return Boolean(window.chrome) || /Chrome\/|Chromium\/|CriOS\/|Edg\//.test(ua);
  };

  const perangkatLemah = () => {
    const cores = navigator.hardwareConcurrency;
    const mem = navigator.deviceMemory;
    return (typeof cores === "number" && cores <= 4) || (typeof mem === "number" && mem <= 4);
  };

  const loadPrefs = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        tema: ["otomatis", "terang", "gelap"].includes(parsed.tema) ? parsed.tema : "otomatis",
        kaca: ["otomatis", "clear", "frosted", "blur"].includes(parsed.kaca) ? parsed.kaca : "otomatis",
        latar: ["lautan", "hutan", "senja", "malam"].includes(parsed.latar) ? parsed.latar : "lautan",
        gerak: parsed.gerak === "jeda" ? "jeda" : "aktif",
      };
    } catch {
      return { tema: "otomatis", kaca: "otomatis", latar: "lautan", gerak: "aktif" };
    }
  };

  let prefs = loadPrefs();

  const savePrefs = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Abaikan bila localStorage dibatasi
    }
  };

  const formatInfoKaca = (pilihan, aktif, refraksi, lemah) => {
    if (pilihan === "otomatis") {
      if (lemah) return "Mode hemat daya: memakai kaca Blur ringan.";
      return refraksi
        ? "Aktif: Clear bening dengan kilau tepi optik."
        : "Aktif: Blur lembut bernuansa hangat.";
    }
    if (aktif === "clear") return "Aktif: Clear bening berkarakter jernih.";
    if (aktif === "frosted") return "Aktif: Frosted buram pekat berbutir halus.";
    return "Aktif: Blur lembut bernuansa hangat.";
  };

  const syncStudioInputs = () => {
    document.querySelectorAll('input[name="hf-tema"]').forEach((el) => {
      el.checked = el.value === prefs.tema;
    });
    document.querySelectorAll('input[name="hf-kaca"]').forEach((el) => {
      el.checked = el.value === prefs.kaca;
    });
    document.querySelectorAll('input[name="hf-latar"]').forEach((el) => {
      el.checked = el.value === prefs.latar;
    });
    const motionBtn = document.getElementById("toggleMotionBtn");
    if (motionBtn) {
      motionBtn.textContent = prefs.gerak === "jeda" ? "Lanjutkan animasi latar" : "Jeda animasi latar";
    }
  };

  const applyAppearance = () => {
    const isManualTheme = prefs.tema === "terang" || prefs.tema === "gelap";
    const resolvedTema = isManualTheme ? prefs.tema : mediaDark.matches ? "gelap" : "terang";
    const lemah = perangkatLemah();
    const refraksi = dukungRefraksi();

    root.dataset.tema = resolvedTema;
    root.dataset.latar = prefs.latar;

    if (lemah) root.dataset.ringan = "ya";
    else delete root.dataset.ringan;

    const kacaAktif =
      prefs.kaca === "otomatis"
        ? lemah
          ? "blur"
          : refraksi
            ? "clear"
            : "blur"
        : prefs.kaca;

    root.dataset.kaca = kacaAktif;
    root.dataset.refraksi = refraksi && !(lemah && prefs.kaca === "otomatis") ? "ya" : "tidak";

    if (prefs.gerak === "jeda") root.dataset.gerak = "jeda";
    else delete root.dataset.gerak;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const bgVal = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (bgVal) metaTheme.content = bgVal;
    }

    const infoEl = document.getElementById("info-kaca");
    if (infoEl) infoEl.textContent = formatInfoKaca(prefs.kaca, kacaAktif, refraksi, lemah);

    syncStudioInputs();
  };

  mediaDark.addEventListener?.("change", () => {
    if (prefs.tema === "otomatis") applyAppearance();
  });

  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      prefs = loadPrefs();
      applyAppearance();
    }
  });

  const themeQuickBtn = document.getElementById("themeQuickBtn");
  themeQuickBtn?.addEventListener("click", () => {
    const currentResolved = root.dataset.tema === "gelap" ? "gelap" : "terang";
    prefs.tema = currentResolved === "gelap" ? "terang" : "gelap";
    savePrefs();
    applyAppearance();
    showToast(`Mode ${prefs.tema === "gelap" ? "Gelap" : "Terang"} diaktifkan`);
  });

  const studioToggleBtn = document.getElementById("studioToggleBtn");
  const studioPopover = document.getElementById("studioPopover");
  const studioCloseBtn = document.getElementById("studioCloseBtn");

  const setStudioOpen = (open) => {
    if (!studioPopover || !studioToggleBtn) return;
    studioPopover.hidden = !open;
    studioToggleBtn.setAttribute("aria-expanded", String(open));
  };

  studioToggleBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setStudioOpen(studioPopover.hidden);
  });

  studioCloseBtn?.addEventListener("click", () => setStudioOpen(false));

  document.addEventListener("click", (e) => {
    if (!studioPopover || studioPopover.hidden) return;
    if (!studioPopover.contains(e.target) && !studioToggleBtn?.contains(e.target)) {
      setStudioOpen(false);
    }
  });

  document.querySelectorAll('input[name="hf-tema"]').forEach((input) => {
    input.addEventListener("change", () => {
      prefs.tema = input.value;
      savePrefs();
      applyAppearance();
    });
  });

  document.querySelectorAll('input[name="hf-kaca"]').forEach((input) => {
    input.addEventListener("change", () => {
      prefs.kaca = input.value;
      savePrefs();
      applyAppearance();
    });
  });

  document.querySelectorAll('input[name="hf-latar"]').forEach((input) => {
    input.addEventListener("change", () => {
      prefs.latar = input.value;
      savePrefs();
      applyAppearance();
    });
  });

  const toggleMotionBtn = document.getElementById("toggleMotionBtn");
  toggleMotionBtn?.addEventListener("click", () => {
    prefs.gerak = prefs.gerak === "jeda" ? "aktif" : "jeda";
    savePrefs();
    applyAppearance();
    showToast(prefs.gerak === "jeda" ? "Animasi latar dijeda" : "Animasi latar dilanjutkan");
  });

  // Sorotan spekular pointer pada panel .glass
  if (mediaFinePointer.matches) {
    let activeGlass = null;
    let rafPointer = 0;
    let px = 0;
    let py = 0;

    document.addEventListener(
      "pointermove",
      (e) => {
        const panel = e.target.closest?.(".glass");
        if (!panel) return;
        activeGlass = panel;
        px = e.clientX;
        py = e.clientY;
        if (rafPointer) return;
        rafPointer = requestAnimationFrame(() => {
          rafPointer = 0;
          if (!activeGlass) return;
          const r = activeGlass.getBoundingClientRect();
          activeGlass.style.setProperty("--mx", `${(px - r.left).toFixed(1)}px`);
          activeGlass.style.setProperty("--my", `${(py - r.top).toFixed(1)}px`);
        });
      },
      { passive: true }
    );
  }

  // Parallax latar halus saat scroll
  const parallaxLayers = document.querySelectorAll(".parallax-layer");
  window.addEventListener(
    "scroll",
    () => {
      if (mediaReduceMotion.matches || prefs.gerak === "jeda") return;
      const sy = window.scrollY;
      parallaxLayers.forEach((layer) => {
        const d = parseFloat(layer.dataset.depth || "0");
        layer.style.transform = `translate3d(0, ${(sy * d).toFixed(1)}px, 0)`;
      });
    },
    { passive: true }
  );

  applyAppearance();

  // =========================================================================
  // 3. STATE APLIKASI PEMINDAI & ELEMEN DOM
  // =========================================================================
  const PAPER_SPECS = {
    auto: { label: "Otomatis", ptW: 595.28, ptH: 841.89, autoRatio: true },
    a4: { label: "A4 (210×297 mm)", ptW: 595.28, ptH: 841.89, autoRatio: false },
    f4: { label: "F4 / Folio (215×330 mm)", ptW: 609.45, ptH: 935.43, autoRatio: false },
    letter: { label: "US Letter", ptW: 612, ptH: 792, autoRatio: false },
    idcard: { label: "Kartu / KTP (85.6×54 mm)", ptW: 420, ptH: 265, autoRatio: false },
    receipt: { label: "Struk Panjang", ptW: 320, ptH: 840, autoRatio: true },
  };

  const QUALITY_CAP = {
    compact: { maxSide: 1300, jpegQ: 0.78 },
    standard: { maxSide: 1900, jpegQ: 0.89 },
    max: { maxSide: 2500, jpegQ: 0.95 },
  };

  /**
   * Struktur tiap halaman:
   * {
   *   id: string,
   *   name: string,
   *   srcCanvas: HTMLCanvasElement, // foto sumber (sudah ikut rotasi)
   *   corners: [{x,y}, {x,y}, {x,y}, {x,y}], // koordinat piksel pada srcCanvas (TL, TR, BR, BL)
   *   warpedCanvas: HTMLCanvasElement, // hasil pelurusan perspektif mentah
   *   finalCanvas: HTMLCanvasElement, // hasil setelah filter optik
   *   thumbUrl: string,
   *   filter: 'magic' | 'bw' | 'gray' | 'original',
   *   contrast: number, // 0..100
   *   brightness: number, // -40..40
   *   sharpen: number, // 0..100
   *   signature: null | { dataUrl, img, xPct, yPct, wPct }
   * }
   */
  const state = {
    pages: [],
    activeIndex: -1,
    stageMode: "crop", // 'crop' | 'scan'
    paperSize: "auto",
    marginMm: 12,
    quality: "standard",
    sigInkColor: "#0b1f3a",
  };

  // Referensi DOM
  const fileUploadInput = document.getElementById("fileUploadInput");
  const uploadFilesBtn = document.getElementById("uploadFilesBtn");
  const openCameraBtn = document.getElementById("openCameraBtn");
  const loadSampleBtn = document.getElementById("loadSampleBtn");
  const addMorePageBtn = document.getElementById("addMorePageBtn");
  const clearAllPagesBtn = document.getElementById("clearAllPagesBtn");

  const stageModeSeg = document.getElementById("stageModeSeg");
  const tabStageCrop = document.getElementById("tabStageCrop");
  const tabStageScan = document.getElementById("tabStageScan");

  const autoEdgeBtn = document.getElementById("autoEdgeBtn");
  const fullCornerBtn = document.getElementById("fullCornerBtn");
  const rotateCcwBtn = document.getElementById("rotateCcwBtn");
  const rotateCwBtn = document.getElementById("rotateCwBtn");

  const viewportBox = document.getElementById("viewportBox");
  const emptyDropzone = document.getElementById("emptyDropzone");
  const cropArena = document.getElementById("cropArena");
  const cropCanvasWrap = document.getElementById("cropCanvasWrap");
  const sourceCanvas = document.getElementById("sourceCanvas");
  const cropQuadSvg = document.getElementById("cropQuadSvg");
  const quadPolygon = document.getElementById("quadPolygon");
  const quadMaskHole = document.getElementById("quadMaskHole");
  const quadGridH1 = document.getElementById("quadGridH1");
  const quadGridH2 = document.getElementById("quadGridH2");
  const quadGridV1 = document.getElementById("quadGridV1");
  const quadGridV2 = document.getElementById("quadGridV2");
  const cornerHandles = [...document.querySelectorAll(".corner-handle")];
  const cornerLoupe = document.getElementById("cornerLoupe");
  const loupeCanvas = document.getElementById("loupeCanvas");

  const scanArena = document.getElementById("scanArena");
  const scanPaperFrame = document.getElementById("scanPaperFrame");
  const scannedCanvas = document.getElementById("scannedCanvas");
  const scanLaserBeam = document.getElementById("scanLaserBeam");

  const sigFloating = document.getElementById("sigFloating");
  const sigFloatingImg = document.getElementById("sigFloatingImg");
  const sigRemoveOverlayBtn = document.getElementById("sigRemoveOverlayBtn");
  const sigResizeHandle = document.getElementById("sigResizeHandle");

  const processingPill = document.getElementById("processingPill");
  const processingText = document.getElementById("processingText");

  const stageCtaBar = document.getElementById("stageCtaBar");
  const stageHintText = document.getElementById("stageHintText");
  const applyWarpBtn = document.getElementById("applyWarpBtn");
  const applyWarpLabel = document.getElementById("applyWarpLabel");

  const pagesCountLabel = document.getElementById("pagesCountLabel");
  const pagesStrip = document.getElementById("pagesStrip");
  const pagesEmptyNote = document.getElementById("pagesEmptyNote");

  // Inspektor
  const inspectorTabs = document.getElementById("inspectorTabs");
  const inspectorTabBtns = [...document.querySelectorAll("#inspectorTabs .seg-btn")];
  const paneFilter = document.getElementById("paneFilter");
  const paneKertas = document.getElementById("paneKertas");
  const paneEkspor = document.getElementById("paneEkspor");

  const modeCards = [...document.querySelectorAll("#scanModeGrid .mode-card")];
  const contrastRange = document.getElementById("contrastRange");
  const contrastVal = document.getElementById("contrastVal");
  const brightRange = document.getElementById("brightRange");
  const brightVal = document.getElementById("brightVal");
  const sharpenRange = document.getElementById("sharpenRange");
  const sharpenVal = document.getElementById("sharpenVal");
  const applyFilterAllBtn = document.getElementById("applyFilterAllBtn");
  const resetFilterBtn = document.getElementById("resetFilterBtn");

  const paperChips = [...document.querySelectorAll("#paperSizeChips .chip-btn")];
  const marginRange = document.getElementById("marginRange");
  const marginVal = document.getElementById("marginVal");

  const sigPadCanvas = document.getElementById("sigPadCanvas");
  const sigPadPlaceholder = document.getElementById("sigPadPlaceholder");
  const clearSigPadBtn = document.getElementById("clearSigPadBtn");
  const placeSigBtn = document.getElementById("placeSigBtn");
  const sigInkDots = [...document.querySelectorAll("#sigInkPicker .ink-dot")];

  const docNameInput = document.getElementById("docNameInput");
  const qualitySeg = document.getElementById("qualitySeg");
  const qualityBtns = [...document.querySelectorAll("#qualitySeg .seg-btn")];
  const sumPageCount = document.getElementById("sumPageCount");
  const sumPaperSize = document.getElementById("sumPaperSize");

  const downloadPdfBtn = document.getElementById("downloadPdfBtn");
  const downloadPdfLabel = document.getElementById("downloadPdfLabel");
  const downloadPngBtn = document.getElementById("downloadPngBtn");
  const downloadJpgBtn = document.getElementById("downloadJpgBtn");
  const printDocBtn = document.getElementById("printDocBtn");

  const getActivePage = () => state.pages[state.activeIndex] || null;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  // =========================================================================
  // 4. ALGORITMA DETEKSI TEPI DOKUMEN, NOTA, STRUK & KARTU MULTI-STRATEGI
  // =========================================================================
  let reusableDetectCanvas = null;

  /**
   * Mendeteksi 4 titik sudut dokumen (kertas A4, struk/nota sempit, nota warna,
   * KTP, hingga kertas putih di atas meja terang) menggunakan mesin CV multi-strategi.
   */
  const detectDocumentCorners = (canvas, opts = {}) => {
    const sw = canvas.width;
    const sh = canvas.height;
    const maxSample = opts.maxSample || 380;
    const scale = Math.min(1, maxSample / Math.max(1, Math.max(sw, sh)));
    const w = Math.max(40, Math.round(sw * scale));
    const h = Math.max(40, Math.round(sh * scale));

    if (!reusableDetectCanvas) {
      reusableDetectCanvas = document.createElement("canvas");
    }
    reusableDetectCanvas.width = w;
    reusableDetectCanvas.height = h;
    const ctx = reusableDetectCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;

    const result = PindaiKacaCV.detectDocumentFromRgba(rgba, w, h, sw, sh);
    if (opts.withMeta) return result;

    const corners = result.corners;
    corners.confidence = result.confidence;
    corners.detected = result.detected;
    corners.strategy = result.strategy;
    return corners;
  };

  // =========================================================================
  // 5. TRANSFORMASI PERSPEKTIF HOMOGRAFI 4-TITIK & INTERPOLASI BILINEAR
  // =========================================================================
  /**
   * Menyelesaikan sistem persamaan linear 8x8 menggunakan eliminasi Gauss
   * dengan partial pivoting untuk memetakan persegi panjang tujuan (0..dstW, 0..dstH)
   * kembali ke poligon 4 titik sumber (TL, TR, BR, BL) secara akurat.
   */
  const solveLinearSystem8 = (A, b) => {
    const n = 8;
    for (let col = 0; col < n; col++) {
      let maxRow = col;
      let maxVal = Math.abs(A[col][col]);
      for (let row = col + 1; row < n; row++) {
        const val = Math.abs(A[row][col]);
        if (val > maxVal) {
          maxVal = val;
          maxRow = row;
        }
      }

      if (maxVal < 1e-11) return null;

      if (maxRow !== col) {
        const tmpRow = A[col];
        A[col] = A[maxRow];
        A[maxRow] = tmpRow;
        const tmpB = b[col];
        b[col] = b[maxRow];
        b[maxRow] = tmpB;
      }

      const pivot = A[col][col];
      for (let row = col + 1; row < n; row++) {
        const factor = A[row][col] / pivot;
        b[row] -= factor * b[col];
        for (let j = col; j < n; j++) {
          A[row][j] -= factor * A[col][j];
        }
      }
    }

    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = b[i];
      for (let j = i + 1; j < n; j++) {
        sum -= A[i][j] * x[j];
      }
      x[i] = sum / A[i][i];
    }
    return x;
  };

  const computeHomographyDstToSrc = (dstW, dstH, corners) => {
    const dstPts = [
      { u: 0, v: 0 },
      { u: dstW - 1, v: 0 },
      { u: dstW - 1, v: dstH - 1 },
      { u: 0, v: dstH - 1 },
    ];

    const A = [];
    const b = [];

    for (let i = 0; i < 4; i++) {
      const { u, v } = dstPts[i];
      const { x, y } = corners[i];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
      b.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
      b.push(y);
    }

    return solveLinearSystem8(A, b);
  };

  const warpPerspectiveDocument = (srcCanvas, corners, maxSideLimit = 1900) => {
    const [tl, tr, br, bl] = corners;
    const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
    const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

    let outW = Math.max(120, Math.round(Math.max(topW, botW)));
    let outH = Math.max(120, Math.round(Math.max(leftH, rightH)));

    const scaleCap = Math.min(1, maxSideLimit / Math.max(outW, outH));
    outW = Math.max(120, Math.round(outW * scaleCap));
    outH = Math.max(120, Math.round(outH * scaleCap));

    const H = computeHomographyDstToSrc(outW, outH, corners);
    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext("2d", { willReadFrequently: true });

    if (!H) {
      outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
      return outCanvas;
    }

    const srcW = srcCanvas.width;
    const srcH = srcCanvas.height;
    const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
    const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
    const dstImg = outCtx.createImageData(outW, outH);
    const dstData = dstImg.data;

    const h0 = H[0], h1 = H[1], h2 = H[2];
    const h3 = H[3], h4 = H[4], h5 = H[5];
    const h6 = H[6], h7 = H[7];
    const maxSX = srcW - 1.001;
    const maxSY = srcH - 1.001;

    let dstOffset = 0;
    for (let v = 0; v < outH; v++) {
      const rowX = h1 * v + h2;
      const rowY = h4 * v + h5;
      const rowW = h7 * v + 1;

      for (let u = 0; u < outW; u++) {
        const wDen = h6 * u + rowW;
        let sx = (h0 * u + rowX) / wDen;
        let sy = (h3 * u + rowY) / wDen;

        if (sx < 0) sx = 0;
        else if (sx > maxSX) sx = maxSX;
        if (sy < 0) sy = 0;
        else if (sy > maxSY) sy = maxSY;

        const x0 = sx | 0;
        const y0 = sy | 0;
        const fx = sx - x0;
        const fy = sy - y0;
        const ifx = 1 - fx;
        const ify = 1 - fy;

        const w00 = ifx * ify;
        const w10 = fx * ify;
        const w01 = ifx * fy;
        const w11 = fx * fy;

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + srcW * 4;
        const i11 = i01 + 4;

        dstData[dstOffset]     = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
        dstData[dstOffset + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
        dstData[dstOffset + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
        dstData[dstOffset + 3] = 255;
        dstOffset += 4;
      }
    }

    outCtx.putImageData(dstImg, 0, 0);
    return outCanvas;
  };

  // =========================================================================
  // 6. MESIN PEMBERSIH BAYANGAN KERTAS & FILTER PEMINDAI (INTEGRAL IMAGE)
  // =========================================================================
  /**
   * Menghilangkan bayangan lampu/tangan pada kertas menggunakan Integral Image
   * (Summed-Area Table) untuk estimasi iluminasi latar lokal secara O(1) per piksel,
   * dipadukan dengan Unsharp Masking agar huruf terlihat tajam seperti scanner asli.
   */
  const applyDocumentEnhancement = (warpedCanvas, opts) => {
    const { filter = "magic", contrast = 55, brightness = 0, sharpen = 45 } = opts;
    const w = warpedCanvas.width;
    const h = warpedCanvas.height;

    const outCanvas = document.createElement("canvas");
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext("2d", { willReadFrequently: true });

    const srcCtx = warpedCanvas.getContext("2d", { willReadFrequently: true });
    const srcImg = srcCtx.getImageData(0, 0, w, h);
    const src = srcImg.data;
    const total = w * h;

    const outImg = outCtx.createImageData(w, h);
    const dst = outImg.data;

    // Luminansi piksel
    const lum = new Float32Array(total);
    for (let i = 0, p = 0; i < total; i++, p += 4) {
      lum[i] = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
    }

    // Integral Image (lebar w+1, tinggi h+1) untuk rata-rata blok lokal cepat
    const stride = w + 1;
    const integral = new Float64Array(stride * (h + 1));

    for (let y = 1; y <= h; y++) {
      let rowSum = 0;
      const srcRow = (y - 1) * w;
      const curRow = y * stride;
      const prevRow = (y - 1) * stride;
      for (let x = 1; x <= w; x++) {
        rowSum += lum[srcRow + (x - 1)];
        integral[curRow + x] = integral[prevRow + x] + rowSum;
      }
    }

    const boxMean = (cx, cy, rad) => {
      const x0 = Math.max(0, cx - rad);
      const y0 = Math.max(0, cy - rad);
      const x1 = Math.min(w, cx + rad + 1);
      const y1 = Math.min(h, cy + rad + 1);
      const area = (x1 - x0) * (y1 - y0);
      const sum =
        integral[y1 * stride + x1] -
        integral[y0 * stride + x1] -
        integral[y1 * stride + x0] +
        integral[y0 * stride + x0];
      return sum / area;
    };

    // Radius jendela iluminasi latar adaptif (~3.5% dimensi dokumen)
    const bgRadius = Math.max(14, Math.round(Math.min(w, h) * 0.036));
    const strength = contrast / 100; // 0..1
    const brightShift = brightness * 1.8;
    const sharpAmt = (sharpen / 100) * 1.15;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const p = idx * 4;
        let r = src[p];
        let g = src[p + 1];
        let b = src[p + 2];
        const l = lum[idx];

        // Unsharp mask cepat menggunakan radius kecil 2px dari integral image
        let sharpDelta = 0;
        if (sharpAmt > 0.01) {
          const localBlur = boxMean(x, y, 2);
          sharpDelta = (l - localBlur) * sharpAmt;
        }

        if (filter === "original") {
          const cFactor = 1 + (strength - 0.35) * 0.65;
          r = (r - 128) * cFactor + 128 + brightShift + sharpDelta;
          g = (g - 128) * cFactor + 128 + brightShift + sharpDelta;
          b = (b - 128) * cFactor + 128 + brightShift + sharpDelta;
        } else if (filter === "gray") {
          const localBg = Math.max(55, boxMean(x, y, bgRadius));
          const norm = clamp((l / localBg) * 246 + brightShift + sharpDelta, 0, 255);
          const cFactor = 1 + strength * 0.55;
          let v = (norm - 165) * cFactor + 178;
          if (v > 244) v = 244 + (v - 244) * 0.35;
          v = clamp(v, 0, 255);
          r = g = b = v;
        } else if (filter === "bw") {
          // Adaptive Sauvola/Bradley hybrid dengan transisi anti-aliasing lembut agar teks super tajam tanpa bergerigi
          const localBg = Math.max(45, boxMean(x, y, bgRadius));
          const ratio = (l + sharpDelta * 0.8 + brightShift * 0.45) / localBg;
          const thresh = 0.86 - (0.5 - strength) * 0.16;
          const softness = 0.085;
          let v;
          if (ratio >= thresh + softness) {
            v = 255;
          } else if (ratio <= thresh - softness) {
            v = Math.max(8, (ratio / Math.max(0.1, thresh - softness)) * 32);
          } else {
            const t = (ratio - (thresh - softness)) / (2 * softness);
            v = 24 + t * t * (3 - 2 * t) * 231;
          }
          r = g = b = clamp(v, 0, 255);
        } else {
          // MAGIC COLOR: Normalisasi latar kertas menjadi putih bersih sambil menjaga saturasi tinta/stempel/logo berwarna
          const localBg = Math.max(52, boxMean(x, y, bgRadius));
          const gain = 252 / localBg;
          const nr = r * gain;
          const ng = g * gain;
          const nb = b * gain;
          const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;

          // Kurva S pemutih kertas & penguat tinta
          const whiteCut = 236 - strength * 24;
          const inkDarken = 0.28 + strength * 0.52;

          let targetL;
          if (nl >= whiteCut) {
            targetL = 255;
          } else {
            const t = nl / whiteCut;
            targetL = Math.pow(t, 1 + inkDarken) * 252;
          }
          targetL = clamp(targetL + brightShift + sharpDelta, 0, 255);

          if (nl > 1) {
            const scaleC = targetL / nl;
            const satBoost = 1.18 + strength * 0.22;
            r = targetL + (nr - nl) * scaleC * satBoost;
            g = targetL + (ng - nl) * scaleC * satBoost;
            b = targetL + (nb - nl) * scaleC * satBoost;
          } else {
            r = g = b = targetL;
          }
        }

        dst[p]     = r < 0 ? 0 : r > 255 ? 255 : r;
        dst[p + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        dst[p + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        dst[p + 3] = 255;
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    return outCanvas;
  };

  // =========================================================================
  // 7. MERENDER HALAMAN LENGKAP (DENGAN OVERLAY TANDA TANGAN BILA ADA)
  // =========================================================================
  const composePageWithOverlays = (page) => {
    const base = page.finalCanvas || page.warpedCanvas || page.srcCanvas;
    if (!page.signature || !page.signature.img) return base;

    const out = document.createElement("canvas");
    out.width = base.width;
    out.height = base.height;
    const ctx = out.getContext("2d");
    ctx.drawImage(base, 0, 0);

    const sig = page.signature;
    const drawW = (sig.wPct / 100) * out.width;
    const aspect = sig.img.naturalHeight / Math.max(1, sig.img.naturalWidth);
    const drawH = drawW * aspect;
    const drawX = (sig.xPct / 100) * out.width;
    const drawY = (sig.yPct / 100) * out.height;

    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(sig.img, drawX, drawY, drawW, drawH);
    ctx.restore();
    return out;
  };

  const refreshPageThumbnail = (page) => {
    const composed = composePageWithOverlays(page);
    const maxThumb = 240;
    const scale = Math.min(1, maxThumb / Math.max(composed.width, composed.height));
    const tw = Math.max(32, Math.round(composed.width * scale));
    const th = Math.max(32, Math.round(composed.height * scale));
    const tc = document.createElement("canvas");
    tc.width = tw;
    tc.height = th;
    tc.getContext("2d").drawImage(composed, 0, 0, tw, th);
    page.thumbUrl = tc.toDataURL("image/jpeg", 0.82);
  };

  // =========================================================================
  // 8. GENERATOR PDF MULTI-HALAMAN MURNI (ZERO DEPENDENCY, BINARY PDF 1.4)
  // =========================================================================
  const dataUrlToUint8Array = (dataUrl) => {
    const base64 = dataUrl.split(",")[1] || "";
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  };

  const buildMultiPagePdfBlob = (pages, paperKey, marginMm, qualityKey) => {
    const spec = PAPER_SPECS[paperKey] || PAPER_SPECS.auto;
    const qCfg = QUALITY_CAP[qualityKey] || QUALITY_CAP.standard;
    const marginPt = (marginMm / 25.4) * 72;

    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0]; // objek 0
    let byteLength = 0;

    const pushStr = (str) => {
      const arr = encoder.encode(str);
      chunks.push(arr);
      byteLength += arr.byteLength;
    };

    const pushBytes = (arr) => {
      chunks.push(arr);
      byteLength += arr.byteLength;
    };

    pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    // Objek 1: Catalog, Objek 2: Pages
    const totalPages = pages.length;
    const pageObjIds = [];
    let nextObjId = 3;

    const preparedPages = pages.map((page) => {
      const composed = composePageWithOverlays(page);
      let expCanvas = composed;
      if (Math.max(composed.width, composed.height) > qCfg.maxSide) {
        const sc = qCfg.maxSide / Math.max(composed.width, composed.height);
        expCanvas = document.createElement("canvas");
        expCanvas.width = Math.round(composed.width * sc);
        expCanvas.height = Math.round(composed.height * sc);
        expCanvas.getContext("2d").drawImage(composed, 0, 0, expCanvas.width, expCanvas.height);
      }

      const jpgUrl = expCanvas.toDataURL("image/jpeg", qCfg.jpegQ);
      const jpgBytes = dataUrlToUint8Array(jpgUrl);
      const imgW = expCanvas.width;
      const imgH = expCanvas.height;

      let pagePtW;
      let pagePtH;
      if (spec.autoRatio) {
        if (imgW >= imgH) {
          pagePtW = 841.89;
          pagePtH = Math.max(200, (imgH / imgW) * 841.89);
        } else {
          pagePtW = 595.28;
          pagePtH = Math.max(200, (imgH / imgW) * 595.28);
        }
      } else {
        const isLandscapeImg = imgW > imgH * 1.08;
        const baseW = spec.ptW;
        const baseH = spec.ptH;
        if (isLandscapeImg && baseH > baseW) {
          pagePtW = baseH;
          pagePtH = baseW;
        } else {
          pagePtW = baseW;
          pagePtH = baseH;
        }
      }

      const safeMargin = Math.min(marginPt, Math.min(pagePtW, pagePtH) * 0.18);
      const availW = pagePtW - safeMargin * 2;
      const availH = pagePtH - safeMargin * 2;
      const fitScale = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * fitScale;
      const drawH = imgH * fitScale;
      const drawX = (pagePtW - drawW) / 2;
      const drawY = (pagePtH - drawH) / 2;

      const imgObjId = nextObjId++;
      const contentObjId = nextObjId++;
      const pageObjId = nextObjId++;
      pageObjIds.push(pageObjId);

      return {
        jpgBytes,
        imgW,
        imgH,
        pagePtW,
        pagePtH,
        drawW,
        drawH,
        drawX,
        drawY,
        imgObjId,
        contentObjId,
        pageObjId,
      };
    });

    // Tulis Objek 1: Catalog
    offsets[1] = byteLength;
    pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // Tulis Objek 2: Pages
    offsets[2] = byteLength;
    const kidsRef = pageObjIds.map((id) => `${id} 0 R`).join(" ");
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRef} ] /Count ${totalPages} >>\nendobj\n`);

    // Tulis tiap halaman (Image XObject, Content Stream, Page Object)
    preparedPages.forEach((p, idx) => {
      const imName = `/Im${idx + 1}`;

      offsets[p.imgObjId] = byteLength;
      pushStr(
        `${p.imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.imgW} /Height ${p.imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpgBytes.byteLength} >>\nstream\n`
      );
      pushBytes(p.jpgBytes);
      pushStr("\nendstream\nendobj\n");

      const streamCmd = `q\n1 1 1 rg\n0 0 ${p.pagePtW.toFixed(2)} ${p.pagePtH.toFixed(2)} re f\n${p.drawW.toFixed(2)} 0 0 ${p.drawH.toFixed(2)} ${p.drawX.toFixed(2)} ${p.drawY.toFixed(2)} cm\n${imName} Do\nQ\n`;
      const streamBytes = encoder.encode(streamCmd);

      offsets[p.contentObjId] = byteLength;
      pushStr(`${p.contentObjId} 0 obj\n<< /Length ${streamBytes.byteLength} >>\nstream\n`);
      pushBytes(streamBytes);
      pushStr("endstream\nendobj\n");

      offsets[p.pageObjId] = byteLength;
      pushStr(
        `${p.pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${p.pagePtW.toFixed(2)} ${p.pagePtH.toFixed(2)} ] /Resources << /XObject << ${imName} ${p.imgObjId} 0 R >> >> /Contents ${p.contentObjId} 0 R >>\nendobj\n`
      );
    });

    // Tabel Xref
    const totalObjects = nextObjId;
    const xrefStart = byteLength;
    pushStr(`xref\n0 ${totalObjects}\n`);
    pushStr("0000000000 65535 f \n");
    for (let i = 1; i < totalObjects; i++) {
      const offStr = String(offsets[i] || 0).padStart(10, "0");
      pushStr(`${offStr} 00000 n \n`);
    }

    pushStr(
      `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
    );

    return new Blob(chunks, { type: "application/pdf" });
  };

  // =========================================================================
  // 9. INTERAKSI PANGGUNG 4-TITIK SUDUT & KACA PEMBESAR (LOUPE)
  // =========================================================================
  let draggingCornerIdx = -1;

  const renderCropStage = () => {
    const page = getActivePage();
    if (!page || !sourceCanvas) return;

    const src = page.srcCanvas;
    sourceCanvas.width = src.width;
    sourceCanvas.height = src.height;
    sourceCanvas.getContext("2d").drawImage(src, 0, 0);

    updateQuadOverlay();
  };

  const updateQuadOverlay = () => {
    const page = getActivePage();
    if (!page || state.stageMode !== "crop") return;

    const sw = page.srcCanvas.width;
    const sh = page.srcCanvas.height;
    cropQuadSvg.setAttribute("viewBox", `0 0 ${sw} ${sh}`);

    const pts = page.corners;
    const polyStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    quadPolygon.setAttribute("points", polyStr);
    quadMaskHole.setAttribute("points", polyStr);

    // Garis bantu 3x3 mengikuti interpolasi perspektif sisi dokumen
    const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const setLine = (el, p1, p2) => {
      el.setAttribute("x1", p1.x.toFixed(1));
      el.setAttribute("y1", p1.y.toFixed(1));
      el.setAttribute("x2", p2.x.toFixed(1));
      el.setAttribute("y2", p2.y.toFixed(1));
    };

    setLine(quadGridH1, lerpPt(pts[0], pts[3], 1 / 3), lerpPt(pts[1], pts[2], 1 / 3));
    setLine(quadGridH2, lerpPt(pts[0], pts[3], 2 / 3), lerpPt(pts[1], pts[2], 2 / 3));
    setLine(quadGridV1, lerpPt(pts[0], pts[1], 1 / 3), lerpPt(pts[3], pts[2], 1 / 3));
    setLine(quadGridV2, lerpPt(pts[0], pts[1], 2 / 3), lerpPt(pts[3], pts[2], 2 / 3));

    cornerHandles.forEach((handle, i) => {
      const pctX = (pts[i].x / sw) * 100;
      const pctY = (pts[i].y / sh) * 100;
      handle.style.left = `${pctX}%`;
      handle.style.top = `${pctY}%`;
    });
  };

  const updateCornerLoupe = (cornerIdx) => {
    const page = getActivePage();
    if (!page || !cornerLoupe || !loupeCanvas || cornerIdx < 0) return;

    const pt = page.corners[cornerIdx];
    const sw = page.srcCanvas.width;
    const sh = page.srcCanvas.height;
    const rect = sourceCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    cornerLoupe.hidden = false;
    const dispX = (pt.x / sw) * rect.width;
    const dispY = (pt.y / sh) * rect.height;

    const loupeSize = 124;
    let left = dispX - loupeSize / 2;
    let top = dispY - loupeSize - 24;
    if (top < -12) top = dispY + 24;
    left = clamp(left, -10, rect.width - loupeSize + 10);

    cornerLoupe.style.left = `${left}px`;
    cornerLoupe.style.top = `${top}px`;

    const lCtx = loupeCanvas.getContext("2d");
    const lw = loupeCanvas.width;
    const lh = loupeCanvas.height;
    lCtx.fillStyle = "#0b1820";
    lCtx.fillRect(0, 0, lw, lh);

    const zoomRadius = Math.max(24, Math.min(sw, sh) * 0.045);
    lCtx.drawImage(
      page.srcCanvas,
      pt.x - zoomRadius,
      pt.y - zoomRadius,
      zoomRadius * 2,
      zoomRadius * 2,
      0,
      0,
      lw,
      lh
    );
  };

  cornerHandles.forEach((handle, idx) => {
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!getActivePage()) return;
      draggingCornerIdx = idx;
      handle.classList.add("dragging");
      handle.setPointerCapture?.(e.pointerId);
      updateCornerLoupe(idx);
    });
  });

  window.addEventListener("pointermove", (e) => {
    if (draggingCornerIdx < 0) return;
    const page = getActivePage();
    if (!page) return;

    const rect = sourceCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const relX = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const relY = clamp((e.clientY - rect.top) / rect.height, 0, 1);

    page.corners[draggingCornerIdx] = {
      x: relX * page.srcCanvas.width,
      y: relY * page.srcCanvas.height,
    };

    updateQuadOverlay();
    updateCornerLoupe(draggingCornerIdx);
  });

  const endCornerDrag = () => {
    if (draggingCornerIdx < 0) return;
    cornerHandles[draggingCornerIdx]?.classList.remove("dragging");
    draggingCornerIdx = -1;
    if (cornerLoupe) cornerLoupe.hidden = true;
  };

  window.addEventListener("pointerup", endCornerDrag);
  window.addEventListener("pointercancel", endCornerDrag);

  window.addEventListener("resize", () => {
    if (state.stageMode === "crop") updateQuadOverlay();
  });

  // =========================================================================
  // 10. PROSES PELURUSAN & PEMINDAIAN HALAMAN AKTIF
  // =========================================================================
  const setProcessing = (busy, label = "Memproses dokumen...") => {
    if (!processingPill) return;
    if (processingText) processingText.textContent = label;
    processingPill.hidden = !busy;
  };

  const triggerLaserAnimation = () => {
    if (!scanLaserBeam || mediaReduceMotion.matches) return;
    scanLaserBeam.classList.remove("is-scanning");
    void scanLaserBeam.offsetWidth;
    scanLaserBeam.classList.add("is-scanning");
  };

  const renderScannedStage = (withLaser = false) => {
    const page = getActivePage();
    if (!page || !scannedCanvas) return;

    const target = page.finalCanvas || page.warpedCanvas || page.srcCanvas;
    scannedCanvas.width = target.width;
    scannedCanvas.height = target.height;
    scannedCanvas.getContext("2d").drawImage(target, 0, 0);

    syncFloatingSignatureUi();
    if (withLaser) triggerLaserAnimation();
  };

  const processPageWarpAndFilter = (page, maxSide) => {
    const cap = maxSide || QUALITY_CAP[state.quality]?.maxSide || 1900;
    page.warpedCanvas = warpPerspectiveDocument(page.srcCanvas, page.corners, cap);
    page.finalCanvas = applyDocumentEnhancement(page.warpedCanvas, {
      filter: page.filter,
      contrast: page.contrast,
      brightness: page.brightness,
      sharpen: page.sharpen,
    });
    refreshPageThumbnail(page);
  };

  const reenhanceActivePageOnly = () => {
    const page = getActivePage();
    if (!page) return;
    if (!page.warpedCanvas) {
      page.warpedCanvas = warpPerspectiveDocument(
        page.srcCanvas,
        page.corners,
        QUALITY_CAP[state.quality]?.maxSide || 1900
      );
    }
    page.finalCanvas = applyDocumentEnhancement(page.warpedCanvas, {
      filter: page.filter,
      contrast: page.contrast,
      brightness: page.brightness,
      sharpen: page.sharpen,
    });
    refreshPageThumbnail(page);
    if (state.stageMode === "scan") {
      renderScannedStage(false);
    }
    renderPagesStrip();
  };

  // =========================================================================
  // 11. SINKRONISASI UI WORKSPACE, TAB MODE, & BAKI HALAMAN
  // =========================================================================
  const setStageMode = (mode, withLaser = false) => {
    const page = getActivePage();
    if (!page) {
      state.stageMode = "crop";
      updateWorkspaceUi();
      return;
    }

    state.stageMode = mode === "scan" ? "scan" : "crop";
    stageModeSeg?.style.setProperty("--indeks", state.stageMode === "scan" ? "1" : "0");
    tabStageCrop?.classList.toggle("active", state.stageMode === "crop");
    tabStageCrop?.setAttribute("aria-selected", String(state.stageMode === "crop"));
    tabStageScan?.classList.toggle("active", state.stageMode === "scan");
    tabStageScan?.setAttribute("aria-selected", String(state.stageMode === "scan"));

    if (state.stageMode === "crop") {
      cropArena.hidden = false;
      scanArena.hidden = true;
      renderCropStage();
    } else {
      cropArena.hidden = true;
      scanArena.hidden = false;
      renderScannedStage(withLaser);
    }

    updateWorkspaceUi();
  };

  const syncInspectorFromPage = () => {
    const page = getActivePage();
    if (!page) return;

    modeCards.forEach((card) => {
      const active = card.dataset.filter === page.filter;
      card.classList.toggle("active", active);
      card.setAttribute("aria-checked", String(active));
    });

    if (contrastRange) contrastRange.value = String(page.contrast);
    if (contrastVal) contrastVal.textContent = `${page.contrast}%`;
    if (brightRange) brightRange.value = String(page.brightness);
    if (brightVal) brightVal.textContent = page.brightness > 0 ? `+${page.brightness}` : String(page.brightness);
    if (sharpenRange) sharpenRange.value = String(page.sharpen);
    if (sharpenVal) sharpenVal.textContent = `${page.sharpen}%`;
  };

  const renderPagesStrip = () => {
    if (!pagesStrip) return;
    const count = state.pages.length;

    if (pagesCountLabel) {
      pagesCountLabel.textContent = `Halaman Dokumen (${count} Halaman)`;
    }
    if (sumPageCount) {
      sumPageCount.textContent = `${count} Halaman`;
    }
    if (clearAllPagesBtn) {
      clearAllPagesBtn.hidden = count === 0;
    }
    if (downloadPdfLabel) {
      downloadPdfLabel.textContent =
        count > 1 ? `Unduh Dokumen PDF (${count} Hal)` : "Unduh Dokumen PDF";
    }

    pagesStrip.querySelectorAll(".page-thumb-card").forEach((el) => el.remove());
    if (pagesEmptyNote) pagesEmptyNote.hidden = count > 0;

    state.pages.forEach((p, idx) => {
      const card = document.createElement("div");
      card.className = `page-thumb-card${idx === state.activeIndex ? " active" : ""}`;
      card.setAttribute("role", "option");
      card.setAttribute("aria-selected", String(idx === state.activeIndex));

      const prev = document.createElement("div");
      prev.className = "page-thumb-preview";
      const img = document.createElement("img");
      img.src = p.thumbUrl;
      img.alt = `Pratinjau Halaman ${idx + 1}`;
      prev.appendChild(img);

      const foot = document.createElement("div");
      foot.className = "page-thumb-foot";

      const badge = document.createElement("span");
      badge.className = "page-num-badge";
      badge.textContent = `Hal ${String(idx + 1).padStart(2, "0")}`;

      const acts = document.createElement("div");
      acts.className = "page-mini-actions";

      if (idx > 0) {
        const leftBtn = document.createElement("button");
        leftBtn.type = "button";
        leftBtn.className = "page-act-icon";
        leftBtn.title = "Geser ke urutan sebelumnya";
        leftBtn.innerHTML = '<svg class="ikon" aria-hidden="true"><use href="#i-chevron-left" /></svg>';
        leftBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const tmp = state.pages[idx - 1];
          state.pages[idx - 1] = state.pages[idx];
          state.pages[idx] = tmp;
          if (state.activeIndex === idx) state.activeIndex = idx - 1;
          else if (state.activeIndex === idx - 1) state.activeIndex = idx;
          renderPagesStrip();
        });
        acts.appendChild(leftBtn);
      }

      if (idx < count - 1) {
        const rightBtn = document.createElement("button");
        rightBtn.type = "button";
        rightBtn.className = "page-act-icon";
        rightBtn.title = "Geser ke urutan berikutnya";
        rightBtn.innerHTML = '<svg class="ikon" aria-hidden="true"><use href="#i-chevron-right" /></svg>';
        rightBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const tmp = state.pages[idx + 1];
          state.pages[idx + 1] = state.pages[idx];
          state.pages[idx] = tmp;
          if (state.activeIndex === idx) state.activeIndex = idx + 1;
          else if (state.activeIndex === idx + 1) state.activeIndex = idx;
          renderPagesStrip();
        });
        acts.appendChild(rightBtn);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "page-act-icon danger";
      delBtn.title = "Hapus halaman ini";
      delBtn.innerHTML = '<svg class="ikon" aria-hidden="true"><use href="#i-trash" /></svg>';
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.pages.splice(idx, 1);
        if (state.pages.length === 0) {
          state.activeIndex = -1;
        } else if (state.activeIndex >= state.pages.length) {
          state.activeIndex = state.pages.length - 1;
        }
        selectActivePage(state.activeIndex, state.stageMode);
        showToast("Halaman dihapus");
      });
      acts.appendChild(delBtn);

      foot.append(badge, acts);
      card.append(prev, foot);

      card.addEventListener("click", () => {
        if (state.activeIndex !== idx) {
          selectActivePage(idx, "scan");
        }
      });

      pagesStrip.appendChild(card);
    });
  };

  const updateWorkspaceUi = () => {
    const hasPages = state.pages.length > 0 && state.activeIndex >= 0;

    if (emptyDropzone) emptyDropzone.hidden = hasPages;
    if (!hasPages) {
      if (cropArena) cropArena.hidden = true;
      if (scanArena) scanArena.hidden = true;
    }

    if (stageCtaBar) stageCtaBar.hidden = !hasPages;
    if (hasPages && stageHintText && applyWarpLabel) {
      if (state.stageMode === "crop") {
        stageHintText.innerHTML =
          "Seret keempat titik sudut agar pas dengan tepi kertas, lalu klik <strong>Terapkan &amp; Luruskan</strong>.";
        applyWarpLabel.textContent = "Terapkan & Luruskan";
      } else {
        stageHintText.innerHTML =
          "Dokumen telah diluruskan &amp; dibersihkan. Anda bisa mengganti <strong>Filter Pindai</strong>, membubuhkan tanda tangan, atau kembali menyesuaikan sudut.";
        applyWarpLabel.textContent = "Sesuaikan Ulang Sudut";
      }
    }

    const cropOnlyDisabled = !hasPages || state.stageMode !== "crop";
    if (autoEdgeBtn) autoEdgeBtn.disabled = cropOnlyDisabled;
    if (fullCornerBtn) fullCornerBtn.disabled = cropOnlyDisabled;
    if (rotateCcwBtn) rotateCcwBtn.disabled = !hasPages;
    if (rotateCwBtn) rotateCwBtn.disabled = !hasPages;

    if (downloadPdfBtn) downloadPdfBtn.disabled = !hasPages;
    if (downloadPngBtn) downloadPngBtn.disabled = !hasPages;
    if (downloadJpgBtn) downloadJpgBtn.disabled = !hasPages;
    if (printDocBtn) printDocBtn.disabled = !hasPages;

    renderPagesStrip();
  };

  const selectActivePage = (idx, preferredStage = "scan") => {
    if (idx < 0 || idx >= state.pages.length) {
      state.activeIndex = -1;
      updateWorkspaceUi();
      return;
    }
    state.activeIndex = idx;
    syncInspectorFromPage();
    setStageMode(preferredStage, false);
  };

  // =========================================================================
  // 12. MEMUAT GAMBAR, ROTASI SUMBER, & GENERATOR CONTOH DOKUMEN REALISTIS
  // =========================================================================
  const createNormalizedSourceCanvas = (imgSource, maxDim = 2400) => {
    const rawW = imgSource.naturalWidth || imgSource.videoWidth || imgSource.width;
    const rawH = imgSource.naturalHeight || imgSource.videoHeight || imgSource.height;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const w = Math.max(120, Math.round(rawW * scale));
    const h = Math.max(120, Math.round(rawH * scale));

    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(imgSource, 0, 0, w, h);
    return c;
  };

  const addImageSourceAsPage = (
    imgSource,
    name = "Dokumen",
    autoOpenCrop = false,
    hintNormalizedCorners = null
  ) => {
    const srcCanvas = createNormalizedSourceCanvas(imgSource);
    const fullDet = detectDocumentCorners(srcCanvas, { maxSample: 380, withMeta: true });
    let corners = fullDet.corners;

    // Bila hasil pratinjau live kamera baru saja mengunci sudut dengan baik namun frame rana sedikit goyang, gunakan hint kamera
    if (!fullDet.detected && Array.isArray(hintNormalizedCorners) && hintNormalizedCorners.length === 4) {
      corners = hintNormalizedCorners.map((pt) => ({
        x: clamp(pt.nx * srcCanvas.width, 0, srcCanvas.width),
        y: clamp(pt.ny * srcCanvas.height, 0, srcCanvas.height),
      }));
    }

    const page = {
      id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      srcCanvas,
      corners,
      warpedCanvas: null,
      finalCanvas: null,
      thumbUrl: "",
      filter: "magic",
      contrast: 55,
      brightness: 0,
      sharpen: 45,
      signature: null,
    };

    processPageWarpAndFilter(page);
    state.pages.push(page);
    state.activeIndex = state.pages.length - 1;
    syncInspectorFromPage();
    setStageMode(autoOpenCrop ? "crop" : "scan", !autoOpenCrop);
    return fullDet.detected || Boolean(hintNormalizedCorners);
  };

  const loadFilesIntoScanner = async (fileList) => {
    const files = [...fileList].filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(f.name));
    if (files.length === 0) {
      showToast("Pilih berkas gambar dokumen yang valid (JPG, PNG, WebP)");
      return;
    }

    setProcessing(true, `Memindai & mendeteksi tepi ${files.length} halaman...`);

    await new Promise((r) => requestAnimationFrame(r));

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const url = URL.createObjectURL(file);
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        URL.revokeObjectURL(url);
        const openCrop = files.length === 1 && state.pages.length === 0;
        addImageSourceAsPage(img, file.name.replace(/\.[^.]+$/, ""), openCrop);
      } catch {
        showToast(`Gagal memuat ${file.name}`);
      }
    }

    setProcessing(false);
    showToast(
      files.length === 1
        ? "Tepi dokumen terdeteksi — sesuaikan 4 titik bila perlu"
        : `${files.length} halaman berhasil dipindai`
    );
  };

  // Putar halaman 90 derajat (ikut memutar koordinat 4 titik sudut secara presisi)
  const rotateActivePage = (clockwise = true) => {
    const page = getActivePage();
    if (!page) return;

    const oldCanvas = page.srcCanvas;
    const ow = oldCanvas.width;
    const oh = oldCanvas.height;

    const nextCanvas = document.createElement("canvas");
    nextCanvas.width = oh;
    nextCanvas.height = ow;
    const ctx = nextCanvas.getContext("2d");

    ctx.save();
    if (clockwise) {
      ctx.translate(oh, 0);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(0, ow);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(oldCanvas, 0, 0);
    ctx.restore();

    const mapped = page.corners.map((pt) =>
      clockwise ? { x: oh - pt.y, y: pt.x } : { x: pt.y, y: ow - pt.x }
    );

    // Susun kembali urutan sudut TL, TR, BR, BL setelah rotasi
    page.corners = clockwise
      ? [mapped[3], mapped[0], mapped[1], mapped[2]]
      : [mapped[1], mapped[2], mapped[3], mapped[0]];

    page.srcCanvas = nextCanvas;
    processPageWarpAndFilter(page);

    if (state.stageMode === "crop") renderCropStage();
    else renderScannedStage(false);
    renderPagesStrip();
  };

  /**
   * Generator Contoh Dokumen Miring di Atas Meja Kayu Gelap + Bayangan Tangan
   * Memungkinkan pengunjung portofolio langsung mencoba kehebatan 4-point warp & Magic Color!
   */
  const generateRealisticSamplePhoto = () => {
    // 1. Buat lembaran faktur / surat resmi tajam terlebih dahulu
    const docW = 900;
    const docH = 1240;
    const paper = document.createElement("canvas");
    paper.width = docW;
    paper.height = docH;
    const pCtx = paper.getContext("2d");

    pCtx.fillStyle = "#f8f6f0";
    pCtx.fillRect(0, 0, docW, docH);

    // Header aksen biru-toska
    pCtx.fillStyle = "#0e586b";
    pCtx.fillRect(64, 62, 772, 10);

    pCtx.fillStyle = "#0e586b";
    pCtx.font = "800 34px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("STUDIO KREATIF NUSANTARA", 64, 126);

    pCtx.fillStyle = "#4b5f69";
    pCtx.font = "600 18px 'JetBrains Mono', monospace";
    pCtx.fillText("FAKTUR PROYEK // INV-2026-084", 64, 160);

    // Stempel Lunas Berwarna
    pCtx.save();
    pCtx.translate(715, 132);
    pCtx.rotate(-0.14);
    pCtx.strokeStyle = "#14875c";
    pCtx.lineWidth = 4;
    pCtx.strokeRect(-92, -32, 184, 64);
    pCtx.fillStyle = "#14875c";
    pCtx.font = "800 24px 'JetBrains Mono', monospace";
    pCtx.textAlign = "center";
    pCtx.fillText("TERVERIFIKASI", 0, 9);
    pCtx.restore();

    // Info klien
    pCtx.fillStyle = "#132630";
    pCtx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("Kepada Yth. Tim Produk Digital", 64, 238);
    pCtx.fillStyle = "#334752";
    pCtx.font = "400 19px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("Jl. Kaliurang Km 8, Sleman, Daerah Istimewa Yogyakarta", 64, 270);
    pCtx.fillText("Tanggal Dokumen: 08 Desember 2026", 64, 300);

    // Tabel Rincian Pekerjaan
    pCtx.fillStyle = "#e5eef1";
    pCtx.fillRect(64, 352, 772, 48);
    pCtx.fillStyle = "#0e4352";
    pCtx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("DESKRIPSI LAYANAN", 84, 383);
    pCtx.fillText("QTY", 560, 383);
    pCtx.fillText("SUBTOTAL", 685, 383);

    const rows = [
      ["Perancangan Sistem Desain Liquid Glass UI", "1 Paket", "Rp 6.500.000"],
      ["Pengembangan Web App Offline-First (PWA)", "1 Modul", "Rp 8.200.000"],
      ["Optimasi Mesin Pemindai & Koreksi Perspektif", "1 Modul", "Rp 4.800.000"],
      ["Pengujian Aksesibilitas & Performa Lintas Perangkat", "1 Sesi", "Rp 2.500.000"],
    ];

    pCtx.font = "500 19px 'Plus Jakarta Sans', sans-serif";
    rows.forEach((r, idx) => {
      const ry = 448 + idx * 66;
      pCtx.fillStyle = "#132630";
      pCtx.fillText(r[0], 84, ry);
      pCtx.fillStyle = "#3a4f5a";
      pCtx.fillText(r[1], 560, ry);
      pCtx.font = "700 19px 'JetBrains Mono', monospace";
      pCtx.fillStyle = "#10232c";
      pCtx.fillText(r[2], 665, ry);
      pCtx.font = "500 19px 'Plus Jakarta Sans', sans-serif";

      pCtx.strokeStyle = "#d5dfe3";
      pCtx.lineWidth = 1.5;
      pCtx.beginPath();
      pCtx.moveTo(64, ry + 24);
      pCtx.lineTo(836, ry + 24);
      pCtx.stroke();
    });

    // Kotak Total
    pCtx.fillStyle = "#eaf4f6";
    pCtx.fillRect(480, 730, 356, 74);
    pCtx.strokeStyle = "#0e586b";
    pCtx.lineWidth = 2;
    pCtx.strokeRect(480, 730, 356, 74);
    pCtx.fillStyle = "#0e586b";
    pCtx.font = "800 22px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("TOTAL: Rp 22.000.000", 510, 775);

    // Paragraf catatan bawah
    pCtx.fillStyle = "#2b3e48";
    pCtx.font = "400 18px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("Catatan Pemindaian:", 64, 890);
    pCtx.fillText("Dokumen contoh ini sengaja dipotret miring dengan bayangan lampu di atas meja", 64, 924);
    pCtx.fillText("agar Anda dapat menguji deteksi sudut 4-titik, pelurusan perspektif otomatis,", 64, 954);
    pCtx.fillText("serta pemutihan latar Magic Color dan pembubuhan tanda tangan digital.", 64, 984);

    pCtx.fillStyle = "#132630";
    pCtx.font = "700 19px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("Hormat Kami,", 610, 1065);
    pCtx.fillStyle = "#6c818c";
    pCtx.font = "400 16px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("(Area Tanda Tangan)", 610, 1140);
    pCtx.fillStyle = "#132630";
    pCtx.font = "700 19px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText("Haikal Fadhili", 610, 1180);

    // 2. Proyeksikan kertas secara perspektif miring ke atas kanvas meja gelap + bayangan
    const sceneW = 1100;
    const sceneH = 1360;
    const scene = document.createElement("canvas");
    scene.width = sceneW;
    scene.height = sceneH;
    const sCtx = scene.getContext("2d", { willReadFrequently: true });

    // Permukaan meja gelap kontras
    const deskGrad = sCtx.createLinearGradient(0, 0, sceneW, sceneH);
    deskGrad.addColorStop(0, "#1d2a32");
    deskGrad.addColorStop(0.5, "#152028");
    deskGrad.addColorStop(1, "#0e171d");
    sCtx.fillStyle = deskGrad;
    sCtx.fillRect(0, 0, sceneW, sceneH);

    // Titik sudut kertas miring realistis di atas meja
    const quad = [
      { x: 185, y: 128 },
      { x: 928, y: 88 },
      { x: 992, y: 1236 },
      { x: 112, y: 1192 },
    ];

    // Bayangan jatuh kertas di meja
    sCtx.save();
    sCtx.fillStyle = "rgba(0, 0, 0, 0.45)";
    sCtx.filter = "blur(18px)";
    sCtx.beginPath();
    sCtx.moveTo(quad[0].x + 14, quad[0].y + 22);
    sCtx.lineTo(quad[1].x + 18, quad[1].y + 22);
    sCtx.lineTo(quad[2].x + 20, quad[2].y + 26);
    sCtx.lineTo(quad[3].x + 14, quad[3].y + 26);
    sCtx.closePath();
    sCtx.fill();
    sCtx.restore();

    // Petakan piksel kertas ke dalam quad perspektif pada scene menggunakan invers homografi
    const H = computeHomographyDstToSrc(docW, docH, quad);
    // Kita butuh pemetaan scene (x,y) -> paper (u,v), jadi balik matriks dari quad -> rect
    const Hinv = (() => {
      const A = [];
      const b = [];
      const dstPts = [
        { x: 0, y: 0 },
        { x: docW - 1, y: 0 },
        { x: docW - 1, y: docH - 1 },
        { x: 0, y: docH - 1 },
      ];
      for (let i = 0; i < 4; i++) {
        const { x: u, y: v } = quad[i];
        const { x, y } = dstPts[i];
        A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
        b.push(x);
        A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
        b.push(y);
      }
      return solveLinearSystem8(A, b);
    })();

    if (H && Hinv) {
      const paperData = pCtx.getImageData(0, 0, docW, docH).data;
      const sceneImg = sCtx.getImageData(0, 0, sceneW, sceneH);
      const sData = sceneImg.data;

      for (let y = 75; y < 1260; y++) {
        for (let x = 95; x < 1010; x++) {
          const den = Hinv[6] * x + Hinv[7] * y + 1;
          const u = (Hinv[0] * x + Hinv[1] * y + Hinv[2]) / den;
          const v = (Hinv[3] * x + Hinv[4] * y + Hinv[5]) / den;

          if (u >= 0 && u < docW - 1 && v >= 0 && v < docH - 1) {
            const u0 = u | 0;
            const v0 = v | 0;
            const pIdx = (v0 * docW + u0) * 4;
            const sIdx = (y * sceneW + x) * 4;

            // Simulasikan bayangan gradien ruangan/ponsel miring di bagian bawah kertas
            const shadowMask =
              0.96 -
              0.24 * Math.max(0, (x / sceneW) * 0.6 + (y / sceneH) * 0.75 - 0.52);

            sData[sIdx]     = paperData[pIdx] * shadowMask;
            sData[sIdx + 1] = paperData[pIdx + 1] * (shadowMask * 0.99);
            sData[sIdx + 2] = paperData[pIdx + 2] * (shadowMask * 0.96);
            sData[sIdx + 3] = 255;
          }
        }
      }
      sCtx.putImageData(sceneImg, 0, 0);
    }

    return { scene, exactQuad: quad };
  };

  // =========================================================================
  // 13. KAMERA LANGSUNG + DETEKSI KERTAS / NOTA REAL-TIME (LIVE SVG OVERLAY)
  // =========================================================================
  const cameraModal = document.getElementById("cameraModal");
  const cameraViewport = document.getElementById("cameraViewport");
  const cameraVideo = document.getElementById("cameraVideo");
  const cameraLiveSvg = document.getElementById("cameraLiveSvg");
  const cameraLivePoly = document.getElementById("cameraLivePoly");
  const camCornerDots = [
    document.getElementById("camCorner0"),
    document.getElementById("camCorner1"),
    document.getElementById("camCorner2"),
    document.getElementById("camCorner3"),
  ];
  const cameraGuide = document.getElementById("cameraGuide");
  const cameraDetectBadge = document.getElementById("cameraDetectBadge");
  const cameraDetectText = document.getElementById("cameraDetectText");
  const closeCameraBtn = document.getElementById("closeCameraBtn");
  const switchCameraBtn = document.getElementById("switchCameraBtn");
  const capturePhotoBtn = document.getElementById("capturePhotoBtn");

  let activeStream = null;
  let facingMode = "environment";
  let camDetectTimer = 0;
  let camLiveCanvas = null;
  let liveSmoothedQuad = null; // [{x, y}, ...] dalam ruang videoWidth x videoHeight
  let liveMissStreak = 0;
  let liveHasLock = false;

  const resetLiveCameraOverlay = () => {
    liveSmoothedQuad = null;
    liveMissStreak = 0;
    liveHasLock = false;
    cameraLiveSvg?.classList.remove("is-detected");
    cameraGuide?.classList.remove("is-detected");
    cameraDetectBadge?.classList.remove("is-detected");
    if (cameraDetectText) {
      cameraDetectText.textContent = "Arahkan kamera ke kertas atau nota";
    }
    if (cameraLivePoly) cameraLivePoly.setAttribute("points", "");
    camCornerDots.forEach((dot) => {
      dot?.setAttribute("cx", "-20");
      dot?.setAttribute("cy", "-20");
    });
  };

  const renderLiveQuadSvg = (quad, vw, vh) => {
    if (!cameraLiveSvg || !cameraLivePoly) return;
    cameraLiveSvg.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
    const ptsStr = quad.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    cameraLivePoly.setAttribute("points", ptsStr);
    const dotRad = Math.max(4.5, Math.min(vw, vh) * 0.011);
    camCornerDots.forEach((dot, idx) => {
      if (!dot) return;
      dot.setAttribute("cx", quad[idx].x.toFixed(1));
      dot.setAttribute("cy", quad[idx].y.toFixed(1));
      dot.setAttribute("r", dotRad.toFixed(1));
    });
  };

  const runLiveCameraDetectionStep = () => {
    if (!cameraModal?.classList.contains("open") || !cameraVideo) return;
    const vw = cameraVideo.videoWidth;
    const vh = cameraVideo.videoHeight;
    if (!vw || !vh || cameraVideo.readyState < 2) return;

    const maxSample = 240;
    const scale = Math.min(1, maxSample / Math.max(vw, vh));
    const sw = Math.max(40, Math.round(vw * scale));
    const sh = Math.max(40, Math.round(vh * scale));

    if (!camLiveCanvas) camLiveCanvas = document.createElement("canvas");
    if (camLiveCanvas.width !== sw || camLiveCanvas.height !== sh) {
      camLiveCanvas.width = sw;
      camLiveCanvas.height = sh;
    }

    const ctx = camLiveCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(cameraVideo, 0, 0, sw, sh);
    const rgba = ctx.getImageData(0, 0, sw, sh).data;
    const res = PindaiKacaCV.detectDocumentFromRgba(rgba, sw, sh, vw, vh);

    if (res.detected && res.confidence >= 0.29) {
      liveMissStreak = 0;
      liveHasLock = true;
      if (!liveSmoothedQuad) {
        liveSmoothedQuad = res.corners.map((p) => ({ x: p.x, y: p.y }));
      } else {
        const alpha = 0.44;
        for (let i = 0; i < 4; i++) {
          liveSmoothedQuad[i].x += (res.corners[i].x - liveSmoothedQuad[i].x) * alpha;
          liveSmoothedQuad[i].y += (res.corners[i].y - liveSmoothedQuad[i].y) * alpha;
        }
      }

      renderLiveQuadSvg(liveSmoothedQuad, vw, vh);
      cameraLiveSvg?.classList.add("is-detected");
      cameraGuide?.classList.add("is-detected");
      cameraDetectBadge?.classList.add("is-detected");
      if (cameraDetectText) {
        cameraDetectText.textContent = "Kertas / Nota Terdeteksi ✓";
      }
    } else {
      liveMissStreak++;
      if (liveMissStreak >= 3) {
        liveHasLock = false;
        liveSmoothedQuad = null;
        cameraLiveSvg?.classList.remove("is-detected");
        cameraGuide?.classList.remove("is-detected");
        cameraDetectBadge?.classList.remove("is-detected");
        if (cameraDetectText) {
          cameraDetectText.textContent = "Arahkan kamera ke kertas atau nota";
        }
      }
    }
  };

  const stopLiveDetectionLoop = () => {
    if (camDetectTimer) {
      clearInterval(camDetectTimer);
      camDetectTimer = 0;
    }
    resetLiveCameraOverlay();
  };

  const startLiveDetectionLoop = () => {
    stopLiveDetectionLoop();
    camDetectTimer = window.setInterval(runLiveCameraDetectionStep, 180);
  };

  const syncCameraViewportAspect = () => {
    if (!cameraVideo || !cameraViewport) return;
    const vw = cameraVideo.videoWidth;
    const vh = cameraVideo.videoHeight;
    if (vw > 0 && vh > 0) {
      cameraViewport.style.setProperty("--cam-aspect", `${vw} / ${vh}`);
      cameraLiveSvg?.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
    }
  };

  cameraVideo?.addEventListener("loadedmetadata", syncCameraViewportAspect);
  cameraVideo?.addEventListener("resize", syncCameraViewportAspect);

  const stopCameraStream = () => {
    stopLiveDetectionLoop();
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
    if (cameraVideo) cameraVideo.srcObject = null;
  };

  const startCameraStream = async () => {
    stopCameraStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast("Browser ini tidak mendukung akses kamera langsung");
      return false;
    }
    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });

      // Aktifkan continuous autofocus pada kamera belakang ponsel bila didukung perangkat
      const [videoTrack] = activeStream.getVideoTracks();
      if (videoTrack?.getCapabilities) {
        try {
          const caps = videoTrack.getCapabilities();
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
            videoTrack.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
          }
        } catch {
          // Abaikan bila browser tidak mengekspos kapabilitas fokus lanjutan
        }
      }

      if (cameraVideo) {
        cameraVideo.srcObject = activeStream;
        await cameraVideo.play().catch(() => {});
        syncCameraViewportAspect();
      }
      startLiveDetectionLoop();
      return true;
    } catch {
      showToast("Izin kamera ditolak atau kamera tidak ditemukan");
      return false;
    }
  };

  const openCameraModal = async () => {
    const ok = await startCameraStream();
    if (!ok || !cameraModal) return;
    cameraModal.classList.add("open");
    cameraModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    window.setTimeout(runLiveCameraDetectionStep, 120);
  };

  const closeCameraModal = () => {
    stopCameraStream();
    if (!cameraModal) return;
    cameraModal.classList.remove("open");
    cameraModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  };

  openCameraBtn?.addEventListener("click", openCameraModal);
  closeCameraBtn?.addEventListener("click", closeCameraModal);
  cameraModal?.addEventListener("click", (e) => {
    if (e.target === cameraModal) closeCameraModal();
  });

  switchCameraBtn?.addEventListener("click", async () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    await startCameraStream();
  });

  capturePhotoBtn?.addEventListener("click", () => {
    if (!cameraVideo || !cameraVideo.videoWidth) return;
    const vw = cameraVideo.videoWidth;
    const vh = cameraVideo.videoHeight;
    const hintNorm =
      liveHasLock && liveSmoothedQuad
        ? liveSmoothedQuad.map((p) => ({ nx: p.x / vw, ny: p.y / vh }))
        : null;

    const detected = addImageSourceAsPage(
      cameraVideo,
      `Kamera-${state.pages.length + 1}`,
      true,
      hintNorm
    );
    closeCameraModal();
    showToast(
      detected
        ? "Kertas / nota otomatis terdeteksi — cek 4 sudut lalu klik Terapkan"
        : "Foto diambil — sesuaikan 4 titik sudut lalu klik Terapkan"
    );
  });

  // =========================================================================
  // 14. PAD TANDA TANGAN DIGITAL & OVERLAY INTERAKTIF DI ATAS DOKUMEN
  // =========================================================================
  let sigDrawing = false;
  let sigHasStrokes = false;
  let sigLastPt = null;

  const getSigPadPos = (e) => {
    const r = sigPadCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * sigPadCanvas.width,
      y: ((e.clientY - r.top) / r.height) * sigPadCanvas.height,
    };
  };

  if (sigPadCanvas) {
    const sCtx = sigPadCanvas.getContext("2d");
    sCtx.lineCap = "round";
    sCtx.lineJoin = "round";

    sigPadCanvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      sigDrawing = true;
      sigHasStrokes = true;
      if (sigPadPlaceholder) sigPadPlaceholder.hidden = true;
      sigLastPt = getSigPadPos(e);
      sigPadCanvas.setPointerCapture?.(e.pointerId);
    });

    sigPadCanvas.addEventListener("pointermove", (e) => {
      if (!sigDrawing || !sigLastPt) return;
      const pt = getSigPadPos(e);
      sCtx.strokeStyle = state.sigInkColor;
      sCtx.lineWidth = 3.4;
      sCtx.beginPath();
      sCtx.moveTo(sigLastPt.x, sigLastPt.y);
      sCtx.lineTo(pt.x, pt.y);
      sCtx.stroke();
      sigLastPt = pt;
    });

    const stopSigDraw = () => {
      sigDrawing = false;
      sigLastPt = null;
    };

    sigPadCanvas.addEventListener("pointerup", stopSigDraw);
    sigPadCanvas.addEventListener("pointercancel", stopSigDraw);
  }

  clearSigPadBtn?.addEventListener("click", () => {
    if (!sigPadCanvas) return;
    sigPadCanvas.getContext("2d").clearRect(0, 0, sigPadCanvas.width, sigPadCanvas.height);
    sigHasStrokes = false;
    if (sigPadPlaceholder) sigPadPlaceholder.hidden = false;
  });

  sigInkDots.forEach((dot) => {
    dot.addEventListener("click", () => {
      state.sigInkColor = dot.dataset.ink || "#0b1f3a";
      sigInkDots.forEach((d) => d.classList.toggle("active", d === dot));
    });
  });

  // Potong area kosong di sekeliling tanda tangan agar rapi saat ditempel
  const extractTrimmedSignatureDataUrl = () => {
    if (!sigPadCanvas || !sigHasStrokes) return null;
    const w = sigPadCanvas.width;
    const h = sigPadCanvas.height;
    const data = sigPadCanvas.getContext("2d").getImageData(0, 0, w, h).data;

    let minX = w, minY = h, maxX = 0, maxY = 0;
    let found = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 16) {
          found = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!found) return null;

    const pad = 10;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad);
    maxY = Math.min(h - 1, maxY + pad);

    const tw = Math.max(24, maxX - minX + 1);
    const th = Math.max(24, maxY - minY + 1);
    const out = document.createElement("canvas");
    out.width = tw;
    out.height = th;
    out.getContext("2d").drawImage(sigPadCanvas, minX, minY, tw, th, 0, 0, tw, th);
    return out.toDataURL("image/png");
  };

  const syncFloatingSignatureUi = () => {
    const page = getActivePage();
    if (!sigFloating || !sigFloatingImg) return;
    if (!page || !page.signature || state.stageMode !== "scan") {
      sigFloating.hidden = true;
      return;
    }

    sigFloating.hidden = false;
    sigFloatingImg.src = page.signature.dataUrl;
    sigFloating.style.left = `${page.signature.xPct}%`;
    sigFloating.style.top = `${page.signature.yPct}%`;
    sigFloating.style.width = `${page.signature.wPct}%`;
  };

  placeSigBtn?.addEventListener("click", () => {
    const page = getActivePage();
    if (!page) {
      showToast("Muat atau pindai dokumen terlebih dahulu");
      return;
    }
    const trimmedUrl = extractTrimmedSignatureDataUrl();
    if (!trimmedUrl) {
      showToast("Goreskan tanda tangan pada kotak putih terlebih dahulu");
      return;
    }

    const img = new Image();
    img.onload = () => {
      page.signature = {
        dataUrl: trimmedUrl,
        img,
        xPct: 58,
        yPct: 74,
        wPct: 26,
      };
      refreshPageThumbnail(page);
      setStageMode("scan", false);
      syncFloatingSignatureUi();
      renderPagesStrip();
      showToast("Tanda tangan ditempel — seret pada dokumen untuk mengatur posisi");
    };
    img.src = trimmedUrl;
  });

  sigRemoveOverlayBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const page = getActivePage();
    if (!page) return;
    page.signature = null;
    refreshPageThumbnail(page);
    syncFloatingSignatureUi();
    renderPagesStrip();
    showToast("Tanda tangan dihapus dari halaman ini");
  });

  // Geser & ubah ukuran tanda tangan di atas dokumen
  let sigDragMode = null; // 'move' | 'resize'
  let sigStart = null;

  sigFloating?.addEventListener("pointerdown", (e) => {
    if (e.target.closest?.("#sigRemoveOverlayBtn")) return;
    const page = getActivePage();
    if (!page?.signature || !scanPaperFrame) return;

    e.preventDefault();
    e.stopPropagation();
    const frameRect = scanPaperFrame.getBoundingClientRect();
    sigDragMode = e.target === sigResizeHandle ? "resize" : "move";
    sigStart = {
      clientX: e.clientX,
      clientY: e.clientY,
      frameW: frameRect.width,
      frameH: frameRect.height,
      xPct: page.signature.xPct,
      yPct: page.signature.yPct,
      wPct: page.signature.wPct,
    };
    sigFloating.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener("pointermove", (e) => {
    if (!sigDragMode || !sigStart) return;
    const page = getActivePage();
    if (!page?.signature) return;

    const dxPct = ((e.clientX - sigStart.clientX) / Math.max(1, sigStart.frameW)) * 100;
    const dyPct = ((e.clientY - sigStart.clientY) / Math.max(1, sigStart.frameH)) * 100;

    if (sigDragMode === "move") {
      page.signature.xPct = clamp(sigStart.xPct + dxPct, 0, 92 - page.signature.wPct * 0.4);
      page.signature.yPct = clamp(sigStart.yPct + dyPct, 0, 92);
    } else {
      page.signature.wPct = clamp(sigStart.wPct + dxPct, 10, 65);
    }
    syncFloatingSignatureUi();
  });

  const finishSigDrag = () => {
    if (!sigDragMode) return;
    sigDragMode = null;
    sigStart = null;
    const page = getActivePage();
    if (page) {
      refreshPageThumbnail(page);
      renderPagesStrip();
    }
  };

  window.addEventListener("pointerup", finishSigDrag);
  window.addEventListener("pointercancel", finishSigDrag);

  // =========================================================================
  // 15. EVENT HANDLER TOMBOL WORKSPACE, FILTER, & EKSPOR
  // =========================================================================
  uploadFilesBtn?.addEventListener("click", () => fileUploadInput?.click());
  addMorePageBtn?.addEventListener("click", () => fileUploadInput?.click());
  emptyDropzone?.addEventListener("click", () => fileUploadInput?.click());
  emptyDropzone?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileUploadInput?.click();
    }
  });

  fileUploadInput?.addEventListener("change", () => {
    if (fileUploadInput.files?.length) {
      loadFilesIntoScanner(fileUploadInput.files);
      fileUploadInput.value = "";
    }
  });

  // Drag & Drop pada seluruh panggung
  ["dragenter", "dragover"].forEach((ev) => {
    viewportBox?.addEventListener(ev, (e) => {
      e.preventDefault();
      emptyDropzone?.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((ev) => {
    viewportBox?.addEventListener(ev, (e) => {
      e.preventDefault();
      emptyDropzone?.classList.remove("drag-over");
    });
  });

  viewportBox?.addEventListener("drop", (e) => {
    if (e.dataTransfer?.files?.length) {
      loadFilesIntoScanner(e.dataTransfer.files);
    }
  });

  // Tempel gambar langsung via Ctrl+V
  document.addEventListener("paste", (e) => {
    if (e.target.matches?.("input, textarea")) return;
    const items = [...(e.clipboardData?.items || [])];
    const imgFiles = items
      .filter((it) => it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter(Boolean);
    if (imgFiles.length > 0) {
      loadFilesIntoScanner(imgFiles);
    }
  });

  // Muat Contoh Dokumen Miring Realistis
  loadSampleBtn?.addEventListener("click", () => {
    setProcessing(true, "Menyiapkan contoh dokumen miring...");
    requestAnimationFrame(() => {
      const { scene, exactQuad } = generateRealisticSamplePhoto();
      const page = {
        id: `pg-sample-${Date.now()}`,
        name: "Faktur-Contoh",
        srcCanvas: scene,
        corners: exactQuad.map((p) => ({ ...p })),
        warpedCanvas: null,
        finalCanvas: null,
        thumbUrl: "",
        filter: "magic",
        contrast: 58,
        brightness: 2,
        sharpen: 50,
        signature: null,
      };
      processPageWarpAndFilter(page);
      state.pages.push(page);
      state.activeIndex = state.pages.length - 1;
      syncInspectorFromPage();
      setStageMode("crop", false);
      setProcessing(false);
      showToast("Contoh dimuat! Coba geser titik sudut atau klik Terapkan & Luruskan");
    });
  });

  // Tab Tahap 1 (Sudut) vs Tahap 2 (Hasil Pindaian)
  tabStageCrop?.addEventListener("click", () => setStageMode("crop", false));
  tabStageScan?.addEventListener("click", () => {
    const page = getActivePage();
    if (!page) return;
    setProcessing(true, "Meluruskan perspektif dokumen...");
    requestAnimationFrame(() => {
      processPageWarpAndFilter(page);
      setStageMode("scan", true);
      setProcessing(false);
    });
  });

  applyWarpBtn?.addEventListener("click", () => {
    const page = getActivePage();
    if (!page) return;
    if (state.stageMode === "crop") {
      setProcessing(true, "Meluruskan perspektif & membersihkan bayangan...");
      requestAnimationFrame(() => {
        processPageWarpAndFilter(page);
        setStageMode("scan", true);
        setProcessing(false);
        showToast("Perspektif dokumen berhasil diluruskan");
      });
    } else {
      setStageMode("crop", false);
    }
  });

  autoEdgeBtn?.addEventListener("click", () => {
    const page = getActivePage();
    if (!page) return;
    page.corners = detectDocumentCorners(page.srcCanvas);
    updateQuadOverlay();
    showToast("Tepi dokumen dideteksi ulang secara otomatis");
  });

  fullCornerBtn?.addEventListener("click", () => {
    const page = getActivePage();
    if (!page) return;
    const w = page.srcCanvas.width;
    const h = page.srcCanvas.height;
    const pad = 8;
    page.corners = [
      { x: pad, y: pad },
      { x: w - pad, y: pad },
      { x: w - pad, y: h - pad },
      { x: pad, y: h - pad },
    ];
    updateQuadOverlay();
    showToast("Sudut direntangkan ke seluruh bidang foto");
  });

  rotateCcwBtn?.addEventListener("click", () => rotateActivePage(false));
  rotateCwBtn?.addEventListener("click", () => rotateActivePage(true));

  clearAllPagesBtn?.addEventListener("click", () => {
    state.pages = [];
    state.activeIndex = -1;
    updateWorkspaceUi();
    showToast("Semua halaman dibersihkan");
  });

  // Navigasi Tab Inspektor Kanan
  inspectorTabBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      inspectorTabs?.style.setProperty("--indeks", String(idx));
      inspectorTabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      const pane = btn.dataset.pane;
      if (paneFilter) paneFilter.hidden = pane !== "filter";
      if (paneKertas) paneKertas.hidden = pane !== "kertas";
      if (paneEkspor) paneEkspor.hidden = pane !== "ekspor";
    });
  });

  // Kontrol Mode Filter & Slider Penajaman
  let filterDebounce = 0;
  const scheduleFilterRefresh = () => {
    cancelAnimationFrame(filterDebounce);
    filterDebounce = requestAnimationFrame(() => {
      reenhanceActivePageOnly();
    });
  };

  modeCards.forEach((card) => {
    card.addEventListener("click", () => {
      const page = getActivePage();
      const nextFilter = card.dataset.filter || "magic";
      modeCards.forEach((c) => {
        const active = c === card;
        c.classList.toggle("active", active);
        c.setAttribute("aria-checked", String(active));
      });
      if (!page) return;
      page.filter = nextFilter;
      if (state.stageMode === "crop") {
        processPageWarpAndFilter(page);
        setStageMode("scan", true);
      } else {
        reenhanceActivePageOnly();
      }
    });
  });

  contrastRange?.addEventListener("input", () => {
    const val = Number(contrastRange.value);
    if (contrastVal) contrastVal.textContent = `${val}%`;
    const page = getActivePage();
    if (page) {
      page.contrast = val;
      scheduleFilterRefresh();
    }
  });

  brightRange?.addEventListener("input", () => {
    const val = Number(brightRange.value);
    if (brightVal) brightVal.textContent = val > 0 ? `+${val}` : String(val);
    const page = getActivePage();
    if (page) {
      page.brightness = val;
      scheduleFilterRefresh();
    }
  });

  sharpenRange?.addEventListener("input", () => {
    const val = Number(sharpenRange.value);
    if (sharpenVal) sharpenVal.textContent = `${val}%`;
    const page = getActivePage();
    if (page) {
      page.sharpen = val;
      scheduleFilterRefresh();
    }
  });

  resetFilterBtn?.addEventListener("click", () => {
    const page = getActivePage();
    if (!page) return;
    page.filter = "magic";
    page.contrast = 55;
    page.brightness = 0;
    page.sharpen = 45;
    syncInspectorFromPage();
    reenhanceActivePageOnly();
    showToast("Filter dikembalikan ke setelan awal");
  });

  applyFilterAllBtn?.addEventListener("click", () => {
    const active = getActivePage();
    if (!active || state.pages.length < 2) {
      showToast("Tambahkan minimal 2 halaman untuk menyalin filter massal");
      return;
    }
    state.pages.forEach((p) => {
      p.filter = active.filter;
      p.contrast = active.contrast;
      p.brightness = active.brightness;
      p.sharpen = active.sharpen;
      p.finalCanvas = applyDocumentEnhancement(p.warpedCanvas || p.srcCanvas, {
        filter: p.filter,
        contrast: p.contrast,
        brightness: p.brightness,
        sharpen: p.sharpen,
      });
      refreshPageThumbnail(p);
    });
    renderPagesStrip();
    showToast(`Filter diterapkan ke seluruh ${state.pages.length} halaman`);
  });

  // Ukuran Kertas & Margin PDF
  paperChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      state.paperSize = chip.dataset.paper || "auto";
      paperChips.forEach((c) => c.classList.toggle("active", c === chip));
      if (sumPaperSize) {
        sumPaperSize.textContent = PAPER_SPECS[state.paperSize]?.label || "Otomatis";
      }
    });
  });

  marginRange?.addEventListener("input", () => {
    state.marginMm = Number(marginRange.value);
    if (marginVal) marginVal.textContent = `${state.marginMm} mm`;
  });

  // Kualitas Ekspor
  qualityBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      state.quality = btn.dataset.quality || "standard";
      qualitySeg?.style.setProperty("--indeks", String(idx));
      qualityBtns.forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  // Sanitasi Nama Berkas
  const getSafeBaseFilename = () => {
    const raw = (docNameInput?.value || "Pindaian-Dokumen").trim();
    return raw.replace(/[^a-zA-Z0-9-_ ]+/g, "").replace(/\s+/g, "-") || "Pindaian-Dokumen";
  };

  const triggerDownloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  // Unduh PDF Multi-Halaman
  downloadPdfBtn?.addEventListener("click", () => {
    if (state.pages.length === 0) return;
    setProcessing(true, "Menyusun berkas PDF multi-halaman...");
    requestAnimationFrame(() => {
      try {
        // Pastikan halaman yang masih di tahap crop ikut terproses terbaru
        const active = getActivePage();
        if (active && state.stageMode === "crop") {
          processPageWarpAndFilter(active);
        }
        const pdfBlob = buildMultiPagePdfBlob(
          state.pages,
          state.paperSize,
          state.marginMm,
          state.quality
        );
        const fname = `${getSafeBaseFilename()}.pdf`;
        triggerDownloadBlob(pdfBlob, fname);
        showToast(`PDF berhasil diunduh: ${fname}`);
      } catch {
        showToast("Terjadi kendala saat menyusun PDF");
      } finally {
        setProcessing(false);
      }
    });
  });

  // Unduh Halaman Aktif sebagai PNG / JPG
  const downloadActiveImage = (format = "png") => {
    const page = getActivePage();
    if (!page) return;
    if (state.stageMode === "crop") {
      processPageWarpAndFilter(page);
    }
    const composed = composePageWithOverlays(page);
    const mime = format === "jpg" ? "image/jpeg" : "image/png";
    const ext = format === "jpg" ? "jpg" : "png";
    const q = QUALITY_CAP[state.quality]?.jpegQ || 0.9;

    composed.toBlob(
      (blob) => {
        if (!blob) return;
        const pageNo = String(state.activeIndex + 1).padStart(2, "0");
        const fname = `${getSafeBaseFilename()}-Hal-${pageNo}.${ext}`;
        triggerDownloadBlob(blob, fname);
        showToast(`Gambar diunduh: ${fname}`);
      },
      mime,
      q
    );
  };

  downloadPngBtn?.addEventListener("click", () => downloadActiveImage("png"));
  downloadJpgBtn?.addEventListener("click", () => downloadActiveImage("jpg"));

  // Cetak Langsung seluruh halaman
  printDocBtn?.addEventListener("click", () => {
    if (state.pages.length === 0) return;
    const win = window.open("", "_blank");
    if (!win) {
      showToast("Izinkan pop-up browser untuk membuka jendela cetak");
      return;
    }
    const imgsHtml = state.pages
      .map((p) => {
        const url = composePageWithOverlays(p).toDataURL("image/jpeg", 0.92);
        return `<div class="sheet"><img src="${url}" alt="" /></div>`;
      })
      .join("");

    win.document.write(`<!doctype html>
<html>
<head>
  <title>${getSafeBaseFilename()}</title>
  <style>
    @page { margin: ${state.marginMm}mm; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .sheet { page-break-after: always; display: flex; justify-content: center; align-items: center; }
    .sheet:last-child { page-break-after: auto; }
    img { max-width: 100%; max-height: 96vh; object-fit: contain; display: block; }
  </style>
</head>
<body>
  ${imgsHtml}
  <script>window.onload = () => { setTimeout(() => { window.print(); }, 180); };<\/script>
</body>
</html>`);
    win.document.close();
  });

  // Pintasan Keyboard Escape untuk menutup popover / modal kamera
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (cameraModal?.classList.contains("open")) closeCameraModal();
      if (studioPopover && !studioPopover.hidden) setStudioOpen(false);
    }
  });

  // Inisialisasi tampilan workspace awal
  updateWorkspaceUi();
});
}