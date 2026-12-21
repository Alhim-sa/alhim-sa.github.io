'use strict';
// سلوك صفحات الموقع العامة (الرئيسية، من ألهِم، تواصل معنا، السياسات). لا مكتبات ولا سكربتات مضمّنة (CSP).
// الصفحات تعمل كاملة بلا JavaScript: التبويبات تظهر كلها، والتسعير نصّ بديل، والنموذج يحتاج JS لأنه يرسل JSON.
// كل اتصال بالخادم يمرّ بطبقة صغيرة (window.AlhimSiteAdapter تتجاوزها عند الحاجة، كما تفعل المعاينة التجريبية).
(() => {
  const doc = document;
  const root = doc.documentElement;
  root.classList.add('js');
  const $ = (s, r = doc) => r.querySelector(s);
  const $$ = (s, r = doc) => [...r.querySelectorAll(s)];
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const nf = new Intl.NumberFormat('en-US');
  const sar = (halalas) => { const v = halalas / 100; return nf.format(Number.isInteger(v) ? v : Number(v.toFixed(2))); };

  // ───── طبقة الاتصال بالخادم ─────
  const defaults = {
    async getConfig() {
      const r = await fetch('/api/config', { headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error('config');
      return r.json();
    },
    async getSession() {
      try {
        const r = await fetch('/api/me', { credentials: 'same-origin', headers: { accept: 'application/json' } });
        if (!r.ok) { await r.text().catch(() => ''); return null; } // غير مسجّل (401): نقرأ الجسم ليُغلق الطلب
        return await r.json();
      } catch { return null; }
    },
    async sendContact(payload) {
      let r;
      try {
        r = await fetch('/api/public/contact', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-requested-with': 'alhim' }, body: JSON.stringify(payload) });
      } catch { return { ok: false, network: true }; }
      let body = null;
      try { body = await r.json(); } catch { /* ردّ غير JSON */ }
      return r.ok ? { ok: true } : { ok: false, status: r.status, field: body && body.field, message: body && body.message };
    },
    signIn(href) { location.href = href; },
  };
  const api = () => ({ ...defaults, ...(window.AlhimSiteAdapter || {}) });

  // ───── إشعار عابر ─────
  let toastTimer = 0;
  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = doc.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); doc.body.append(t); }
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 4200);
  }

  window.AlhimSite = Object.freeze({ toast });

  // ───── الترويسة ─────
  const hdr = $('#hdr');
  if (hdr) {
    const onScroll = () => hdr.classList.toggle('sc', window.scrollY > 8);
    onScroll(); addEventListener('scroll', onScroll, { passive: true });
  }
  const burger = $('#burger'), links = $('#links');
  if (burger && links) {
    const set = (open) => { links.classList.toggle('open', open); burger.setAttribute('aria-expanded', String(open)); };
    burger.addEventListener('click', () => set(!links.classList.contains('open')));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('open')) { set(false); burger.focus(); } });
  }
  // الصفحة الحالية في القائمة
  const here = location.pathname.replace(/\/+$/, '') || '/';
  for (const a of $$('.links a:not(.btn)')) {
    const u = new URL(a.getAttribute('href'), location.origin);
    if (!u.hash && (u.pathname.replace(/\/+$/, '') || '/') === here && here !== '/') a.setAttribute('aria-current', 'page');
  }

  // ───── ظهور تدريجي عند التمرير ─────
  const rv = $$('.rv');
  if (rv.length) {
    if (reduce || !('IntersectionObserver' in window)) rv.forEach((n) => n.classList.add('in'));
    else {
      const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      rv.forEach((n) => io.observe(n));
    }
  }

  // ───── الموشن جرافيك: كل مشهد يبدأ حين يظهر، ويُعاد في حلقة هادئة، ويتوقف حين يغيب. بلا JavaScript أو مع تقليل الحركة يبقى المشهد مرسومًا كاملًا ─────
  const mgs = $$('[data-mg]');
  if (mgs.length && !reduce && 'IntersectionObserver' in window) {
    const LOOP = 12600;
    const timers = new Map();
    const stop = (f) => { clearTimeout(timers.get(f)); f.classList.remove('play', 'out'); f.classList.add('pre'); };
    const start = (f) => {
      clearTimeout(timers.get(f));
      f.classList.remove('pre', 'out', 'play');
      void f.getBoundingClientRect(); // تُعاد الرسوم من البداية
      f.classList.add('play');
      timers.set(f, setTimeout(() => {
        f.classList.add('out');
        timers.set(f, setTimeout(() => start(f), 500));
      }, LOOP - 500));
    };
    mgs.forEach((f) => f.classList.add('pre'));
    const mio = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) { if (!e.target.classList.contains('play')) start(e.target); } else stop(e.target); } }, { threshold: 0.3 });
    mgs.forEach((f) => mio.observe(f));
  }

  // ───── أمثلة محادثات الوكيل (توضيحية): كل مثال يبدأ حين يظهر أمام الزائر، وزر «أعد المثال» يعيده ─────
  const chats = $$('.chat').map((box) => {
    let timers = [], started = false;
    const msgs = $$('[data-step]', box);
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    function play() {
      stop();
      msgs.forEach((m) => m.classList.remove('show'));
      msgs.forEach((m, i) => { timers.push(setTimeout(() => m.classList.add('show'), reduce ? 0 : 500 + i * 1300)); });
    }
    $('[data-replay]', box)?.addEventListener('click', play);
    return { box, start() { if (started) return; started = true; play(); } };
  });
  if (chats.length) {
    if (!('IntersectionObserver' in window)) chats.forEach((c) => c.start());
    else {
      const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { chats.find((c) => c.box === e.target)?.start(); io.unobserve(e.target); } }, { threshold: 0.3 });
      chats.forEach((c) => io.observe(c.box));
    }
  }

  // ───── تجربة محرّك التصميم الحقيقي ─────
  const demo = (() => {
    const cv = $('#d-canvas');
    const D = window.AlhimDesign;
    let started = false, token = 0, raf = 0;
    const SCALE = 0.5;
    const spec = () => ({ template: cur.tpl, size: 'square', palette: 'brand', color: $('#d-color').value, headline: $('#d-head').value, sub: $('#d-sub').value, cta: 'احجز الآن', footer: 'اسم منشأتك', motion: $('#d-motion').value, seconds: 5 });
    const cur = { tpl: 'announce' };
    async function still() {
      cancelAnimationFrame(raf);
      const my = ++token;
      try { await D.render(cv, { ...spec(), motion: 'none' }, { scale: SCALE }); } catch { if (my === token) toast('تعذّر رسم المعاينة في متصفحك.'); }
    }
    async function play() {
      cancelAnimationFrame(raf);
      const my = ++token;
      const s = spec();
      if (s.motion === 'none' || reduce) { await still(); if (reduce && s.motion !== 'none') toast('الحركة متوقفة لأن جهازك يفضّل تقليل الحركة.'); return; }
      try {
        const pl = await D.motionPlayer(cv, s, { scale: SCALE });
        if (my !== token) return;
        const t0 = performance.now();
        const tick = () => {
          if (my !== token) return;
          const t = (performance.now() - t0) / 1000;
          pl.frame(t);
          if (t < pl.duration) raf = requestAnimationFrame(tick);
        };
        tick();
      } catch { toast('تعذّر تشغيل الحركة في متصفحك.'); }
    }
    return {
      start() {
        if (started || !cv) return;
        if (!D) { cv.hidden = true; return; }
        started = true;
        const row = $('#d-tpl');
        Object.entries(D.TEMPLATES).forEach(([k, v], i) => {
          const b = doc.createElement('button');
          b.type = 'button'; b.className = 'pill'; b.textContent = v.label; b.setAttribute('aria-pressed', String(i === 0));
          b.addEventListener('click', () => { cur.tpl = k; $$('.pill', row).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); play(); });
          row.append(b);
        });
        const sel = $('#d-motion');
        Object.entries(D.MOTIONS).forEach(([k, v]) => { const o = doc.createElement('option'); o.value = k; o.textContent = v.label; sel.append(o); });
        sel.value = 'rise';
        let tm = 0;
        const later = () => { clearTimeout(tm); tm = setTimeout(still, 160); };
        ['d-head', 'd-sub', 'd-color'].forEach((id) => $('#' + id).addEventListener('input', later));
        sel.addEventListener('change', play);
        $('#d-play').addEventListener('click', play);
        play();
      },
    };
  })();

  // ───── تبويبات المنصة ─────
  const tablist = $('[role=tablist]');
  if (tablist) {
    const tabs = $$('[role=tab]', tablist);
    const panels = tabs.map((t) => doc.getElementById(t.getAttribute('aria-controls')));
    const select = (i, focus) => {
      tabs.forEach((t, k) => { const on = k === i; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; panels[k].hidden = !on; });
      if (focus) tabs[i].focus();
      if (panels[i].querySelector('#demo')) demo.start();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const rtl = getComputedStyle(tablist).direction === 'rtl';
        const next = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, Home: 'first', End: 'last' }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        select(next === 'first' ? 0 : next === 'last' ? tabs.length - 1 : (i + next + tabs.length) % tabs.length, true);
      });
    });
    // فتح تبويب من الرابط (#tab-agent مثلًا)
    const fromHash = tabs.findIndex((t) => '#' + t.id === location.hash);
    select(fromHash >= 0 ? fromHash : 0);
  }

  // ───── الإعدادات الحيّة: الأسعار، الحاسبة، زر الدخول ─────
  const state = { cfg: null, me: null };

  function fillTrial() {
    const p = state.cfg && state.cfg.plans && state.cfg.plans.trial;
    if (!p) return;
    $$('[data-trial-price]').forEach((n) => { n.textContent = `${sar(p.price)} ر.س قبل الضريبة`; });
  }

  function planCard(id, p, extra) {
    const days = p.days === 1 ? 'يوم واحد' : p.days === 30 ? '30 يومًا' : p.days === 365 ? 'سنة كاملة' : `${p.days} يومًا`;
    const titles = { trial: 'تجربة', monthly: 'شهرية', yearly: 'سنوية' };
    const subs = { trial: 'جرّب كل الميزات بسعر رمزي', monthly: 'لاستعمال منتظم وشهر تلو شهر', yearly: 'للمنشآت التي استقرّ عملها على المنصة' };
    const per = p.days > 30 ? `<li>≈ ${nf.format(Math.round(p.credits / (p.days / 30)))} رصيد لكل 30 يومًا</li>` : '';
    const cta = { trial: 'ابدأ التجربة', monthly: 'اشترك شهريًا', yearly: 'اشترك سنويًا' }[id];
    return `<article class="plan${id === 'monthly' ? ' feat' : ''}">${extra && extra.tag ? `<span class="tag">${extra.tag}</span>` : ''}<h3>${titles[id]}</h3><div class="price">${sar(p.price)} <small>ر.س / ${days}</small></div><p class="vat-line">${state.cfg && state.cfg.vatPercent ? `+ ضريبة القيمة المضافة ${state.cfg.vatPercent}% = ${sar(p.total)} ر.س إجمالي` : 'قبل ضريبة القيمة المضافة'}</p><p class="sub">${subs[id]}</p><ul><li>${nf.format(p.credits)} رصيدًا</li>${per}<li>التصميم والتقويم والتصدير بلا رصيد</li><li>بلا تجديد تلقائي</li></ul><a class="btn ${id === 'monthly' ? 'btn-p' : 'btn-g'}" href="/app#/register" data-auth><span data-auth-label>${cta}</span></a></article>`;
  }

  function renderPricing() {
    const box = $('#plans');
    const cfg = state.cfg;
    if (!box || !cfg || !cfg.plans) return;
    const { trial, monthly, yearly } = cfg.plans;
    let tag = '';
    if (monthly && yearly) {
      const save = Math.round((1 - (yearly.price / yearly.days) / (monthly.price / monthly.days)) * 100);
      if (save >= 5) tag = `وفّر ${save}%`;
    }
    box.innerHTML = [trial && planCard('trial', trial), monthly && planCard('monthly', monthly, { tag: 'الأكثر مرونة' }), yearly && planCard('yearly', yearly, { tag })].filter(Boolean).join('');
    $$('[data-auth]', box).forEach(bindAuth);
    applyAuthLabels();
    const note = doc.createElement('p');
    note.className = 'plans-note';
    note.textContent = `الأسعار بالريال السعودي وهي قبل ضريبة القيمة المضافة${cfg.vatPercent ? ` (${cfg.vatPercent}%) التي تُضاف عند الدفع` : ''}. الدفع مرة واحدة لكل مدة، ولا يُخصم منك شيء تلقائيًا.`;
    box.after(note);
  }

  function bindCalc() {
    const calc = $('#calc'), cfg = state.cfg;
    if (!calc || !cfg || !cfg.costs || !cfg.plans) return;
    const c = cfg.costs, m = cfg.plans.monthly;
    const names = { post: 'منشور', plan: 'خطة محتوى', agent: 'طلب لوكيل العمليات', reception: 'ردّ استقبال' };
    $('#c-costs').textContent = Object.keys(names).filter((k) => k in c).map((k) => `${names[k]}: ${c[k]}`).join('، ');
    const ids = [['c-post', 'o-post', 'post'], ['c-plan', 'o-plan', 'plan'], ['c-agent', 'o-agent', 'agent'], ['c-rec', 'o-rec', 'reception']];
    const update = () => {
      let total = 0;
      for (const [i, o, k] of ids) { const v = Number($('#' + i).value) || 0; $('#' + o).textContent = nf.format(v); total += v * (c[k] || 0); }
      $('#c-total').textContent = nf.format(total);
      $('#c-plan-out').textContent = !m ? '' : total <= m.credits
        ? `تكفيك الباقة الشهرية: ${nf.format(m.credits)} رصيدًا بـ ${sar(m.price)} ر.س قبل الضريبة.`
        : `استهلاكك يفوق رصيد الباقة الشهرية (${nf.format(m.credits)}). تواصل معنا لنرتّب لك ما يناسب استعمالك.`;
    };
    ids.forEach(([i]) => $('#' + i).addEventListener('input', update));
    calc.hidden = false;
    update();
  }

  // أزرار «ابدأ»: تذهب إلى صفحة التسجيل في /app إن كانت المنصة مهيّأة (أسرار الجلسة والبريد)، وإلا تخبر الزائر بصراحة
  function bindAuth(a) {
    if (a.dataset.bound) return;
    a.dataset.bound = '1';
    a.addEventListener('click', async (e) => {
      const cfg = state.cfg;
      if (state.me) return; // مسجّل: الرابط يذهب إلى /app
      if (cfg && (cfg.authConfigured === false || cfg.emailConfigured === false)) { e.preventDefault(); toast('المنصة قيد الإعداد، وسيُفتح الدخول قريبًا. يمكنك مراسلتنا من صفحة «تواصل معنا».'); return; }
      if (api().signIn !== defaults.signIn) { e.preventDefault(); api().signIn(a.getAttribute('href')); }
    });
  }
  function applyAuthLabels() {
    for (const a of $$('[data-auth]')) {
      if (state.me) {
        a.setAttribute('href', '/app');
        const l = $('[data-auth-label]', a) || a;
        l.textContent = 'افتح لوحتك';
      }
    }
  }

  $$('[data-auth]').forEach(bindAuth);

  // الموقع صفحات ثابتة (تُستضاف على GitHub Pages بلا خادم): لا نتّصل بـ /api إلا في صفحة فيها ما يحتاجه (أسعار أو حاسبة أو زر دخول)
  // أو حين تُمرَّر طبقة اتصال بديلة (المعاينة)، فلا طلبات فاشلة ولا أخطاء في وحدة التحكم.
  const needsServer = !!($('[data-auth], div#plans, #calc, [data-trial-price]') || window.AlhimSiteAdapter);
  (async () => {
    if (!needsServer) return;
    const [cfg, me] = await Promise.all([api().getConfig().catch(() => null), api().getSession()]);
    state.cfg = cfg; state.me = me;
    applyAuthLabels();
    fillTrial();
    renderPricing();
    bindCalc();
  })();

  // ───── نسخ البريد والجوال ─────
  for (const b of $$('[data-copy]')) {
    b.addEventListener('click', async () => {
      const v = b.dataset.copy;
      try { await navigator.clipboard.writeText(v); toast('نُسخ: ' + v); }
      catch { toast(v); }
    });
  }

  // ───── نموذج التواصل ─────
  const form = $('#contact-form');
  if (form) {
    const msg = $('#f-msg'), send = $('#f-send');
    const fields = ['name', 'email', 'phone', 'message', 'consent'];
    const setErr = (f, text) => {
      const e = $('#e-' + f); if (e) e.textContent = text || '';
      const input = $('#f-' + f);
      if (input) { const wrap = input.closest('.field'); if (wrap) wrap.classList.toggle('bad', !!text); input.setAttribute('aria-invalid', text ? 'true' : 'false'); }
    };
    const clearErrs = () => fields.forEach((f) => setErr(f, ''));
    const banner = (kind, text) => { msg.hidden = !text; msg.className = 'form-msg' + (kind ? ' ' + kind : ''); msg.textContent = text || ''; };
    const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>"]{2,24}$/;

    function validate(p) {
      const errs = {};
      if (p.name.trim().length < 2) errs.name = 'اكتب اسمك.';
      const email = p.email.trim(), phone = p.phone.replace(/[\s\-()]/g, '');
      if (email && !EMAIL.test(email)) errs.email = 'البريد الإلكتروني غير صالح.';
      if (phone && !/^\+?\d{8,15}$/.test(phone)) errs.phone = 'رقم الجوال غير صالح (أرقام فقط، يمكن أن يبدأ بـ +).';
      if (!email && !phone) errs.email = errs.email || 'اكتب بريدك أو رقم جوالك لنتمكّن من الرد.';
      if (p.message.trim().length < 10) errs.message = 'اكتب رسالتك (10 أحرف على الأقل).';
      if (!p.consent) errs.consent = 'وافق على معالجة بياناتك للرد عليك.';
      return errs;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrs(); banner('', '');
      const payload = {
        name: $('#f-name').value, email: $('#f-email').value, phone: $('#f-phone').value, topic: $('#f-topic').value,
        message: $('#f-message').value, consent: $('#f-consent').checked, website: form.elements.website ? form.elements.website.value : '',
      };
      const errs = validate(payload);
      const first = fields.find((f) => errs[f]);
      if (first) {
        fields.forEach((f) => setErr(f, errs[f]));
        $('#f-' + first).focus();
        return;
      }
      send.disabled = true; const label = send.textContent; send.textContent = 'جارٍ الإرسال…';
      let res;
      try { res = await api().sendContact(payload); } catch { res = { ok: false, network: true }; }
      send.disabled = false; send.textContent = label;
      if (res.ok) {
        form.reset();
        banner('ok', 'وصلتنا رسالتك. سنعود إليك في أقرب وقت على بريدك أو جوالك.');
        msg.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
        return;
      }
      if (res.field && fields.includes(res.field)) { setErr(res.field, res.message); $('#f-' + res.field).focus(); return; }
      banner('bad', res.network ? 'تعذّر الاتصال. تحقّق من الإنترنت وأعد المحاولة، أو راسلنا على alhim.dsgn@gmail.com.' : (res.message || 'تعذّر إرسال الرسالة الآن. حاول لاحقًا أو راسلنا على alhim.dsgn@gmail.com.'));
    });
    for (const f of fields) { const i = $('#f-' + f); if (i) i.addEventListener('input', () => setErr(f, '')); }
  }
})();
