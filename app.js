const $ = id => document.getElementById(id);
const STORE = 'secret-santa-v1';
const uid = () => Math.random().toString(36).slice(2, 10);

function detectLang() {
  for (const l of navigator.languages || [navigator.language]) {
    const c = String(l).slice(0, 2).toLowerCase();
    if (I18N[c]) return c;
  }
  return 'en';
}
let lang = detectLang();

function t(key, vars = {}) {
  const v = I18N[lang][key] ?? I18N.en[key];
  return typeof v === 'function' ? v(vars) : v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(m[1], m[2] - 1, m[3])) : '';
}

function applyI18n() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('[data-i18n-ph]').forEach(el => (el.placeholder = t(el.dataset.i18nPh)));
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
}

function mountLangs(onChange) {
  document.querySelectorAll('.langs-slot').forEach(slot => {
    slot.replaceWith($('langs-tpl').content.cloneNode(true));
  });
  document.querySelectorAll('[data-lang]').forEach(b => (b.onclick = () => {
    lang = b.dataset.lang;
    onChange();
  }));
}

/* ======================= REVEAL ======================= */
const token = (location.hash.match(/^#r=([\w-]+)/) || [])[1];
addEventListener('hashchange', () => location.reload());

if (token) {
  const data = SS.decode(token);
  if (data && I18N[data.l]) lang = data.l;
  const rev = $('rev');
  rev.hidden = false;

  const render = () => {
    applyI18n();
    document.title = 'Secret Santa 🎁';
    if (!data) {
      rev.querySelectorAll('.intro,.scene,.tap,.eyebrow').forEach(el => (el.hidden = true));
      $('r-invalid').hidden = false;
      return;
    }
    $('r-event').textContent = data.e || '';
    $('r-event').hidden = !data.e;
    $('r-hi').textContent = t('hi', { name: data.g });
    $('r-lbl').textContent = t('yourPerson', { name: data.g });
    $('r-name').textContent = data.r;
    $('r-budget').textContent = data.b || '';
    $('r-budget-box').hidden = !data.b;
    $('r-date').textContent = formatDate(data.d);
    $('r-date-box').hidden = !data.d;
  };
  mountLangs(render);
  render();

  // Timing of the whole sequence lives in styles.css (.opened rules); JS only adds confetti.
  $('gift').onclick = () => {
    rev.classList.add('opened');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) confetti();
  };
  $('again').onclick = () => {
    rev.classList.remove('opened');
    document.querySelectorAll('.confetti').forEach(c => c.remove());
    $('gift').focus();
  };

  function confetti() {
    const colors = ['#b3262e', '#c99a3c', '#2f5d46', '#e8c56d', '#ffffff', '#d9434b'];
    for (let i = 0; i < 40; i++) {
      const c = document.createElement('span');
      c.className = 'confetti';
      const w = 5 + Math.random() * 6;
      c.style.cssText = `width:${w}px;height:${w * (0.4 + Math.random() * 0.8)}px;background:${colors[i % colors.length]}`;
      $('scene').appendChild(c);
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
      const v = 120 + Math.random() * 170;
      const x = Math.cos(ang) * v, y = Math.sin(ang) * v, r = (Math.random() - 0.5) * 720;
      c.animate([
        { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
        { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.05 },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${r / 2}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${x * 1.25}px), calc(-50% + ${y + 260}px)) rotate(${r}deg)`, opacity: 0 },
      ], { duration: 1700 + Math.random() * 900, delay: 330 + Math.random() * 120, easing: 'cubic-bezier(.2,.6,.35,1)', fill: 'both' })
        .onfinish = () => c.remove();
    }
  }

  const snow = $('snow');
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('i');
    const z = 2 + Math.random() * 5;
    s.style.cssText = `left:${Math.random() * 100}%;width:${z}px;height:${z}px;opacity:${0.5 + Math.random() * 0.5};animation-duration:${8 + Math.random() * 10}s;animation-delay:-${Math.random() * 18}s`;
    snow.appendChild(s);
  }
} else {
  initOrganizer();
}

/* ======================= ORGANIZER ======================= */
function initOrganizer() {
  const blank = () => ({ id: uid(), name: '', phone: '' });
  let state;
  try { state = JSON.parse(localStorage.getItem(STORE)); } catch { state = null; }
  if (!state || !Array.isArray(state.people)) {
    state = { event: { name: '', budget: '', date: '' }, people: [blank(), blank(), blank()], excl: [], both: true, draw: null, sent: {} };
  }
  if (state.lang && I18N[state.lang]) lang = state.lang;
  const save = () => {
    state.lang = lang;
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* private mode: state lives in memory */ }
  };
  const byId = id => state.people.find(p => p.id === id);
  const named = () => state.people.filter(p => p.name.trim());
  // a bare country code like "+55" counts as "no number"
  const hasPhone = p => p.phone.replace(/\D/g, '').length > 4;

  $('org').hidden = false;

  /* ---- event ---- */
  document.querySelectorAll('[data-ev]').forEach(el => {
    el.value = state.event[el.dataset.ev] || '';
    el.oninput = () => {
      state.event[el.dataset.ev] = el.value;
      save();
      renderDate();
      renderSide();
    };
  });
  const dateIn = $('ev-date');
  dateIn.addEventListener('click', () => { try { dateIn.showPicker(); } catch { /* old browser: native behaviour */ } });
  function renderDate() {
    const txt = formatDate(state.event.date);
    $('ev-date-text').textContent = txt || t('pickDate');
    $('ev-date-text').classList.toggle('empty', !txt);
  }

  /* ---- people ---- */
  const list = $('people');
  function renderPeople() {
    list.textContent = '';
    state.people.forEach(p => {
      const row = document.createElement('div');
      row.className = 'prow';
      row.dataset.id = p.id;
      row.innerHTML = '<div class="av" aria-hidden="true"></div><div class="ins"><input class="in" data-f="name" maxlength="40" autocomplete="off"><input class="in" data-f="phone" type="tel" inputmode="tel" autocomplete="off"></div><button type="button" class="ico">✕</button>';
      const [name, phone] = row.querySelectorAll('input');
      name.value = p.name;
      phone.value = p.phone;
      name.placeholder = t('namePh');
      phone.placeholder = t('phonePh');
      name.setAttribute('aria-label', t('namePh'));
      phone.setAttribute('aria-label', 'WhatsApp');
      row.querySelector('.av').textContent = (p.name.trim()[0] || '?').toUpperCase();
      row.querySelector('button').setAttribute('aria-label', t('remove', { name: p.name || '?' }));
      list.appendChild(row);
    });
  }
  list.addEventListener('input', e => {
    const row = e.target.closest('.prow');
    const p = byId(row.dataset.id);
    p[e.target.dataset.f] = e.target.value;
    e.target.removeAttribute('aria-invalid');
    // phone fixed after the draw: links stay valid, but this person needs the message again
    if (state.draw && e.target.dataset.f === 'phone') delete state.sent[p.id];
    if (e.target.dataset.f === 'name') {
      row.querySelector('.av').textContent = (p.name.trim()[0] || '?').toUpperCase();
      row.querySelector('button').setAttribute('aria-label', t('remove', { name: p.name || '?' }));
      renderExcl();
    }
    $('alert').hidden = true;
    save();
    renderSide();
  });
  list.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.closest('.prow').dataset.id;
    state.people = state.people.filter(p => p.id !== id);
    state.excl = state.excl.filter(x => x.a !== id && x.b !== id);
    if (!state.people.length) state.people.push(blank());
    save();
    renderAll();
  });
  $('add-person').onclick = () => {
    state.people.push(blank());
    save();
    renderAll();
    list.lastElementChild.querySelector('input').focus();
  };

  $('import-add').onclick = () => {
    const taken = new Set(state.people.map(p => p.name.trim().toLowerCase()));
    const fresh = SS.parseList($('import-text').value).filter(p => !taken.has(p.name.toLowerCase()) && taken.add(p.name.toLowerCase()));
    state.people = state.people.filter(p => p.name.trim() || p.phone.trim()).concat(fresh.map(p => ({ id: uid(), ...p })));
    if (!state.people.length) state.people.push(blank());
    $('import-text').value = '';
    $('import').open = false;
    save();
    renderAll();
  };

  /* ---- exclusions ---- */
  $('ex-both').checked = state.both;
  $('ex-both').onchange = e => { state.both = e.target.checked; save(); };
  let justAdded = -1;
  function renderExcl() {
    const ul = $('chips');
    ul.textContent = '';
    state.excl.forEach((x, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span></span><button type="button" class="ico">✕</button>';
      li.firstChild.textContent = t(x.both ? 'chipBoth' : 'chipOne', { a: byId(x.a)?.name || '?', b: byId(x.b)?.name || '?' });
      if (i === justAdded) li.className = 'new';
      const del = li.querySelector('button');
      del.setAttribute('aria-label', t('removeExcl'));
      del.onclick = () => { state.excl.splice(i, 1); save(); renderExcl(); renderSide(); };
      ul.appendChild(li);
    });
    justAdded = -1;
    if (!state.excl.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = t('exclEmpty');
      ul.appendChild(li);
    }

    const people = named();
    $('excl-need').hidden = people.length >= 2;
    $('excl-form').hidden = people.length < 2;
    for (const sel of [$('ex-a'), $('ex-b')]) {
      const keep = sel.value;
      sel.textContent = '';
      people.forEach(p => sel.add(new Option(p.name, p.id)));
      if (people.some(p => p.id === keep)) sel.value = keep;
    }
    if ($('ex-a').value === $('ex-b').value && people.length > 1) $('ex-b').selectedIndex = ($('ex-a').selectedIndex + 1) % people.length;
    $('excl-count').textContent = state.excl.length || '';
  }
  $('ex-add').onclick = () => {
    const a = $('ex-a').value, b = $('ex-b').value, both = $('ex-both').checked;
    if (!a || !b || a === b) return;
    const dup = state.excl.some(x => (x.a === a && x.b === b) || (x.both && x.a === b && x.b === a));
    if (!dup) justAdded = state.excl.push({ a, b, both }) - 1;
    $('alert').hidden = true;
    save();
    renderExcl();
    renderSide();
  };

  /* ---- draw ---- */
  function showError(title, text) {
    $('alert-title').textContent = title;
    $('alert-text').textContent = ' ' + text;
    $('alert').hidden = false;
  }

  function validate() {
    // drop rows left completely empty
    state.people = state.people.filter(p => p.name.trim() || p.phone.trim());
    renderAll();
    const rows = [...list.children];
    const mark = (i, f) => rows[i]?.querySelector(`[data-f=${f}]`).setAttribute('aria-invalid', 'true');
    const seen = new Set();
    for (const [i, p] of state.people.entries()) {
      const name = p.name.trim();
      if (!name) return mark(i, 'name'), t('errName', { n: i + 1 });
      if (seen.has(name.toLowerCase())) return mark(i, 'name'), t('errDup', { name });
      seen.add(name.toLowerCase());
      if (hasPhone(p) && !SS.normalizePhone(p.phone)) return mark(i, 'phone'), t('errPhone', { name });
    }
    if (state.people.length < 3) return t('errTooFew');
    return null;
  }

  $('draw').onclick = () => {
    const err = validate();
    if (err) return showError(t('errCheck'), err);
    const pairs = state.excl.flatMap(x => (x.both ? [[x.a, x.b], [x.b, x.a]] : [[x.a, x.b]]));
    const res = SS.draw(state.people.map(p => p.id), pairs);
    if (!res.ok) {
      const name = byId(res.id)?.name;
      const msg = { noOptions: t('errNoOptions', { name }), noGiver: t('errNoGiver', { name }), tooFew: t('errTooFew') }[res.reason] || t('errImpossible');
      return showError(t('errTitle'), `${msg} ${t('errFix')}`);
    }
    const ev = state.event;
    state.draw = Object.fromEntries(state.people.map(p => [p.id, SS.encode({
      g: p.name.trim(), r: byId(res.assignment[p.id]).name.trim(), e: ev.name.trim(), b: ev.budget.trim(), d: ev.date, l: lang,
    })]));
    state.sent = {};
    $('alert').hidden = true;
    save();
    renderAll();
    $('send-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  $('new-draw').onclick = () => {
    if (!confirm(t('newDrawConfirm'))) return;
    state.draw = null;
    state.sent = {};
    save();
    renderAll();
  };
  $('reset-all').onclick = () => {
    if (!confirm(t('resetConfirm'))) return;
    try { localStorage.removeItem(STORE); } catch { /* nothing stored */ }
    location.reload();
  };
  $('redraw').onclick = () => {
    if (!confirm(t('redrawConfirm'))) return;
    state.draw = null;
    $('draw').onclick();
  };

  /* ---- side / sending ---- */
  const baseUrl = () => location.href.split('#')[0];
  function message(p) {
    const ev = state.event;
    return t('msg', {
      name: p.name.trim(),
      event: ev.name.trim(),
      budget: ev.budget.trim(),
      date: formatDate(ev.date),
      link: `${baseUrl()}#r=${state.draw[p.id]}`,
    });
  }
  const markSent = id => setTimeout(() => { state.sent[id] = true; save(); renderSide(); }, 300);

  function renderSide() {
    const n = named().length;
    $('st-people').textContent = n;
    $('st-people-l').textContent = I18N[lang].peopleWord(n);
    $('people-count').textContent = `${n} ${I18N[lang].peopleWord(n)}`;
    $('st-excl').textContent = state.excl.length;
    $('st-excl-l').textContent = I18N[lang].exclWord(state.excl.length);
    $('st-budget').textContent = state.event.budget.trim();
    $('st-budget-box').hidden = !state.event.budget.trim();

    const drawn = !!state.draw;
    // after the draw only phone numbers stay editable (links contain names, not numbers)
    $('form').querySelectorAll('input,select,button,textarea,summary').forEach(el => {
      el.toggleAttribute('disabled', drawn && el.dataset.f !== 'phone'); // attribute, so <summary> is covered too
    });
    $('form').classList.toggle('locked', drawn);
    $('draw').hidden = drawn;
    $('after-draw').hidden = !drawn;
    $('note').textContent = drawn ? t('locked') : t('privacy');
    $('send-card').hidden = !drawn;
    if (!drawn) return;

    const listEl = $('send-list');
    listEl.textContent = '';
    state.people.forEach(p => {
      const done = !!state.sent[p.id];
      const row = document.createElement('div');
      row.className = 'srow' + (done ? ' done' : '');
      row.innerHTML = '<label class="tick"><input type="checkbox"></label><div class="who"><b></b><small></small></div>';
      const box = row.querySelector('input');
      box.checked = done;
      box.setAttribute('aria-label', t('markSent', { name: p.name }));
      box.onchange = () => { state.sent[p.id] = box.checked; save(); renderSide(); };
      row.querySelector('b').textContent = p.name;
      const phone = SS.normalizePhone(p.phone);
      row.querySelector('small').textContent = hasPhone(p) ? p.phone : t('noPhone');
      if (done) {
        const s = document.createElement('span');
        s.className = 'sent';
        s.textContent = t('sent');
        row.appendChild(s);
      } else if (hasPhone(p) && !phone) {
        const s = document.createElement('span');
        s.className = 'sent bad';
        s.textContent = t('badPhone');
        row.appendChild(s);
      } else if (phone) {
        const a = document.createElement('a');
        a.className = 'btn wa';
        // api.whatsapp.com, not wa.me: the wa.me redirect mangles emoji outside the BMP (🎅 -> �)
        a.href = `https://api.whatsapp.com/send?phone=${phone.slice(1)}&text=${encodeURIComponent(message(p))}`;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = t('whatsapp');
        a.onclick = () => markSent(p.id);
        row.appendChild(a);
      } else {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn';
        b.textContent = t('copyMsg');
        b.onclick = () => navigator.clipboard.writeText(message(p)).then(() => markSent(p.id), () => prompt('', message(p)));
        row.appendChild(b);
      }
      listEl.appendChild(row);
    });
    const sent = state.people.filter(p => state.sent[p.id]).length;
    $('sent-count').textContent = `${sent} / ${state.people.length}`;
    $('sent-bar').style.width = `${(sent / state.people.length) * 100}%`;
  }

  function renderAll() {
    applyI18n();
    renderPeople();
    renderDate();
    renderExcl();
    renderSide();
  }

  mountLangs(() => { save(); renderAll(); });
  renderAll();
}
