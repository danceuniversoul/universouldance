// Calendly link for private classes. Paste the address between the quotes,
// e.g. 'https://calendly.com/universoul/private-class'. While it is empty,
// the Private link opens the booking form instead.
const CALENDLY_URL = 'https://calendly.com/michaela-hlinkova3893/30min';

// Forms are sent without leaving the page, all to the calendar script (Google Apps Script):
// a class booking gets a confirmation email, the other forms land in danceuniversoul@gmail.com.
const BOOKING_ERRORS = {
  details: 'Please check your name and email.',
  limit: 'You\'ve sent this a few times in the last hour. Check your inbox, or try again later.',
  class: 'This class is no longer available. Pick another one above.'
};
document.querySelectorAll('form[data-form]').forEach(form => {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = form.querySelector('.msg');
    const btn = form.querySelector('button');
    const opt = form.querySelector('select[name=class]')?.selectedOptions[0];
    if (opt && opt.value === 'Private class' && CALENDLY_URL) { window.open(CALENDLY_URL, '_blank', 'noopener'); return; }
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    msg.textContent = '';
    msg.classList.remove('err');
    try {
      const data = new URLSearchParams(new FormData(form));
      data.set('form-name', form.dataset.form);
      const booking = !!opt?.dataset.id;
      if (booking) { data.set('id', opt.dataset.id); data.set('date', opt.dataset.date); }
      const r = await fetch(CALENDAR_URL, { method: 'POST', body: data });
      const res = await r.json();
      if (!res.ok) {
        msg.textContent = BOOKING_ERRORS[res.error] || BOOKING_ERRORS.details;
        msg.classList.add('err');
      } else if (booking) {
        form.querySelectorAll('input:not([type=hidden]), textarea').forEach(x => { x.value = ''; });
        msg.textContent = `You're booked. We've sent the details and how to pay to your email.`;
      } else {
        form.reset();
        msg.textContent = form.dataset.ok || 'Sent. We\'ll get back to you by email.';
      }
    } catch (err) {
      msg.classList.add('err');
      msg.innerHTML = 'That didn\'t go through, and nothing was sent. Check your connection and try again, or message us on <a class="u" href="https://www.instagram.com/universoul_dance/" target="_blank" rel="noopener">Instagram</a>.';
    }
    btn.disabled = false;
    btn.textContent = label;
  });
});

// Videos play on their own, except for people who asked for less motion.
// Every playing video gets a small pause / play button.
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('video[autoplay]').forEach(v => { v.pause(); v.controls = true; });
} else {
  const PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="3" height="10" rx="1"/><rect x="9" y="3" width="3" height="10" rx="1"/></svg>';
  const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5z"/></svg>';
  document.querySelectorAll('video[autoplay]').forEach(v => {
    const wrap = document.createElement('div'); wrap.className = 'vid';
    v.replaceWith(wrap); wrap.append(v);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vid-btn';
    const set = () => { const on = !v.paused; b.innerHTML = on ? PAUSE : PLAY; b.setAttribute('aria-label', on ? 'Pause video' : 'Play video'); };
    b.addEventListener('click', () => { v.paused ? v.play() : v.pause(); });
    v.addEventListener('play', set); v.addEventListener('pause', set);
    set(); wrap.append(b);
    v.play().catch(() => {}); // moving the video in the page can stop it
  });
}

// Menu: the section you are looking at is marked (home page).
{
  const links = [...document.querySelectorAll('.menu a[href^="#"]:not(.h)')];
  const secs = links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if (secs.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      const a = links.find(l => l.getAttribute('href') === '#' + e.target.id);
      if (e.isIntersecting) { links.forEach(l => l.removeAttribute('aria-current')); a.setAttribute('aria-current', 'location'); }
      else if (a.hasAttribute('aria-current')) a.removeAttribute('aria-current');
    }), { rootMargin: '-40% 0px -55% 0px' });
    secs.forEach(s => io.observe(s));
  }
}

