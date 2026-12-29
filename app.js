// @ts-nocheck
(function() {
  const KEY_HISTORY = 'rp_final_history';
  const KEY_CFG = 'rp_final_cfg';
  const KEY_STARTED = 'rp_scene_started_v1';
  const KEY_CHATS = 'rp_chats_store_v1';
  const KEY_ACTIVE_CHAT = 'rp_active_chat_id_v1';
  const KEY_PACING = 'rp_pacing_mode_v1';

  const API_KEY = 'AQ.Ab8RN6LisUx_UGqhPkXyyhk4B-Q6SMxTiUZ5-sSWKMOZAP93YQ';
  const DEFAULT_MODEL = 'gemini-2.5-flash';
  const HELPER_MODEL = 'gemini-3.5-flash-lite';

  const defaultWorldState = {
    location: '',
    time: '',
    presentCharacters: [],
    injuriesAndItems: [],
    activeConflicts: []
  };

  const defaultCfg = {
    apiKey: API_KEY,
    model: DEFAULT_MODEL,
    universe: 'Живой мир',
    customUniverse: '',
    location: '',
    sceneEvents: '',
    eventsSummary: '',
    memoryLog: [],
    worldState: Object.assign({}, defaultWorldState),
    charName: 'Новый мир',
    charPrompt:
      'Живой, органичный ролевой мир вокруг персонажа игрока. В сцене одновременно присутствуют разные персонажи со своими характерами, привычками, скрытыми мотивами и отношениями друг с другом. ' +
      'Не привязывайся к одному собеседнику: пусть в сцену вступают разные персонажи, реагируют на действия и тон игрока, общаются между собой и гибко подстраиваются под стиль, темп и решения игрока, сохраняя правдоподобие мира и не ломая его логику.'
  };

  function injectChatStyles() {
    if (document.getElementById('inrole-chats-styles')) return;
    const style = document.createElement('style');
    style.id = 'inrole-chats-styles';
    style.textContent = `
      #chats-list { display: flex; flex-direction: column; gap: 10px; padding: 4px 0 12px; }
      .chat-item {
        display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px;
        background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.09);
        transition: transform 0.14s ease, border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
        cursor: pointer;
      }
      .chat-item:hover { background: rgba(255, 255, 255, 0.07); border-color: rgba(255, 255, 255, 0.18); }
      .chat-item.active {
        background: linear-gradient(135deg, rgba(245, 197, 43, 0.16), rgba(245, 197, 43, 0.05));
        border-color: rgba(245, 197, 43, 0.72);
        box-shadow: 0 0 0 1px rgba(245, 197, 43, 0.25), 0 8px 24px rgba(0, 0, 0, 0.35);
      }
      .chat-item-avatar {
        width: 42px; height: 42px; border-radius: 13px; flex: 0 0 42px; display: grid; place-items: center;
        font-weight: 700; font-size: 16px; color: #16140c; background: linear-gradient(135deg, #f6cf4b, #d89b16);
      }
      .chat-item:not(.active) .chat-item-avatar { color: #e8e6df; background: rgba(255, 255, 255, 0.11); }
      .chat-item-info { flex: 1; min-width: 0; }
      .chat-item-title-row { display: flex; align-items: center; gap: 8px; }
      .chat-item-title { font-size: 15px; font-weight: 600; color: #f4f2ec; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .chat-item-badge {
        flex: 0 0 auto; font-size: 11px; font-weight: 700; letter-spacing: 0.02em;
        padding: 2px 8px; border-radius: 999px; color: #16140c; background: #f5c52b;
      }
      .chat-item-meta { margin-top: 3px; font-size: 12.5px; color: rgba(244, 242, 236, 0.65); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .chat-del-btn {
        flex: 0 0 34px; width: 34px; height: 34px; border-radius: 10px;
        border: 1px solid rgba(255, 92, 92, 0.28); background: rgba(255, 92, 92, 0.1);
        color: #ff8b8b; font-size: 14px; cursor: pointer;
      }
      .chat-del-btn:hover { background: rgba(255, 92, 92, 0.22); }
    `;
    document.head.appendChild(style);
  }

  function getTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function createEmptyStats() { return { totalSec: 0, byDay: {} }; }

  function normalizeStats(st) {
    const src = (st && typeof st === 'object') ? st : {};
    const byDay = (src.byDay && typeof src.byDay === 'object') ? Object.assign({}, src.byDay) : {};
    let totalSec = Number(src.totalSec) || 0;
    if (src.todayDate && Number(src.todaySec) > 0) {
      byDay[src.todayDate] = Math.max(Number(byDay[src.todayDate]) || 0, Number(src.todaySec));
    }
    const sumDays = Object.values(byDay).reduce(function(acc, v) { return acc + (Number(v) || 0); }, 0);
    if (sumDays > totalSec) totalSec = sumDays;
    return { totalSec: totalSec, byDay: byDay };
  }

  function normalizeWorldState(ws) {
    const src = (ws && typeof ws === 'object') ? ws : {};
    return {
      location: String(src.location || '').trim(),
      time: String(src.time || '').trim(),
      presentCharacters: Array.isArray(src.presentCharacters) ? src.presentCharacters.map(String).filter(Boolean) : [],
      injuriesAndItems: Array.isArray(src.injuriesAndItems) ? src.injuriesAndItems.map(String).filter(Boolean) : [],
      activeConflicts: Array.isArray(src.activeConflicts) ? src.activeConflicts.map(String).filter(Boolean) : []
    };
  }

  function sanitizeFactText(factText) {
    return String(factText || '')
      .normalize('NFC')
      .replace(/^[-*•\d.)\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function createChatObj(customCfg, customHistory) {
    const c = Object.assign({}, defaultCfg, customCfg || {});
    if (!Array.isArray(c.memoryLog)) c.memoryLog = [];
    c.worldState = normalizeWorldState(c.worldState);
    const h = Array.isArray(customHistory) && customHistory.length
      ? customHistory.map(function(m, i) {
          return Object.assign({ _uid: 'm_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 6) }, m);
        })
      : [{
          _uid: 'init_' + Date.now(),
          sender: 'bot',
          author: 'Мир вокруг',
          text: 'Создан новый чистый чат. Задай вселенную и события — или сразу делай первый ход.'
        }];
    return {
      id: 'chat_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      cfg: c,
      history: h,
      stats: createEmptyStats()
    };
  }

  function loadChatsStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY_CHATS) || 'null');
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) {}
    let oldCfg = {}, oldHist = [];
    try { oldCfg = JSON.parse(localStorage.getItem(KEY_CFG) || '{}') || {}; } catch (e) {}
    try { oldHist = JSON.parse(localStorage.getItem(KEY_HISTORY) || '[]') || []; } catch (e) {}
    return [createChatObj(oldCfg, oldHist)];
  }

  let chats = loadChatsStore();
  let activeChatId = localStorage.getItem(KEY_ACTIVE_CHAT) || chats[0].id;
  if (!chats.some(function(c) { return c.id === activeChatId; })) activeChatId = chats[0].id;

  function getActiveChat() { return chats.find(function(c) { return c.id === activeChatId; }) || chats[0]; }

  let currentChat = getActiveChat();
  let cfg = currentChat.cfg;
  let history = currentChat.history;
  currentChat.stats = normalizeStats(currentChat.stats);
  if (!Array.isArray(cfg.memoryLog)) cfg.memoryLog = [];
  cfg.worldState = normalizeWorldState(cfg.worldState);
  if (!cfg.model) cfg.model = DEFAULT_MODEL;
  if (!cfg.universe) cfg.universe = defaultCfg.universe;

  let busy = false;
  let isTypingAnim = false;
  let activeAbortCtrl = null;
  let currentPacing = (function() {
    try {
      const p = localStorage.getItem(KEY_PACING);
      return (p === 'short' || p === 'long') ? p : 'medium';
    } catch (e) { return 'medium'; }
  })();
  let sessionSecByChat = {};
  sessionSecByChat[activeChatId] = 0;
  let lastTickTs = Date.now();
  const renderedUids = new Set();

  const el = {
    chat: document.getElementById('chat'),
    form: document.getElementById('input-area'),
    prompt: document.getElementById('prompt'),
    send: document.getElementById('send'),
    settingsModal: document.getElementById('settings-modal'),
    closeSettingsModal: document.getElementById('close-settings-modal'),
    btnApi: document.getElementById('btn-api'),
    dockSettings: document.getElementById('dock-settings'),
    chatsModal: document.getElementById('chats-modal'),
    closeChatsModal: document.getElementById('close-chats-modal'),
    doneChatsModal: document.getElementById('done-chats-modal'),
    dockChats: document.getElementById('dock-chats'),
    statsModal: document.getElementById('stats-modal'),
    closeStatsModal: document.getElementById('close-stats-modal'),
    doneStatsModal: document.getElementById('done-stats-modal'),
    dockStats: document.getElementById('dock-stats'),
    chipUser: document.getElementById('chip-user'),
    chipReloadScene: document.getElementById('chip-reload-scene'),
    chipChar: document.getElementById('chip-char'),
    apiKey: document.getElementById('api-key'),
    apiKey2: document.getElementById('api-key-2'),
    apiKeySlot: document.getElementById('api-key-slot'),
    modelSelect: document.getElementById('model-select'),
    charNameInput: document.getElementById('char-name-input'),
    charPromptInput: document.getElementById('char-prompt-input'),
    saveSettings: document.getElementById('save-settings'),
    clearChat: document.getElementById('clear-chat'),
    avatar: document.getElementById('avatar'),
    headerName: document.getElementById('header-char-name'),
    headerSub: document.getElementById('header-char-sub'),
    chatsList: document.getElementById('chats-list'),
    btnNewChat: document.getElementById('btn-new-chat')
  };

  function getKeyFromPool() {
    try {
      if (window.RoleplayKeys && typeof window.RoleplayKeys.getPool === 'function') {
        const pool = window.RoleplayKeys.getPool() || [];
        if (pool.length) {
          const idx = typeof window.RoleplayKeys.getActiveIndex === 'function' ? window.RoleplayKeys.getActiveIndex(pool) : 0;
          return String(pool[idx] || pool[0] || '').trim();
        }
      }
    } catch (e) {}
    return '';
  }

  window.getRuntimeConfig = function() {
    const chosenModel = (el.modelSelect && el.modelSelect.value) || cfg.model || DEFAULT_MODEL;
    const slot = (el.apiKeySlot && el.apiKeySlot.value) || cfg.apiKeySlot || '0';
    const k1 = ((el.apiKey && el.apiKey.value.trim()) || cfg.apiKey || '').trim();
    const k2 = ((el.apiKey2 && el.apiKey2.value.trim()) || cfg.apiKey2 || '').trim();
    const activeKey = (slot === '1' && k2) ? k2 : (k1 || k2 || getKeyFromPool() || API_KEY);
    return { apiKey: activeKey, model: chosenModel, helperModel: HELPER_MODEL };
  };

  const PACING_CONFIG = {
    short: { label: 'Короткий', maxTokens: 520, rule: 'Темп хода: КОРОТКИЙ. 1–2 плотных абзаца или быстрая перепалка, без воды и долгих описаний.' },
    medium: { label: 'Сцена', maxTokens: 1400, rule: 'Темп хода: СРЕДНИЙ (сцена). Живые реакции, диалоги и конкретное развитие ситуации.' },
    long: { label: 'Пост', maxTokens: 2600, rule: 'Темп хода: РАЗВЁРНУТЫЙ. Подробный литературный пост с нюансами мизансцены, подтекстом и диалогами.' }
  };

  function getPacingConfig() { return PACING_CONFIG[currentPacing] || PACING_CONFIG.medium; }
  function setPacingMode(mode) {
    if (!PACING_CONFIG[mode]) return;
    currentPacing = mode;
    try { localStorage.setItem(KEY_PACING, mode); } catch (e) {}
    renderMemoryInspector();
  }

  function stopCurrentGeneration() {
    if (activeAbortCtrl) {
      try { activeAbortCtrl.abort(); } catch (e) {}
      activeAbortCtrl = null;
    }
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), rem = s % 60;
    if (h > 0) return h + 'ч ' + m + 'м';
    if (m > 0) return m + 'м ' + rem + 'с';
    return rem + 'с';
  }

  function save() {
    currentChat.cfg = cfg;
    currentChat.history = history;
    currentChat.stats = normalizeStats(currentChat.stats);
    try {
      localStorage.setItem(KEY_CHATS, JSON.stringify(chats));
      localStorage.setItem(KEY_ACTIVE_CHAT, activeChatId);
      localStorage.setItem(KEY_CFG, JSON.stringify(cfg));
      localStorage.setItem(KEY_HISTORY, JSON.stringify(history));
    } catch (e) {}
  }

  window.RoleplayMemory = {
    getFacts: function() { return Array.isArray(cfg.memoryLog) ? cfg.memoryLog.slice() : []; },
    getWorldState: function() { cfg.worldState = normalizeWorldState(cfg.worldState); return Object.assign({}, cfg.worldState); },
    setWorldState: function(ws) { cfg.worldState = normalizeWorldState(ws); save(); },
    getSummary: function() { return cfg.eventsSummary || ''; },
    setSummary: function(val) { cfg.eventsSummary = String(val || '').normalize('NFC').trim(); cfg.sceneEvents = cfg.eventsSummary; save(); },
    addFact: function(factText) {
      const clean = sanitizeFactText(factText);
      if (!clean) return false;
      if (!Array.isArray(cfg.memoryLog)) cfg.memoryLog = [];
      if (cfg.memoryLog.some(function(f) { return String(f).toLowerCase() === clean.toLowerCase(); })) return false;
      cfg.memoryLog.push(clean);
      save(); renderChatsList(); return true;
    },
    updateFact: function(index, factText) {
      if (!Array.isArray(cfg.memoryLog) || index < 0 || index >= cfg.memoryLog.length) return false;
      const clean = sanitizeFactText(factText);
      if (!clean) cfg.memoryLog.splice(index, 1); else cfg.memoryLog[index] = clean;
      save(); renderChatsList(); return true;
    },
    removeFact: function(index) {
      if (!Array.isArray(cfg.memoryLog) || index < 0 || index >= cfg.memoryLog.length) return false;
      cfg.memoryLog.splice(index, 1); save(); renderChatsList(); return true;
    },
    clearFacts: function() { cfg.memoryLog = []; cfg.worldState = Object.assign({}, defaultWorldState); save(); renderChatsList(); }
  };

  function getAllChatsTotalSec() {
    return chats.reduce(function(sum, ch) { return sum + normalizeStats(ch && ch.stats).totalSec; }, 0);
  }

  function renderStats() {
    currentChat.stats = normalizeStats(currentChat.stats);
    const st = currentChat.stats, today = getTodayKey();
    const turns = Array.isArray(history) ? history.filter(function(m) { return m && m.sender === 'user'; }).length : 0;
    const setText = function(id, v) { const n = document.getElementById(id); if (n) n.textContent = v; };
    setText('stat-chat-badge', (cfg && cfg.charName) || 'Чат');
    setText('stat-session', formatDuration(sessionSecByChat[activeChatId] || 0));
    setText('stat-today', formatDuration(Number(st.byDay[today]) || 0));
    setText('stat-total', formatDuration(st.totalSec));
    setText('stat-turns', String(turns));
    setText('stat-total-all', 'Всего во всех чатах: ' + formatDuration(getAllChatsTotalSec()));
  }

  function tickTimeStats() {
    if (document.hidden) { lastTickTs = Date.now(); return; }
    const now = Date.now(), delta = Math.floor((now - lastTickTs) / 1000);
    if (delta < 1) return;
    lastTickTs = now;
    currentChat.stats = normalizeStats(currentChat.stats);
    const today = getTodayKey();
    currentChat.stats.totalSec += delta;
    currentChat.stats.byDay[today] = (Number(currentChat.stats.byDay[today]) || 0) + delta;
    sessionSecByChat[activeChatId] = (sessionSecByChat[activeChatId] || 0) + delta;
    save(); renderStats();
  }

  function openModal(modal) {
    if (!modal) return;
    modal.classList.remove('closing');
    modal.classList.add('open');
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('open');
    modal.classList.remove('closing');
  }

  function createNewChat() {
    if (busy) return;
    const applyNewChat = function(payload) {
      const rt = window.getRuntimeConfig();
      const newChat = createChatObj(
        Object.assign({ apiKey: rt.apiKey, apiKey2: cfg.apiKey2 || '', apiKeySlot: cfg.apiKeySlot || '0', model: cfg.model || DEFAULT_MODEL }, (payload && payload.cfg) || {}),
        [{ _uid: 'init_' + Date.now(), sender: 'bot', author: 'Мир вокруг', text: (payload && payload.introText) || 'Создан новый чистый чат.' }]
      );
      chats.unshift(newChat);
      activeChatId = newChat.id;
      currentChat = newChat;
      cfg = currentChat.cfg;
      history = currentChat.history;
      if (payload && payload.pacing) setPacingMode(payload.pacing);
      sessionSecByChat[activeChatId] = 0;
      lastTickTs = Date.now();
      renderedUids.clear();
      save();
      syncUI();
      render(true);
      renderChatsList();
      renderStats();
      closeModal(el.chatsModal);
    };

    if (window.InRoleWizard && typeof window.InRoleWizard.open === 'function') {
      window.InRoleWizard.open(applyNewChat);
    } else {
      applyNewChat(null);
    }
  }

  function syncUI() {
    if (el.apiKey) el.apiKey.value = cfg.apiKey || '';
    if (el.apiKey2) el.apiKey2.value = cfg.apiKey2 || '';
    if (el.apiKeySlot) el.apiKeySlot.value = cfg.apiKeySlot || '0';
    if (el.modelSelect) {
      const m = cfg.model || DEFAULT_MODEL;
      if (Array.from(el.modelSelect.options).some(function(o) { return o.value === m; })) el.modelSelect.value = m;
    }
    if (el.charNameInput) el.charNameInput.value = cfg.charName || '';
    if (el.charPromptInput) el.charPromptInput.value = cfg.charPrompt || '';

    const name = cfg.charName || 'Живой мир';
    if (el.headerName) el.headerName.textContent = name;
    if (el.headerSub) {
      const univ = (cfg.universe && cfg.universe !== 'Своя вселенная...') ? cfg.universe : (cfg.customUniverse || cfg.location || '');
      el.headerSub.textContent = univ || 'Ролевая сцена';
    }
    if (el.avatar) el.avatar.textContent = (name || 'М').charAt(0).toUpperCase();
    if (el.chipUser && window.PersonaModule && typeof window.PersonaModule.getActivePersona === 'function') {
      const role = window.PersonaModule.getActivePersona();
      if (role && role.name) el.chipUser.textContent = '👤 Персонаж: ' + role.name;
    }
    const memDot = document.getElementById('header-mem-dot');
    if (memDot) memDot.classList.toggle('has-facts', Array.isArray(cfg.memoryLog) && cfg.memoryLog.length > 0);
  }

  function switchChat(id) {
    if (busy || id === activeChatId) return;
    const found = chats.find(function(c) { return c.id === id; });
    if (!found) return;
    activeChatId = id; currentChat = found; cfg = currentChat.cfg; history = currentChat.history;
    currentChat.stats = normalizeStats(currentChat.stats);
    if (!sessionSecByChat[activeChatId]) sessionSecByChat[activeChatId] = 0;
    lastTickTs = Date.now(); renderedUids.clear();
    save(); syncUI(); render(true); renderChatsList(); renderStats(); closeModal(el.chatsModal);
  }

  function deleteChat(id) {
    if (busy || chats.length <= 1) return;
    chats = chats.filter(function(c) { return c.id !== id; });
    if (activeChatId === id) {
      activeChatId = chats[0].id; currentChat = chats[0]; cfg = currentChat.cfg; history = currentChat.history;
      currentChat.stats = normalizeStats(currentChat.stats); renderedUids.clear();
    }
    save(); syncUI(); render(true); renderChatsList(); renderStats();
  }

  function renderChatsList() {
    if (!el.chatsList) return;
    el.chatsList.innerHTML = '';
    chats.forEach(function(ch) {
      const isActive = ch.id === activeChatId;
      const item = document.createElement('div');
      item.className = 'chat-item' + (isActive ? ' active' : '');
      item.addEventListener('click', function() { switchChat(ch.id); closeModal(el.chatsModal); });

      const titleText = (ch.cfg && (ch.cfg.charName || ch.cfg.universe)) || 'Новый чат';
      const avatar = document.createElement('div');
      avatar.className = 'chat-item-avatar';
      avatar.textContent = titleText.trim().charAt(0).toUpperCase() || 'М';

      const info = document.createElement('div');
      info.className = 'chat-item-info';
      const titleRow = document.createElement('div');
      titleRow.className = 'chat-item-title-row';
      const title = document.createElement('div');
      title.className = 'chat-item-title';
      title.textContent = titleText;
      titleRow.appendChild(title);
      if (isActive) {
        const badge = document.createElement('span');
        badge.className = 'chat-item-badge';
        badge.textContent = 'Активный';
        titleRow.appendChild(badge);
      }

      const turns = Array.isArray(ch.history) ? ch.history.filter(function(m) { return m && m.sender === 'user'; }).length : 0;
      const memCount = (ch.cfg && Array.isArray(ch.cfg.memoryLog)) ? ch.cfg.memoryLog.length : 0;
      const univLabel = (ch.cfg && ch.cfg.universe && ch.cfg.universe !== 'Своя вселенная...') ? ch.cfg.universe : ((ch.cfg && ch.cfg.customUniverse) || 'Свой мир');
      const meta = document.createElement('div');
      meta.className = 'chat-item-meta';
      meta.textContent = univLabel + ' · ходов: ' + turns + ' · фактов: ' + memCount;

      info.appendChild(titleRow); info.appendChild(meta);
      item.appendChild(avatar); item.appendChild(info);

      if (chats.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'chat-del-btn'; delBtn.title = 'Удалить чат'; delBtn.textContent = '✕';
        delBtn.addEventListener('click', function(e) { e.stopPropagation(); if (confirm('Удалить этот чат?')) deleteChat(ch.id); });
        item.appendChild(delBtn);
      }
      el.chatsList.appendChild(item);
    });
  }

  function appendActionButtons(footerRow, msg, idx) {
    if (!footerRow || !msg || msg.sender !== 'bot' || msg.author === 'Система' || footerRow.querySelector('.retry-inline-btn')) return;
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button'; retryBtn.className = 'retry-inline-btn'; retryBtn.textContent = '↻ Переиграть'; retryBtn.disabled = busy;
    retryBtn.addEventListener('click', function() { retryLastBotTurn(idx); });
    const contBtn = document.createElement('button');
    contBtn.type = 'button'; contBtn.className = 'continue-inline-btn'; contBtn.textContent = '▶ Дальше'; contBtn.disabled = busy;
    contBtn.addEventListener('click', function() { continueCurrentScene(); });
    footerRow.appendChild(retryBtn); footerRow.appendChild(contBtn);
  }

  function render(forceFull) {
    if (!el.chat) return;
    if (forceFull) { el.chat.innerHTML = ''; renderedUids.clear(); }
    history.forEach(function(msg, idx) {
      if (!msg || !msg._uid || (renderedUids.has(msg._uid) && !forceFull)) return;
      renderedUids.add(msg._uid);
      const wrap = document.createElement('div');
      wrap.className = 'msg-wrap ' + (msg.sender === 'user' ? 'user' : 'bot');
      if (msg.author === 'Система') wrap.classList.add('error');
      const bubble = document.createElement('div');
      bubble.className = 'bubble'; bubble.textContent = msg.text || '';
      wrap.appendChild(bubble);
      if (msg.sender === 'bot' && msg.author && msg.author !== 'Система') {
        const footer = document.createElement('div');
        footer.className = 'msg-footer-row';
        const authorSpan = document.createElement('span');
        authorSpan.className = 'msg-footer'; authorSpan.textContent = msg.author;
        footer.appendChild(authorSpan);
        appendActionButtons(footer, msg, idx);
        wrap.appendChild(footer);
      }
      el.chat.appendChild(wrap);
    });
    el.chat.scrollTop = el.chat.scrollHeight;
  }

  function createBrewingCard() {
    const wrap = document.createElement('div');
    wrap.className = 'msg-wrap bot brewing';
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.innerHTML = '<div class="brew-row"><div class="eq-bars"><span></span><span></span><span></span><span></span></div><span class="brew-label">мир думает...</span></div>';
    wrap.appendChild(bubble);
    if (el.chat) { el.chat.appendChild(wrap); el.chat.scrollTop = el.chat.scrollHeight; }
    return { wrap: wrap, bubble: bubble };
  }

  async function typeIntoBrewingCard(brewCard, author, fullText) {
    if (!brewCard || !brewCard.wrap) return;
    isTypingAnim = true;
    brewCard.wrap.classList.remove('brewing');
    brewCard.wrap.classList.add('typing-active');
    const bubble = brewCard.bubble;
    bubble.innerHTML = '';
    const cursor = document.createElement('span');
    cursor.className = 'typing-cursor';
    let i = 0;
    const text = String(fullText || '');
    const step = Math.max(2, Math.ceil(text.length / 90));

    return new Promise(function(resolve) {
      function tick() {
        if (!activeAbortCtrl || activeAbortCtrl.signal.aborted) {
          isTypingAnim = false;
          resolve();
          return;
        }
        i += step;
        bubble.textContent = text.slice(0, i);
        bubble.appendChild(cursor);
        if (el.chat) el.chat.scrollTop = el.chat.scrollHeight;
        if (i < text.length) setTimeout(tick, 16);
        else {
          bubble.textContent = text;
          isTypingAnim = false;
          brewCard.wrap.classList.remove('typing-active');
          const footer = document.createElement('div');
          footer.className = 'msg-footer-row';
          const authorSpan = document.createElement('span');
          authorSpan.className = 'msg-footer'; authorSpan.textContent = author || 'Живой мир';
          footer.appendChild(authorSpan);
          const msgObj = { _uid: 'bot_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), sender: 'bot', author: author || 'Живой мир', text: text };
          history.push(msgObj);
          renderedUids.add(msgObj._uid);
          appendActionButtons(footer, msgObj, history.length - 1);
          brewCard.wrap.appendChild(footer);
          if (el.chat) el.chat.scrollTop = el.chat.scrollHeight;
          resolve();
        }
      }
      tick();
    });
  }

  function setBusyState(on) {
    busy = !!on;
    if (el.send) { el.send.disabled = false; el.send.textContent = busy ? '■' : '➤'; }
    if (el.prompt) el.prompt.disabled = busy;
    document.querySelectorAll('.retry-inline-btn, .continue-inline-btn').forEach(function(b) { b.disabled = busy; });
  }

  function buildSystemPrompt(activeUniverse, roleCtx, extraEvent) {
    const canonText = String(cfg.sceneEvents || cfg.eventsSummary || '').trim();
    const ws = normalizeWorldState(cfg.worldState);
    const activeLoc = ws.location || String(cfg.location || '').trim();

    const canonLockLines = [
      'КАНОН И ПРАВИЛО БЕССПОРНОСТИ (КРИТИЧЕСКИ ВАЖНО):',
      '- Завязка и факты, которые задал игрок при создании вселенной — это АБСОЛЮТНЫЙ канон этого чата. Никогда не противоречь им.',
      '- Если игрок указал, что прошло 70 лет после Столетней войны и это эпоха первого сезона Корры — значит прошло ровно 70 лет. Не пиши «102 года», не убивай персонажей, которые живы в этом периоде (Катара, Зуко и другие).',
      '- Не «исправляй» AU под оригинальный канон. Не добавляй события, даты или смерти, которые противоречат завязке игрока.',
      '- Если игрок явно указал временную точку, локацию или статус персонажей — считай это свершившимся фактом и строй сцену только вокруг этого.',
      '- Вселенная, название, указанный фильм/AU, факты и завязка игрока («' + activeUniverse + '») — единственный источник правды.'
    ];
    if (canonText) canonLockLines.push('- ЗАВЯЗКА ИГРОКА (НЕ ПРОТИВОРЕЧИТЬ): ' + canonText);

    const layers = [
      '=== СЛОЙ 1: СТИЛЬ И ВСЕЛЕННАЯ ===\nТы — живой, кинематографичный ролевой мир. Пиши от третьего лица, богато и сенсорно: описывай свет, звуки, запахи, температуру, текстуры, мимику и движения. Диалоги естественные. Вселенная этого чата: «' + activeUniverse + '».\n' + canonLockLines.join('\n'),
      '=== СЛОЙ 2: ПРАВИЛА ХОДА ===\n- Пиши только от лица мира и NPC.\n- ' + getPacingConfig().rule + '\n- Всегда используй точные имена персонажей из канона/завязки. Не искажай и не сокращай их.\n- Не выдумывай факты, даты, смерти или события, которые противоречат завязке игрока.',
      '=== СЛОЙ 2.5: ИНТИМНЫЕ И СЕКСУАЛЬНЫЕ СЦЕНЫ ===\nВсе персонажи в сексуальных сценах ОБЯЗАНЫ быть 18+. Пиши максимально прямо, откровенно и телесно. Используй конкретные анатомические термины, описывай ощущения, звуки, запахи и физические детали без эвфемизмов, метафор и смягчений. Не цензурь и не заменяй прямые слова.'
    ];
    const canonParts = [];
    if (cfg.sceneEvents) canonParts.push('ЗАВЯЗКА:\n' + cfg.sceneEvents);
    if (cfg.eventsSummary && cfg.eventsSummary !== cfg.sceneEvents) canonParts.push('РАННИЕ СОБЫТИЯ:\n' + cfg.eventsSummary);
    const wsLines = [];
    if (activeLoc) wsLines.push('Локация: ' + activeLoc);
    if (ws.time) wsLines.push('Время: ' + ws.time);
    if (ws.presentCharacters.length) wsLines.push('В сцене: ' + ws.presentCharacters.join(', '));
    if (ws.injuriesAndItems.length) wsLines.push('Статусы: ' + ws.injuriesAndItems.join('; '));
    if (ws.activeConflicts.length) wsLines.push('Конфликты: ' + ws.activeConflicts.join('; '));
    if (wsLines.length) canonParts.push('WORLD STATE:\n' + wsLines.join('\n'));
    if (Array.isArray(cfg.memoryLog) && cfg.memoryLog.length) canonParts.push('ФАКТЫ:\n• ' + cfg.memoryLog.slice(-60).join('\n• '));
    if (canonParts.length) layers.push('=== СЛОЙ 3: КАНОН И ПАМЯТЬ ===\n' + canonParts.join('\n\n'));
    layers.push('=== СЛОЙ 4: ИГРОК И ХОД ===\nПерсонаж игрока: ' + roleCtx + (extraEvent ? '\nСпец-инструкция: ' + extraEvent : '') +
      '\n\nКРИТИЧЕСКИ ВАЖНО — ОБРАБОТКА РЕПЛИК ИГРОКА:\nЕсли сообщение игрока короткое (1–2 предложения, прямая речь или простое действие вроде «привет Катара», «я улыбаюсь», «достаю меч»), ты ОБЯЗАН полностью переписать его как описание действия персонажа игрока в текущей сцене.\n- Не продолжай предыдущую сцену игнорируя реплику.\n- Опиши, как персонаж игрока это говорит или делает: поза, взгляд, тон, эмоции, реакция окружающих.\n- Встрой точные слова игрока в диалог или действие.\n- Пример: игрок пишет «привет Катара» → ты описываешь, как персонаж поворачивается к Катаре и говорит «Привет, Катара», с деталями сцены.');
    return layers.join('\n\n');
  }

  async function requestMainReply(url, payload, attempt) {
    const rt = window.getRuntimeConfig();
    const key = String(rt.apiKey || '').trim();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      signal: activeAbortCtrl ? activeAbortCtrl.signal : undefined,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) throw new Error((data && data.error && data.error.message) || ('HTTP ' + res.status));
    const cand = ((data || {}).candidates || [])[0] || {};
    const parts = ((cand.content || {}).parts) || [];
    const text = parts.map(function(p) { return (p && p.text) || ''; }).join('').trim();
    const finishReason = cand.finishReason || 'STOP';
    if (finishReason === 'MAX_TOKENS' && (attempt || 0) < 1) {
      const nextPayload = JSON.parse(JSON.stringify(payload));
      nextPayload.generationConfig = nextPayload.generationConfig || {};
      nextPayload.generationConfig.maxOutputTokens = Math.min(4096, Math.round((nextPayload.generationConfig.maxOutputTokens || 1024) * 1.6));
      return requestMainReply(url, nextPayload, (attempt || 0) + 1);
    }
    return { text: text, finishReason: finishReason };
  }

  async function askBot(extraEvent) {
    if (busy) return;
    activeAbortCtrl = new AbortController();
    setBusyState(true);
    const brewCard = createBrewingCard();

    let roleCtx = 'Игрок';
    if (window.PersonaModule && typeof window.PersonaModule.getActivePersona === 'function' && typeof window.PersonaModule.formatPersonaContext === 'function') {
      roleCtx = window.PersonaModule.formatPersonaContext(window.PersonaModule.getActivePersona());
    }

    try {
      const rt = window.getRuntimeConfig();
      const key = String(rt.apiKey || '').trim();
      if (!key) throw new Error('Не задан API ключ в Настройках.');
      const mdl = String(rt.model || DEFAULT_MODEL).trim();
      const activeUniverse = (cfg.universe && cfg.universe !== 'Своя вселенная...') ? cfg.universe : (cfg.customUniverse || defaultCfg.universe);
      const sys = buildSystemPrompt(activeUniverse, roleCtx, extraEvent);
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(mdl) + ':generateContent';

      const mappedContents = history
        .slice(-28)
        .filter(function(m) { return m && !(m.sender === 'bot' && m.author === 'Система') && String(m.text || '').trim().length > 0; })
        .map(function(m) {
          let text = String(m.text || '').trim();
          if (m.sender === 'user' && text.length < 80 && !text.startsWith('*')) {
            text = '[Опиши это как действие персонажа игрока в сцене, не продолжай предыдущее игнорируя это]: ' + text;
          }
          return { role: m.sender === 'user' ? 'user' : 'model', parts: [{ text: text }] };
        });

      if (!mappedContents.length) mappedContents.push({ role: 'user', parts: [{ text: extraEvent || ('Начни сцену во вселенной «' + activeUniverse + '».') }] });
      else if (mappedContents[mappedContents.length - 1].role === 'model') mappedContents.push({ role: 'user', parts: [{ text: extraEvent || 'Продолжай текущую сцену дальше.' }] });

      const result = await requestMainReply(url, {
        systemInstruction: { parts: [{ text: sys }] },
        generationConfig: { temperature: 0.72, topP: 0.92, maxOutputTokens: getPacingConfig().maxTokens },
        contents: mappedContents
      }, 0);

      let reply = result.text || 'Окружение замирает, присматриваясь к твоему следующему шагу.';
      if (result.finishReason === 'MAX_TOKENS') reply += '\n\n[Ответ был обрезан лимитом токенов — нажми «▶ Дальше»]';
      await typeIntoBrewingCard(brewCard, 'Живой мир', reply);
    } catch (e) {
      isTypingAnim = false;
      if (brewCard && brewCard.wrap && brewCard.wrap.parentNode) brewCard.wrap.parentNode.removeChild(brewCard.wrap);
      const isAbort = e && (e.name === 'AbortError' || /aborted/i.test(String(e.message || '')));
      history.push({
        _uid: 'err_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        sender: 'bot', author: 'Система',
        text: isAbort ? 'Генерация остановлена.' : ('Ошибка: ' + (e && e.message ? e.message : String(e)))
      });
    } finally {
      activeAbortCtrl = null;
      setBusyState(false);
      save(); render(); renderChatsList(); renderStats();
    }
  }

  function retryLastBotTurn(targetIndex) {
    if (busy || !history.length) return;
    let idx = typeof targetIndex === 'number' ? targetIndex : history.length - 1;
    if (idx < 0 || idx >= history.length) idx = history.length - 1;
    if (history[idx] && history[idx].sender === 'bot') {
      if (history[idx]._uid) renderedUids.delete(history[idx]._uid);
      history.splice(idx, 1); save(); render(true);
    }
    askBot('Переиграй последний отклик мира в более живом, грамотном и точном варианте.');
  }

  function continueCurrentScene() {
    if (!busy) askBot('Продолжай текущую сцену дальше, развивай события и реакции персонажей без повтора уже написанного.');
  }

  function reloadCurrentScene() {
    if (busy) return;
    try {
      const freshCfg = JSON.parse(localStorage.getItem(KEY_CFG) || 'null');
      if (freshCfg && typeof freshCfg === 'object') cfg = Object.assign(cfg, freshCfg);
    } catch (e) {}
    const univ = (cfg.universe && cfg.universe !== 'Своя вселенная...') ? cfg.universe : (cfg.customUniverse || cfg.charName || 'Живой мир');
    const loc = cfg.location || cfg.charName || univ;
    const keepCanon = String(cfg.sceneEvents || cfg.eventsSummary || '').trim();
    history = [];
    cfg.memoryLog = keepCanon ? ['Канон сцены: ' + keepCanon] : [];
    cfg.worldState = normalizeWorldState({ location: loc });
    renderedUids.clear();
    save(); render(true);
    askBot('Начни сцену с нуля во вселенной «' + univ + '» (локация: «' + loc + '»).');
  }

  window.continueCurrentScene = continueCurrentScene;

  if (el.send) el.send.addEventListener('click', function(e) { if (busy) { e.preventDefault(); stopCurrentGeneration(); } });
  if (el.form) {
    el.form.addEventListener('submit', function(e) {
      e.preventDefault();
      if (busy || !el.prompt) return;
      const txt = el.prompt.value.trim();
      if (!txt) return;
      history.push({ _uid: 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), sender: 'user', text: txt });
      el.prompt.value = ''; el.prompt.style.height = 'auto';
      save(); render(); renderStats(); askBot('');
    });
  }
  if (el.prompt) {
    el.prompt.addEventListener('input', function() {
      el.prompt.style.height = 'auto';
      const h = el.prompt.scrollHeight;
      el.prompt.style.height = (h < 110 ? h : 110) + 'px';
    });
  }
  if (el.chipUser) el.chipUser.addEventListener('click', function() { if (window.PersonaModule && window.PersonaModule.openModal) window.PersonaModule.openModal(); });
  if (window.PersonaModule && typeof window.PersonaModule.onChange === 'function') window.PersonaModule.onChange(syncUI);
  if (el.chipReloadScene) el.chipReloadScene.addEventListener('click', reloadCurrentScene);
  if (el.btnNewChat) el.btnNewChat.addEventListener('click', createNewChat);
  if (el.chipChar) {
    el.chipChar.addEventListener('click', function() {
      if (busy) return;
      const pulses = [
        'В соседней части сцены вспыхивает спор — кто-то переходит на повышенные тона, а другие настораживаются.',
        'К месту действия подходит новый персонаж со своим интересом и вмешивается в происходящее.',
        'Обстановка резко меняется: привычный ход вещей сбивается, и окружающим приходится реагировать на лету.'
      ];
      history.push({ _uid: 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), sender: 'user', text: '*Осматривается вокруг и ждёт, как мир отреагирует на перемены*' });
      save(); render(); renderStats(); askBot(pulses[Math.floor(Math.random() * pulses.length)]);
    });
  }
  [el.btnApi, el.dockSettings].forEach(function(b) { if (b) b.addEventListener('click', function() { syncUI(); openModal(el.settingsModal); }); });
  if (el.closeSettingsModal) el.closeSettingsModal.addEventListener('click', function() { closeModal(el.settingsModal); });
  if (el.dockChats) el.dockChats.addEventListener('click', function() { renderChatsList(); openModal(el.chatsModal); });
  if (el.closeChatsModal) el.closeChatsModal.addEventListener('click', function() { closeModal(el.chatsModal); });
  if (el.doneChatsModal) el.doneChatsModal.addEventListener('click', function() { closeModal(el.chatsModal); });
  if (el.dockStats) el.dockStats.addEventListener('click', function() { renderStats(); openModal(el.statsModal); });
  if (el.closeStatsModal) el.closeStatsModal.addEventListener('click', function() { closeModal(el.statsModal); });
  if (el.doneStatsModal) el.doneStatsModal.addEventListener('click', function() { closeModal(el.statsModal); });

  if (el.saveSettings) {
    el.saveSettings.addEventListener('click', function() {
      cfg.apiKey = (el.apiKey && el.apiKey.value.trim()) || '';
      cfg.apiKey2 = (el.apiKey2 && el.apiKey2.value.trim()) || '';
      cfg.apiKeySlot = (el.apiKeySlot && el.apiKeySlot.value) || '0';
      cfg.model = (el.modelSelect && el.modelSelect.value) || DEFAULT_MODEL;
      cfg.charName = (el.charNameInput && el.charNameInput.value.trim()) || defaultCfg.charName;
      cfg.charPrompt = (el.charPromptInput && el.charPromptInput.value.trim()) || defaultCfg.charPrompt;
      save(); syncUI(); renderChatsList(); renderStats(); closeModal(el.settingsModal);
    });
  }

  if (el.clearChat) {
    el.clearChat.addEventListener('click', function() {
      if (busy) return;
      localStorage.removeItem(KEY_STARTED);
      cfg.memoryLog = []; cfg.worldState = Object.assign({}, defaultWorldState);
      history = [{ _uid: 'clr_' + Date.now(), sender: 'bot', author: 'Живой мир', text: 'Сцена очищена.' }];
      renderedUids.clear(); save(); render(true); renderChatsList(); renderStats(); closeModal(el.settingsModal);
    });
  }

  function ensureMemoryInspectorModal() {
    let modal = document.getElementById('memory-inspector-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'memory-inspector-modal'; modal.className = 'modal';
    modal.innerHTML =
      '<div class="modal-header"><button id="close-mem-inspector" class="btn-ghost" type="button">✕</button><span class="modal-title">Память и World State</span><button id="save-mem-inspector" class="btn-accent" type="button">Сохранить</button></div>' +
      '<div class="modal-body" style="gap:10px;overflow-y:auto;">' +
        '<div id="mem-pacing-row" style="display:flex;gap:8px;"><button type="button" class="btn-ghost" data-pacing="short">Короткий</button><button type="button" class="btn-ghost" data-pacing="medium">Сцена</button><button type="button" class="btn-ghost" data-pacing="long">Пост</button></div>' +
        '<label class="hint">Локация</label><input id="ws-location" class="input" type="text" lang="ru">' +
        '<label class="hint">Время / обстановка</label><input id="ws-time" class="input" type="text" lang="ru">' +
        '<label class="hint">Персонажи в сцене</label><input id="ws-chars" class="input" type="text" lang="ru">' +
        '<label class="hint">Травмы, предметы, статусы</label><input id="ws-items" class="input" type="text" lang="ru">' +
        '<label class="hint">Открытые конфликты</label><input id="ws-conflicts" class="input" type="text" lang="ru">' +
        '<label class="hint">Факты</label><textarea id="ws-facts" class="big-box" lang="ru" style="min-height:150px;"></textarea>' +
      '</div>' +
      '<div class="modal-footer" style="justify-content:space-between;"><button id="clear-mem-inspector" class="btn-ghost" type="button">Очистить всё</button><button id="done-mem-inspector" class="btn-ghost" type="button">Закрыть</button></div>';
    document.body.appendChild(modal);
    document.getElementById('close-mem-inspector').addEventListener('click', function() { closeModal(modal); });
    document.getElementById('done-mem-inspector').addEventListener('click', function() { closeModal(modal); });
    document.querySelectorAll('#mem-pacing-row [data-pacing]').forEach(function(btn) { btn.addEventListener('click', function() { setPacingMode(btn.getAttribute('data-pacing')); }); });
    document.getElementById('clear-mem-inspector').addEventListener('click', function() { window.RoleplayMemory.clearFacts(); renderMemoryInspector(); });
    document.getElementById('save-mem-inspector').addEventListener('click', function() {
      const split = function(id, sep) { return String((document.getElementById(id) || {}).value || '').split(sep).map(function(s) { return s.trim(); }).filter(Boolean); };
      cfg.worldState = normalizeWorldState({
        location: (document.getElementById('ws-location') || {}).value || '',
        time: (document.getElementById('ws-time') || {}).value || '',
        presentCharacters: split('ws-chars', ','),
        injuriesAndItems: split('ws-items', ';'),
        activeConflicts: split('ws-conflicts', ';')
      });
      cfg.memoryLog = String((document.getElementById('ws-facts') || {}).value || '')
        .split('\n')
        .map(sanitizeFactText)
        .filter(Boolean);
      save(); renderChatsList(); closeModal(modal);
    });
    return modal;
  }

  function renderMemoryInspector() {
    const modal = document.getElementById('memory-inspector-modal');
    if (!modal) return;
    const ws = normalizeWorldState(cfg.worldState);
    document.querySelectorAll('#mem-pacing-row [data-pacing]').forEach(function(btn) {
      const active = btn.getAttribute('data-pacing') === currentPacing;
      btn.classList.toggle('btn-accent', active); btn.classList.toggle('btn-ghost', !active);
    });
    const setVal = function(id, v) { const n = document.getElementById(id); if (n) n.value = v; };
    setVal('ws-location', ws.location || cfg.location || '');
    setVal('ws-time', ws.time || '');
    setVal('ws-chars', (ws.presentCharacters || []).join(', '));
    setVal('ws-items', (ws.injuriesAndItems || []).join('; '));
    setVal('ws-conflicts', (ws.activeConflicts || []).join('; '));
    setVal('ws-facts', (Array.isArray(cfg.memoryLog) ? cfg.memoryLog : []).join('\n'));
  }

  window.RoleplayMemoryInspector = {
    open: function() { ensureMemoryInspectorModal(); renderMemoryInspector(); openModal(document.getElementById('memory-inspector-modal')); },
    getPacing: function() { return currentPacing; },
    setPacing: setPacingMode
  };

  document.addEventListener('visibilitychange', function() { lastTickTs = Date.now(); });

  injectChatStyles();
  save(); syncUI(); render(true); renderChatsList(); renderStats();
  setInterval(tickTimeStats, 1000);

  window.RoleplayBackup = {
    exportChats: function() {
      try {
        const data = {
          chats: JSON.parse(localStorage.getItem(KEY_CHATS) || '[]'),
          activeId: localStorage.getItem(KEY_ACTIVE_CHAT) || '',
          history: JSON.parse(localStorage.getItem(KEY_HISTORY) || '[]'),
          cfg: JSON.parse(localStorage.getItem(KEY_CFG) || '{}')
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'inrole-chats-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        URL.revokeObjectURL(a.href);
      } catch (e) { alert('Ошибка сохранения: ' + e.message); }
    },
    triggerImport: function() {
      const input = document.getElementById('import-chats-file');
      if (input) input.click();
    }
  };

  const importInput = document.getElementById('import-chats-file');
  if (importInput) {
    importInput.addEventListener('change', function(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function() {
        try {
          const data = JSON.parse(reader.result);
          if (data.chats) localStorage.setItem(KEY_CHATS, JSON.stringify(data.chats));
          if (data.activeId) localStorage.setItem(KEY_ACTIVE_CHAT, data.activeId);
          if (data.history) localStorage.setItem(KEY_HISTORY, JSON.stringify(data.history));
          if (data.cfg) localStorage.setItem(KEY_CFG, JSON.stringify(data.cfg));
          location.reload();
        } catch (err) { alert('Ошибка загрузки: ' + err.message); }
      };
      reader.readAsText(file);
    });
  }
})();
