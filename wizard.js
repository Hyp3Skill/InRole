// @ts-nocheck
(function(global) {
  const KEY_DRAFT = 'inrole_wizard_draft_v1';
  const KEY_ROLES = 'rp_final_roles';
  const KEY_ACTIVE_ROLE = 'rp_final_active_role';
  const DEFAULT_MODEL = 'gemini-2.5-flash';

  const UNIVERSE_PRESETS = {
    'Аватар: Легенда об Аанге': {
      location: 'Бастион у Северного Племени Воды',
      time: 'Сумерки, морозный туман',
      tone: 'drama',
      worldRole: 'canon',
      events: 'На границе ледяных стен перехвачен курьер с шифром. В городе назревает раскол между старейшинами и магами.',
      hooks: ['Допрос курьера до рассвета', 'Скрытый союзник в гарнизоне'],
      defaultPersona: { name: 'Кай', role: 'Маг воды / разведчик', taboo: 'Не предавать своих ради приказа' }
    },
    'Гарри Поттер': {
      location: 'Заброшенное крыло астрономической башни',
      time: 'Полночь, гроза',
      tone: 'slowburn',
      worldRole: 'sandbox',
      events: 'После отбоя в замке срабатывает старая охранная чара, а из Выручай-комнаты доносятся шаги.',
      hooks: ['Чужой артефакт в сейфе', 'Шантаж префекта'],
      defaultPersona: { name: 'Седрик', role: 'Студент-исследователь', taboo: 'Не использовать Непростительные' }
    },
    'Перси Джексон': {
      location: 'Пирс у Лонг-Айленд Саунда',
      time: 'Предрассветный штиль',
      tone: 'survival',
      worldRole: 'sandbox',
      events: 'Граница лагеря мигает, а к берегу прибило обломок триремы с чужой печатью.',
      hooks: ['Монстр в маске смертного', 'Долг перед минорным богом'],
      defaultPersona: { name: 'Лука', role: 'Следопыт / вольный игрок', taboo: 'Не бросать раненых' }
    },
    'Тёмное фэнтези': {
      location: 'Портовый трактир «Ржавый якорь»',
      time: 'Глубокая ночь, ливень',
      tone: 'survival',
      worldRole: 'chaos',
      events: 'Карантин сняли на час раньше срока, но в трюме пришвартованного судна кто-то стучит изнутри.',
      hooks: ['Фальшивые бумаги инквизитора', 'Старый карточный долг'],
      defaultPersona: { name: 'Кайлен', role: 'Наёмник-одиночка', taboo: 'Не работать на культистов' }
    },
    'Современность': {
      location: 'Ночной вокзал / платформа 4',
      time: '03:15, мокрый асфальт',
      tone: 'slowburn',
      worldRole: 'sandbox',
      events: 'Последний поезд отменили из-за сбоя, а в камере хранения сработал таймер.',
      hooks: ['Чужой конверт в ячейке', 'Свидетель без документов'],
      defaultPersona: { name: 'Артём', role: 'Фиксер / наблюдатель', taboo: 'Не подставлять гражданских' }
    }
  };

  const TONES = [
    { id: 'drama', label: 'Сюжетная драма' },
    { id: 'survival', label: 'Выживание' },
    { id: 'slowburn', label: 'Слоубёрн' },
    { id: 'humor', label: 'Юмор' }
  ];

  const WORLD_ROLES = [
    { id: 'sandbox', label: 'Песочница' },
    { id: 'canon', label: 'Жёсткий канон' },
    { id: 'chaos', label: 'Хаос' }
  ];

  function escAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function readSavedRoles() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY_ROLES) || '[]');
      return Array.isArray(raw) ? raw.filter(function(r) { return r && r.name; }) : [];
    } catch (e) { return []; }
  }

  function createDefaultDraft() {
    const firstKey = Object.keys(UNIVERSE_PRESETS)[0];
    const p = UNIVERSE_PRESETS[firstKey];
    return {
      step: 1,
      busyField: '',
      statusMsg: '',
      universe: {
        preset: firstKey,
        title: firstKey,
        location: p.location,
        events: p.events,
        tone: p.tone,
        worldRole: p.worldRole,
        pacing: localStorage.getItem('rp_scene_length') || 'medium',
        seedFacts: p.hooks.slice()
      },
      worldState: {
        time: p.time,
        presentCharacters: '',
        injuriesAndItems: '',
        activeConflicts: p.hooks[0] || ''
      },
      persona: {
        sourceRoleId: '',
        name: p.defaultPersona.name,
        gender: 'Мужской',
        role: p.defaultPersona.role,
        bio: '',
        taboo: p.defaultPersona.taboo,
        secret: '',
        tags: ''
      }
    };
  }

  function loadDraft() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY_DRAFT) || 'null');
      if (raw && raw.universe && raw.persona) {
        const base = createDefaultDraft();
        return Object.assign({}, base, raw, {
          busyField: '',
          universe: Object.assign({}, base.universe, raw.universe),
          worldState: Object.assign({}, base.worldState, raw.worldState),
          persona: Object.assign({}, base.persona, raw.persona)
        });
      }
    } catch (e) {}
    return createDefaultDraft();
  }

  function saveDraft(d) {
    try {
      const copy = Object.assign({}, d, { busyField: '' });
      localStorage.setItem(KEY_DRAFT, JSON.stringify(copy));
    } catch (e) {}
  }

  function clearDraft() {
    try { localStorage.removeItem(KEY_DRAFT); } catch (e) {}
  }

  function splitList(val, sep) {
    return String(val || '').split(sep).map(function(s) { return s.trim(); }).filter(Boolean);
  }

  function getRuntimeAI() {
    try {
      if (typeof global.getRuntimeConfig === 'function') {
        const rt = global.getRuntimeConfig() || {};
        return {
          apiKey: String(rt.apiKey || '').trim(),
          model: String(rt.model || DEFAULT_MODEL).trim()
        };
      }
    } catch (e) {}
    return { apiKey: '', model: DEFAULT_MODEL };
  }

  function extractKeywords(text) {
    const stop = new Set([
      'и', 'в', 'во', 'на', 'не', 'что', 'это', 'как', 'по', 'из', 'за', 'к', 'с', 'со', 'у', 'о', 'об',
      'но', 'а', 'же', 'ли', 'бы', 'то', 'он', 'она', 'они', 'его', 'её', 'их', 'мы', 'вы', 'ты', 'я',
      'для', 'от', 'до', 'при', 'без', 'там', 'тут', 'где', 'когда', 'уже', 'ещё', 'еще', 'только', 'мир', 'вселенная'
    ]);
    const words = String(text || '')
      .toLowerCase()
      .replace(/[^a-zа-яё0-9\s-]/gi, ' ')
      .split(/\s+/)
      .filter(function(w) { return w.length >= 3 && !stop.has(w); });
    return Array.from(new Set(words)).slice(0, 5);
  }

  function localPolish(fieldKey, currentValue) {
    const val = String(currentValue || '').trim();
    const univ = (draft.universe.title || 'мир').trim();
    const loc = (draft.universe.location || 'сцены').trim();
    const name = (draft.persona.name || 'Персонаж').trim();
    const bio = String(draft.persona.bio || '').trim();
    const kw = extractKeywords(val || bio || univ);

    if (fieldKey === 'location') {
      if (!val) return univ + ' — точка входа в сцену (режим: ' + draft.universe.worldRole + ')';
      if (val.toLowerCase().includes(univ.toLowerCase())) return val;
      return val + ' (' + univ + ')';
    }
    if (fieldKey === 'events') {
      if (!val) return 'Старт в «' + univ + '» (' + loc + '). Задай конкретную завязку, правила и точку входа.';
      const sentences = val.split(/(?<=[.!?…])\s+/).map(function(s) { return s.trim(); }).filter(Boolean);
      const core = sentences.slice(0, 3).join(' ');
      const focus = kw.length ? (' Ключевые акценты: ' + kw.join(', ') + '.') : '';
      const modeLine = draft.universe.worldRole === 'canon'
        ? ' Держать жёсткий канон и заявленные ограничения без самовольных замен.'
        : (draft.universe.worldRole === 'chaos'
          ? ' Допускать резкие сбои и непредсказуемые столкновения на базе этих условий.'
          : ' Сохранять открытую песочницу строго в рамках описанных условий.');
      return core + focus + modeLine;
    }
    if (fieldKey === 'role') {
      return val ? (val + ' · ' + univ) : ('Участник событий в «' + univ + '»');
    }
    if (fieldKey === 'bio') {
      if (!val) return name + ' в «' + loc + '» — без готового шаблона, характер раскрывается через первые действия.';
      return val + (kw.length ? (' Акценты: ' + kw.slice(0, 3).join(', ') + '.') : '');
    }
    if (fieldKey === 'taboo') {
      if (val) return val;
      return bio ? ('Не идти против собственной сути: ' + bio.slice(0, 80)) : 'Не ломать заявленные правила сцены';
    }
    if (fieldKey === 'secret') {
      if (val) return val;
      return kw.length ? ('Связано с деталями: ' + kw.slice(0, 2).join(' и ')) : 'Скрытый мотив, связанный с началом сцены';
    }
    if (fieldKey === 'tags') {
      const parts = splitList(val, ',');
      const merged = Array.from(new Set(parts.concat([univ]).concat(kw.slice(0, 2))));
      return merged.join(', ');
    }
    return val;
  }

  async function polishField(fieldKey, getter, setter, allowEmpty) {
    const current = String(getter() || '').trim();
    if ((!current && !allowEmpty) || draft.busyField) return;

    const bioDerived = (fieldKey === 'taboo' || fieldKey === 'secret' || fieldKey === 'tags');
    const bioText = String(draft.persona.bio || '').trim();
    const nonce = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

    draft.busyField = fieldKey;
    draft.statusMsg = '';
    renderStep();

    const rt = getRuntimeAI();
    let nextVal = '';

    try {
      if (!rt.apiKey) throw new Error('no_key');
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(rt.model || DEFAULT_MODEL) +
        ':generateContent';

      let prompt = '';
      if (fieldKey === 'events') {
        prompt =
          'Перепиши и детализируй описание вселенной/завязки для ролевой игры на русском языке, СТРОГО опираясь на черновик пользователя.\n' +
          'Правила:\n' +
          '- Сохрани ВСЕ конкретные факты, эпоху, AU, персонажей, правила и запреты из черновика — ничего не выкидывай и не подменяй.\n' +
          '- Не используй шаблонные клише ("напряжение растёт", "у каждого свой интерес", "в тени старых стен").\n' +
          '- Разверни именно то, что написал пользователь: отправную точку, трения, последствия и рамки канона.\n' +
          '- Без markdown, списков-заголовков и кавычек вокруг ответа. Вариант #' + nonce + '.\n' +
          'Вселенная: ' + draft.universe.title + '\n' +
          'Локация: ' + draft.universe.location + '\n' +
          'Тон: ' + draft.universe.tone + ' | Режим: ' + draft.universe.worldRole + '\n' +
          'Черновик пользователя: ' + (current || '(пусто — предложи конкретную завязку под эту вселенную)');
      } else if (fieldKey === 'location') {
        prompt =
          'Уточни и детализируй локацию для ролевой игры на русском языке под конкретный черновик пользователя.\n' +
          'Сохрани указанное место и эпоху, добавь 1–2 точные приметы под эту вселенную, без шаблонных клише и markdown. Вариант #' + nonce + '.\n' +
          'Вселенная: ' + draft.universe.title + '\n' +
          'События: ' + draft.universe.events + '\n' +
          'Черновик локации: ' + current;
      } else if (fieldKey === 'bio') {
        prompt =
          'Напиши живое описание характера и внешности персонажа (2–4 коротких предложения, русский язык, без кавычек и markdown, строго под его черновик и мир). Вариант #' + nonce + '.\n' +
          'Вселенная: ' + draft.universe.title + '\n' +
          'Локация: ' + draft.universe.location + '\n' +
          'Имя: ' + draft.persona.name + '\n' +
          'Роль: ' + draft.persona.role + '\n' +
          'Черновик: ' + (current || '(пусто)');
      } else if (bioDerived) {
        prompt =
          'Сформулируй поле «' + fieldKey + '» для ролевой игры на русском языке, опираясь СТРОГО на характер, внешность и черновик пользователя (кратко, без клише и markdown). Вариант #' + nonce + '.\n' +
          'Вселенная: ' + draft.universe.title + '\n' +
          'Имя и роль: ' + draft.persona.name + ' — ' + draft.persona.role + '\n' +
          'Характер и внешность: ' + (bioText || '(не задано)') + '\n' +
          'Текущее значение: ' + (current || '(пусто)');
      } else {
        prompt =
          'Детализируй поле «' + fieldKey + '» для ролевой игры на русском языке, сохранив смысл и слова пользователя, без клише и markdown. Вариант #' + nonce + '.\n' +
          'Вселенная: ' + draft.universe.title + '\n' +
          'Текст: ' + current;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-goog-api-key': rt.apiKey
        },
        body: JSON.stringify({
          generationConfig: { temperature: 0.95, topP: 0.95, maxOutputTokens: 380 },
          contents: [{ role: 'user', parts: [{ text: prompt }] }]
        })
      });
      const data = await res.json().catch(function() { return {}; });
      if (!res.ok) throw new Error('http');
      const parts = (((((data || {}).candidates || [])[0] || {}).content || {}).parts) || [];
      nextVal = parts.map(function(p) { return (p && p.text) || ''; }).join('').trim();
      if (!nextVal) throw new Error('empty');
      draft.statusMsg = (bioDerived && bioText)
        ? 'Дополнено по твоему характеру и внешности.'
        : 'Пересобрано по твоему описанию через ИИ.';
    } catch (e) {
      nextVal = localPolish(fieldKey, current);
      draft.statusMsg = 'ИИ не ответил (нет ключа / сеть / квота) — собран черновик из твоих слов.';
    }

    setter(nextVal);
    draft.busyField = '';
    saveDraft(draft);
    renderStep();
  }

  function injectStyles() {
    if (document.getElementById('inrole-wizard-styles')) return;
    const style = document.createElement('style');
    style.id = 'inrole-wizard-styles';
    style.textContent = `
      #inrole-wizard-modal .wiz-steps {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 4px;
      }
      #inrole-wizard-modal .wiz-step-pill {
        padding: 8px 6px; border-radius: 12px; text-align: center; font-size: 12px; font-weight: 700;
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #9aa2b1;
        cursor: pointer;
      }
      #inrole-wizard-modal .wiz-step-pill.active {
        background: rgba(216,180,40,0.18); border-color: var(--gold-bright); color: var(--gold-bright);
      }
      #inrole-wizard-modal .wiz-chips {
        display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none;
      }
      #inrole-wizard-modal .wiz-chips::-webkit-scrollbar { display: none; }
      #inrole-wizard-modal .wiz-chip {
        flex: 0 0 auto; padding: 8px 12px; border-radius: 999px; font-size: 12.5px; font-weight: 600;
        background: #16181e; border: 1px solid rgba(255,255,255,0.12); color: #d6dce8; cursor: pointer;
      }
      #inrole-wizard-modal .wiz-chip.active {
        background: rgba(216,180,40,0.2); border-color: var(--gold-bright); color: var(--gold-bright);
      }
      #inrole-wizard-modal .wiz-label-row {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
      }
      #inrole-wizard-modal .wiz-ai-btn {
        background: rgba(216,180,40,0.16); color: var(--gold-bright);
        border: 1px solid rgba(216,180,40,0.42); border-radius: 999px;
        padding: 3px 10px; font-size: 12px; font-weight: 700; cursor: pointer;
        line-height: 1.3;
      }
      #inrole-wizard-modal .wiz-ai-btn:disabled { opacity: 0.55; cursor: default; }
      #inrole-wizard-modal .wiz-card {
        background: #14161c; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 13px;
        display: flex; flex-direction: column; gap: 8px;
      }
      #inrole-wizard-modal details.wiz-details > summary {
        list-style: none; cursor: pointer; font-size: 13.5px; font-weight: 700; color: #f2d65e;
        padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
      }
      #inrole-wizard-modal details.wiz-details[open] > summary { margin-bottom: 8px; }
    `;
    document.head.appendChild(style);
  }

  let draft = loadDraft();
  let modalEl = null;
  let onCompleteCallback = null;

  function fieldLabel(id, text, fieldKey, value, alwaysShowBtn) {
    const hasText = String(value || '').trim().length > 0;
    const isBusy = draft.busyField === fieldKey;
    const btnHtml = (hasText || alwaysShowBtn)
      ? `<button type="button" class="wiz-ai-btn" data-ai-field="${fieldKey}" ${draft.busyField ? 'disabled' : ''}>${isBusy ? '...' : '✨'}</button>`
      : '';
    return `<div class="wiz-label-row"><label class="field-label" for="${id}">${text}</label>${btnHtml}</div>`;
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'inrole-wizard-modal';
    modalEl.className = 'modal';
    modalEl.innerHTML = `
      <div class="modal-header">
        <button id="wiz-close" class="btn-ghost" type="button">✕</button>
        <span id="wiz-title" class="modal-title">Новый чат</span>
        <button id="wiz-skip" class="btn-ai" type="button">Быстрый старт</button>
      </div>
      <div id="wiz-body" class="modal-body"></div>
      <div class="modal-footer">
        <button id="wiz-back" class="btn-ghost" type="button">← Назад</button>
        <button id="wiz-next" class="btn-accent" type="button">Далее →</button>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.querySelector('#wiz-close').addEventListener('click', close);
    modalEl.querySelector('#wiz-skip').addEventListener('click', function() { finish(true); });
    modalEl.querySelector('#wiz-back').addEventListener('click', function() {
      if (draft.step > 1) {
        draft.step -= 1;
        saveDraft(draft);
        renderStep();
      }
    });
    modalEl.querySelector('#wiz-next').addEventListener('click', function() {
      if (draft.step < 2) {
        draft.step += 1;
        saveDraft(draft);
        renderStep();
      } else {
        finish(false);
      }
    });
    return modalEl;
  }

  function applyPreset(presetName) {
    const p = UNIVERSE_PRESETS[presetName];
    draft.universe.preset = presetName;
    draft.universe.title = presetName;
    if (p) {
      draft.universe.location = p.location;
      draft.universe.events = p.events;
      draft.universe.tone = p.tone;
      draft.universe.worldRole = p.worldRole;
      draft.universe.seedFacts = p.hooks.slice();
      draft.worldState.time = p.time;
      draft.worldState.activeConflicts = p.hooks[0] || '';
      if (!draft.persona.bio && !draft.persona.sourceRoleId) {
        draft.persona.name = p.defaultPersona.name;
        draft.persona.role = p.defaultPersona.role;
        draft.persona.taboo = p.defaultPersona.taboo;
      }
    }
    saveDraft(draft);
  }

  function bindAiButtons(body, map) {
    body.querySelectorAll('[data-ai-field]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const key = btn.getAttribute('data-ai-field');
        const pair = map[key];
        if (!pair) return;
        polishField(key, pair.get, pair.set, !!pair.allowEmpty);
      });
    });
  }

  function renderStep() {
    const body = modalEl.querySelector('#wiz-body');
    const titleEl = modalEl.querySelector('#wiz-title');
    const backBtn = modalEl.querySelector('#wiz-back');
    const nextBtn = modalEl.querySelector('#wiz-next');

    titleEl.textContent = 'Новый чат · ' + draft.step + '/2';
    backBtn.style.visibility = draft.step === 1 ? 'hidden' : 'visible';
    nextBtn.textContent = draft.step < 2 ? 'Далее →' : 'Создать и войти';

    const stepsHtml = `
      <div class="wiz-steps">
        <button type="button" class="wiz-step-pill ${draft.step === 1 ? 'active' : ''}" data-step="1">1. Мир</button>
        <button type="button" class="wiz-step-pill ${draft.step === 2 ? 'active' : ''}" data-step="2">2. Персонаж</button>
      </div>
    `;

    if (draft.step === 1) {
      const presetChips = Object.keys(UNIVERSE_PRESETS).map(function(name) {
        return `<button type="button" class="wiz-chip ${draft.universe.preset === name ? 'active' : ''}" data-preset="${escAttr(name)}">${escAttr(name)}</button>`;
      }).join('');
      const toneChips = TONES.map(function(t) {
        return `<button type="button" class="wiz-chip ${draft.universe.tone === t.id ? 'active' : ''}" data-tone="${t.id}">${t.label}</button>`;
      }).join('');
      const roleChips = WORLD_ROLES.map(function(r) {
        return `<button type="button" class="wiz-chip ${draft.universe.worldRole === r.id ? 'active' : ''}" data-wrole="${r.id}">${r.label}</button>`;
      }).join('');

      body.innerHTML = stepsHtml + `
        <div class="field-group">
          <span class="field-label">Вселенная (можно любую)</span>
          <div class="wiz-chips">${presetChips}</div>
          <div class="hint" style="margin-top:6px;">Или просто напиши своё название ниже — пресеты не обязательны.</div>
        </div>
        <div class="field-group">
          <label class="field-label" for="wiz-u-title">Название мира</label>
          <input id="wiz-u-title" type="text" value="${escAttr(draft.universe.title)}">
        </div>
        <div class="field-group">
          ${fieldLabel('wiz-u-loc', 'Где происходит действие', 'location', draft.universe.location, false)}
          <input id="wiz-u-loc" type="text" placeholder="Город, локация, корабль..." value="${escAttr(draft.universe.location)}">
        </div>
        <div class="field-group">
          ${fieldLabel('wiz-u-events', 'Завязка и ключевые факты (это важнее канона)', 'events', draft.universe.events, false)}
          <textarea id="wiz-u-events" class="mid-box" placeholder="Что произошло, какие AU, сроки, правила...">${escAttr(draft.universe.events)}</textarea>
        </div>
        <div class="field-group">
          <label class="field-label" for="wiz-u-lock">Никогда не забывать (по одному факту на строку)</label>
          <textarea id="wiz-u-lock" class="mid-box" placeholder="Столетняя война закончилась 70 лет назад&#10;Катара — маг воды">${escAttr((draft.universe.lockFacts || []).join('\n'))}</textarea>
        </div>
        <div class="field-group">
          <span class="field-label">Как подавать мои фразы</span>
          <div class="wiz-chips">
            <button type="button" class="wiz-chip ${draft.universe.inputMode === 'weave' ? 'active' : ''}" data-imode="weave">Вплетать в сцену</button>
            <button type="button" class="wiz-chip ${draft.universe.inputMode === 'direct' ? 'active' : ''}" data-imode="direct">Прямая речь</button>
            <button type="button" class="wiz-chip ${draft.universe.inputMode === 'action' ? 'active' : ''}" data-imode="action">Только действие</button>
          </div>
        </div>
        ${draft.statusMsg ? `<div class="hint">${escAttr(draft.statusMsg)}</div>` : ''}
      `;

      body.querySelectorAll('[data-preset]').forEach(function(btn) {
        btn.addEventListener('click', function() { applyPreset(btn.getAttribute('data-preset')); renderStep(); });
      });

      const bindInput = function(id, setter) {
        const n = body.querySelector('#' + id);
        if (n) n.addEventListener('input', function() { setter(n.value); saveDraft(draft); });
      };
      bindInput('wiz-u-title', function(v) { draft.universe.title = v; });
      bindInput('wiz-u-loc', function(v) { draft.universe.location = v; });
      bindInput('wiz-u-events', function(v) { draft.universe.events = v; });
      const lockEl = body.querySelector('#wiz-u-lock');
      if (lockEl) lockEl.addEventListener('input', function() {
        draft.universe.lockFacts = lockEl.value.split('\n').map(function(s) { return s.trim(); }).filter(Boolean);
        saveDraft(draft);
      });
      body.querySelectorAll('[data-imode]').forEach(function(btn) {
        btn.addEventListener('click', function() {
          draft.universe.inputMode = btn.getAttribute('data-imode');
          saveDraft(draft);
          renderStep();
        });
      });

      bindAiButtons(body, {
        location: { get: function() { return draft.universe.location; }, set: function(v) { draft.universe.location = v; }, allowEmpty: false },
        events: { get: function() { return draft.universe.events; }, set: function(v) { draft.universe.events = v; }, allowEmpty: false }
      });
    } else if (draft.step === 2) {
      const savedRoles = readSavedRoles();
      const roleChips = [
        `<button type="button" class="wiz-chip ${!draft.persona.sourceRoleId ? 'active' : ''}" data-pick-role="">Свой черновик</button>`
      ].concat(savedRoles.map(function(r) {
        const active = String(draft.persona.sourceRoleId) === String(r.id);
        return `<button type="button" class="wiz-chip ${active ? 'active' : ''}" data-pick-role="${escAttr(r.id)}">${escAttr(r.name)}</button>`;
      })).join('');

      body.innerHTML = stepsHtml + `
        ${savedRoles.length ? `<div class="field-group"><span class="field-label">Выбрать готового персонажа</span><div class="wiz-chips">${roleChips}</div></div>` : ''}
        <div class="field-group">
          <label class="field-label" for="wiz-p-name">Имя персонажа</label>
          <input id="wiz-p-name" type="text" value="${escAttr(draft.persona.name)}">
        </div>
        <div class="field-group">
          ${fieldLabel('wiz-p-bio', 'Коротко о персонаже', 'bio', draft.persona.bio, true)}
          <textarea id="wiz-p-bio" class="mid-box" placeholder="Характер, внешность или пара фраз. Можно нажать ✨">${escAttr(draft.persona.bio)}</textarea>
          <div class="wiz-chips" style="margin-top:6px;">
            <button type="button" class="wiz-chip" data-style="Саркастичный">Саркастичный</button>
            <button type="button" class="wiz-chip" data-style="Сдержанный">Сдержанный</button>
            <button type="button" class="wiz-chip" data-style="Эмоциональный">Эмоциональный</button>
            <button type="button" class="wiz-chip" data-style="Тактичный">Тактичный</button>
            <button type="button" class="wiz-chip" data-style="Прямой">Прямой</button>
          </div>
        </div>
        ${draft.statusMsg ? `<div class="hint">${escAttr(draft.statusMsg)}</div>` : ''}
      `;

      body.querySelectorAll('[data-pick-role]').forEach(function(btn) {
        btn.addEventListener('click', function() {
          const rid = btn.getAttribute('data-pick-role') || '';
          if (!rid) {
            draft.persona.sourceRoleId = '';
            saveDraft(draft);
            renderStep();
            return;
          }
          const found = savedRoles.find(function(x) { return String(x.id) === rid; });
          if (!found) return;
          draft.persona.sourceRoleId = found.id;
          draft.persona.name = found.name || '';
          draft.persona.gender = found.gender || 'Мужской';
          draft.persona.role = (Array.isArray(found.tags) && found.tags[0]) || found.universe || 'Участник сцены';
          draft.persona.bio = [found.description, found.appearance].filter(Boolean).join(' ').trim();
          draft.persona.taboo = found.dislikes || draft.persona.taboo || '';
          draft.persona.tags = Array.isArray(found.tags) ? found.tags.join(', ') : (found.tags || '');
          try { localStorage.setItem(KEY_ACTIVE_ROLE, String(found.id)); } catch (e) {}
          saveDraft(draft);
          renderStep();
        });
      });

      const bindP = function(id, key) {
        const n = body.querySelector('#' + id);
        if (n) n.addEventListener('input', function() { draft.persona[key] = n.value; saveDraft(draft); });
      };
      bindP('wiz-p-name', 'name');
      bindP('wiz-p-bio', 'bio');
      body.querySelectorAll('[data-style]').forEach(function(btn) {
        btn.addEventListener('click', function() {
          const style = btn.getAttribute('data-style');
          const cur = draft.persona.bio || '';
          if (cur.indexOf(style) === -1) {
            draft.persona.bio = (cur ? cur + ' ' : '') + style + '.';
            saveDraft(draft);
            renderStep();
          }
        });
      });

      bindAiButtons(body, {
        bio: { get: function() { return draft.persona.bio; }, set: function(v) { draft.persona.bio = v; }, allowEmpty: true }
      });
    }

    body.querySelectorAll('.wiz-step-pill').forEach(function(pill) {
      pill.addEventListener('click', function() {
        draft.step = Number(pill.getAttribute('data-step')) || 1;
        saveDraft(draft);
        renderStep();
      });
    });
  }

  function finish(fastStart) {
    if (fastStart) {
      // Быстрый старт: если есть сохранённый черновик — берём его, иначе дефолт
      const existing = loadDraft();
      if (existing && existing.universe && existing.universe.title && existing.universe.events) {
        draft = existing;
      } else {
        draft = createDefaultDraft();
      }
    }
    const univ = (draft.universe.title || 'Живой мир').trim();
    const loc = (draft.universe.location || '').trim();
    const pName = (draft.persona.name || 'Игрок').trim();
    const facts = Array.isArray(draft.universe.seedFacts) ? draft.universe.seedFacts.slice() : [];
    if (draft.universe.events) facts.unshift('Канон/AU сцены: ' + String(draft.universe.events).trim());
    if (draft.persona.taboo) facts.push('Табу игрока: ' + draft.persona.taboo.trim());
    if (draft.persona.secret) facts.push('Секрет/долг игрока: ' + draft.persona.secret.trim());

    if (draft.persona.sourceRoleId && global.PersonaModule && typeof global.PersonaModule.setActivePersona === 'function') {
      try { global.PersonaModule.setActivePersona(draft.persona.sourceRoleId); } catch (e) {}
    }

    const modeHint = draft.universe.inputMode === 'direct'
      ? 'Режим подачи: оставляй слова игрока как прямую речь и описывай реакцию мира вокруг них.'
      : draft.universe.inputMode === 'action'
        ? 'Режим подачи: описывай только последствия и реакцию мира, не переписывай диалог игрока.'
        : 'Режим подачи: вплетай фразы игрока в сцену от третьего лица с эмоцией и жестом.';
    const lockLine = (draft.universe.lockFacts && draft.universe.lockFacts.length)
      ? 'НИКОГДА НЕ ЗАБЫВАТЬ:\n' + draft.universe.lockFacts.map(function(f) { return '- ' + f; }).join('\n') + '\n'
      : '';

    const payload = {
      cfg: {
        universe: univ,
        customUniverse: univ,
        location: loc,
        sceneEvents: draft.universe.events || '',
        eventsSummary: draft.universe.events || '',
        charName: loc ? (univ + ' · ' + loc) : univ,
        charPrompt:
          'ЕДИНСТВЕННАЯ ВСЕЛЕННАЯ: ' + univ + '.\n' +
          (draft.universe.events ? 'КЛЮЧЕВАЯ ЗАВЯЗКА / AU (НЕ ИЗМЕНЯТЬ И НЕ ПОДМЕНЯТЬ ОРИГИНАЛЬНЫМ КАНОНОМ): ' + draft.universe.events + '\n' : '') +
          lockLine +
          modeHint + '\n' +
          'КРИТИЧЕСКИ ВАЖНО: это кастомная вселенная / AU. Любые даты, события и факты из оригинального канона, которые противоречат завязке, считаются несуществующими. Не «исправляй» AU под канон.\n' +
          'Пиши живо, атмосферно и с характером. Описывай эмоции, мимику, детали окружения и последствия действий. Диалоги естественные.\n' +
          'Игрок: ' + pName + (draft.persona.bio ? '. Характер и образ: ' + draft.persona.bio : '') + '\n' +
          'Всегда соблюдай ключевую завязку, факты из memoryLog и список «Никогда не забывать».',
        memoryLog: facts.concat(draft.universe.lockFacts || []),
        inputMode: draft.universe.inputMode || 'weave',
        worldState: {
          location: loc,
          time: draft.worldState.time || '',
          presentCharacters: splitList(draft.worldState.presentCharacters, ','),
          injuriesAndItems: splitList(draft.worldState.injuriesAndItems, ';'),
          activeConflicts: splitList(draft.worldState.activeConflicts, ';')
        }
      },
      pacing: draft.universe.pacing || 'medium',
      introText: 'Мир «' + univ + '» запущен. Твой ход — ' + pName + '.'
    };

    clearDraft();
    close();
    if (typeof onCompleteCallback === 'function') onCompleteCallback(payload);
  }

  function open(onComplete) {
    onCompleteCallback = onComplete;
    draft = loadDraft();
    ensureModal();
    renderStep();
    modalEl.classList.remove('closing');
    modalEl.classList.add('open');
  }

  function close() {
    if (!modalEl) return;
    modalEl.classList.remove('open');
    modalEl.classList.remove('closing');
  }

  global.InRoleWizard = { open: open, close: close };
})(window);
