// @ts-nocheck
(function(global) {
  const KEY_SUB_STATE = 'inrole_subscription_v1';
  const DEFAULT_PROXY_URL = ''; // Например: 'https://your-proxy.workers.dev/api/gemini'
  const DEFAULT_BILLING_URL = ''; // Ссылка на оплату / бота

  const PLANS = [
    {
      id: 'free',
      name: 'Старт',
      price: '0 / мес',
      badge: '',
      desc: 'Свой ключ Gemini API, базовый Хранитель лора, локальные чаты.',
      turnsLimit: 0,
      loreLimit: 0,
      mode: 'byok'
    },
    {
      id: 'pro',
      name: 'Прокси Pro',
      price: '490 / мес',
      badge: 'Популярный',
      desc: 'Доступ без своего ключа через прокси, приоритет сцен и лимит Хранителя лора.',
      turnsLimit: 1200,
      loreLimit: 500,
      mode: 'proxy'
    },
    {
      id: 'unlimited',
      name: 'Безлимит+',
      price: '1 190 / мес',
      badge: 'Максимум',
      desc: 'Расширенные квоты на сцены, память и фоновые проверки.',
      turnsLimit: 5000,
      loreLimit: 2000,
      mode: 'proxy'
    }
  ];

  function createDefaultState() {
    return {
      mode: 'byok', // 'proxy' | 'byok'
      planId: 'free',
      status: 'inactive', // 'active' | 'inactive'
      expiresAt: '',
      proxyUrl: DEFAULT_PROXY_URL,
      billingUrl: DEFAULT_BILLING_URL,
      accessToken: '', // Клиентский токен доступа (НЕ ключ Google)
      usage: {
        turnsUsed: 0,
        turnsLimit: 0,
        loreUsed: 0,
        loreLimit: 0
      }
    };
  }

  function loadState() {
    const base = createDefaultState();
    try {
      const raw = JSON.parse(localStorage.getItem(KEY_SUB_STATE) || 'null');
      if (!raw || typeof raw !== 'object') return base;
      return Object.assign({}, base, raw, {
        usage: Object.assign({}, base.usage, raw.usage || {})
      });
    } catch (e) {
      return base;
    }
  }

  function saveState(next) {
    try {
      localStorage.setItem(KEY_SUB_STATE, JSON.stringify(next));
    } catch (e) {}
  }

  function maskToken(token) {
    const s = String(token || '').trim();
    if (!s) return 'не выдан';
    if (s.length <= 10) return '••••';
    return s.slice(0, 8) + '••••' + s.slice(-4);
  }

  function escAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function pct(used, limit) {
    if (!limit || limit <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((Number(used || 0) / Number(limit)) * 100)));
  }

  let state = loadState();
  let modalEl = null;
  let statusText = '';
  const listeners = [];

  function notify() {
    listeners.slice().forEach(function(fn) {
      try { fn(getSnapshot()); } catch (e) {}
    });
  }

  function getSnapshot() {
    return JSON.parse(JSON.stringify(state));
  }

  function injectStyles() {
    if (document.getElementById('inrole-sub-styles')) return;
    const style = document.createElement('style');
    style.id = 'inrole-sub-styles';
    style.textContent = `
      #inrole-sub-modal .sub-card {
        background: #14161c;
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 16px;
        padding: 13px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      #inrole-sub-modal .sub-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      #inrole-sub-modal .sub-pill {
        font-size: 11.5px;
        font-weight: 700;
        padding: 3px 10px;
        border-radius: 999px;
        border: 1px solid rgba(216,180,40,0.45);
        color: var(--gold-bright);
        background: rgba(216,180,40,0.14);
      }
      #inrole-sub-modal .sub-pill.is-off {
        color: #aab2c0;
        border-color: rgba(255,255,255,0.16);
        background: rgba(255,255,255,0.05);
      }
      #inrole-sub-modal .sub-mode-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      #inrole-sub-modal .sub-mode-btn {
        padding: 11px 10px;
        border-radius: 14px;
        background: #16181e;
        color: #d7dde8;
        border: 1px solid rgba(255,255,255,0.12);
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      #inrole-sub-modal .sub-mode-btn.active {
        background: rgba(216,180,40,0.18);
        border-color: var(--gold-bright);
        color: var(--gold-bright);
      }
      #inrole-sub-modal .sub-token-row {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      #inrole-sub-modal .sub-token-box {
        flex: 1;
        min-width: 0;
        background: #0d0f13;
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 12px;
        padding: 10px 12px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 13px;
        color: #f4f5f8;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      #inrole-sub-modal .sub-plans {
        display: grid;
        grid-template-columns: 1fr;
        gap: 9px;
      }
      @media (min-width: 680px) {
        #inrole-sub-modal .sub-plans { grid-template-columns: repeat(3, 1fr); }
      }
      #inrole-sub-modal .sub-plan {
        background: #14161c;
        border: 1px solid rgba(255,255,255,0.11);
        border-radius: 16px;
        padding: 13px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 10px;
      }
      #inrole-sub-modal .sub-plan.active {
        border-color: var(--gold-bright);
        box-shadow: 0 0 0 1px rgba(246,223,126,0.25);
      }
      #inrole-sub-modal .sub-bar-track {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: rgba(255,255,255,0.09);
        overflow: hidden;
      }
      #inrole-sub-modal .sub-bar-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, var(--gold), var(--gold-bright));
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'inrole-sub-modal';
    modalEl.className = 'modal';
    modalEl.innerHTML = `
      <div class="modal-header">
        <button id="sub-close" class="btn-ghost" type="button">✕</button>
        <span class="modal-title">Подписка и доступ</span>
        <span id="sub-status-pill" class="sub-pill is-off">Неактивна</span>
      </div>
      <div id="sub-body" class="modal-body"></div>
      <div class="modal-footer">
        <button id="sub-open-billing" class="btn-accent" type="button">Оформить / продлить подписку</button>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.querySelector('#sub-close').addEventListener('click', close);
    modalEl.querySelector('#sub-open-billing').addEventListener('click', function() {
      if (state.billingUrl) {
        global.open(state.billingUrl, '_blank', 'noopener,noreferrer');
      } else {
        statusText = 'Укажи URL оплаты (billingUrl) или подключи токен доступа ниже.';
        renderModal();
      }
    });
    return modalEl;
  }

  function renderModal() {
    ensureModal();
    const pill = modalEl.querySelector('#sub-status-pill');
    const isActive = state.status === 'active';
    pill.textContent = isActive ? ('Активна' + (state.expiresAt ? ' до ' + state.expiresAt : '')) : 'Неактивна';
    pill.classList.toggle('is-off', !isActive);

    const turnsPct = pct(state.usage.turnsUsed, state.usage.turnsLimit);
    const lorePct = pct(state.usage.loreUsed, state.usage.loreLimit);

    const plansHtml = PLANS.map(function(plan) {
      const isCurrent = state.planId === plan.id;
      return `
        <div class="sub-plan ${isCurrent ? 'active' : ''}">
          <div>
            <div class="sub-top-row">
              <b>${escAttr(plan.name)}</b>
              ${plan.badge ? `<span class="sub-pill">${escAttr(plan.badge)}</span>` : ''}
            </div>
            <div style="font-size:18px;font-weight:800;color:var(--gold-bright);margin-top:6px;">${escAttr(plan.price)}</div>
            <div class="hint" style="margin-top:6px;">${escAttr(plan.desc)}</div>
          </div>
          <button type="button" class="${isCurrent ? 'btn-accent' : 'btn-ghost'}" data-select-plan="${plan.id}" style="width:100%;font-size:13px;">
            ${isCurrent ? 'Выбран' : 'Выбрать'}
          </button>
        </div>
      `;
    }).join('');

    const body = modalEl.querySelector('#sub-body');
    body.innerHTML = `
      <div class="sub-card">
        <span class="field-label">Режим доступа</span>
        <div class="sub-mode-grid">
          <button type="button" class="sub-mode-btn ${state.mode === 'proxy' ? 'active' : ''}" data-sub-mode="proxy">Подписка (прокси)</button>
          <button type="button" class="sub-mode-btn ${state.mode === 'byok' ? 'active' : ''}" data-sub-mode="byok">Свой ключ Gemini</button>
        </div>
        <div class="hint">Реальный ключ Google скрыт на сервере. В браузере хранится только твой токен доступа.</div>
      </div>

      <div class="sub-card">
        <span class="field-label">Личный токен доступа</span>
        <div class="sub-token-row">
          <div class="sub-token-box" title="${escAttr(state.accessToken)}">${escAttr(maskToken(state.accessToken))}</div>
          <button type="button" id="sub-copy-token" class="btn-ai">Копировать</button>
        </div>
        <input id="sub-token-input" type="password" placeholder="Вставить токен подписки (ir_live_...)" value="${escAttr(state.accessToken)}">
        <input id="sub-proxy-input" type="url" placeholder="URL прокси-сервера (https://.../api/gemini)" value="${escAttr(state.proxyUrl)}">
        <button type="button" id="sub-save-access" class="btn-ghost" style="width:100%;font-size:13px;">Сохранить токен и прокси</button>
      </div>

      <div class="sub-plans">${plansHtml}</div>

      <div class="sub-card">
        <span class="field-label">Квоты периода</span>
        <div>
          <div class="sub-top-row"><span class="hint">Ходы в сцене</span><span class="hint">${state.usage.turnsUsed} / ${state.usage.turnsLimit || '∞'}</span></div>
          <div class="sub-bar-track"><div class="sub-bar-fill" style="width:${turnsPct}%"></div></div>
        </div>
        <div>
          <div class="sub-top-row"><span class="hint">Хранитель лора</span><span class="hint">${state.usage.loreUsed} / ${state.usage.loreLimit || '∞'}</span></div>
          <div class="sub-bar-track"><div class="sub-bar-fill" style="width:${lorePct}%"></div></div>
        </div>
      </div>

      ${statusText ? `<div class="hint" style="color:var(--gold-bright);">${escAttr(statusText)}</div>` : ''}
    `;

    body.querySelectorAll('[data-sub-mode]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        state.mode = btn.getAttribute('data-sub-mode') === 'proxy' ? 'proxy' : 'byok';
        saveState(state);
        statusText = state.mode === 'proxy' ? 'Включён режим подписки через прокси.' : 'Включён режим своего ключа (BYOK).';
        renderModal();
        notify();
      });
    });

    body.querySelectorAll('[data-select-plan]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const planId = btn.getAttribute('data-select-plan');
        const found = PLANS.find(function(p) { return p.id === planId; });
        if (!found) return;
        state.planId = found.id;
        state.mode = found.mode;
        state.usage.turnsLimit = found.turnsLimit;
        state.usage.loreLimit = found.loreLimit;
        saveState(state);
        statusText = 'Выбран тариф «' + found.name + '».';
        renderModal();
        notify();
      });
    });

    const copyBtn = body.querySelector('#sub-copy-token');
    if (copyBtn) {
      copyBtn.addEventListener('click', function() {
        if (!state.accessToken) {
          statusText = 'Токен ещё не задан.';
          renderModal();
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(state.accessToken).catch(function() {});
        }
        statusText = 'Токен скопирован.';
        renderModal();
      });
    }

    const saveBtn = body.querySelector('#sub-save-access');
    if (saveBtn) {
      saveBtn.addEventListener('click', function() {
        const tok = String((body.querySelector('#sub-token-input') || {}).value || '').trim();
        const proxy = String((body.querySelector('#sub-proxy-input') || {}).value || '').trim();
        state.accessToken = tok;
        state.proxyUrl = proxy;
        if (tok) state.status = 'active';
        saveState(state);
        statusText = 'Настройки доступа сохранены локально.';
        renderModal();
        notify();
      });
    }
  }

  function open() {
    state = loadState();
    statusText = '';
    ensureModal();
    renderModal();
    modalEl.classList.remove('closing');
    modalEl.classList.add('open');
  }

  function close() {
    if (!modalEl) return;
    modalEl.classList.remove('open');
    modalEl.classList.remove('closing');
  }

  function trackUsage(kind) {
    if (kind === 'lore') state.usage.loreUsed = Number(state.usage.loreUsed || 0) + 1;
    else state.usage.turnsUsed = Number(state.usage.turnsUsed || 0) + 1;
    saveState(state);
  }

  async function generateContent(opts) {
    const cfg = opts || {};
    const kind = cfg.kind === 'lore' ? 'lore' : 'turn';
    const model = String(cfg.model || 'gemini-2.5-flash').trim();
    const bodyPayload = cfg.body || {};

    if (state.mode === 'proxy' && state.proxyUrl && state.accessToken) {
      const res = await fetch(state.proxyUrl, {
        method: 'POST',
        signal: cfg.signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + state.accessToken,
          'X-InRole-Kind': kind
        },
        body: JSON.stringify({ model: model, kind: kind, payload: bodyPayload })
      });
      const data = await res.json().catch(function() { return {}; });
      if (!res.ok) throw new Error((data && data.error) || ('Proxy HTTP ' + res.status));
      if (data && data.usage) {
        state.usage = Object.assign({}, state.usage, data.usage);
        saveState(state);
      } else {
        trackUsage(kind);
      }
      return data.data || data;
    }

    const rt = (typeof global.getRuntimeConfig === 'function' && global.getRuntimeConfig()) || {};
    const apiKey = String(cfg.apiKey || rt.apiKey || '').trim();
    if (!apiKey) throw new Error('Не задан API ключ в Настройках и не настроен прокси-токен подписки.');

    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent';
    const res = await fetch(url, {
      method: 'POST',
      signal: cfg.signal,
      headers: { 
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(bodyPayload)
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) throw new Error((data && data.error && data.error.message) || ('HTTP ' + res.status));
    trackUsage(kind);
    return data;
  }

  function injectPlusMenuButton() {
    // Кнопка скрыта, пока не настроен реальный прокси/биллинг
    return;
    const grid = document.querySelector('#plus-drawer .plus-grid');
    if (!grid || document.getElementById('plus-subscription')) return;
    const btn = document.createElement('button');
    btn.id = 'plus-subscription';
    btn.className = 'plus-item is-accent';
    btn.type = 'button';
    btn.innerHTML = '<span class="plus-icon">💎</span><span class="plus-label">Подписка</span>';
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      const drawer = document.getElementById('plus-drawer');
      if (drawer) drawer.classList.remove('open');
      open();
    });
    grid.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectPlusMenuButton);
  } else {
    injectPlusMenuButton();
  }

  global.InRoleSubscription = {
    open: open,
    close: close,
    getSnapshot: getSnapshot,
    generateContent: generateContent,
    onChange: function(fn) {
      if (typeof fn === 'function' && listeners.indexOf(fn) === -1) listeners.push(fn);
    }
  };
})(window);