// Universoul is in Oakland, so "today" and all class times follow California time,
// wherever the visitor is.
const TZ = 'America/Los_Angeles', TZ_LABEL = 'PT';
function oaklandToday() { // "2026-12-01"
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Retreats and other dated items disappear the day after their date (data-date="YYYY-MM-DD").
{
  const today = oaklandToday();
  document.querySelectorAll('[data-date]').forEach(e => { if (e.dataset.date < today) e.remove(); });
}

// ===== CLASSES FROM THE GOOGLE CALENDAR =====
// Every event in the danceuniversoul@gmail.com calendar is public on the site:
// "retreat" in the title = a retreat in Coming up, anything else = a class.
// The Apps Script in Universoul/kalendar/lekcie.gs turns the calendar into a list;
// paste its web app address (…/exec) between the quotes.
//   event title = class name, start = date and time (Oakland),
//   "yoga" in the title or description = Yoga, otherwise Dance class,
//   repeats every week = "Every week" in the timetable.
const CALENDAR_URL = 'https://script.google.com/macros/s/AKfycbxgWWLx_IjXRBpwxgVGrnGjiRSJ1cp18WWWGkl6_fjdNSeEkZQ_eXpHlSkqQ_EwuLrqhw/exec';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AHEAD_DAYS = 28; // how far ahead the site shows classes

// "18:00" -> "6 pm", "18:30" -> "6:30 pm".
function niceTime(t) {
  const m = t.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return t;
  const h = +m[1], ap = h < 12 ? 'am' : 'pm', h12 = h % 12 || 12;
  return (m[2] === '00' ? h12 : h12 + ':' + m[2]) + ' ' + ap;
}

// Calendar events from today (Oakland) to AHEAD_DAYS ahead, in order.
function upcoming(items) {
  const today = oaklandToday(), [y, m, d] = today.split('-'), end = new Date(+y, m - 1, +d + AHEAD_DAYS);
  const list = items.filter(i => i.title && !i.retreat && i.date >= today).map(i => {
    const [y, m, d] = i.date.split('-');
    return { id: i.id, class: i.title, type: i.type, time: i.time || '', endTime: i.endTime || '', date: new Date(+y, m - 1, +d),
      ds: i.date, recurring: i.recurring, price: i.price, where: i.where || '' };
  }).filter(c => c.date < end).sort((a, b) => a.date - b.date || a.time.localeCompare(b.time));
  // "Every week" only when the repeating event really falls every 7 days here
  // (a skipped week shows its dates one by one instead).
  const series = {};
  list.forEach(c => (series[c.id] = series[c.id] || []).push(c));
  Object.values(series).forEach(g => {
    const weekly = g[0].recurring && g.length > 1 && g.every((c, i) => i === 0 || Math.round((c.date - g[i - 1].date) / 864e5) === 7);
    g.forEach(c => { c.weekly = weekly; });
  });
  return list;
}

const dayLabel = d => `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
const bookName = c => `${c.class}, ${dayLabel(c.date)}`;
const metaLine = c => [c.type, c.time && niceTime(c.time) + ' ' + TZ_LABEL].filter(Boolean).join(', ');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function renderClasses(list) {
  // top of the home page: the next three
  const top = document.getElementById('coming-up');
  if (top) {
    top.querySelectorAll('a.item[href^="book.html"]').forEach(x => x.remove());
    const before = top.querySelector('.empty');
    list.slice(0, 3).forEach(c => {
      const a = el('a', 'item'); a.href = 'book.html?class=' + encodeURIComponent(bookName(c));
      const t = el('span', 't', c.class); t.append(el('small', null, metaLine(c)));
      a.append(el('span', 'd', dayLabel(c.date)), t, el('span', 'a u', 'Book'));
      top.insertBefore(a, before);
    });
  }
  // Classes section: weekly classes once ("Every week"), one-offs with their date
  const tt = document.querySelector('.timetable');
  if (tt) {
    tt.querySelectorAll('a.row').forEach(x => x.remove());
    const before = tt.querySelector('.empty'), seen = new Set();
    list.forEach(c => {
      const id = c.weekly ? 'w|' + c.id : 'd|' + c.date + c.time + c.class;
      if (seen.has(id)) return; seen.add(id);
      const a = el('a', 'row'); a.href = 'book.html?class=' + encodeURIComponent(bookName(c));
      const w = el('span', 'what', c.class); w.append(el('small', null, metaLine(c)));
      a.append(el('span', 'day', DAY[c.date.getDay()]),
        el('span', 'dm', c.weekly ? 'Every week' : `${c.date.getDate()} ${MON[c.date.getMonth()]}`), w, el('span', 'go', 'Book'));
      tt.insertBefore(a, before);
    });
  }
  // booking page: every date in the list, then Private class
  const s = document.querySelector('select[name=class]');
  if (s) {
    [...s.options].forEach(o => { if (o.value !== 'Private class') o.remove(); });
    const priv = s.querySelector('option');
    list.forEach(c => {
      const o = el('option', null, bookName(c)); o.dataset.detail = metaLine(c);
      Object.assign(o.dataset, { id: c.id, date: c.ds, where: c.where, price: c.price || '',
        when: `${dayLabel(c.date)}` + (c.time ? `, ${niceTime(c.time)}` + (c.endTime ? ` to ${niceTime(c.endTime)}` : '') + ` ${TZ_LABEL}` : '') });
      s.insertBefore(o, priv);
    });
    s.selectedIndex = 0;
  }
  afterClasses();
}

// Retreats: calendar events with "retreat" in the title. They stay in Coming up until their last day.
// Title "Retreat: Ceylon, Sri Lanka" shows as "Ceylon, Sri Lanka". A link in the description wins,
// otherwise the retreat page is found by its country.
const RETREAT_PAGES = { 'sri lanka': 'retreat-sri-lanka.html', 'ceylon': 'retreat-sri-lanka.html', 'slovak': 'retreat-slovakia.html' };
const toDate = s => { const [y, m, d] = s.split('-'); return new Date(+y, m - 1, +d); };

function renderRetreats(items) {
  const top = document.getElementById('coming-up');
  if (!top) return;
  top.querySelectorAll('a.item.is-retreat').forEach(x => x.remove());
  const today = oaklandToday();
  items.filter(i => i.retreat && (i.end || i.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2)
    .forEach(i => {
      const start = toDate(i.date), end = toDate(i.end || i.date);
      const days = Math.round((end - start) / 864e5);
      const md = d => `${MON[d.getMonth()]} ${d.getDate()}`;
      const name = i.title.replace(/\bretreats?\b/i, '').replace(/^[\s:–—-]+|[\s:–—-]+$/g, '') || 'Retreat';
      const key = Object.keys(RETREAT_PAGES).find(k => i.title.toLowerCase().includes(k));
      const a = el('a', 'item is-retreat');
      a.href = i.link || (key ? RETREAT_PAGES[key] : 'index.html#retreats');
      const t = el('span', 't', name);
      t.append(el('small', null, `Retreat ${start.getFullYear()}` + (days > 0 ? `, ${days} days` : '')));
      a.append(el('span', 'd', days > 0 ? `${md(start)} to ${md(end)}` : md(start)), t, el('span', 'a u', 'See more'));
      top.append(a);
    });
}

function renderAll(items) {
  renderClasses(upcoming(items));
  renderRetreats(items);
}

// Empty notes, the class named in the link, and the line under the class picker.
function afterClasses() {
  document.querySelectorAll('#coming-up, .timetable').forEach(list => {
    const empty = list.querySelector('.empty');
    if (empty) empty.hidden = !!list.querySelector('a.item[href^="book.html"], a.row[href^="book.html"]');
  });
  const s = document.querySelector('select[name=class]');
  const detail = document.getElementById('class-detail');
  if (!s || !detail) return;
  const wanted = new URLSearchParams(location.search).get('class');
  const found = wanted && [...s.options].some(o => o.value === wanted);
  if (found) s.value = wanted;
  const sum = document.getElementById('summary'), next = document.getElementById('next');
  const btn = s.form?.querySelector('button');
  const show = () => {
    const o = s.selectedOptions[0], d = o?.dataset || {};
    detail.textContent = d.detail || '';
    const priv = o?.value === 'Private class';
    if (sum) {
      sum.hidden = !d.id;
      if (d.id) {
        sum.querySelector('[data-k=when]').textContent = d.when;
        const w = sum.querySelector('[data-k=where]');
        w.textContent = '';
        if (d.where) {
          const a = el('a', 'u', d.where);
          a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d.where);
          a.target = '_blank'; a.rel = 'noopener';
          w.append(a);
        } else w.textContent = 'The address comes in your confirmation email';
        sum.querySelector('[data-k=price-row]').hidden = !d.price;
        sum.querySelector('[data-k=price]').textContent = d.price ? '$' + d.price : '';
      }
    }
    if (next) next.textContent = priv && CALENDLY_URL
      ? 'Pick a time that suits you in our calendar.'
      : 'Leave your name and email. We\'ll send you the time, the address and how to pay right away.';
    if (btn) btn.textContent = priv && CALENDLY_URL ? 'Pick a time' : 'Book';
    s.form.querySelectorAll('input[name=name], input[name=email]').forEach(x => { x.required = !(priv && CALENDLY_URL); x.closest('label').hidden = priv && CALENDLY_URL; });
    s.form.querySelector('textarea[name=note]')?.closest('label')?.toggleAttribute('hidden', !!(priv && CALENDLY_URL));
  };
  s.onchange = show;
  show();
  if (wanted && !found) detail.textContent = 'The class in your link has already happened. Pick another one above.';
}

(async () => {
  const KEY = 'universoul-calendar';
  let cached = null;
  try { localStorage.removeItem('universoul-classes'); cached = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (Array.isArray(cached)) renderAll(cached); else afterClasses();
  if (!CALENDAR_URL) return;
  try {
    const r = await fetch(CALENDAR_URL);
    if (!r.ok) throw new Error(r.status);
    const items = await r.json();
    if (!Array.isArray(items)) throw new Error('not a list');
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
    renderAll(items);
  } catch (e) { /* keep what is shown */ }
})();

// Private classes: open Calendly in a pop-up over the page.
const priv = document.getElementById('private-link');
if (priv && CALENDLY_URL) {
  priv.textContent = 'Pick a time';
  priv.href = CALENDLY_URL;
  const load = () => new Promise((ok, fail) => {
    if (window.Calendly) return ok();
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://assets.calendly.com/assets/external/widget.css';
    document.head.append(css);
    const js = document.createElement('script');
    js.src = 'https://assets.calendly.com/assets/external/widget.js';
    js.onload = ok;
    js.onerror = fail;
    document.head.append(js);
  });
  priv.addEventListener('click', async e => {
    e.preventDefault();
    try {
      await load();
      Calendly.initPopupWidget({url: CALENDLY_URL});
    } catch (err) {
      window.open(CALENDLY_URL, '_blank', 'noopener');
    }
  });
}

// Jemný pohyb tvarov pri skrolovaní (vypnutý pri „obmedziť pohyb“)
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce), (max-width: 760px)').matches) return;
  const els = [...document.querySelectorAll('[data-drift]')];
  let tick = false;
  const run = () => {
    const vh = innerHeight;
    for (const el of els) {
      const r = el.parentElement.getBoundingClientRect();
      const off = (r.top + r.height / 2 - vh / 2) * parseFloat(el.dataset.drift);
      el.style.translate = `0 ${off.toFixed(1)}px`;
    }
    tick = false;
  };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(run); } }, { passive: true });
  addEventListener('resize', run);
  run();
})();

// Small pop-up windows (e.g. the gift card): a button with data-open="id" opens <dialog id="id">.
// Closes with the ×, the Esc key or a click outside the window.
document.querySelectorAll('[data-open]').forEach(btn => {
  const d = document.getElementById(btn.dataset.open);
  if (!d || !d.showModal) return;
  btn.addEventListener('click', () => {
    const msg = d.querySelector('.msg');
    if (msg) { msg.textContent = ''; msg.classList.remove('err'); }
    d.showModal();
  });
  d.querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', () => d.close()));
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
});
