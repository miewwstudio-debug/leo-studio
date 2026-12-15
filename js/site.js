// Shared shell for every public page: navigation, footer, cart, checkout, artwork viewer, service details.
// A page opts in with <body data-page="showcase"> (active nav item) and, for the shop parts, data-shop.
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const C = window.LEO_CONFIG || {};
  const page = document.body.dataset.page || '';
  const shop = 'shop' in document.body.dataset;

  const PAGES = [['showcase.html', 'showcase', 'Showcase'], ['about.html', 'about', 'About'], ['services.html', 'services', 'Services'], ['contact.html', 'contact', 'Contact']];
  const link = ([href, key, label]) => `<a class="n" href="${href}"${key === page ? ' aria-current="page"' : ''}>${label}</a>`;

  /* ---------- shell ---------- */
  document.body.insertAdjacentHTML('afterbegin', `<nav><div class="w">
  <a class="logo" href="index.html">Leo Studio</a>
  ${PAGES.map(link).join('')}
  <a id="acct" href="dashboard.html" style="font-size:15px"${page === 'dashboard' ? ' aria-current="page"' : ''}>Sign in</a>
  ${shop ? '<button id="cartBtn" style="font-size:15px;min-height:44px">Cart (<span id="count" style="display:inline-block">0</span>)</button>' : ''}
  <button id="menuBtn" aria-expanded="false" aria-controls="mmenu">Menu</button>
</div>
<div id="mmenu" class="w" hidden>${PAGES.map(p => `<a href="${p[0]}"${p[1] === page ? ' aria-current="page"' : ''}>${p[2]}</a>`).join('')}<a href="dashboard.html">Dashboard</a></div>
</nav>`);
  document.body.insertAdjacentHTML('beforeend', `<footer class="w"><span>© 2026 Leo Studio</span><span class="fl"><a href="terms.html">Terms</a><a href="terms.html#privacy">Privacy</a><a href="dashboard.html">Dashboard</a></span></footer>`);

  const mb = $('#menuBtn'), mm = $('#mmenu');
  mb.addEventListener('click', () => { const o = mm.hidden; mm.hidden = !o; mb.setAttribute('aria-expanded', o); mb.textContent = o ? 'Close' : 'Menu' });
  const nav = document.querySelector('nav'); const onScroll = () => nav.classList.toggle('s', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const setAcct = async () => {
    const u = window.Store && Store.user(), a = $('#acct');
    a.textContent = u ? 'Dashboard' : 'Sign in';
    if (!u || !Store.listNotifications) return;
    try { const n = (await Store.listNotifications()).filter(x => !x.read_at).length; if (n) a.insertAdjacentHTML('beforeend', `<span class="ndot nav" title="${n} new notification${n > 1 ? 's' : ''}"></span>`) } catch (e) {}
  };
  if (window.Store && Store.onNotify) Store.onNotify(() => setAcct());

  /* ---------- artwork viewer ---------- */
  const HERO = { title: 'Background Showcase 1', category: 'Background', alt: 'A ruined city in golden light, a small figure standing among the rubble', srcset: 'img/showcase-1-800.webp 800w, img/showcase-1-1280.webp 1280w, img/showcase-1-1920.webp 1920w', src1600: 'img/showcase-1-1920.webp' };
  let gallery = [HERO], cur = 0;
  const wset = w => w.srcset || `${w.src800} 800w, ${w.src1600} 1600w`;
  document.body.insertAdjacentHTML('beforeend', `<dialog id="lb" class="viewer" aria-label="Artwork viewer">
  <img id="lbImg" alt="">
  <div class="vbar"><span><b id="lbTitle"></b> <span id="lbType" class="muted"></span></span><span class="vnav"><button id="lbPrev" aria-label="Previous">←</button><span id="lbIdx" class="muted"></span><button id="lbNext" aria-label="Next">→</button><button data-close aria-label="Close">×</button></span></div>
</dialog>`);
  function show(i) {
    cur = (i + gallery.length) % gallery.length;
    const w = gallery[cur], img = $('#lbImg');
    img.srcset = wset(w); img.sizes = '100vw'; img.src = w.src1600; img.alt = w.alt || w.title;
    $('#lbTitle').textContent = w.title; $('#lbType').textContent = w.category; $('#lbIdx').textContent = `${cur + 1} / ${gallery.length}`;
    if (!$('#lb').open) $('#lb').showModal();
  }
  $('#lbPrev').addEventListener('click', () => show(cur - 1)); $('#lbNext').addEventListener('click', () => show(cur + 1));
  $('#lb').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1) });
  $('#lb').addEventListener('click', e => { if (e.target.id === 'lb') $('#lb').close() });
  let tx = null;
  $('#lb').addEventListener('touchstart', e => { tx = e.touches[0].clientX }, { passive: true });
  $('#lb').addEventListener('touchend', e => { if (tx === null) return; const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) show(cur + (d < 0 ? 1 : -1)); tx = null });
  const heroImg = document.querySelector('.hero .shot img, .hero .shot video');
  if (heroImg && heroImg.tagName === 'VIDEO' && matchMedia('(prefers-reduced-motion: reduce)').matches) { heroImg.removeAttribute('autoplay'); heroImg.pause() }
  if (heroImg) heroImg.addEventListener('click', () => show(0));

  // A half-width tile left alone in its row becomes full width, so rows never have a hole.
  function layout(items) {
    const out = items.map(w => ({ w, wide: !!w.wide }));
    let run = [];
    const flush = () => { if (run.length % 2) run[run.length - 1].wide = true; run = [] };
    out.forEach(x => { if (x.wide) flush(); else run.push(x) });
    flush();
    return out;
  }
  const tile = (x, idx) => `<button class="tile${x.wide ? ' big' : ''}" data-w="${idx}"><div class="im"><img src="${esc(x.w.src800)}" srcset="${esc(wset(x.w))}" sizes="${x.wide ? '(min-width:1080px) 1000px, 100vw' : '(min-width:720px) 50vw, 100vw'}" width="1600" height="900" alt="${esc(x.w.alt || x.w.title)}" loading="lazy" decoding="async"></div><div class="cap"><span>${esc(x.w.title)}</span><span class="muted">${esc(x.w.category)}</span></div></button>`;
  const slug = t => 'sec-' + String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function drawWorks(el, works, { grouped = true, limit = 0, uniform = false } = {}) {
    gallery = [HERO, ...works];
    const idx = w => works.findIndex(v => v === w || (v.id && v.id === w.id)) + 1;
    if (!works.length) { el.innerHTML = '<p class="muted">New work coming soon.</p>'; return }
    if (!grouped) {
      const list = limit ? works.slice(0, limit) : works;
      const lay = uniform ? list.map(w => ({ w, wide: false })) : layout(list);
      el.innerHTML = `<div class="grid">${lay.map(x => tile(x, idx(x.w))).join('')}</div>`;
    } else {
      const cats = []; works.forEach(w => { if (!cats.includes(w.category)) cats.push(w.category) });
      const nav = $('#secnav');
      if (nav) nav.innerHTML = cats.length > 1 ? cats.map(c => `<a href="#${slug(c)}">${esc(c)} <span class="muted">${works.filter(w => w.category === c).length}</span></a>`).join('') : '';
      el.innerHTML = cats.map(c => {
        const items = works.filter(w => w.category === c);
        return `<div class="psec" id="${slug(c)}"><div class="psh"><h2>${esc(c)}</h2><span class="muted">${items.length} work${items.length > 1 ? 's' : ''}</span></div><div class="grid">${layout(items.map(w => ({ ...w, wide: false }))).map(x => tile(x, idx(x.w)).replace(`<span class="muted">${esc(x.w.category)}</span>`, '')).join('')}</div></div>`;
      }).join('');
      if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView() }
    }
    el.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) show(+b.dataset.w) });
  }

  /* ---------- services + cart + checkout ---------- */
  let products = [], cart = {};
  const byId = id => products.find(p => p.id === id);

  function drawServices(el, list, { limit = 0 } = {}) {
    const shown = limit ? products.slice(0, limit) : products;
    el.innerHTML = shown.map(p => `<article class="card"><button class="cimg" data-info="${esc(p.id)}" aria-label="Details for ${esc(p.n)}">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" decoding="async" width="800" height="450">` : ''}</button><div class="cb"><span class="ct muted">${p.k ? 'Commission' : 'Digital product'}</span><h3>${esc(p.n)}</h3><p>${esc(p.d)}</p></div><div class="cf"><span class="price">${usd(p.p)}</span><span class="ca">${p.x ? `<button class="more" data-info="${esc(p.id)}">Details</button>` : ''}<button class="add" data-add="${esc(p.id)}">Add</button></span></div></article>`).join('') || '<p class="muted">No services listed right now.</p>';
    el.addEventListener('click', e => {
      const i = e.target.closest('[data-info]'); if (i) return info(i.dataset.info);
      const a = e.target.closest('[data-add]'); if (a) addToCart(a.dataset.add);
    });
  }

  function info(id) {
    const p = byId(id); if (!p) return;
    $('#svcBody').innerHTML = `${p.img ? `<img src="${esc(p.img)}" alt="">` : ''}<span class="ct muted">${p.k ? 'Commission' : 'Digital product'}</span><h2 class="sv">${esc(p.n)}</h2><p class="muted">${esc(p.d)}</p>${p.x ? `<p>${esc(p.x)}</p>` : ''}<div class="cf"><span class="price">${usd(p.p)}${p.k ? ' <span class="muted" style="font-size:14px">50% deposit available</span>' : ''}</span><button class="btn" data-add="${esc(p.id)}">Add to cart</button></div>`;
    $('#svc').showModal();
  }

  const total = () => Object.entries(cart).reduce((s, [id, q]) => s + (byId(id) ? byId(id).p * q : 0), 0);
  const hasK = () => Object.keys(cart).some(id => byId(id) && byId(id).k);
  const save = () => { try { localStorage.setItem('leoCartUsd', JSON.stringify(cart)) } catch (e) {} };
  function drawCart() {
    if (!shop) return;
    Object.keys(cart).forEach(id => { if (!byId(id) || cart[id] < 1) delete cart[id] });
    const ids = Object.keys(cart);
    $('#count').textContent = ids.reduce((s, id) => s + cart[id], 0);
    $('#lines').innerHTML = ids.length ? ids.map(id => { const p = byId(id); return `<div class="cl"><span>${esc(p.n)}</span><span>${usd(p.p * cart[id])}</span><div class="qty"><button data-dec="${esc(id)}" aria-label="Remove one">−</button><span>${cart[id]}</span><button data-inc="${esc(id)}" aria-label="Add one">+</button></div></div>` }).join('') : '<p class="muted" style="font-size:15px">Your cart is empty.</p>';
    $('#total').textContent = usd(total());
    $('#toCheckout').disabled = !ids.length;
    save();
  }
  const openCart = () => { $('#drawer').classList.add('on'); $('#scrim').classList.add('on') };
  const closeCart = () => { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on') };
  function addToCart(id) {
    cart[id] = (cart[id] || 0) + 1; drawCart();
    const c = $('#count'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); openCart();
  }

  if (shop) {
    try { cart = JSON.parse(localStorage.getItem('leoCartUsd') || '{}') || {} } catch (e) { cart = {} }
    document.body.insertAdjacentHTML('beforeend', `<div class="scrim" id="scrim"></div>
<aside id="drawer" aria-label="Cart">
  <div class="top"><span>Cart</span><button class="x" id="closeCart" aria-label="Close">×</button></div>
  <div id="lines"></div>
  <div class="foot"><div class="tot"><span>Total</span><span id="total">$0</span></div><button class="btn" id="toCheckout">Checkout</button><a href="services.html" style="font-size:14px;text-align:center;padding:8px">Browse services</a></div>
</aside>
<dialog id="checkout">
  <div class="top"><span>Checkout</span><button class="x" data-close aria-label="Close">×</button></div>
  <div id="gate"></div>
  <form id="form" novalidate hidden>
    <p class="note" style="margin:0">Signed in as <span id="who"></span></p>
    <label>Name<input id="fName" autocomplete="name"></label>
    <label>Brief<textarea id="fNote" rows="2" placeholder="Mood, time of day, characters, size"></textarea></label>
    <label>Reference links<input id="fRefs" type="url" placeholder="Google Drive, Pinterest, etc." inputmode="url"></label>
    <div class="opts"><label><input type="radio" name="pay" value="Card" checked>Card</label><label><input type="radio" name="pay" value="PayPal">PayPal</label></div>
    <label class="chk"><input type="checkbox" id="fDp"> Pay 50% deposit (commissions)</label>
    <label class="chk"><input type="checkbox" id="fTos"> I agree to the <a href="terms.html" target="_blank" rel="noopener">terms</a></label>
    <div class="tot"><span>Due now</span><span id="payNow">$0</span></div>
    <div class="err" id="err"></div>
    <button class="btn" type="submit" id="payBtn">Place order</button>
    <p class="note" style="margin:0" id="modeNote"></p>
  </form>
</dialog>
<dialog id="done"><div class="top"><span>Order placed</span><button class="x" data-close aria-label="Close">×</button></div><div class="ok" id="doneBody"></div></dialog>
<dialog id="svc" class="svc"><div class="top"><span>Service</span><button class="x" data-close aria-label="Close">×</button></div><div id="svcBody"></div></dialog>`);

    $('#svcBody').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (!b) return; $('#svc').close(); addToCart(b.dataset.add) });
    $('#lines').addEventListener('click', e => { const i = e.target.closest('[data-inc]'), d = e.target.closest('[data-dec]'); if (i) cart[i.dataset.inc]++; if (d) cart[d.dataset.dec]--; drawCart() });
    $('#cartBtn').addEventListener('click', openCart);
    $('#closeCart').addEventListener('click', closeCart);
    $('#scrim').addEventListener('click', closeCart);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCart() });

    const payNow = () => Object.entries(cart).reduce((s, [id, q]) => { const p = byId(id); return s + (p.k && $('#fDp').checked ? p.p * q / 2 : p.p * q) }, 0);
    const upd = () => { $('#payNow').textContent = usd(payNow()) };
    $('#toCheckout').addEventListener('click', () => { closeCart(); $('#fDp').disabled = !hasK(); if (!hasK()) $('#fDp').checked = false; $('#err').textContent = ''; upd(); $('#checkout').showModal() });
    $('#fDp').addEventListener('change', upd);

    const showForms = async () => { const u = Store.user(); $('#gate').hidden = !!u; $('#form').hidden = !u; if (!u) return; $('#who').textContent = u.email; if (!$('#fName').value) { try { const pr = await Store.getProfile(); if (pr && pr.name) $('#fName').value = pr.name } catch (e) {} } };
    Store.onAuth(showForms);
    $('#modeNote').textContent = Store.live ? 'You will get a payment link after placing the order.' : 'Demo mode. Orders are saved only in this browser and no payment is taken.';
    LeoAuth.mount($('#gate'), { start: 'up', page: location.pathname.split('/').pop() || 'index.html', intro: 'Create a free account or sign in to place your order and follow its progress. Your cart stays here.' });
    $('#form').addEventListener('submit', async e => {
      e.preventDefault();
      const n = $('#fName').value.trim();
      if (!n) { $('#err').textContent = 'Please enter your name.'; return }
      if (!$('#fTos').checked) { $('#err').textContent = 'Please agree to the terms.'; return }
      const method = document.querySelector('input[name=pay]:checked').value;
      const amt = payNow(), rest = total() - amt;
      const items = Object.entries(cart).map(([id, q]) => ({ id, name: byId(id).n, qty: q, price: byId(id).p }));
      const refs = $('#fRefs').value.trim();
      $('#payBtn').disabled = true; $('#err').textContent = '';
      let o;
      try { o = await Store.createOrder({ name: n, brief: [$('#fNote').value.trim(), refs && 'References: ' + refs].filter(Boolean).join('\n'), items, total: total(), due: amt, deposit: $('#fDp').checked, method }) }
      catch (err) { $('#err').textContent = err.message || 'Could not place the order.'; $('#payBtn').disabled = false; return }
      $('#payBtn').disabled = false;
      const payLink = method === 'PayPal' ? C.PAYMENT_LINK_PAYPAL : C.PAYMENT_LINK_CARD;
      $('#doneBody').innerHTML = `<h1 style="font-size:28px">Thank you, ${esc(n)}.</h1><p class="muted" style="margin:0">Order ${esc(o.id)}. ${usd(amt)} via ${esc(method)}${rest ? `, remaining ${usd(rest)} due on delivery` : ''}.</p>${payLink ? `<a class="btn" style="text-decoration:none;display:flex;align-items:center;justify-content:center" href="${esc(payLink)}" target="_blank" rel="noopener">Pay ${usd(amt)}</a>` : '<p class="note" style="margin:0">Payment is not connected yet, so nothing was charged.</p>'}<a href="dashboard.html" style="font-size:15px">Track this order in your account</a><button class="btn" data-close style="background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)">Done</button>`;
      $('#doneBody [data-close]').addEventListener('click', () => $('#done').close());
      cart = {}; drawCart(); $('#form').reset();
      $('#checkout').close(); $('#done').showModal();
    });
  }

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

  const slots = $('#slots');
  if (slots) { if (C.COMMISSIONS_OPEN === false) slots.textContent = 'Commissions closed'; else if (Number.isInteger(C.SLOTS_LEFT)) slots.textContent = C.SLOTS_LEFT > 0 ? `${C.SLOTS_LEFT} commission slot${C.SLOTS_LEFT > 1 ? 's' : ''} left` : 'Commissions full, waitlist open' }

  /* ---------- boot ---------- */
  if (window.Store) {
    Store.onAuth(setAcct);
    Store.ready().then(setAcct).catch(() => { const g = $('#gate'); if (g) g.insertAdjacentHTML('beforeend', '<p class="err">Sign-in is unavailable right now.</p>') });
  }
  const worksEl = $('[data-works]'), itemsEl = $('[data-services]');
  const jobs = [];
  if (worksEl) jobs.push(Store.listWorks().then(w => drawWorks(worksEl, w, { grouped: worksEl.dataset.works !== 'flat', limit: +worksEl.dataset.limit || 0, uniform: 'uniform' in worksEl.dataset })));
  if (shop) jobs.push(Store.listServices().then(list => {
    products = list.map(s => ({ id: String(s.id), n: s.name, d: s.description, x: s.details || '', img: s.image || '', p: Number(s.price), k: !!s.commission }));
    if (itemsEl) drawServices(itemsEl, list, { limit: +itemsEl.dataset.limit || 0 });
    drawCart();
  }));
  Promise.all(jobs).catch(() => { if (itemsEl) itemsEl.innerHTML = '<p class="muted">Could not load. Please refresh.</p>' });
})();
