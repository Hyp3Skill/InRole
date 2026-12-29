// @ts-nocheck
(function(global) {
  const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
  const KEY_AUTO = 'rp_lorekeeper_auto_v1';
  const KEY_MODE = 'rp_lorekeeper_mode_v1';
  const KEY_TURNS_MAP = 'rp_lorekeeper_turns_by_chat_v1';
  const KEY_ROAM = 'rp_lore_roam_v1';
  const AUTO_EVERY_TURNS = 3;

  const MODES = {
    snark: {
      id: 'snark',
      label: 'Сарказм',
      style: 'Ты — колкий, язвительный, но забавный наблюдатель сбоку. Подкалывай дыры в памяти, странные решения и дичь персонажей СТРОГО внутри текущей вселенной и текущих событий чата без душноты.'
    },
    archivist: {
      id: 'archivist',
      label: 'Архивариус',
      style: 'Ты — дотошный хранитель хроник и канона. Сухо и придирчиво сверяй свежие ходы с memoryLog, worldState, предметами, ранениями, обещаниями и каноном текущей вселенной.'
    },
    hook: {
      id: 'hook',
      label: 'Крючок',
      style: 'Ты — мастер сюжетных крючков. Посмотри на memoryLog, worldState, завязку и последние ходы и коротко подскажи, какую старую деталь, долг, тайну или угрозу из текущей вселенной вытащить наружу, чтобы сцену качнуло.'
    },
    canon: {
      id: 'canon',
      label: 'Канон',
      style: 'Ты — строгий проверяющий канона и AU. Только факты, даты, сроки и непротиворечивость завязке. Никакого сарказма. Если видишь противоречие — прямо укажи его.'
    }
  };
  const MODE_ORDER = ['snark', 'archivist', 'hook', 'canon'];

  const rootWrap = document.getElementById('lore-keeper-root');
  const fab = document.getElementById('lore-fab');
  const popover = document.getElementById('lore-popover');
  const badge = document.getElementById('lore-badge');
  const textEl = document.getElementById('lore-text');
  const closeBtn = document.getElementById('lore-close');
  const autoToggle = document.getElementById('lore-auto-toggle');
  const modeToggle = document.getElementById('lore-mode-toggle');
  const memRow = document.getElementById('lore-mem-row');
  const memTextEl = document.getElementById('lore-mem-text');
  const memPinBtn = document.getElementById('lore-mem-pin');
  const chatEl = document.getElementById('chat');
  const plusDrawer = document.getElementById('plus-drawer');

  if (!fab || !popover || !textEl) return;

  let busy = false;
  let autoEnabled = localStorage.getItem(KEY_AUTO) === '1';
  let roamEnabled = localStorage.getItem(KEY_ROAM) === '1';
  let modeId = MODES[localStorage.getItem(KEY_MODE)] ? localStorage.getItem(KEY_MODE) : 'snark';
  let turnsByChat = loadTurnsMap();
  let lastActiveChatKey = getActiveChatKey();
  let lastSeenBotCount = getCurrentBotCount();
  let autoTimer = null;
  let pendingFact = '';

  let roamTimer = null;
  let roamDriftTimer = null;
  let curDx = 0;
  let curDy = 0;
  let curTilt = 0;
  let isMoving = false;

  function clamp(val, min, max) {
    if (max < min) return min;
    return Math.max(min, Math.min(max, val));
  }

  function getSafeBounds() {
    const vw = global.innerWidth || 390;
    const vh = global.innerHeight || 844;
    const fabSize = 52;
    const popVisible = popover && popover.style.display !== 'none';
    const popHeight = popVisible ? Math.min(220, popover.offsetHeight || 130) : 0;
    const drawerOpen = plusDrawer && plusDrawer.classList.contains('open');

    const topSafe = 74 + (popVisible ? popHeight + 10 : 0);
    const bottomSafe = (drawerOpen ? 290 : 114) + fabSize;

    const minX = 14;
    const maxX = Math.max(minX, vw - 14 - fabSize);
    const minY = Math.max(minX, topSafe);
    const maxY = Math.max(minY, vh - bottomSafe);
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function applyRoamTransform(dx, dy, tilt, durationMs, easing) {
    if (!rootWrap) return;
    const dur = typeof durationMs === 'number' ? durationMs : 1100;
    const ease = easing || 'cubic-bezier(0.22, 1, 0.36, 1)';
    rootWrap.style.transition = 'transform ' + dur + 'ms ' + ease;
    rootWrap.style.transform =
      'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) rotate(' + tilt.toFixed(2) + 'deg)';
  }

  function pickCalmEdgeOffset() {
    const rect = rootWrap ? rootWrap.getBoundingClientRect() : { left: 320, top: 680 };
    const b = getSafeBounds();
    const goLeft = Math.random() < 0.35;
    const targetLeft = goLeft
      ? clamp(b.minX + Math.random() * 24, b.minX, b.maxX)
      : clamp(b.maxX - Math.random() * 28, b.minX, b.maxX);
    const desiredTop = clamp(rect.top + (Math.random() * 2 - 1) * 95, b.minY, b.maxY);
    const deltaX = curDx + (targetLeft - rect.left);
    const deltaY = curDy + (desiredTop - rect.top);
    const tilt = clamp((targetLeft - rect.left) * 0.035, -4.5, 4.5);
    return { dx: deltaX, dy: deltaY, tilt: tilt };
  }

  function stepRoamOnce() {
    if (!roamEnabled || isMoving) return;
    if (popover && popover.style.display !== 'none') return;
    const next = pickCalmEdgeOffset();
    const moveMs = 1550;
    isMoving = true;
    curDx = next.dx;
    curDy = next.dy;
    curTilt = next.tilt;
    applyRoamTransform(curDx, curDy, curTilt, moveMs, 'cubic-bezier(0.25, 0.9, 0.3, 1)');
    setTimeout(function() { isMoving = false; }, moveMs + 60);
  }

  function stepMicroBreath() {
    if (!roamEnabled || isMoving) return;
    if (popover && popover.style.display !== 'none') return;
    const swayY = (Math.random() * 2 - 1) * 5;
    const swayTilt = (Math.random() * 2 - 1) * 1.4;
    applyRoamTransform(curDx, curDy + swayY, curTilt + swayTilt, 1400, 'ease-in-out');
  }

  function startRoamLoop() {
    stopRoamTimers();
    if (!roamEnabled) {
      curDx = 0; curDy = 0; curTilt = 0;
      applyRoamTransform(0, 0, 0, 500, 'cubic-bezier(0.22, 1, 0.36, 1)');
      return;
    }
    // Роуминг выключен по умолчанию — оставляем код, но не запускаем таймеры без явного включения
  }

  function stopRoamTimers() {
    if (roamTimer) { clearInterval(roamTimer); roamTimer = null; }
    if (roamDriftTimer) { clearInterval(roamDriftTimer); roamDriftTimer = null; }
  }

  function setRoamEnabled(enabled) {
    roamEnabled = !!enabled;
    localStorage.setItem(KEY_ROAM, roamEnabled ? '1' : '0');
    startRoamLoop();
  }

  global.LoreKeeperRoam = {
    setEnabled: setRoamEnabled,
    isEnabled: function() { return roamEnabled; }
  };

  global.addEventListener('resize', function() {
    if (!rootWrap) return;
    const rect = rootWrap.getBoundingClientRect();
    const b = getSafeBounds();
    const clampedLeft = clamp(rect.left, b.minX, b.maxX);
    const clampedTop = clamp(rect.top, b.minY, b.maxY);
    curDx += clampedLeft - rect.left;
    curDy += clampedTop - rect.top;
    applyRoamTransform(curDx, curDy, curTilt, 250, 'ease-out');
  });

  function loadTurnsMap() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY_TURNS_MAP) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { return {}; }
  }

  function saveTurnsMap() {
    try { localStorage.setItem(KEY_TURNS_MAP, JSON.stringify(turnsByChat)); } catch (e) {}
  }

  function getActiveChatKey() {
    try { return localStorage.getItem('rp_active_chat_id_v1') || 'default'; } catch (e) { return 'default'; }
  }

  function getActiveChatObj() {
    try {
      const activeId = localStorage.getItem('rp_active_chat_id_v1');
      const storeRaw = localStorage.getItem('rp_chats_store_v1');
      if (activeId && storeRaw) {
        const chats = JSON.parse(storeRaw);
        if (Array.isArray(chats)) return chats.find(function(c) { return c && c.id === activeId; }) || null;
      }
    } catch (e) {}
    return null;
  }

  function getHistoryArray() {
    const ch = getActiveChatObj();
    if (ch && Array.isArray(ch.history)) return ch.history;
    try {
      const hist = JSON.parse(localStorage.getItem('rp_final_history') || '[]');
      return Array.isArray(hist) ? hist : [];
    } catch (e) { return []; }
  }

  function getCurrentBotCount() {
    return getHistoryArray().filter(function(m) {
      return m && m.sender === 'bot' && m.author !== 'Система';
    }).length;
  }

  function getMemoryFacts() {
    if (global.RoleplayMemory && typeof global.RoleplayMemory.getFacts === 'function') {
      return global.RoleplayMemory.getFacts() || [];
    }
    const ch = getActiveChatObj();
    if (ch && ch.cfg && Array.isArray(ch.cfg.memoryLog)) return ch.cfg.memoryLog;
    try {
      const cfg = JSON.parse(localStorage.getItem('rp_final_cfg') || '{}');
      return Array.isArray(cfg.memoryLog) ? cfg.memoryLog : [];
    } catch (e) { return []; }
  }

  function getWorldState() {
    if (global.RoleplayMemory && typeof global.RoleplayMemory.getWorldState === 'function') {
      return global.RoleplayMemory.getWorldState();
    }
    return null;
  }

  function getActivePlayerPersonaName() {
    try {
      if (global.PersonaModule && typeof global.PersonaModule.getActivePersona === 'function') {
        const p = global.PersonaModule.getActivePersona();
        if (p && p.name) return String(p.name).trim();
      }
      const activeId = localStorage.getItem('rp_final_active_role');
      const roles = JSON.parse(localStorage.getItem('rp_final_roles') || '[]');
      if (Array.isArray(roles)) {
        const found = roles.find(function(r) { return r && r.id === activeId; }) || roles[0];
        if (found && found.name) return String(found.name).trim();
      }
    } catch (e) {}
    return 'Игрок';
  }

  function syncControlsUI() {
    if (autoToggle) {
      autoToggle.classList.toggle('is-on', autoEnabled);
      autoToggle.textContent = autoEnabled ? ('Авто: каждые ' + AUTO_EVERY_TURNS) : 'Авто: ВЫКЛ';
    }
    if (modeToggle) {
      const m = MODES[modeId] || MODES.snark;
      modeToggle.classList.add('is-on');
      modeToggle.textContent = m.label;
    }
  }

  function trimClean(str, maxLen) {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const lastPunct = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
    if (lastPunct > 60) return cut.slice(0, lastPunct + 1).trim();
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + '…';
  }

  function setFactCandidate(factStr) {
    pendingFact = trimClean(factStr || '', 170);
    if (!memRow || !memTextEl || !memPinBtn) return;
    if (!pendingFact) {
      memRow.classList.remove('is-visible');
      memTextEl.textContent = '';
      return;
    }
    memTextEl.textContent = 'Факт: ' + pendingFact;
    memPinBtn.disabled = false;
    memPinBtn.textContent = '+ В память';
    memRow.classList.add('is-visible');
  }

  function getSceneContext() {
    let cfgSource = {};
    const ch = getActiveChatObj();
    if (ch && ch.cfg) cfgSource = ch.cfg;
    else { try { cfgSource = JSON.parse(localStorage.getItem('rp_final_cfg') || '{}') || {}; } catch (e) {} }

    const universe = (cfgSource.universe && cfgSource.universe !== 'Своя вселенная...')
      ? String(cfgSource.universe).trim()
      : String(cfgSource.customUniverse || cfgSource.charName || 'Живой мир').trim();
    const location = String(cfgSource.location || '').trim();
    const sceneTitle = String(cfgSource.charName || universe || 'Живой мир').trim();
    const summary = String(cfgSource.sceneEvents || cfgSource.eventsSummary || '').slice(0, 320);
    const worldPrompt = String(cfgSource.charPrompt || '').slice(0, 360);
    const playerPersona = getActivePlayerPersonaName();

    const facts = getMemoryFacts();
    const ws = getWorldState();
    const histRaw = getHistoryArray();
    const userTurns = histRaw.filter(function(m) { return m && m.sender === 'user'; }).length;
    const recentMsgs = histRaw
      .filter(function(m) { return m && !(m.sender === 'bot' && m.author === 'Система'); })
      .slice(-6)
      .map(function(m) {
        const who = m.sender === 'user' ? ('Игрок (' + playerPersona + ')') : 'Мир';
        return who + ': ' + String(m.text || '').slice(0, 260);
      });

    return {
      universe: universe,
      location: location,
      sceneTitle: sceneTitle,
      playerPersona: playerPersona,
      summary: summary,
      worldPrompt: worldPrompt,
      worldState: ws ? JSON.stringify(ws) : '',
      memory: facts.slice(-12).join(' | '),
      factsCount: facts.length,
      userTurns: userTurns,
      recentText: recentMsgs.join('\n')
    };
  }

  function showComment(verdict, comment, isSnark, factCandidate) {
    const v = trimClean((verdict || 'МНЕНИЕ ХРАНИТЕЛЯ').toUpperCase(), 48);
    if (badge) badge.textContent = v.endsWith('.') ? v : (v + '.');
    textEl.textContent = trimClean(comment || 'Ну ты и даёшь, конечно.', 260);
    setFactCandidate(factCandidate || '');
    popover.style.display = 'block';
    fab.classList.toggle('is-snark', !!isSnark);
  }

  function parseFactLine(line) {
    const m = String(line || '').match(/^(?:ФАКТ|FACT)\s*[:=]\s*(.+)$/i);
    if (!m) return '';
    const val = m[1].trim();
    if (!val || /^(НЕТ|NONE|ПУСТО|-)$/i.test(val)) return '';
    return val;
  }

  async function askLoreKeeper(options) {
    const opts = options || {};
    const isAuto = !!opts.isAuto;
    const reason = opts.reason || '';
    const modeCfg = MODES[modeId] || MODES.snark;
    if (busy) return;

    busy = true;
    fab.classList.add('is-thinking');
    fab.classList.remove('is-snark');

    if (!isAuto) {
      showComment('ХРАНИТЕЛЬ МОРЩИТСЯ', 'Ща прикину, что тут вообще творится и сходится ли с памятью...', false, '');
    }

    try {
      const rt = (global.getRuntimeConfig && global.getRuntimeConfig()) || {};
      let apiKey = String(rt.apiKey || '').trim();
      if (!apiKey && global.RoleplayKeys && typeof global.RoleplayKeys.getPool === 'function') {
        const pool = global.RoleplayKeys.getPool() || [];
        if (pool.length) {
          const idx = typeof global.RoleplayKeys.getActiveIndex === 'function'
            ? global.RoleplayKeys.getActiveIndex(pool)
            : 0;
          apiKey = String(pool[idx] || pool[0] || '').trim();
        }
      }
      if (!apiKey) {
        if (!isAuto) showComment('НЕТ КЛЮЧА API', 'Зайди в «Настройки» и вставь свой Gemini API key.', false, '');
        return;
      }
      const model = String(rt.helperModel || FALLBACK_MODEL).trim();
      const ctx = getSceneContext();

      const interrogationTask = !reason
        ? (ctx.factsCount >= 4
            ? 'Задача при клике: фактов в памяти уже немало — дай короткую сводку расклада/долгов/угроз или подлови нестыковку с памятью в рамках вселенной «' + ctx.universe + '».'
            : 'Задача при клике: сцену только разгоняют — подколи затишье или предскажи, чем пахнет движ в рамках вселенной «' + ctx.universe + '».')
        : '';

      const systemPrompt =
        'Ты — Хранитель лора в текстовой ролевой игре. ' + modeCfg.style + ' ' +
        'ЕДИНСТВЕННАЯ ВСЕЛЕННАЯ СЦЕНЫ: «' + ctx.universe + '». Персонаж игрока: «' + ctx.playerPersona + '». ' +
        'СТРОГО ЗАПРЕЩЕНО придумывать персонажей, локации или артефакты из других франшиз. Опирайся ТОЛЬКО на реальный текст чата, память мира и вселенную «' + ctx.universe + '». ' +
        'ОСОБЕННО СЛЕДИ ЗА ДРЕЙФОМ КАНОНА: если в завязке или memoryLog указаны конкретные сроки, AU-события или факты (например, «70 лет после войны»), а в последних репликах появляются противоречащие цифры или канонные события — обязательно укажи на это. ' +
        'Также отмечай, если мир начал отвечать слишком сухо или просто цитировать игрока вместо живой сцены.\n' +
        'Формат строго 2–3 строки на русском:\n' +
        '1 строка: короткий вердикт КАПСОМ (3–6 слов)\n' +
        '2 строка: 2–3 хлёстких предложения (до 240 символов) — твоё мнение/проверка лора со стороны\n' +
        '3 строка: ФАКТ: <один точный факт из реальных последних реплик сцены, если случилось что-то весомое, иначе ФАКТ: НЕТ>';

      const userPrompt =
        (reason ? 'Повод: ' + reason + '\n' : '') +
        (interrogationTask ? interrogationTask + '\n' : '') +
        'Вселенная: ' + ctx.universe + (ctx.location ? ' (локация: ' + ctx.location + ')' : '') + '\n' +
        'Сцена: ' + ctx.sceneTitle + ' | Игрок: ' + ctx.playerPersona + ' | Ходов: ' + ctx.userTurns + ' | Фактов: ' + ctx.factsCount + '\n' +
        (ctx.worldState ? 'World State: ' + ctx.worldState + '\n' : '') +
        (ctx.summary ? 'Завязка: ' + ctx.summary + '\n' : '') +
        (ctx.memory ? 'Факты (memoryLog): ' + ctx.memory + '\n' : 'Записанных фактов пока нет.\n') +
        'Последние реплики:\n' + (ctx.recentText || 'Нет реплик.');

      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) + ':generateContent';

      const res = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { maxOutputTokens: 320, temperature: 0.8 },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }]
        })
      });

      const data = await res.json().catch(function() { return {}; });
      if (!res.ok) throw new Error((data && data.error && data.error.message) || ('HTTP ' + res.status));

      const parts = (((((data || {}).candidates || [])[0] || {}).content || {}).parts) || [];
      const raw = parts.map(function(p) { return (p && p.text) || ''; }).join('').trim();

      let lines = raw.split('\n').map(function(s) { return s.trim(); }).filter(Boolean);
      let factCandidate = '';
      if (lines.length) {
        const parsedFact = parseFactLine(lines[lines.length - 1]);
        if (parsedFact) { factCandidate = parsedFact; lines = lines.slice(0, -1); }
        else if (/^(?:ФАКТ|FACT)\s*[:=]/i.test(lines[lines.length - 1])) lines = lines.slice(0, -1);
      }

      const verdict = lines.length > 1 ? lines[0].replace(/^[-*#:\s]+/g, '') : 'СЦЕНА ПОШЛА ВРАЗНОС';
      const body = lines.length > 1 ? lines.slice(1).join(' ') : raw;
      showComment(verdict, body, modeId !== 'archivist', factCandidate);
    } catch (err) {
      if (!isAuto) {
        showComment('СБОЙ В СВИТКАХ', 'Не вывез твоего движа: ' + (err && err.message ? err.message : String(err)), false, '');
      }
    } finally {
      busy = false;
      fab.classList.remove('is-thinking');
    }
  }

  function triggerEventReaction(reason) {
    if (!autoEnabled || busy) return;
    if (autoTimer) clearTimeout(autoTimer);
    let attempts = 0;
    function waitUntilTyped() {
      attempts += 1;
      const hasCursor = !!(chatEl && chatEl.querySelector('.typing-cursor'));
      const isBrewing = !!(chatEl && chatEl.querySelector('.msg-wrap.brewing'));
      if ((hasCursor || isBrewing) && attempts < 60) {
        autoTimer = setTimeout(waitUntilTyped, 350);
        return;
      }
      autoTimer = setTimeout(function() {
        if (!busy && autoEnabled) askLoreKeeper({ isAuto: true, reason: reason });
      }, 900);
    }
    autoTimer = setTimeout(waitUntilTyped, 600);
  }

  function scheduleAutoComment() {
    if (!autoEnabled) return;
    const chatKey = getActiveChatKey();
    const cur = (turnsByChat[chatKey] || 0) + 1;
    turnsByChat[chatKey] = cur;
    saveTurnsMap();

    if (cur < AUTO_EVERY_TURNS) return;
    turnsByChat[chatKey] = 0;
    saveTurnsMap();
    triggerEventReaction('Сверка свежих ходов с памятью мира (memoryLog / worldState) и каноном');
  }

  if (chatEl) {
    let observerTimer = null;
    const observer = new MutationObserver(function() {
      if (observerTimer) clearTimeout(observerTimer);
      observerTimer = setTimeout(function() {
        const currentChatKey = getActiveChatKey();
        const botCount = getCurrentBotCount();
        if (currentChatKey !== lastActiveChatKey) {
          lastActiveChatKey = currentChatKey;
          lastSeenBotCount = botCount;
          return;
        }
        const hasCursor = !!chatEl.querySelector('.typing-cursor');
        const isBrewing = !!chatEl.querySelector('.msg-wrap.brewing');
        if (hasCursor || isBrewing) return;

        if (botCount > lastSeenBotCount) {
          lastSeenBotCount = botCount;
          scheduleAutoComment();
        } else {
          lastSeenBotCount = botCount;
        }
      }, 180);
    });
    observer.observe(chatEl, { childList: true, subtree: true });
  }

  if (modeToggle) {
    modeToggle.addEventListener('click', function(e) {
      e.stopPropagation();
      const nextIdx = (MODE_ORDER.indexOf(modeId) + 1) % MODE_ORDER.length;
      modeId = MODE_ORDER[nextIdx];
      localStorage.setItem(KEY_MODE, modeId);
      syncControlsUI();
      showComment(
        'РЕЖИМ: ' + MODES[modeId].label.toUpperCase(),
        'Переключил манеру Хранителя лора. Тапни по мне, чтобы проверить сцену.',
        modeId !== 'archivist',
        ''
      );
    });
  }

  if (memPinBtn) {
    memPinBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (!pendingFact) return;
      let added = false;
      const facts = getMemoryFacts();
      const norm = pendingFact.toLowerCase().replace(/\s+/g, ' ').trim();
      const already = facts.some(function(f) {
        const fn = String(f || '').toLowerCase().replace(/\s+/g, ' ').trim();
        return fn === norm || fn.indexOf(norm) !== -1 || norm.indexOf(fn) !== -1;
      });
      if (already) {
        memPinBtn.disabled = true;
        memPinBtn.textContent = 'Уже там';
        return;
      }
      if (global.RoleplayMemory && typeof global.RoleplayMemory.addFact === 'function') {
        added = !!global.RoleplayMemory.addFact(pendingFact);
        const dot = document.getElementById('header-mem-dot');
        if (dot && added) dot.classList.add('has-facts');
      }
      memPinBtn.disabled = true;
      memPinBtn.textContent = added ? '✓ В памяти' : 'Уже там';
    });
  }

  ['chip-char', 'plus-twist'].forEach(function(id) {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', function() {
      triggerEventReaction('Произошёл поворот событий — оцени, как это бьёт по текущему лору и памяти');
    });
  });

  ['chip-reload-scene', 'plus-reload'].forEach(function(id) {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', function() {
      triggerEventReaction('Сцену перезапустили — отметь обнуление старого лора и старт по новой');
    });
  });

  if (autoToggle) {
    autoToggle.addEventListener('click', function(e) {
      e.stopPropagation();
      autoEnabled = !autoEnabled;
      localStorage.setItem(KEY_AUTO, autoEnabled ? '1' : '0');
      syncControlsUI();
    });
  }

  fab.addEventListener('click', function() {
    if (popover.style.display === 'block' && !busy) {
      popover.style.display = 'none';
      setFactCandidate('');
      fab.classList.remove('is-snark');
      return;
    }
    askLoreKeeper({ isAuto: false });
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      popover.style.display = 'none';
      setFactCandidate('');
      fab.classList.remove('is-snark');
    });
  }

  syncControlsUI();
  startRoamLoop();
})(window);
