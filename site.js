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

  // ───── النمط الداكن: يتبع جهاز الزائر، والزر في الترويسة يثبّت اختياره (المفتاح نفسه الذي تستعمله لوحة المنصة). theme.js في الرأس يضبط الوضع قبل الرسم ─────
  const themeBtn = $('#theme');
  const mqDark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const currentTheme = () => root.getAttribute('data-theme') || (mqDark && mqDark.matches ? 'dark' : 'light');
  const paintTheme = () => {
    const dark = currentTheme() === 'dark';
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(dark));
    for (const m of $$('meta[name=theme-color]')) m.setAttribute('content', dark ? '#1D1A18' : '#F7F1E6');
  };
  paintTheme();
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('alhim-theme', next); } catch { /* التخزين غير متاح */ }
      paintTheme();
    });
  }
  if (mqDark) {
    const follow = () => { let saved = null; try { saved = localStorage.getItem('alhim-theme'); } catch { /* التخزين غير متاح */ } if (!saved) { root.setAttribute('data-theme', mqDark.matches ? 'dark' : 'light'); paintTheme(); } };
    if (mqDark.addEventListener) mqDark.addEventListener('change', follow); else if (mqDark.addListener) mqDark.addListener(follow);
  }

  // ───── الواجهة الأولى تتفاعل مع وقت الزائر: فجر وصباح وظهر وعصر وغروب وليل. theme.js يضبط الوقت قبل الرسم، وهنا الأزرار والتحية وإعادة الفحص ─────
  const todBtns = $$('.tod button');
  if (todBtns.length) {
    const WORDS = { dawn: 'فجرٌ جديد', morning: 'صباح الخير', noon: 'طاب يومك', afternoon: 'عصرٌ طيّب', sunset: 'مساء الخير', night: 'ليلتك سعيدة' };
    const greet = $('#greet');
    const phaseNow = () => { const h = new Date().getHours(); return h >= 4 && h < 6 ? 'dawn' : h >= 6 && h < 11 ? 'morning' : h >= 11 && h < 15 ? 'noon' : h >= 15 && h < 17 ? 'afternoon' : h >= 17 && h < 19 ? 'sunset' : 'night'; };
    let chosen = false;
    const setPhase = (p) => {
      root.setAttribute('data-tod', p);
      if (greet) greet.textContent = WORDS[p];
      for (const b of todBtns) b.setAttribute('aria-pressed', String(b.dataset.tod === p));
      if (orb && tip) { const t = orbText(p); tip.textContent = t; orb.setAttribute('aria-label', t); }
    };
    // الشمس والقمر: ينقر الزائر أو يمرّر فيرى وصف الوقت، وفي الليل طور القمر الحقيقي كما هو في تاريخ جهازه
    const orb = $('#orb');
    const tip = $('#orb-tip');
    const SUN = { dawn: 'الفجر: الشمس على وشك الشروق', morning: 'الصباح: الشمس ترتفع ببطء', noon: 'الظهيرة: الشمس في أعلى السماء', afternoon: 'العصر: الشمس تميل نحو الغرب', sunset: 'الغروب: آخر ضوء في اليوم' };
    const SYN = 29.530588853;
    const lunar = (d) => { const age = ((((d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % SYN) + SYN) % SYN; const p = age / SYN; const k = Math.cos(2 * Math.PI * p); return { p, k, lit: (1 - k) / 2 }; };
    const moonName = (p) => (p < 0.03 || p > 0.97 ? 'محاق' : p < 0.22 ? 'هلال متزايد' : p < 0.28 ? 'تربيع أول' : p < 0.47 ? 'أحدب متزايد' : p <= 0.53 ? 'بدر كامل' : p < 0.72 ? 'أحدب متناقص' : p < 0.78 ? 'تربيع أخير' : 'هلال متناقص');
    const drawMoon = () => {
      const m = lunar(new Date());
      const rx = (21 * Math.abs(m.k)).toFixed(2);
      const d = `M0-21A21 21 0 0 1 0 21A${rx} 21 0 0 ${m.k > 0 ? 0 : 1} 0-21Z`;
      const flip = m.p < 0.5 ? '' : 'scale(-1 1)';
      for (const id of ['mn-lit', 'mn-clip']) { const n = document.getElementById(id); if (n) { n.setAttribute('d', d); if (flip) n.setAttribute('transform', flip); else n.removeAttribute('transform'); } }
      const halo = document.getElementById('mn-halo');
      if (halo) halo.setAttribute('opacity', (0.15 + 0.85 * m.lit).toFixed(2));
      return `القمر الليلة: ${moonName(m.p)}، مضاء ${Math.round(m.lit * 100).toLocaleString('ar-EG')}٪`;
    };
    let tipTimer = 0;
    const showTip = () => {
      if (!orb) return;
      const r = orb.getBoundingClientRect();
      orb.setAttribute('data-side', r.left + r.width / 2 > window.innerWidth / 2 ? 'r' : 'l');
    };
    if (orb && tip) {
      orb.setAttribute('role', 'button');
      orb.setAttribute('tabindex', '0');
      orb.addEventListener('mouseenter', showTip);
      orb.addEventListener('focus', showTip);
      const poke = () => {
        showTip();
        orb.classList.remove('pulse');
        void orb.getBoundingClientRect();
        orb.classList.add('pulse', 'tip');
        clearTimeout(tipTimer);
        tipTimer = setTimeout(() => orb.classList.remove('tip', 'pulse'), 4200);
      };
      orb.addEventListener('click', poke);
      orb.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); poke(); }
        else if (e.key === 'Escape') orb.classList.remove('tip');
      });
    }
    const orbText = (p) => (p === 'night' ? drawMoon() : SUN[p] || SUN.morning);
    setPhase(root.getAttribute('data-tod') || phaseNow());
    for (const b of todBtns) b.addEventListener('click', () => { chosen = true; setPhase(b.dataset.tod); });
    // زائر ترك الصفحة مفتوحة: تتبدّل الواجهة مع الوقت ما لم يختر هو بنفسه
    setInterval(() => { if (!chosen) setPhase(phaseNow()); }, 300000);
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

  // ───── البطاقات: الخدمات تتجمّع في أعلى الصفحة وتتراكم فوق بعضها أثناء النزول، وخطوات العمل تبدأ كرزمة واحدة ثم تخرج واحدة تلو الأخرى. بلا JavaScript أو مع تقليل الحركة تبقى البطاقات في مكانها ─────
  if (!reduce) {
    const hdr = $('.site-hdr');
    const svc = $('.svc');
    if (svc) {
      const cards = [...svc.children];
      cards.forEach((c, i) => c.style.setProperty('--pi', String(i)));
      const decide = () => {
        const base = (hdr ? hdr.offsetHeight : 90) + 12 + cards.length * 12;
        svc.style.setProperty('--pile-top', (hdr ? hdr.offsetHeight : 90) + 12 + 'px');
        svc.classList.toggle('pile', cards.every((c) => c.offsetHeight <= innerHeight - base - 24));
      };
      decide();
      addEventListener('resize', decide);
    }
    const deck = $('.steps');
    if (deck && 'IntersectionObserver' in window) {
      const cards = [...deck.children];
      const layout = () => {
        deck.classList.remove('deal');
        const f = cards[0].getBoundingClientRect();
        cards.forEach((c, i) => {
          const r = c.getBoundingClientRect();
          c.style.setProperty('--dx', f.left - r.left + 'px');
          c.style.setProperty('--dy', f.top - r.top + 'px');
          c.style.setProperty('--rot', (i === 0 ? 0 : (i % 2 ? 4 : -4)) + 'deg');
          c.style.setProperty('--dd', i * 0.16 + 's');
          c.style.setProperty('--z', String(cards.length - i));
        });
        deck.classList.add('deal');
      };
      layout();
      let timer = 0;
      addEventListener('resize', () => { if (deck.classList.contains('out')) return; clearTimeout(timer); timer = setTimeout(layout, 150); });
      const dio = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { deck.classList.add('out'); dio.disconnect(); } }, { threshold: 0.25, rootMargin: '0px 0px -8% 0px' });
      dio.observe(deck);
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
