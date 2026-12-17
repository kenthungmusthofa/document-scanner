/* ==========================================================================
   PINDAIKACA — MESIN PEMINDAI DOKUMEN OPTIK, FILTER BAYANGAN, & GENERATOR PDF
   100% Lokal di Browser · Selaras dengan Ekosistem Liquid Glass Portofolio
   ========================================================================== */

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
  // 4. ALGORITMA DETEKSI TEPI DOKUMEN OTOMATIS
  // =========================================================================
  /**
   * Mendeteksi 4 titik sudut lembaran kertas di atas latar belakang
   * menggunakan kombinasi kecerahan lokal, gradien Sobel, dan proyeksi ekstrem
   * kuadran sudut (TL, TR, BR, BL) yang tahan terhadap bayangan meja.
   */
  const detectDocumentCorners = (canvas) => {
    const sw = canvas.width;
    const sh = canvas.height;
    const maxSample = 300;
    const scale = Math.min(1, maxSample / Math.max(sw, sh));
    const w = Math.max(40, Math.round(sw * scale));
    const h = Math.max(40, Math.round(sh * scale));

    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    // 1. Hitung luminansi & rata-rata rona tepi bingkai luar (latar meja)
    const lum = new Float32Array(w * h);
    let borderR = 0;
    let borderG = 0;
    let borderB = 0;
    let borderCount = 0;
    const margin = Math.max(2, Math.round(Math.min(w, h) * 0.04));

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        lum[y * w + x] = 0.299 * r + 0.587 * g + 0.114 * b;

        if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
          borderR += r;
          borderG += g;
          borderB += b;
          borderCount++;
        }
      }
    }

    borderR /= Math.max(1, borderCount);
    borderG /= Math.max(1, borderCount);
    borderB /= Math.max(1, borderCount);
    const borderLum = 0.299 * borderR + 0.587 * borderG + 0.114 * borderB;

    // 2. Bangun masker piksel kertas berdasarkan perbedaan warna/kecerahan terhadap tepi luar
    const diffArr = new Float32Array(w * h);
    let sumDiff = 0;
    let maxDiff = 1;

    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      const dr = data[p] - borderR;
      const dg = data[p + 1] - borderG;
      const db = data[p + 2] - borderB;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);
      const brightBoost = Math.max(0, lum[i] - borderLum) * 1.15;
      const score = colorDist * 0.65 + brightBoost;
      diffArr[i] = score;
      sumDiff += score;
      if (score > maxDiff) maxDiff = score;
    }

    const meanDiff = sumDiff / (w * h);
    const threshold = clamp(meanDiff * 1.18, 22, maxDiff * 0.55);

    // Erosi/dilasi ringan 3x3 agar noise titik kecil pada meja tidak terbaca sebagai sudut kertas
    const mask = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (diffArr[(y + dy) * w + (x + dx)] >= threshold) count++;
          }
        }
        if (count >= 6) mask[y * w + x] = 1;
      }
    }

    // 3. Ambil komponen terhubung terbesar di sekitar pusat atau cari titik ekstrem poligon
    let fgCount = 0;
    for (let i = 0; i < mask.length; i++) fgCount += mask[i];

    const areaRatio = fgCount / (w * h);
    const fallbackInset = 0.075;
    const defaultQuad = [
      { x: sw * fallbackInset, y: sh * fallbackInset },
      { x: sw * (1 - fallbackInset), y: sh * fallbackInset },
      { x: sw * (1 - fallbackInset), y: sh * (1 - fallbackInset) },
      { x: sw * fallbackInset, y: sh * (1 - fallbackInset) },
    ];

    // Bila foto hampir seragam seluruhnya (misal scan dokumen yang sudah penuh sebidang), pakai bingkai aman
    if (areaRatio < 0.08 || areaRatio > 0.93) {
      return defaultQuad;
    }

    // Cari piksel batas (boundary pixels) dari masker kertas
    const boundary = [];
    let cx = 0;
    let cy = 0;
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        if (!mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) {
          boundary.push({ x, y });
          cx += x;
          cy += y;
        }
      }
    }

    if (boundary.length < 24) return defaultQuad;
    cx /= boundary.length;
    cy /= boundary.length;

    // Cari 4 sudut ekstrem menggunakan proyeksi diagonal terhadap titik pusat massa dokumen
    let tl = null;
    let tr = null;
    let br = null;
    let bl = null;
    let maxTL = -Infinity;
    let maxTR = -Infinity;
    let maxBR = -Infinity;
    let maxBL = -Infinity;

    // Normalisasi rasio aspek agar sudut tidak bias pada dokumen vertikal/horizontal
    const normX = 1 / w;
    const normY = 1 / h;

    for (let i = 0; i < boundary.length; i++) {
      const pt = boundary[i];
      const dx = (pt.x - cx) * normX;
      const dy = (pt.y - cy) * normY;

      const sTL = -dx - dy;
      const sTR = dx - dy;
      const sBR = dx + dy;
      const sBL = -dx + dy;

      if (sTL > maxTL) { maxTL = sTL; tl = pt; }
      if (sTR > maxTR) { maxTR = sTR; tr = pt; }
      if (sBR > maxBR) { maxBR = sBR; br = pt; }
      if (sBL > maxBL) { maxBL = sBL; bl = pt; }
    }

    if (!tl || !tr || !br || !bl) return defaultQuad;

    const quad = [
      { x: clamp(tl.x / scale, 0, sw), y: clamp(tl.y / scale, 0, sh) },
      { x: clamp(tr.x / scale, 0, sw), y: clamp(tr.y / scale, 0, sh) },
      { x: clamp(br.x / scale, 0, sw), y: clamp(br.y / scale, 0, sh) },
      { x: clamp(bl.x / scale, 0, sw), y: clamp(bl.y / scale, 0, sh) },
    ];

    // Validasi luas poligon hasil deteksi (Shoelace formula) agar tidak kolaps
    const polyArea =
      0.5 *
      Math.abs(
        quad[0].x * quad[1].y - quad[1].x * quad[0].y +
        quad[1].x * quad[2].y - quad[2].x * quad[1].y +
        quad[2].x * quad[3].y - quad[3].x * quad[2].y +
        quad[3].x * quad[0].y - quad[0].x * quad[3].y
      );

    if (polyArea < sw * sh * 0.1) {
      return defaultQuad;
    }

    return quad;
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

  const addImageSourceAsPage = (imgSource, name = "Dokumen", autoOpenCrop = false) => {
    const srcCanvas = createNormalizedSourceCanvas(imgSource);
    const corners = detectDocumentCorners(srcCanvas);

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
  // 13. KAMERA LANGSUNG (WEBRTC GETUSERMEDIA)
  // =========================================================================
  const cameraModal = document.getElementById("cameraModal");
  const cameraVideo = document.getElementById("cameraVideo");
  const closeCameraBtn = document.getElementById("closeCameraBtn");
  const switchCameraBtn = document.getElementById("switchCameraBtn");
  const capturePhotoBtn = document.getElementById("capturePhotoBtn");

  let activeStream = null;
  let facingMode = "environment";

  const stopCameraStream = () => {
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
      if (cameraVideo) {
        cameraVideo.srcObject = activeStream;
        await cameraVideo.play().catch(() => {});
      }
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
    addImageSourceAsPage(cameraVideo, `Kamera-${state.pages.length + 1}`, true);
    closeCameraModal();
    showToast("Foto diambil — sesuaikan 4 titik sudut lalu klik Terapkan");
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