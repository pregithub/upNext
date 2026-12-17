/* =========================================================
   学员路演抽签 · 交互逻辑
   ========================================================= */
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const STORAGE_KEY = "roadshow-draw-state-v1";
  const DB_NAME = "roadshow-draw";
  const DB_STORE = "kv";
  const DB_KEY = "state";
  const DEFAULT_SETTINGS = {
    title: "学员路演抽签",
    minutes: 5,
    autoPip: true,
    autoStartTimer: false,
    noRepeat: true,
    sound: true,
  };

  const state = {
    entries: [],
    drawn: [],
    lastWinnerId: null,
    settings: { ...DEFAULT_SETTINGS },
    view: "idle", // idle | spinning | result
    busy: false,
  };

  const timer = {
    totalMs: 300000,
    remainingMs: 300000,
    endAt: 0,
    running: false,
    started: false,
    intervalId: null,
    timeUp: false,
  };

  const el = {
    body: document.body,
    eventTitle: $("#eventTitle"),
    soundBtn: $("#soundBtn"),
    rosterBtn: $("#rosterBtn"),
    rosterCount: $("#rosterCount"),
    settingsBtn: $("#settingsBtn"),
    fullscreenBtn: $("#fullscreenBtn"),

    stageGrid: $("#stageGrid"),
    poster: $("#poster"),
    posterBg: $("#posterBg"),
    posterImg: $("#posterImg"),
    posterPlaceholder: $("#posterPlaceholder"),
    posterIdle: $("#posterIdle"),
    posterMetaName: $("#posterMetaName"),
    posterMetaProject: $("#posterMetaProject"),
    posterCaption: $("#posterCaption"),
    placeholderMark: $(".placeholder-mark"),
    placeholderText: $(".placeholder-text"),
    deckCard1: $("#deckCard1"),
    deckCard2: $("#deckCard2"),
    deckCard3: $("#deckCard3"),
    intro: $("#intro"),
    welcome: $("#welcome"),
    welcomeName: $("#welcomeName"),
    welcomeProject: $("#welcomeProject"),
    welcomeNote: $("#welcomeNote"),
    drawBtn: $("#drawBtn"),
    drawLabel: $("#drawLabel"),
    stagePipBtn: $("#stagePipBtn"),
    stageHint: $("#stageHint"),
    roundStatus: $("#roundStatus"),
    roundRemain: $("#roundRemain"),

    timerWidget: $("#timerWidget"),
    timerTime: $("#timerTime"),
    timerBar: $("#timerBar"),
    timerName: $("#timerName"),
    timerProject: $("#timerProject"),
    timerToggle: $("#timerToggle"),
    timerAdd: $("#timerAdd"),
    timerFold: $("#timerFold"),
    pipBtn: $("#pipBtn"),
    pipState: $("#pipState"),

    rosterModal: $("#rosterModal"),
    rosterTitle: $("#rosterTitle"),
    rosterBody: $("#rosterBody"),
    rosterList: $("#rosterList"),
    rosterEmpty: $("#rosterEmpty"),
    rosterSummary: $("#rosterSummary"),
    importProgress: $("#importProgress"),
    dropTip: $("#dropTip"),
    bulkUploadBtn: $("#bulkUploadBtn"),
    emptyUploadBtn: $("#emptyUploadBtn"),
    bulkInput: $("#bulkInput"),
    rowImageInput: $("#rowImageInput"),
    addRowBtn: $("#addRowBtn"),
    demoBtn: $("#demoBtn"),
    clearBtn: $("#clearBtn"),
    resetDrawnBtn: $("#resetDrawnBtn"),
    miaodaBtn: $("#miaodaBtn"),
    miaodaPanel: $("#miaodaPanel"),
    miaodaClose: $("#miaodaClose"),
    miaodaKeyword: $("#miaodaKeyword"),
    miaodaSearchBtn: $("#miaodaSearchBtn"),
    miaodaStatus: $("#miaodaStatus"),
    miaodaList: $("#miaodaList"),
    miaodaFetchBtn: $("#miaodaFetchBtn"),
    miaodaImportBtn: $("#miaodaImportBtn"),

    settingsModal: $("#settingsModal"),
    settingTitle: $("#settingTitle"),
    settingMinutes: $("#settingMinutes"),
    settingAutoPip: $("#settingAutoPip"),
    settingAutoStart: $("#settingAutoStart"),
    settingNoRepeat: $("#settingNoRepeat"),
    settingSound: $("#settingSound"),
    pipSupport: $("#pipSupport"),

    toast: $("#toast"),
    confettiCanvas: $("#confettiCanvas"),
  };

  let storageMode = "idb";
  let dbPromise = null;
  let saveTimer = null;
  let toastTimer = null;
  let storageWarned = false;
  let spinTimer = null;
  let activeRowId = null;
  let importing = false;
  let audioCtx = null;
  let pipWindow = null;
  let pipOpening = false;
  let pipWarned = false;
  let confettiRaf = null;
  let confettiParticles = [];
  let clearArmed = false;
  let clearTimer = null;

  /* ---------------------------------------------------------
     基础工具
     --------------------------------------------------------- */
  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function randomInt(max) {
    if (max <= 1) return 0;
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const data = new Uint32Array(1);
      window.crypto.getRandomValues(data);
      return data[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeXml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTime(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function durationMs() {
    const minutes = clamp(Math.round(Number(state.settings.minutes) || 5), 1, 60);
    return minutes * 60000;
  }

  function showToast(message, duration = 2800) {
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      el.toast.classList.remove("is-visible");
    }, duration);
  }

  function reducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function isAnyModalOpen() {
    return !el.rosterModal.hidden || !el.settingsModal.hidden;
  }

  /* ---------------------------------------------------------
     示例海报（全部离线生成，不依赖网络）
     --------------------------------------------------------- */
  const DEMO_ITEMS = [
    {
      name: "林一然",
      project: "城市记忆·AR明信片",
      colors: ["#18263c", "#a55b3c"],
      accent: "#ffd28a",
    },
    {
      name: "苏禾",
      project: "无障碍出行地图",
      colors: ["#0e3338", "#1b6470"],
      accent: "#8af0da",
    },
    {
      name: "陈默",
      project: "校园二手循环站",
      colors: ["#2a2144", "#795278"],
      accent: "#f0b6ff",
    },
    {
      name: "周予安",
      project: "AI方言守护计划",
      colors: ["#26351f", "#7b8c35"],
      accent: "#d8f58a",
    },
    {
      name: "唐可",
      project: "乡村儿童美育盒子",
      colors: ["#3b1e2a", "#b85f5a"],
      accent: "#ffc0a1",
    },
    {
      name: "顾南",
      project: "情绪疗愈音频馆",
      colors: ["#122b46", "#356b89"],
      accent: "#9de4ff",
    },
  ];

  function makeDemoPoster(item, index) {
    const project = item.project.length > 12 ? item.project.slice(0, 12) : item.project;
    const number = String(index).padStart(2, "0");
    const c1 = item.colors[0];
    const c2 = item.colors[1];
    const accent = item.accent;
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="${c1}"/>
            <stop offset="1" stop-color="${c2}"/>
          </linearGradient>
          <radialGradient id="halo" cx="76%" cy="16%" r="72%">
            <stop offset="0" stop-color="${accent}" stop-opacity=".48"/>
            <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
          <pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
            <line x1="0" y1="0" x2="0" y2="34" stroke="#ffffff" stroke-opacity=".055" stroke-width="1"/>
          </pattern>
          <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#05070d" stop-opacity="0"/>
            <stop offset="1" stop-color="#05070d" stop-opacity=".55"/>
          </linearGradient>
        </defs>
        <rect width="900" height="1200" fill="url(#bg)"/>
        <rect width="900" height="1200" fill="url(#halo)"/>
        <rect width="900" height="1200" fill="url(#grid)"/>
        <circle cx="720" cy="235" r="220" fill="none" stroke="${accent}" stroke-opacity=".34" stroke-width="1.2"/>
        <circle cx="720" cy="235" r="156" fill="none" stroke="#ffffff" stroke-opacity=".16" stroke-width="1"/>
        <circle cx="720" cy="235" r="88" fill="${accent}" fill-opacity=".12"/>
        <path d="M-80 830 C 210 700, 300 940, 620 760 S 920 620, 1010 720" fill="none" stroke="${accent}" stroke-opacity=".26" stroke-width="1.5"/>
        <path d="M-60 900 C 230 770, 340 1000, 660 820 S 940 690, 1010 780" fill="none" stroke="#ffffff" stroke-opacity=".1" stroke-width="1"/>
        <text x="70" y="104" fill="#ffffff" fill-opacity=".62" font-family="Arial, sans-serif" font-size="19" letter-spacing="6">ROADSHOW / SELECTED WORKS</text>
        <text x="70" y="152" fill="${accent}" fill-opacity=".85" font-family="Arial, sans-serif" font-size="17" letter-spacing="4">STUDENT PROJECT ${number}</text>
        <text x="830" y="104" fill="#ffffff" fill-opacity=".3" text-anchor="end" font-family="Arial, sans-serif" font-size="17" letter-spacing="3">2026</text>
        <text x="72" y="370" fill="#ffffff" fill-opacity=".08" font-family="Arial, sans-serif" font-size="280" font-weight="700">${number}</text>
        <rect x="70" y="700" width="62" height="3" fill="${accent}" fill-opacity=".9"/>
        <text x="70" y="790" fill="#ffffff" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="58" font-weight="700" letter-spacing="1">${escapeXml(project)}</text>
        <text x="72" y="835" fill="#ffffff" fill-opacity=".54" font-family="Arial, sans-serif" font-size="16" letter-spacing="5">PROJECT SHOWCASE</text>
        <rect x="0" y="910" width="900" height="290" fill="url(#fade)"/>
        <text x="70" y="1035" fill="#ffffff" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="88" font-weight="700" letter-spacing="2">${escapeXml(item.name)}</text>
        <text x="72" y="1084" fill="${accent}" fill-opacity=".8" font-family="Arial, sans-serif" font-size="17" letter-spacing="4">ROADSHOW · 2026</text>
        <text x="830" y="1070" fill="#ffffff" fill-opacity=".36" text-anchor="end" font-family="Arial, sans-serif" font-size="15" letter-spacing="2">LIVE</text>
        <circle cx="830" cy="1104" r="4" fill="${accent}"/>
      </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function createDemoEntries() {
    return DEMO_ITEMS.map((item, index) => ({
      id: uid(),
      name: item.name,
      project: item.project,
      img: makeDemoPoster(item, index + 1),
      demo: true,
    }));
  }

  /* ---------------------------------------------------------
     本地存储（IndexedDB 优先，localStorage 兜底）
     --------------------------------------------------------- */
  function openDb() {
    if (!("indexedDB" in window)) {
      return Promise.reject(new Error("IndexedDB not supported"));
    }
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });

    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readonly");
      const request = tx.objectStore(DB_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB read failed"));
    });
  }

  async function idbSet(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB write aborted"));
    });
  }

  function snapshot() {
    return {
      version: 1,
      entries: state.entries.map((entry) => ({
        id: entry.id,
        name: entry.name,
        project: entry.project,
        img: entry.img || null,
        demo: Boolean(entry.demo),
      })),
      drawn: state.drawn.slice(),
      lastWinnerId: state.lastWinnerId,
      settings: { ...state.settings },
    };
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      persistNow();
    }, 260);
  }

  async function persistNow() {
    const payload = snapshot();
    try {
      if (storageMode === "idb") {
        await idbSet(DB_KEY, payload);
        return;
      }
    } catch (error) {
      console.warn("[storage] IndexedDB 写入失败，改用 localStorage", error);
      storageMode = "local";
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
      console.warn("[storage] localStorage 写入失败", error);
      if (!storageWarned) {
        storageWarned = true;
        showToast("图片较多，浏览器存储空间不足。名单本次仍可使用，但关闭页面前请勿刷新。", 5200);
      }
    }
  }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const name = String(raw.name || "").slice(0, 24);
    const project = String(raw.project || "").slice(0, 60);
    const img =
      typeof raw.img === "string" && raw.img.startsWith("data:image/") ? raw.img : null;
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
      name,
      project,
      img,
      demo: Boolean(raw.demo),
    };
  }

  function hydrate(raw) {
    if (!raw || typeof raw !== "object") return false;

    const seen = new Set();
    const entries = Array.isArray(raw.entries) ? raw.entries : [];
    state.entries = entries
      .map(normalizeEntry)
      .filter((entry) => {
        if (!entry || seen.has(entry.id)) return false;
        seen.add(entry.id);
        return true;
      });

    const settings = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    const rawMinutes = Math.round(Number(settings.minutes));
    state.settings = {
      title:
        typeof settings.title === "string" && settings.title.trim()
          ? settings.title.trim().slice(0, 30)
          : DEFAULT_SETTINGS.title,
      minutes: Number.isFinite(rawMinutes) ? clamp(rawMinutes, 1, 60) : DEFAULT_SETTINGS.minutes,
      autoPip: settings.autoPip !== undefined ? Boolean(settings.autoPip) : DEFAULT_SETTINGS.autoPip,
      autoStartTimer:
        settings.autoStartTimer !== undefined
          ? Boolean(settings.autoStartTimer)
          : DEFAULT_SETTINGS.autoStartTimer,
      noRepeat:
        settings.noRepeat !== undefined ? Boolean(settings.noRepeat) : DEFAULT_SETTINGS.noRepeat,
      sound: settings.sound !== undefined ? Boolean(settings.sound) : DEFAULT_SETTINGS.sound,
    };

    const entryIds = new Set(state.entries.map((entry) => entry.id));
    state.drawn = Array.isArray(raw.drawn)
      ? [...new Set(raw.drawn.filter((id) => entryIds.has(id)))]
      : [];
    state.lastWinnerId =
      typeof raw.lastWinnerId === "string" && entryIds.has(raw.lastWinnerId)
        ? raw.lastWinnerId
        : null;

    return true;
  }

  async function loadState() {
    let saved = null;

    try {
      saved = await idbGet(DB_KEY);
    } catch (error) {
      console.warn("[storage] IndexedDB 不可用，改用 localStorage", error);
      storageMode = "local";
    }

    if (!saved) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) saved = JSON.parse(raw);
      } catch (error) {
        console.warn("[storage] localStorage 读取失败", error);
      }
    }

    if (saved && hydrate(saved)) return;

    state.entries = createDemoEntries();
    state.settings = { ...DEFAULT_SETTINGS };
    scheduleSave();
  }

  /* ---------------------------------------------------------
     图片处理
     --------------------------------------------------------- */
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("读取文件失败"));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("图片解析失败"));
      image.src = url;
    });
  }

  async function compressImage(file) {
    if (file.size > 25 * 1024 * 1024) {
      throw new Error("图片超过 25MB");
    }

    const isVector = file.type === "image/svg+xml";
    const isGif = file.type === "image/gif";

    if (isVector || (file.size <= 420 * 1024 && !isGif)) {
      return readFileAsDataUrl(file);
    }

    let source;
    try {
      source = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (error) {
      const dataUrl = await readFileAsDataUrl(file);
      source = await loadImage(dataUrl);
    }

    const width = source.width || source.naturalWidth || 0;
    const height = source.height || source.naturalHeight || 0;
    if (!width || !height) throw new Error("无法读取图片尺寸");

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    context.fillStyle = "#0b0e19";
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, targetWidth, targetHeight);

    if (typeof source.close === "function") {
      source.close();
    }

    let output = canvas.toDataURL("image/webp", 0.86);
    if (!output.startsWith("data:image/webp")) {
      output = canvas.toDataURL("image/jpeg", 0.9);
    }
    return output;
  }

  function parseFilename(filename) {
    const base = String(filename || "")
      .replace(/\.[^.]+$/, "")
      .trim()
      .slice(0, 84);
    const match = base.match(/^(.{1,24}?)\s*[-_—–·|｜]\s*(.+)$/);
    if (match && match[1].trim() && match[2].trim()) {
      return {
        name: match[1].trim().slice(0, 24),
        project: match[2].trim().slice(0, 60),
      };
    }
    return { name: "", project: base.slice(0, 60) };
  }

  /* ---------------------------------------------------------
     渲染
     --------------------------------------------------------- */
  function syncHeaderTitle() {
    const title = state.settings.title.trim() || DEFAULT_SETTINGS.title;
    el.eventTitle.textContent = title;
    document.title = title;
  }

  function applySoundState() {
    el.body.classList.toggle("is-muted", !state.settings.sound);
    el.soundBtn.title = state.settings.sound ? "关闭音效" : "开启音效";
    el.soundBtn.setAttribute("aria-label", el.soundBtn.title);
    el.settingSound.checked = state.settings.sound;
  }

  function syncSettingsForm() {
    el.settingTitle.value = state.settings.title;
    el.settingMinutes.value = String(state.settings.minutes);
    el.settingAutoPip.checked = state.settings.autoPip;
    el.settingAutoStart.checked = state.settings.autoStartTimer;
    el.settingNoRepeat.checked = state.settings.noRepeat;
    el.settingSound.checked = state.settings.sound;
    $$(".duration-chip").forEach((chip) => {
      chip.classList.toggle(
        "is-active",
        Number(chip.dataset.minutes) === Number(state.settings.minutes)
      );
    });
    el.pipSupport.textContent =
      "documentPictureInPicture" in window
        ? "当前浏览器支持置顶小窗（Chrome / Edge）。小窗可拖动到屏幕任意位置。"
        : "当前浏览器不支持置顶小窗，请使用 Chrome / Edge 116+。页面右上角的倒计时不受影响。";
  }

  function applyAllSettings() {
    syncHeaderTitle();
    applySoundState();
    syncSettingsForm();
    updateStageMeta();
  }

  function updateDeck() {
    const images = state.entries.map((entry) => entry.img).filter(Boolean);
    [el.deckCard1, el.deckCard2, el.deckCard3].forEach((card, index) => {
      const image = images[index];
      if (image) {
        card.style.backgroundImage = `url("${image}")`;
        card.classList.add("has-image");
      } else {
        card.style.backgroundImage = "";
        card.classList.remove("has-image");
      }
    });
  }

  function setPosterImage(entry) {
    if (entry && entry.img) {
      if (el.posterBg.src !== entry.img) el.posterBg.src = entry.img;
      if (el.posterImg.src !== entry.img) el.posterImg.src = entry.img;
      el.poster.classList.add("has-image");
      el.posterImg.alt = entry.name
        ? `${entry.name}的作品《${entry.project}》`
        : `学员作品《${entry.project}》`;
      el.placeholderMark.textContent = "✦";
      el.placeholderText.textContent = "作品海报";
      return;
    }

    el.posterBg.removeAttribute("src");
    el.posterImg.removeAttribute("src");
    el.posterImg.alt = "";
    el.poster.classList.remove("has-image");
    const initial = entry
      ? (entry.project || entry.name || "✦").trim().slice(0, 1)
      : "✦";
    el.placeholderMark.textContent = initial || "✦";
    el.placeholderText.textContent = entry ? "作品图片待补充" : "作品海报";
  }

  function clearPoster() {
    el.poster.classList.remove("has-image", "is-winner", "is-spinning", "is-ticking");
    el.poster.classList.add("is-idle");
    el.posterBg.removeAttribute("src");
    el.posterImg.removeAttribute("src");
    el.posterImg.alt = "";
    el.placeholderMark.textContent = "✦";
    el.placeholderText.textContent = "作品海报";
    el.posterMetaName.textContent = "";
    el.posterMetaProject.textContent = "";
    el.posterCaption.textContent = "学员作品 · 随机抽取";
  }

  function updateRosterSummary() {
    const total = state.entries.length;
    const drawnCount = state.entries.filter((entry) => state.drawn.includes(entry.id)).length;
    const allDemo = total > 0 && state.entries.every((entry) => entry.demo);
    el.rosterSummary.textContent =
      total > 0
        ? allDemo
          ? `共 ${total} 位示例学员 · 上传作品后自动替换`
          : `共 ${total} 位学员 · 已抽中 ${drawnCount} 位`
        : "共 0 位学员";
    el.rosterCount.textContent = total > 99 ? "99+" : String(total);
  }

  function refreshDrawnBadges() {
    $$(".roster-row", el.rosterList).forEach((row) => {
      row.classList.toggle("is-drawn", state.drawn.includes(row.dataset.id));
    });
    updateRosterSummary();
  }

  function renderRoster() {
    const total = state.entries.length;
    el.rosterEmpty.hidden = total > 0;
    el.rosterList.hidden = total === 0;

    if (!total) {
      el.rosterList.innerHTML = "";
      updateRosterSummary();
      return;
    }

    el.rosterList.innerHTML = state.entries
      .map((entry, index) => {
        const isDrawn = state.drawn.includes(entry.id);
        const thumb = entry.img
          ? `<img src="${escapeHtml(entry.img)}" alt="">`
          : `<span aria-hidden="true">＋</span>`;
        return `
          <div class="roster-row${isDrawn ? " is-drawn" : ""}" data-id="${escapeHtml(entry.id)}">
            <span class="row-index">${String(index + 1).padStart(2, "0")}</span>
            <button class="row-thumb" type="button" data-act="image" title="点击更换作品图片" aria-label="更换第 ${index + 1} 位学员的作品图片">
              ${thumb}
            </button>
            <div class="row-fields">
              <input class="row-input row-name${entry.name.trim() ? "" : " is-empty"}" data-field="name" type="text" maxlength="24" value="${escapeHtml(entry.name)}" placeholder="学员姓名" aria-label="第 ${index + 1} 位学员姓名">
              <input class="row-input row-project${entry.project.trim() ? "" : " is-empty"}" data-field="project" type="text" maxlength="60" value="${escapeHtml(entry.project)}" placeholder="作品 / 项目名称" aria-label="第 ${index + 1} 位学员作品名称">
            </div>
            <span class="drawn-tag">已抽中</span>
            <button class="row-delete" type="button" data-act="delete" title="删除这位学员" aria-label="删除第 ${index + 1} 位学员">✕</button>
          </div>`;
      })
      .join("");

    updateRosterSummary();
  }

  function updateStageMeta() {
    const total = state.entries.length;
    const uniqueDrawn = state.entries.filter((entry) => state.drawn.includes(entry.id)).length;
    const remaining = Math.max(0, total - uniqueDrawn);

    el.rosterCount.textContent = total > 99 ? "99+" : String(total);

    if (state.busy) {
      el.drawBtn.disabled = true;
      el.drawLabel.textContent = "正在抽取…";
      el.stageHint.textContent = "命运正在旋转，请屏息以待…";
    } else {
      el.drawBtn.disabled = false;
      el.drawLabel.textContent = state.view === "result" ? "再抽一位" : "开始抽签";
      const allDemo = total > 0 && state.entries.every((entry) => entry.demo);
      if (total === 0) {
        el.stageHint.textContent = "还没有学员作品，打开右上角「名单」上传";
      } else if (state.view === "result") {
        el.stageHint.textContent = "结果已揭晓 · 倒计时在右上角进行中";
      } else if (allDemo) {
        el.stageHint.textContent = "当前是示例名单 · 上传你的作品后会自动替换";
      } else {
        el.stageHint.textContent =
          state.settings.noRepeat && remaining === 0
            ? "本轮已全部抽完，再次抽签将自动开启新一轮"
            : "点击按钮，随机抽取一位学员";
      }
    }

    if (total === 0) {
      el.roundStatus.textContent = "本轮尚未开始";
      el.roundRemain.textContent = "请先添加学员";
      updateRosterSummary();
      return;
    }

    const drawnForDisplay = state.settings.noRepeat ? uniqueDrawn : state.drawn.length;

    if (!drawnForDisplay) {
      el.roundStatus.textContent = "本轮尚未开始";
    } else {
      el.roundStatus.textContent = state.settings.noRepeat
        ? `本轮已抽 ${uniqueDrawn} 位`
        : `本轮已抽 ${drawnForDisplay} 次`;
    }

    if (state.settings.noRepeat) {
      el.roundRemain.textContent =
        remaining > 0 ? `剩余 ${remaining} 位` : "再次抽签将开启新一轮";
    } else {
      el.roundRemain.textContent = `共 ${total} 位学员`;
    }

    updateRosterSummary();
  }

  function setTimerPerson(entry) {
    if (entry) {
      el.timerName.textContent = entry.name || "神秘学员";
      el.timerProject.textContent = entry.project ? `《${entry.project}》` : "作品待揭晓";
    } else {
      el.timerName.textContent = "抽签中…";
      el.timerProject.textContent = "即将揭晓";
    }
    renderPip();
  }

  /* ---------------------------------------------------------
     抽签动画
     --------------------------------------------------------- */
  function clearSpinTimer() {
    if (spinTimer) {
      window.clearTimeout(spinTimer);
      spinTimer = null;
    }
  }

  function validateEntriesForDraw() {
    if (!state.entries.length) {
      openModal("rosterModal");
      showToast("请先上传学员作品，再开始抽签");
      return false;
    }

    const incomplete = state.entries.filter(
      (entry) => !entry.name.trim() || !entry.project.trim()
    );
    if (incomplete.length) {
      openModal("rosterModal");
      window.setTimeout(() => markMissing(incomplete.map((entry) => entry.id)), 100);
      showToast(`还有 ${incomplete.length} 位学员缺少姓名或作品名称，请补充完整`, 3600);
      return false;
    }
    return true;
  }

  function markMissing(ids) {
    ids.forEach((id) => {
      const row = el.rosterList.querySelector(`[data-id="${id}"]`);
      if (row) row.classList.add("is-missing");
    });
    const first =
      el.rosterList.querySelector(".roster-row.is-missing .row-input.is-empty") ||
      el.rosterList.querySelector(".roster-row.is-missing .row-name");
    if (first) {
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function getCandidates() {
    let pool = state.entries.slice();

    if (state.settings.noRepeat) {
      pool = pool.filter((entry) => !state.drawn.includes(entry.id));
      if (!pool.length) {
        state.drawn = [];
        pool = state.entries.slice();
        refreshDrawnBadges();
        showToast("本轮学员已全部抽完，已自动开启新一轮");
      }
    }
    return pool;
  }

  function buildSpinSequence(pool, winner, count) {
    const sequence = [];
    let previousId = null;

    for (let index = 0; index < count - 1; index += 1) {
      let candidate = pool[randomInt(pool.length)];
      let guard = 0;
      while (pool.length > 1 && candidate.id === previousId && guard < 8) {
        candidate = pool[randomInt(pool.length)];
        guard += 1;
      }
      sequence.push(candidate);
      previousId = candidate.id;
    }

    sequence.push(winner);
    return sequence;
  }

  function handleDrawClick() {
    if (state.busy) return;
    if (isAnyModalOpen()) return;
    if (!validateEntriesForDraw()) return;

    ensureAudio();

    if (state.settings.autoPip) {
      openPip(true);
    }

    const pool = getCandidates();
    if (!pool.length) return;

    const winner = pool[randomInt(pool.length)];
    const sequenceCount = reducedMotion()
      ? 12
      : Math.min(30, Math.max(20, pool.length * 4 + 12));
    const sequence = buildSpinSequence(pool, winner, sequenceCount);

    state.busy = true;
    state.view = "spinning";

    clearSpinTimer();
    el.welcome.classList.remove("is-visible");
    el.stageGrid.classList.remove("is-result");
    el.stageGrid.classList.add("is-spinning");
    el.poster.classList.remove("is-idle", "is-winner", "is-ticking");
    el.poster.classList.add("is-spinning");
    el.posterCaption.textContent = "随机抽取中 · 请稍候";

    // 先展示计时器，但默认不开始；揭晓后由主持人点击「开始」再计时
    prepareTimer();
    setTimerPerson(null);
    el.stagePipBtn.hidden = false;
    updateStageMeta();

    let step = 0;

    const playStep = () => {
      if (!state.busy) return;

      const entry = sequence[step];
      setPosterImage(entry);
      el.posterMetaName.textContent = entry.name || "神秘学员";
      el.posterMetaProject.textContent = entry.project ? `《${entry.project}》` : "作品待揭晓";

      el.poster.classList.remove("is-ticking");
      void el.poster.offsetWidth;
      el.poster.classList.add("is-ticking");

      playTick();

      const isLast = step === sequence.length - 1;
      step += 1;

      if (isLast) {
        spinTimer = window.setTimeout(() => finishDraw(winner), reducedMotion() ? 80 : 180);
        return;
      }

      const progress = step / Math.max(1, sequence.length - 1);
      const maxDelay = reducedMotion() ? 70 : 285;
      const delay = (reducedMotion() ? 28 : 42) + maxDelay * Math.pow(progress, 2.4);
      spinTimer = window.setTimeout(playStep, delay);
    };

    playStep();
  }

  function finishDraw(winner) {
    clearSpinTimer();
    state.busy = false;
    state.view = "result";
    state.lastWinnerId = winner.id;

    if (!state.drawn.includes(winner.id)) {
      state.drawn.push(winner.id);
    }

    setPosterImage(winner);
    el.stageGrid.classList.remove("is-spinning");
    el.stageGrid.classList.add("is-result");
    el.poster.classList.remove("is-spinning", "is-ticking", "is-idle");
    el.poster.classList.add("is-winner");
    el.posterCaption.textContent = "本次抽签结果 · 已揭晓";
    el.posterMetaName.textContent = winner.name;
    el.posterMetaProject.textContent = `《${winner.project}》`;

    el.welcomeName.textContent = winner.name;
    el.welcomeProject.textContent = `《${winner.project}》`;
    el.welcome.classList.add("is-visible");

    setTimerPerson(winner);
    el.stagePipBtn.hidden = el.timerWidget.hidden;

    if (state.settings.autoStartTimer) {
      beginCountdown();
    } else {
      renderTimer();
    }
    updateWelcomeNote();

    updateStageMeta();
    refreshDrawnBadges();
    scheduleSave();

    fireConfetti();
    playWinSound();
  }

  function updateWelcomeNote() {
    if (state.view !== "result") return;

    const startHint = timer.running
      ? "路演倒计时已开始。"
      : timer.timeUp
        ? "路演时间到。"
        : timer.started
          ? "倒计时已暂停，点「继续」可恢复。"
          : "请等学员上台后，点击计时器上的「开始」再计时。";
    const pipHint =
      pipWindow && !pipWindow.closed
        ? "置顶小窗可拖到屏幕右上角。"
        : "documentPictureInPicture" in window
          ? "可点「置顶计时」让计时器浮在其他窗口上方。"
          : "当前浏览器不支持置顶小窗。";

    el.welcomeNote.textContent = `${startHint}${pipHint}`;
  }

  function resetStage({ resetTimerWidget = true } = {}) {
    clearSpinTimer();
    state.busy = false;
    state.view = "idle";

    el.stageGrid.classList.remove("is-spinning", "is-result");
    el.poster.classList.remove("is-winner", "is-spinning", "is-ticking");
    el.welcome.classList.remove("is-visible");
    clearPoster();
    el.stagePipBtn.hidden = true;

    if (resetTimerWidget) {
      hideTimerWidget();
      closePip();
    }

    updateStageMeta();
  }

  /* ---------------------------------------------------------
     右上角倒计时
     --------------------------------------------------------- */
  function startTimerInterval() {
    if (timer.intervalId) window.clearInterval(timer.intervalId);
    timer.intervalId = window.setInterval(timerHeartbeat, 250);
  }

  function prepareTimer() {
    timer.totalMs = durationMs();
    timer.remainingMs = timer.totalMs;
    timer.endAt = 0;
    timer.running = false;
    timer.started = false;
    timer.timeUp = false;

    if (timer.intervalId) {
      window.clearInterval(timer.intervalId);
      timer.intervalId = null;
    }

    el.timerWidget.hidden = false;
    el.timerWidget.classList.remove("is-folded", "is-timeup", "is-low");
    el.timerFold.textContent = "−";
    el.timerFold.title = "收起倒计时";
    el.timerFold.setAttribute("aria-label", "收起倒计时");
    el.body.classList.add("has-timer");
    el.stagePipBtn.hidden = false;

    renderTimer();
    setPipUi();
  }

  function beginCountdown() {
    if (state.view !== "result" || timer.running || timer.timeUp) return;
    if (timer.remainingMs <= 0) return;

    timer.running = true;
    timer.started = true;
    timer.timeUp = false;
    timer.endAt = performance.now() + timer.remainingMs;
    startTimerInterval();
    renderTimer();
    updateWelcomeNote();
  }

  function timerLabel() {
    if (timer.running) return "暂停";
    if (timer.timeUp) return "已结束";
    if (!timer.started) return "开始";
    return "继续";
  }

  function timerToggleDisabled() {
    return timer.timeUp || (!timer.running && state.view !== "result");
  }

  function timerHeartbeat() {
    if (!timer.running) return;
    timer.remainingMs = Math.max(0, timer.endAt - performance.now());
    if (timer.remainingMs <= 0) {
      timer.remainingMs = 0;
      timer.running = false;
      timer.timeUp = true;
      window.clearInterval(timer.intervalId);
      timer.intervalId = null;
      showToast("⏰ 路演时间到", 3600);
      playTimeUpSound();
    }
    renderTimer();
  }

  function renderTimer() {
    el.timerTime.textContent = formatTime(timer.remainingMs);
    const percent =
      timer.totalMs > 0
        ? clamp((timer.remainingMs / timer.totalMs) * 100, 0, 100)
        : 0;
    el.timerBar.style.width = `${percent}%`;
    el.timerWidget.classList.toggle(
      "is-low",
      timer.remainingMs > 0 && timer.remainingMs <= 60000
    );
    el.timerWidget.classList.toggle("is-timeup", timer.timeUp);

    const label = timerLabel();
    el.timerToggle.textContent = label;
    el.timerToggle.disabled = timerToggleDisabled();
    el.timerToggle.classList.toggle("is-start", label === "开始");

    renderPip();
  }

  function toggleTimer() {
    if (timer.running) {
      timer.remainingMs = Math.max(0, timer.endAt - performance.now());
      timer.running = false;
      window.clearInterval(timer.intervalId);
      timer.intervalId = null;
      renderTimer();
      updateWelcomeNote();
      return;
    }

    beginCountdown();
  }

  function addMinute() {
    if (el.timerWidget.hidden) return;

    if (timer.timeUp) {
      timer.totalMs = 60000;
      timer.remainingMs = 60000;
      timer.timeUp = false;
      timer.started = true;
      timer.running = true;
      timer.endAt = performance.now() + timer.remainingMs;
      startTimerInterval();
    } else {
      timer.totalMs += 60000;
      if (timer.running) {
        timer.endAt += 60000;
        timer.remainingMs += 60000;
      } else {
        timer.remainingMs += 60000;
      }
    }
    if (timer.totalMs < timer.remainingMs) timer.totalMs = timer.remainingMs;
    renderTimer();
    updateWelcomeNote();
  }

  function hideTimerWidget() {
    window.clearInterval(timer.intervalId);
    timer.intervalId = null;
    timer.running = false;
    timer.started = false;
    timer.timeUp = false;
    timer.endAt = 0;
    timer.remainingMs = timer.totalMs;
    el.timerWidget.hidden = true;
    el.timerWidget.classList.remove("is-low", "is-timeup", "is-folded");
    el.body.classList.remove("has-timer");
    el.stagePipBtn.hidden = true;
    el.timerTime.textContent = formatTime(durationMs());
    el.timerBar.style.width = "100%";
    el.timerName.textContent = "抽签中…";
    el.timerProject.textContent = "即将揭晓";
    el.timerToggle.textContent = "开始";
    el.timerToggle.disabled = true;
    el.timerToggle.classList.remove("is-start");
  }

  /* ---------------------------------------------------------
     画中画置顶小窗
     --------------------------------------------------------- */
  const PIP_CSS = `
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
    body {
      color: #f7f2e7;
      background: #090c15;
      font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }
    .pip-wrap {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 11px 14px 12px;
      border: 1px solid rgba(243, 200, 106, .36);
      background:
        radial-gradient(circle at 88% -8%, rgba(243, 200, 106, .15), transparent 48%),
        linear-gradient(155deg, #141a2b, #070a12 80%);
    }
    .pip-wrap::before {
      content: "";
      position: absolute;
      top: 0;
      left: 18px;
      width: 40px;
      height: 2px;
      border-radius: 0 0 4px 4px;
      background: #f3c86a;
      box-shadow: 0 0 10px rgba(243, 200, 106, .65);
    }
    .pip-head {
      display: flex;
      align-items: center;
      gap: 7px;
      min-height: 17px;
    }
    .pip-live {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: #f3c86a;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: .14em;
      white-space: nowrap;
    }
    .pip-live i {
      width: 5px;
      height: 5px;
      flex: none;
      border-radius: 50%;
      background: #ff8169;
      box-shadow: 0 0 0 3px rgba(255, 129, 105, .1);
      animation: pulse 1.5s ease-in-out infinite;
    }
    .pip-badge {
      margin-left: auto;
      padding: 2px 7px;
      border: 1px solid rgba(243, 200, 106, .35);
      border-radius: 20px;
      color: #f3c86a;
      background: rgba(243, 200, 106, .07);
      font-size: 8px;
      line-height: 1.5;
      letter-spacing: .03em;
      white-space: nowrap;
    }
    .pip-time {
      margin-top: 1px;
      color: #f3c86a;
      font-size: 34px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      line-height: 1.05;
      letter-spacing: .01em;
      text-shadow: 0 0 22px rgba(243, 200, 106, .16);
    }
    .pip-bar {
      height: 3px;
      margin: 8px 0 8px;
      overflow: hidden;
      border-radius: 8px;
      background: rgba(255,255,255,.08);
    }
    .pip-bar i {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, #f3c86a, #ffe8b4);
      box-shadow: 0 0 8px rgba(243, 200, 106, .4);
      transition: width .25s linear;
    }
    .pip-person { min-width: 0; }
    .pip-name {
      display: block;
      overflow: hidden;
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      line-height: 1.35;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pip-project {
      display: block;
      overflow: hidden;
      color: #9aa4ba;
      font-size: 9.5px;
      line-height: 1.45;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pip-tools {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 8px;
    }
    .pip-btn {
      height: 23px;
      padding: 0 8px;
      border: 1px solid rgba(255,255,255,.13);
      border-radius: 6px;
      color: #c4ccdc;
      background: rgba(255,255,255,.04);
      font-family: inherit;
      font-size: 9px;
      line-height: 1;
      cursor: pointer;
      white-space: nowrap;
    }
    .pip-btn:hover { border-color: rgba(243,200,106,.4); color: #fff; }
    .pip-btn.is-start {
      color: #1a1205;
      border-color: rgba(255, 233, 178, .62);
      background: linear-gradient(120deg, #f5d795, #f3c86a);
      font-weight: 700;
      box-shadow: 0 4px 12px -6px rgba(243, 200, 106, .55);
    }
    .pip-btn:disabled {
      opacity: .42;
      cursor: not-allowed;
    }
    .pip-state {
      margin-left: auto;
      color: #65e0c4;
      font-size: 8px;
      letter-spacing: .02em;
      white-space: nowrap;
    }
    body.low .pip-time { color: #ff8169; }
    body.low .pip-bar i { background: linear-gradient(90deg, #ff8169, #ffc0a9); }
    body.timeup .pip-time { animation: flash 1s steps(2, end) infinite; }
    @keyframes flash { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: .5; }
    }
  `;

  function pipMarkup() {
    return `
      <div class="pip-wrap">
        <div class="pip-head">
          <span class="pip-live"><i></i> 路演倒计时</span>
          <span class="pip-badge">已置顶</span>
        </div>
        <div class="pip-time" id="pipTime">05:00</div>
        <div class="pip-bar"><i id="pipBar"></i></div>
        <div class="pip-person">
          <strong class="pip-name" id="pipName">抽签中…</strong>
          <span class="pip-project" id="pipProject">即将揭晓</span>
        </div>
        <div class="pip-tools">
          <button class="pip-btn is-start" id="pipToggle" type="button">开始</button>
          <button class="pip-btn" id="pipAdd" type="button">+1 分钟</button>
          <span class="pip-state">置顶中</span>
        </div>
      </div>`;
  }

  function setPipUi() {
    const isOn = Boolean(pipWindow && !pipWindow.closed);
    el.pipBtn.textContent = isOn ? "已置顶" : "置顶";
    el.pipState.textContent = isOn
      ? "已置顶"
      : "documentPictureInPicture" in window
        ? "未置顶"
        : "此浏览器不支持置顶";
    el.pipState.classList.toggle("is-on", isOn);
    el.stagePipBtn.querySelector("span").textContent = isOn ? "已置顶" : "置顶计时";
    if (!el.timerWidget.hidden) el.stagePipBtn.hidden = false;
    updateWelcomeNote();
  }

  function renderPip() {
    if (!pipWindow || pipWindow.closed) return;
    try {
      const doc = pipWindow.document;
      const timeNode = doc.getElementById("pipTime");
      if (!timeNode) return;
      timeNode.textContent = formatTime(timer.remainingMs);
      doc.getElementById("pipBar").style.width = `${
        timer.totalMs > 0
          ? clamp((timer.remainingMs / timer.totalMs) * 100, 0, 100)
          : 0
      }%`;
      doc.getElementById("pipName").textContent = el.timerName.textContent;
      doc.getElementById("pipProject").textContent = el.timerProject.textContent;

      const label = timerLabel();
      const toggle = doc.getElementById("pipToggle");
      toggle.textContent = label;
      toggle.disabled = timerToggleDisabled();
      toggle.classList.toggle("is-start", label === "开始");

      doc.body.classList.toggle("low", timer.remainingMs > 0 && timer.remainingMs <= 60000);
      doc.body.classList.toggle("timeup", timer.timeUp);
    } catch (error) {
      console.warn("[PiP] 更新失败", error);
    }
  }

  function handlePipClosed() {
    pipWindow = null;
    setPipUi();
  }

  async function openPip(auto = false) {
    if (pipWindow && !pipWindow.closed) {
      try {
        pipWindow.focus();
      } catch (error) {
        /* ignore */
      }
      return true;
    }

    if (!("documentPictureInPicture" in window)) {
      setPipUi();
      if (!auto) {
        showToast("当前浏览器不支持置顶小窗，请使用 Chrome / Edge 116 及以上版本。", 4200);
      } else if (!pipWarned) {
        pipWarned = true;
        showToast("当前浏览器不支持置顶小窗，倒计时仍会显示在页面右上角。", 4200);
      }
      return false;
    }

    if (pipOpening) return false;
    pipOpening = true;

    try {
      const win = await window.documentPictureInPicture.requestWindow({
        width: 344,
        height: 172,
      });

      pipWindow = win;
      win.document.title = "路演计时";
      win.document.head.innerHTML = `<meta charset="utf-8"><title>路演计时</title><style>${PIP_CSS}</style>`;
      win.document.body.innerHTML = pipMarkup();

      const pipToggle = win.document.getElementById("pipToggle");
      const pipAdd = win.document.getElementById("pipAdd");
      pipToggle.addEventListener("click", toggleTimer);
      pipAdd.addEventListener("click", addMinute);
      win.addEventListener("pagehide", handlePipClosed);
      win.addEventListener("unload", handlePipClosed);

      setPipUi();
      renderPip();

      if (!auto) {
        showToast("置顶小窗已开启，可拖动到屏幕右上角。");
      }
      return true;
    } catch (error) {
      console.warn("[PiP] 开启失败", error);
      pipWindow = null;
      setPipUi();
      if (!auto) {
        showToast(
          error && error.name === "NotAllowedError"
            ? "置顶小窗需要一次点击操作，请再点一次「置顶」。"
            : "当前环境无法开启置顶小窗，请使用 Chrome / Edge 直接打开本页。",
          4200
        );
      } else if (!pipWarned) {
        pipWarned = true;
        showToast("置顶小窗未能开启，倒计时仍固定在页面右上角。可点击「置顶」重试。", 4600);
      }
      return false;
    } finally {
      pipOpening = false;
    }
  }

  function closePip() {
    if (pipWindow && !pipWindow.closed) {
      try {
        pipWindow.close();
      } catch (error) {
        /* ignore */
      }
    }
    pipWindow = null;
    setPipUi();
  }

  /* ---------------------------------------------------------
     音效
     --------------------------------------------------------- */
  function ensureAudio() {
    if (!state.settings.sound) return null;
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch (error) {
      return null;
    }
  }

  function playTone({ frequency = 880, duration = 0.06, type = "triangle", volume = 0.03, delay = 0 }) {
    if (!state.settings.sound) return;
    const context = ensureAudio();
    if (!context) return;

    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  let tickToggle = false;

  function playTick() {
    tickToggle = !tickToggle;
    playTone({
      frequency: tickToggle ? 860 : 760,
      duration: 0.035,
      type: "triangle",
      volume: 0.014,
    });
  }

  function playWinSound() {
    if (!state.settings.sound) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((frequency, index) => {
      playTone({
        frequency,
        duration: 0.5,
        type: index === notes.length - 1 ? "sine" : "triangle",
        volume: index === notes.length - 1 ? 0.05 : 0.035,
        delay: index * 0.095,
      });
    });
    playTone({ frequency: 1318.5, duration: 0.7, type: "sine", volume: 0.025, delay: 0.42 });
  }

  function playTimeUpSound() {
    [440, 392, 329.63].forEach((frequency, index) => {
      playTone({
        frequency,
        duration: 0.4,
        type: "sine",
        volume: 0.04,
        delay: index * 0.18,
      });
    });
  }

  /* ---------------------------------------------------------
     彩带
     --------------------------------------------------------- */
  function fireConfetti() {
    if (reducedMotion()) return;

    const canvas = el.confettiCanvas;
    const context = canvas.getContext("2d");
    if (!context) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = window.innerWidth;
    const height = window.innerHeight;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ["#f3c86a", "#ffe9b2", "#ff8169", "#65e0c4", "#fff5df", "#d9a7ff"];
    const count = window.innerWidth < 700 ? 110 : 175;

    confettiParticles = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.8 + Math.random() * 8.5;
      const originX = width * (0.5 + (Math.random() - 0.5) * 0.2);
      const originY = height * (0.37 + (Math.random() - 0.5) * 0.12);
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.4,
        gravity: 0.16 + Math.random() * 0.1,
        drag: 0.992,
        width: 3 + Math.random() * 6,
        height: 5 + Math.random() * 9,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.34,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0,
        ttl: 95 + Math.random() * 75,
        round: Math.random() < 0.28,
      };
    });

    if (confettiRaf) cancelAnimationFrame(confettiRaf);

    let previous = performance.now();

    const frame = (now) => {
      const delta = Math.min(2.4, (now - previous) / 16.667);
      previous = now;
      context.clearRect(0, 0, width, height);
      let alive = 0;

      confettiParticles.forEach((particle) => {
        if (particle.life > particle.ttl) return;
        alive += 1;
        particle.life += delta;
        particle.vy += particle.gravity * delta;
        particle.vx *= particle.drag;
        particle.vy *= particle.drag;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.vr * delta;

        const opacity = Math.max(0, 1 - particle.life / particle.ttl);
        context.save();
        context.globalAlpha = opacity;
        context.translate(particle.x, particle.y);
        context.rotate(particle.rotation);
        context.fillStyle = particle.color;
        if (particle.round) {
          context.beginPath();
          context.arc(0, 0, particle.width * 0.55, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillRect(
            -particle.width / 2,
            -particle.height / 2,
            particle.width,
            particle.height
          );
        }
        context.restore();
      });

      if (alive > 0) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        context.clearRect(0, 0, width, height);
        confettiParticles = [];
        confettiRaf = null;
      }
    };

    confettiRaf = requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------
     名单交互
     --------------------------------------------------------- */
  function findEntry(id) {
    return state.entries.find((entry) => entry.id === id);
  }

  function setImportProgress(text) {
    el.importProgress.textContent = text || "";
  }

  async function handleFiles(fileList) {
    if (importing) return;

    const files = Array.from(fileList || []).filter(
      (file) => file && typeof file.type === "string" && file.type.startsWith("image/")
    );

    if (!files.length) {
      showToast("请选择图片文件（JPG、PNG、WebP 等）");
      return;
    }

    const allDemo =
      state.entries.length > 0 &&
      state.entries.every((entry) => entry.demo);

    if (allDemo) {
      state.entries = [];
      state.drawn = [];
      state.lastWinnerId = null;
      resetStage();
    }

    importing = true;
    el.bulkUploadBtn.disabled = true;
    el.emptyUploadBtn.disabled = true;
    el.rosterBody.setAttribute("aria-busy", "true");

    const firstNewIndex = state.entries.length;
    let added = 0;
    let failed = 0;

    for (let index = 0; index < files.length; index += 1) {
      setImportProgress(`正在处理 ${index + 1} / ${files.length}`);
      try {
        const image = await compressImage(files[index]);
        const parsed = parseFilename(files[index].name);
        state.entries.push({
          id: uid(),
          name: parsed.name,
          project: parsed.project || "未命名作品",
          img: image,
          demo: false,
        });
        added += 1;
      } catch (error) {
        console.warn("[upload] 图片处理失败", files[index]?.name, error);
        failed += 1;
      }
    }

    importing = false;
    el.bulkUploadBtn.disabled = false;
    el.emptyUploadBtn.disabled = false;
    el.rosterBody.removeAttribute("aria-busy");
    setImportProgress("");

    renderRoster();
    updateDeck();
    updateStageMeta();
    scheduleSave();

    if (added) {
      const newRow = el.rosterList.querySelectorAll(".roster-row")[firstNewIndex];
      if (newRow) {
        window.setTimeout(() => {
          newRow.scrollIntoView({ block: "center", behavior: "smooth" });
        }, 80);
      }
    }

    if (added) {
      const missingNames = state.entries.filter(
        (entry) => !entry.name.trim() || !entry.project.trim()
      ).length;
      showToast(
        `已添加 ${added} 个作品${failed ? `，${failed} 张处理失败` : ""}${
          missingNames ? "。补全姓名和作品名称后即可抽签" : ""
        }`,
        4000
      );
    } else {
      showToast("图片处理失败，请换一张图片重试", 3600);
    }

    if (!state.entries.length) {
      updateStageMeta();
    }
  }

  function armClearButton() {
    if (clearArmed) {
      resetClearButton();
      clearAllEntries();
      return;
    }
    clearArmed = true;
    el.clearBtn.textContent = "再点一次确认";
    el.clearBtn.classList.add("is-armed");
    clearTimer = window.setTimeout(resetClearButton, 3200);
  }

  function resetClearButton() {
    window.clearTimeout(clearTimer);
    clearArmed = false;
    el.clearBtn.textContent = "清空名单";
    el.clearBtn.classList.remove("is-armed");
  }

  function clearAllEntries() {
    state.entries = [];
    state.drawn = [];
    state.lastWinnerId = null;
    resetStage();
    renderRoster();
    updateDeck();
    updateStageMeta();
    scheduleSave();
    showToast("名单已清空，可以重新上传作品图片");
  }

  function resetDrawnRecords() {
    state.drawn = [];
    state.lastWinnerId = null;
    resetStage();
    refreshDrawnBadges();
    updateStageMeta();
    scheduleSave();
    showToast("本轮抽签记录已重置");
  }

  function addBlankRow() {
    const entry = { id: uid(), name: "", project: "", img: null, demo: false };
    state.entries.push(entry);
    renderRoster();
    scheduleSave();
    updateStageMeta();
    window.requestAnimationFrame(() => {
      const row = el.rosterList.querySelector(`[data-id="${entry.id}"]`);
      const input = row ? row.querySelector(".row-name") : null;
      if (input) {
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    });
  }

  function loadDemoEntries() {
    const hasCustomEntries = state.entries.some((entry) => !entry.demo);
    if (hasCustomEntries) {
      const confirmed = window.confirm("载入示例会替换当前名单，确定继续吗？");
      if (!confirmed) return;
    }
    state.entries = createDemoEntries();
    state.drawn = [];
    state.lastWinnerId = null;
    resetStage();
    renderRoster();
    updateDeck();
    updateStageMeta();
    scheduleSave();
    showToast("已载入 6 位示例学员，可直接体验抽签");
  }

  /* ---------------------------------------------------------
     弹窗
     --------------------------------------------------------- */
  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal || !modal.hidden) {
      if (modal) modal.hidden = false;
      return;
    }

    el.rosterModal.hidden = true;
    el.settingsModal.hidden = true;
    modal.hidden = false;
    el.body.classList.add("modal-open");

    if (id === "rosterModal") {
      renderRoster();
    } else if (id === "settingsModal") {
      syncSettingsForm();
    }

    window.setTimeout(() => {
      const closeButton = modal.querySelector(".modal-close");
      if (closeButton) closeButton.focus({ preventScroll: true });
    }, 50);
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal || modal.hidden) return;
    modal.hidden = true;

    if (id === "rosterModal") resetClearButton();

    if (!isAnyModalOpen()) {
      el.body.classList.remove("modal-open");
    }
  }

  function closeAllModals() {
    closeModal("rosterModal");
    closeModal("settingsModal");
  }

  /* ---------------------------------------------------------
     全屏 / 键盘
     --------------------------------------------------------- */
  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      showToast("当前浏览器不支持全屏，请按 F11 使用浏览器全屏", 3200);
    }
  }

  document.addEventListener("fullscreenchange", () => {
    const isFullscreen = Boolean(document.fullscreenElement);
    el.fullscreenBtn.title = isFullscreen ? "退出全屏" : "全屏展示";
    el.fullscreenBtn.setAttribute("aria-label", el.fullscreenBtn.title);
  });

  /* ---------------------------------------------------------
     事件绑定
     --------------------------------------------------------- */
  function bindEvents() {
    el.drawBtn.addEventListener("click", handleDrawClick);
    el.stagePipBtn.addEventListener("click", () => openPip(false));
    el.pipBtn.addEventListener("click", () => {
      if (pipWindow && !pipWindow.closed) {
        try {
          pipWindow.focus();
        } catch (error) {
          /* ignore */
        }
      } else {
        openPip(false);
      }
    });
    el.timerToggle.addEventListener("click", toggleTimer);
    el.timerAdd.addEventListener("click", addMinute);
    el.timerFold.addEventListener("click", () => {
      const folded = el.timerWidget.classList.toggle("is-folded");
      el.timerFold.textContent = folded ? "+" : "−";
      el.timerFold.title = folded ? "展开倒计时" : "收起倒计时";
      el.timerFold.setAttribute("aria-label", el.timerFold.title);
    });

    el.soundBtn.addEventListener("click", () => {
      state.settings.sound = !state.settings.sound;
      applySoundState();
      syncSettingsForm();
      if (state.settings.sound) {
        ensureAudio();
        playTick();
      }
      scheduleSave();
    });

    el.rosterBtn.addEventListener("click", () => {
      if (state.busy) {
        showToast("抽签正在进行，请稍候再编辑名单");
        return;
      }
      openModal("rosterModal");
    });
    el.settingsBtn.addEventListener("click", () => openModal("settingsModal"));
    el.fullscreenBtn.addEventListener("click", toggleFullscreen);

    $$("[data-close]").forEach((button) => {
      button.addEventListener("click", () => closeModal(button.dataset.close));
    });

    el.bulkUploadBtn.addEventListener("click", () => el.bulkInput.click());
    el.emptyUploadBtn.addEventListener("click", () => el.bulkInput.click());
    el.bulkInput.addEventListener("change", () => {
      if (el.bulkInput.files && el.bulkInput.files.length) {
        handleFiles(el.bulkInput.files);
      }
      el.bulkInput.value = "";
    });

    el.rowImageInput.addEventListener("change", async () => {
      const file = el.rowImageInput.files && el.rowImageInput.files[0];
      const entry = activeRowId ? findEntry(activeRowId) : null;
      el.rowImageInput.value = "";

      if (!file || !entry) return;

      try {
        const image = await compressImage(file);
        entry.img = image;
        entry.demo = false;
        renderRoster();
        updateDeck();
        scheduleSave();
        showToast("作品图片已更新");
      } catch (error) {
        console.warn("[upload] 单张图片处理失败", error);
        showToast("图片处理失败，请换一张图片重试");
      } finally {
        activeRowId = null;
      }
    });

    el.addRowBtn.addEventListener("click", addBlankRow);
    el.demoBtn.addEventListener("click", loadDemoEntries);
    el.clearBtn.addEventListener("click", armClearButton);
    el.resetDrawnBtn.addEventListener("click", resetDrawnRecords);

    el.miaodaBtn.addEventListener("click", () => {
      el.miaodaPanel.hidden = !el.miaodaPanel.hidden;
      if (!el.miaodaPanel.hidden) {
        el.miaodaKeyword.focus();
      }
    });
    el.miaodaClose.addEventListener("click", () => {
      el.miaodaPanel.hidden = true;
    });
    el.miaodaSearchBtn.addEventListener("click", handleMiaodaSearch);
    el.miaodaKeyword.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        handleMiaodaSearch();
      }
    });

    if (el.miaodaFetchBtn) {
      el.miaodaFetchBtn.addEventListener("click", importMiaodaWorks);
    }
    if (el.miaodaImportBtn) {
      el.miaodaImportBtn.addEventListener("click", confirmMiaodaImport);
    }

    el.rosterList.addEventListener("click", (event) => {
      const actionButton = event.target.closest("[data-act]");
      if (!actionButton) return;
      const row = actionButton.closest(".roster-row");
      if (!row) return;
      const entry = findEntry(row.dataset.id);
      if (!entry) return;

      if (actionButton.dataset.act === "image") {
        activeRowId = entry.id;
        el.rowImageInput.value = "";
        el.rowImageInput.click();
        return;
      }

      if (actionButton.dataset.act === "delete") {
        state.entries = state.entries.filter((item) => item.id !== entry.id);
        state.drawn = state.drawn.filter((id) => id !== entry.id);
        if (state.lastWinnerId === entry.id) {
          state.lastWinnerId = null;
          resetStage();
        }
        renderRoster();
        updateDeck();
        updateStageMeta();
        scheduleSave();
        showToast(`已删除「${entry.name || entry.project || "未命名学员"}」`);
      }
    });

    el.rosterList.addEventListener("input", (event) => {
      const input = event.target.closest(".row-input");
      if (!input) return;
      const row = input.closest(".roster-row");
      if (!row) return;
      const entry = findEntry(row.dataset.id);
      if (!entry) return;
      const field = input.dataset.field;
      if (field !== "name" && field !== "project") return;

      entry[field] = input.value;
      entry.demo = false;
      input.classList.toggle("is-empty", !input.value.trim());
      row.classList.remove("is-missing");
      scheduleSave();
    });

    el.rosterBody.addEventListener("dragover", (event) => {
      if (!event.dataTransfer) return;
      const hasFiles = Array.from(event.dataTransfer.types || []).includes("Files");
      if (!hasFiles) return;
      event.preventDefault();
      el.rosterList.classList.add("is-dragging");
    });

    el.rosterBody.addEventListener("dragleave", (event) => {
      if (event.target === el.rosterBody || !el.rosterBody.contains(event.relatedTarget)) {
        el.rosterList.classList.remove("is-dragging");
      }
    });

    el.rosterBody.addEventListener("drop", (event) => {
      if (!event.dataTransfer || !event.dataTransfer.files.length) return;
      event.preventDefault();
      el.rosterList.classList.remove("is-dragging");
      handleFiles(event.dataTransfer.files);
    });

    el.settingTitle.addEventListener("input", () => {
      const value = el.settingTitle.value.slice(0, 30);
      state.settings.title = value;
      syncHeaderTitle();
      scheduleSave();
    });

    el.settingTitle.addEventListener("blur", () => {
      if (!el.settingTitle.value.trim()) {
        state.settings.title = DEFAULT_SETTINGS.title;
        el.settingTitle.value = DEFAULT_SETTINGS.title;
        syncHeaderTitle();
        scheduleSave();
      }
    });

    $$(".duration-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const minutes = clamp(Number(chip.dataset.minutes) || 5, 1, 60);
        state.settings.minutes = minutes;
        el.settingMinutes.value = String(minutes);
        $$(".duration-chip").forEach((item) => {
          item.classList.toggle("is-active", item === chip);
        });
        scheduleSave();
      });
    });

    el.settingMinutes.addEventListener("change", () => {
      const minutes = clamp(Math.round(Number(el.settingMinutes.value) || 5), 1, 60);
      state.settings.minutes = minutes;
      el.settingMinutes.value = String(minutes);
      $$(".duration-chip").forEach((chip) => {
        chip.classList.toggle("is-active", Number(chip.dataset.minutes) === minutes);
      });
      scheduleSave();
    });

    el.settingAutoPip.addEventListener("change", () => {
      state.settings.autoPip = el.settingAutoPip.checked;
      scheduleSave();
      if (state.settings.autoPip && !("documentPictureInPicture" in window)) {
        showToast("当前浏览器不支持置顶小窗，建议使用 Chrome / Edge。", 3800);
      }
    });

    el.settingAutoStart.addEventListener("change", () => {
      state.settings.autoStartTimer = el.settingAutoStart.checked;
      scheduleSave();
      showToast(
        state.settings.autoStartTimer
          ? "已开启自动计时：揭晓时自动开始"
          : "已关闭自动计时：抽中后点计时器「开始」"
      );
    });

    el.settingNoRepeat.addEventListener("change", () => {
      state.settings.noRepeat = el.settingNoRepeat.checked;
      updateStageMeta();
      scheduleSave();
    });

    el.settingSound.addEventListener("change", () => {
      state.settings.sound = el.settingSound.checked;
      applySoundState();
      if (state.settings.sound) {
        ensureAudio();
        playTick();
      }
      scheduleSave();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeAllModals();
        return;
      }

      const target = event.target;
      if (
        target &&
        (target.matches("input, textarea, select") || target.isContentEditable)
      ) {
        return;
      }
      if (target && target.closest("button")) return;
      if (isAnyModalOpen()) return;

      if (event.code === "Space") {
        event.preventDefault();
        handleDrawClick();
      } else if (event.code === "KeyF") {
        event.preventDefault();
        toggleFullscreen();
      }
    });

    window.addEventListener("resize", () => {
      if (confettiRaf) {
        cancelAnimationFrame(confettiRaf);
        confettiRaf = null;
        confettiParticles = [];
        const context = el.confettiCanvas.getContext("2d");
        if (context) context.clearRect(0, 0, el.confettiCanvas.width, el.confettiCanvas.height);
      }
    });

    window.addEventListener("pagehide", () => {
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
        persistNow();
      }
    });
  }

  /* ---------------------------------------------------------
     初始化
     --------------------------------------------------------- */
  async function init() {
    bindEvents();
    await loadState();
    applyAllSettings();
    renderRoster();
    updateDeck();
    updateStageMeta();
    clearPoster();
    setPipUi();

    el.drawBtn.disabled = false;
    el.timerWidget.hidden = true;
    el.stagePipBtn.hidden = true;

    if (!("documentPictureInPicture" in window)) {
      el.pipState.textContent = "此浏览器不支持置顶";
    }
  }

  /* ---------------------------------------------------------
     秒哒广场导入
     --------------------------------------------------------- */
  let miaodaData = [];
  let miaodaSelected = new Set();

  async function handleMiaodaSearch() {
    const keyword = el.miaodaKeyword.value.trim();
    if (!keyword) {
      showToast("请输入搜索关键字");
      el.miaodaKeyword.focus();
      return;
    }

    const searchUrl = `https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`;
    el.miaodaStatus.textContent = `正在打开秒哒广场搜索页…`;
    el.miaodaSearchBtn.disabled = true;

    try {
      if (window.bsk && typeof window.bsk.open === "function") {
        await window.bsk.open(searchUrl);
      } else if (window.open) {
        window.open(searchUrl, "_blank");
      }
      el.miaodaStatus.innerHTML = `已打开秒哒搜索页「<strong>${escapeHtml(keyword)}</strong>」。<br>等作品加载后，点击下方「导入秒哒作品」自动获取。`;
      el.miaodaSearchBtn.disabled = false;
    } catch (error) {
      console.error("[miaoda] 打开搜索页失败", error);
      el.miaodaStatus.textContent = "打开秒哒失败，请手动打开搜索页后点击下方按钮导入。";
      el.miaodaSearchBtn.disabled = false;
    }
  }

  async function importMiaodaWorks() {
    try {
      if (!window.bsk || typeof window.bsk.evaluate !== "function") {
        showToast("需要使用 BS 浏览器扩展来导入秒哒作品", 4000);
        return;
      }

      el.miaodaStatus.textContent = "正在获取秒哒作品列表…";

      const script = `
        (() => {
          const items = document.querySelectorAll('.work-item, .project-item, [class*="work"], [class*="project"]');
          if (!items.length) {
            const cards = document.querySelectorAll('.card, .item, [class*="card"]');
            return Array.from(cards).map(card => {
              const img = card.querySelector('img')?.src || '';
              const title = card.querySelector('h3, h4, .title, [class*="title"]')?.textContent?.trim() || '';
              const author = card.querySelector('.author, .name, [class*="author"]')?.textContent?.trim() || '';
              const id = card.dataset?.id || card.dataset?.workId || '';
              return { img, name: author || id, project: title, id };
            });
          }
          return Array.from(items).map(item => {
            const img = item.querySelector('img')?.src || '';
            const title = item.querySelector('h3, h4, .title, [class*="title"]')?.textContent?.trim() || '';
            const author = item.querySelector('.author, .name, [class*="author"]')?.textContent?.trim() || '';
            const id = item.dataset?.id || item.dataset?.workId || '';
            return { img, name: author || id, project: title, id };
          }).filter(item => item.img || item.project);
        })()
      `;

      const result = await window.bsk.evaluate({ script, unverified: true });

      if (!result || !result.value || !Array.isArray(result.value) || result.value.length === 0) {
        el.miaodaStatus.textContent = "未找到作品，请确保秒哒搜索页已加载完成。";
        return;
      }

      miaodaData = result.value;
      miaodaSelected = new Set();
      renderMiaodaList();
      el.miaodaStatus.textContent = `已获取 ${miaodaData.length} 个作品，请勾选要导入的。`;

    } catch (error) {
      console.error("[miaoda] 获取作品失败", error);
      el.miaodaStatus.textContent = "获取作品失败，请确保秒哒页面已加载。";
    }
  }

  function renderMiaodaList() {
    el.miaodaList.innerHTML = miaodaData.map((item, index) => {
      const selected = miaodaSelected.has(index);
      return `
        <div class="miaoda-item${selected ? " is-selected" : ""}" data-index="${index}">
          <div class="miaoda-thumb">
            ${item.img ? `<img src="${escapeHtml(item.img)}" alt="">` : ""}
          </div>
          <div class="miaoda-info">
            <div class="miaoda-name">${escapeHtml(item.name || item.id || "未知名")}</div>
            <div class="miaoda-project">${escapeHtml(item.project || "未知名")}</div>
          </div>
          <div class="miaoda-check">✓</div>
        </div>
      `;
    }).join("");

    el.miaodaList.querySelectorAll(".miaoda-item").forEach((item) => {
      item.addEventListener("click", () => {
        const index = parseInt(item.dataset.index, 10);
        if (miaodaSelected.has(index)) {
          miaodaSelected.delete(index);
          item.classList.remove("is-selected");
        } else {
          miaodaSelected.add(index);
          item.classList.add("is-selected");
        }
      });
    });
  }

  function confirmMiaodaImport() {
    if (miaodaSelected.size === 0) {
      showToast("请先勾选要导入的作品");
      return;
    }

    const newEntries = [];
    miaodaSelected.forEach((index) => {
      const item = miaodaData[index];
      if (item) {
        newEntries.push({
          id: uid(),
          name: item.name || item.id || "未知名",
          project: item.project || "未知名",
          img: item.img || null,
          demo: false,
        });
      }
    });

    state.entries = [...state.entries, ...newEntries];
    renderRoster();
    updateDeck();
    scheduleSave();

    el.miaodaPanel.hidden = true;
    el.miaodaList.innerHTML = "";
    miaodaData = [];
    miaodaSelected = new Set();

    showToast(`已导入 ${newEntries.length} 个作品`);
  }

  /* 如果需要使用自动化导入按钮，需要在 HTML 中添加这个按钮 */

  init();
})();
