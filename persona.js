// @ts-nocheck
(function(global) {
  const KEY_LIST = 'rp_final_roles';
  const KEY_ACTIVE = 'rp_final_active_role';

  const fallbackRoles = [
    {
      id: 'role-player',
      universe: 'Волчонок',
      name: 'Игрок',
      gender: 'Мужской',
      description: 'Живой участник мира со своим характером, сильными сторонами и уязвимостями.',
      age: '18',
      appearance: 'Одежда под стать месту и сцене, внимательный взгляд, живая мимика.',
      likes: 'Хорошие диалоги, честный вызов и движуха.',
      dislikes: 'Скуку, фальшь и давление.',
      tags: ['Игрок']
    }
  ];

  const defaultNamesByUniverse = {
    'Волчонок': 'Стайлз Стилински',
    'Гарри Поттер': 'Драко Малфой',
    'Аватар: Легенда об Аанге': 'Аанг',
    'Перси Джексон': 'Перси Джексон',
    'Тёмное фэнтези': 'Кайлен Вейл',
    'Современность': 'Артём Волков'
  };

  function safeParseRoles() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY_LIST) || 'null');
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) {}
    return fallbackRoles.slice();
  }

  let roles = safeParseRoles();
  let activeId = localStorage.getItem(KEY_ACTIVE) || (roles[0] && roles[0].id) || 'role-player';
  if (!roles.some(function(r) { return r.id === activeId; }) && roles[0]) activeId = roles[0].id;

  let candidateId = activeId;
  let editingId = null;
  let genderVal = 'Мужской';
  const changeListeners = [];
  let isAnimating = false;

  const ui = {
    listModal: document.getElementById('persona-modal'),
    closeList: document.getElementById('close-persona-modal'),
    openNew: document.getElementById('open-create-persona'),
    listBox: document.getElementById('persona-list'),
    confirmBtn: document.getElementById('confirm-persona-btn'),
    editModal: document.getElementById('persona-editor-modal'),
    backBtn: document.getElementById('back-to-persona-list'),
    editTitle: document.getElementById('editor-title'),
    aiBtn: document.getElementById('auto-fill-persona'),
    universe: document.getElementById('p-universe'),
    name: document.getElementById('p-name'),
    counter: document.getElementById('name-counter'),
    desc: document.getElementById('p-desc'),
    age: document.getElementById('p-age'),
    appearance: document.getElementById('p-appearance'),
    likes: document.getElementById('p-likes'),
    dislikes: document.getElementById('p-dislikes'),
    tags: document.getElementById('p-tags'),
    status: document.getElementById('autofill-status'),
    saveBtn: document.getElementById('save-persona-btn')
  };

  const fields = [ui.desc, ui.age, ui.appearance, ui.likes, ui.dislikes, ui.tags].filter(Boolean);

  function updateCounter() {
    if (ui.name && ui.counter) ui.counter.textContent = (ui.name.value || '').length + '/40';
  }

  function flash(el) {
    if (!el) return;
    el.classList.remove('ai-filled-flash');
    void el.offsetWidth;
    el.classList.add('ai-filled-flash');
    setTimeout(function() { el.classList.remove('ai-filled-flash'); }, 500);
  }

  function setLoading(on) {
    if (ui.aiBtn) {
      ui.aiBtn.disabled = !!on;
      ui.aiBtn.classList.toggle('is-loading', !!on);
    }
    fields.forEach(function(el, idx) {
      el.classList.toggle('ai-generating', !!on);
      if (on) {
        setTimeout(function() { if (el.classList.contains('ai-generating')) flash(el); }, idx * 120);
      }
    });
  }

  function typeTextIntoField(el, text, stepMs) {
    return new Promise(function(resolve) {
      if (!el) return resolve();
      const str = String(text || '');
      el.value = '';
      flash(el);
      let i = 0;
      const step = Math.max(3, Math.ceil(str.length / 40));
      function tick() {
        i += step;
        el.value = str.slice(0, i);
        if (i < str.length) setTimeout(tick, stepMs || 14);
        else { el.value = str; resolve(); }
      }
      tick();
    });
  }

  function persist() {
    try {
      localStorage.setItem(KEY_LIST, JSON.stringify(roles));
      localStorage.setItem(KEY_ACTIVE, activeId);
    } catch (e) {}
  }

  function getActivePersona() {
    return roles.find(function(r) { return r.id === activeId; }) || roles[0] || fallbackRoles[0];
  }

  function formatPersonaContext(p) {
    if (!p) return 'Игрок';
    return [
      'Имя: ' + p.name,
      'Вселенная: ' + (p.universe || ''),
      'Пол: ' + (p.gender || ''),
      p.age ? 'Возраст: ' + p.age : '',
      p.description ? 'Описание: ' + p.description : '',
      p.appearance ? 'Внешность: ' + p.appearance : '',
      p.likes ? 'Нравится: ' + p.likes : '',
      p.dislikes ? 'Неприязни: ' + p.dislikes : ''
    ].filter(Boolean).join(' | ');
  }

  function setGender(val) {
    genderVal = val || 'Мужской';
    document.querySelectorAll('.gender-btn').forEach(function(b) {
      b.classList.toggle('selected', b.getAttribute('data-gender') === genderVal);
    });
  }

  function notifyChange() {
    const active = getActivePersona();
    const chipUser = document.getElementById('chip-user');
    if (chipUser && active && active.name) chipUser.textContent = '👤 Персонаж: ' + active.name;
    const capName = document.getElementById('capsule-persona-name');
    const plusLabel = document.getElementById('plus-persona-label');
    if (active && active.name) {
      if (capName) capName.textContent = active.name;
      if (plusLabel) plusLabel.textContent = active.name;
    }
    changeListeners.slice().forEach(function(fn) { try { fn(); } catch (e) {} });
  }

  function renderList() {
    if (!ui.listBox) return;
    ui.listBox.innerHTML = '';
    roles.forEach(function(r) {
      const card = document.createElement('div');
      card.className = 'persona-card' + (r.id === candidateId ? ' active' : '');
      card.onclick = function() { candidateId = r.id; renderList(); };

      const top = document.createElement('div');
      top.className = 'persona-top';
      const title = document.createElement('div');
      title.className = 'persona-name';
      title.textContent = r.name + (r.id === activeId ? ' (активен)' : '');

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = '✎';
      editBtn.onclick = function(e) { e.stopPropagation(); openEditor(r); };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn';
      delBtn.textContent = '✕';
      delBtn.style.marginLeft = '4px';
      delBtn.onclick = function(e) {
        e.stopPropagation();
        if (roles.length <= 1) {
          if (ui.status) ui.status.textContent = 'Нельзя удалить последнего персонажа.';
          return;
        }
        if (!confirm('Удалить персонажа «' + r.name + '»?')) return;
        roles = roles.filter(function(x) { return x.id !== r.id; });
        if (activeId === r.id) activeId = roles[0].id;
        if (candidateId === r.id) candidateId = activeId;
        persist();
        renderList();
        notifyChange();
      };

      top.appendChild(title);
      top.appendChild(editBtn);
      top.appendChild(delBtn);
      card.appendChild(top);

      const d = document.createElement('div');
      d.className = 'persona-desc';
      d.textContent = r.description || '';
      card.appendChild(d);
      ui.listBox.appendChild(card);
    });
  }

  function openModal() {
    roles = safeParseRoles();
    candidateId = activeId;
    renderList();
    if (ui.listModal) ui.listModal.classList.add('open');
  }

  function closeModal() {
    if (ui.listModal) ui.listModal.classList.remove('open');
  }

  function openEditor(r) {
    editingId = r ? r.id : null;
    if (ui.editTitle) ui.editTitle.textContent = r ? 'Изменить персонажа' : 'Создать персонажа';
    if (ui.universe) {
      const u = (r && r.universe) || 'Волчонок';
      const hasOpt = Array.from(ui.universe.options).some(function(o) { return o.value === u; });
      if (!hasOpt && u) {
        const opt = document.createElement('option');
        opt.value = u;
        opt.textContent = u;
        ui.universe.appendChild(opt);
      }
      ui.universe.value = u;
    }
    if (ui.name) ui.name.value = (r && r.name) || '';
    updateCounter();
    setGender((r && r.gender) || 'Мужской');
    if (ui.desc) ui.desc.value = (r && r.description) || '';
    if (ui.age) ui.age.value = (r && r.age) || '';
    if (ui.appearance) ui.appearance.value = (r && r.appearance) || '';
    if (ui.likes) ui.likes.value = (r && r.likes) || '';
    if (ui.dislikes) ui.dislikes.value = (r && r.dislikes) || '';
    if (ui.tags) ui.tags.value = (r && Array.isArray(r.tags)) ? r.tags.join(', ') : '';
    if (ui.status) ui.status.textContent = 'Нажми «✨ Автозаполнить» — соберу профиль с анимацией.';
    if (ui.editModal) ui.editModal.classList.add('open');
  }

  function closeEditor() {
    if (ui.editModal) ui.editModal.classList.remove('open');
  }

  function buildRichProfile(name, univ, g) {
    const low = name.toLowerCase();
    if (low.indexOf('стайлз') !== -1 || low.indexOf('стилински') !== -1) {
      return {
        gender: 'Мужской', age: '19',
        description: 'Болтливый, сообразительный и упрямый генератор идей, который не лезет за словом в карман и тащит друзей из самых тупых передряг.',
        appearance: 'Короткие тёмные волосы, живая мимика, клетчатая рубашка или худи, вечно настороженный взгляд.',
        likes: 'Сарказм, расследования, верную стаю и драйв.',
        dislikes: 'Когда его не слушают, панику и бессмысленные жертвы.',
        tags: ['Волчонок', 'Сарказм', 'Тактик']
      };
    }
    if (low.indexOf('малфой') !== -1 || low.indexOf('драко') !== -1) {
      return {
        gender: 'Мужской', age: '18',
        description: 'Надменный, язвительный и собранный аристократ. Умеет больно задеть словом и держит фасон до последнего.',
        appearance: 'Платиново-светлые волосы, зачёсанные назад, холодные серо-голубые глаза, тёмный костюм или мантия.',
        likes: 'Статус, колкую иронию и контроль над ситуацией.',
        dislikes: 'Унижение, проигрыш и нравоучения.',
        tags: ['Аристократ', 'Язвительный', 'Гордый']
      };
    }
    return {
      gender: g, age: '21',
      description: name + ' — живой, упрямый и наблюдательный персонаж из вселенной «' + univ + '». Быстро читает людей и обстановку, умеет постоять за себя.',
      appearance: 'Выразительный взгляд, живая мимика, одежда под стать миру «' + univ + '» и запоминающаяся деталь.',
      likes: 'Острые диалоги, сильных игроков рядом и движение в сцене.',
      dislikes: 'Фальшь, скуку, высокомерие и пустые обещания.',
      tags: [univ, g, 'Живой образ']
    };
  }

  async function requestAiProfile(name, univ, g) {
    const rt = (global.getRuntimeConfig && global.getRuntimeConfig()) || {};
    const apiKey = String(rt.apiKey || '').trim();
    if (!apiKey) return buildRichProfile(name, univ, g);

    const models = [rt.helperModel, rt.model, 'gemini-3.5-flash-lite', 'gemini-2.5-flash'].filter(Boolean);
    for (let i = 0; i < models.length; i++) {
      const mdl = String(models[i]).trim();
      try {
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(mdl) + ':generateContent';
        const prompt =
          'Распиши подробно персонажа для ролевой игры на русском (характер, сильные и слабые стороны, внешность, симпатии, неприязни). ' +
          'Верни ТОЛЬКО JSON без markdown: ' +
          '{"gender":"Мужской|Женский|Другие","description":"...","age":"...","appearance":"...","likes":"...","dislikes":"...","tags":["..."]}. ' +
          'Имя: ' + name + '. Вселенная: ' + univ + '. Пол: ' + g;

        const res = await fetch(url, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            generationConfig: { maxOutputTokens: 900, temperature: 0.85, responseMimeType: 'application/json' },
            contents: [{ role: 'user', parts: [{ text: prompt }] }]
          })
        });
        if (!res.ok) continue;
        const data = await res.json().catch(function() { return null; });
        const raw = ((((((data || {}).candidates || [])[0] || {}).content || {}).parts) || [])
          .map(function(x) { return (x && x.text) || ''; }).join('');
        const clean = raw.replace(/```json|```/gi, '').trim();
        const s = clean.indexOf('{');
        const e = clean.lastIndexOf('}');
        if (s === -1 || e === -1) continue;
        const parsed = JSON.parse(clean.slice(s, e + 1));
        if (parsed && (parsed.description || parsed.appearance)) return parsed;
      } catch (err) {}
    }
    return buildRichProfile(name, univ, g);
  }

  async function animateProfileFill(profile) {
    if (!profile) return;
    if (profile.gender) setGender(profile.gender);
    const steps = [
      { el: ui.desc, val: profile.description, ms: 10 },
      { el: ui.age, val: profile.age, ms: 16 },
      { el: ui.appearance, val: profile.appearance, ms: 10 },
      { el: ui.likes, val: profile.likes, ms: 12 },
      { el: ui.dislikes, val: profile.dislikes, ms: 12 },
      { el: ui.tags, val: Array.isArray(profile.tags) ? profile.tags.join(', ') : profile.tags, ms: 14 }
    ];
    for (let i = 0; i < steps.length; i++) {
      const item = steps[i];
      if (!item.el || !item.val) continue;
      await typeTextIntoField(item.el, item.val, item.ms);
    }
  }

  async function autoFill() {
    if (isAnimating) return;
    isAnimating = true;
    const univ = ui.universe ? ui.universe.value : 'Волчонок';
    let n = ui.name ? ui.name.value.trim() : '';
    if (!n) {
      n = defaultNamesByUniverse[univ] || 'Игрок';
      if (ui.name) { ui.name.value = n; updateCounter(); flash(ui.name); }
    }
    setLoading(true);
    if (ui.status) ui.status.textContent = '✨ ИИ собирает профиль для «' + n + '»...';
    try {
      const profile = await requestAiProfile(n, univ, genderVal);
      setLoading(false);
      await animateProfileFill(profile);
      if (ui.status) ui.status.textContent = 'Готово! Поля заполнены — можно подправить.';
    } finally {
      setLoading(false);
      isAnimating = false;
    }
  }

  if (ui.name) ui.name.addEventListener('input', updateCounter);
  document.querySelectorAll('.gender-btn').forEach(function(b) {
    b.addEventListener('click', function() { setGender(b.getAttribute('data-gender')); });
  });
  if (ui.closeList) ui.closeList.addEventListener('click', closeModal);
  if (ui.openNew) ui.openNew.addEventListener('click', function() { openEditor(null); });
  if (ui.backBtn) ui.backBtn.addEventListener('click', closeEditor);
  if (ui.aiBtn) ui.aiBtn.addEventListener('click', autoFill);
  if (ui.confirmBtn) {
    ui.confirmBtn.addEventListener('click', function() {
      if (candidateId) { activeId = candidateId; persist(); notifyChange(); }
      closeModal();
    });
  }
  if (ui.saveBtn) {
    ui.saveBtn.addEventListener('click', function() {
      const n = ui.name ? ui.name.value.trim() : '';
      if (!n) { if (ui.status) ui.status.textContent = 'Нужно имя.'; return; }
      const item = {
        id: editingId || ('r_' + Date.now()),
        universe: ui.universe ? ui.universe.value : 'Волчонок',
        name: n,
        gender: genderVal,
        description: ui.desc ? ui.desc.value.trim() : '',
        age: ui.age ? ui.age.value.trim() : '',
        appearance: ui.appearance ? ui.appearance.value.trim() : '',
        likes: ui.likes ? ui.likes.value.trim() : '',
        dislikes: ui.dislikes ? ui.dislikes.value.trim() : '',
        tags: (ui.tags ? ui.tags.value : '').split(',').map(function(s) { return s.trim(); }).filter(Boolean)
      };
      const idx = roles.findIndex(function(x) { return x.id === item.id; });
      if (idx >= 0) roles[idx] = item; else roles.unshift(item);
      activeId = item.id; candidateId = item.id;
      persist(); renderList(); notifyChange(); closeEditor();
    });
  }

  persist();
  notifyChange();

  global.PersonaModule = {
    openModal: openModal, closeModal: closeModal, openEditor: openEditor,
    getActivePersona: getActivePersona, formatPersonaContext: formatPersonaContext,
    setActivePersona: function(id) {
      if (roles.some(function(r) { return r.id === id; })) {
        activeId = id;
        candidateId = id;
        persist();
        notifyChange();
      }
    },
    onChange: function(fn) {
      if (typeof fn === 'function' && changeListeners.indexOf(fn) === -1) changeListeners.push(fn);
    }
  };
})(window);