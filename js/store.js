// Data layer: Supabase when configured, otherwise a demo that lives in localStorage.
(() => {
  const C = window.LEO_CONFIG || {};
  const live = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
  const STATUSES = ['pending', 'paid', 'sketch', 'revision', 'final', 'delivered'];
  const LABEL = { pending: 'Awaiting payment', paid: 'Paid', sketch: 'Sketch', revision: 'Revision', final: 'Final', delivered: 'Delivered' };
  const BUCKET = 'portfolio';

  // Starting catalog. In live mode supabase/schema.sql seeds the same rows.
  const DEFAULT_WORKS = [
    { id: 'night', title: 'Background Showcase 2: Night', category: 'Background', alt: 'An abandoned bedroom at night, moonlight through the window, overgrown plants and a gaming chair', src800: 'img/night-800.webp', src1600: 'img/night-1600.webp', wide: true, sort: 1 },
    { id: 'stream', title: 'Stream Ending', category: 'Stream overlay', alt: 'A streamer desk at night with a green-screen monitor for live content', src800: 'img/stream-800.webp', src1600: 'img/stream-1600.webp', wide: false, sort: 2 },
    { id: 'study', title: 'Afternoon Study', category: 'Background', alt: 'A sunlit study with bookshelves, a computer and a cat sleeping on the desk', src800: 'img/study-800.webp', src1600: 'img/study-1600.webp', wide: false, sort: 3 },
    { id: 'tv', title: 'TV Wall', category: 'Stream overlay', alt: 'A wall of retro televisions with transparent screens for overlays', src800: 'img/tv-800.webp', src1600: 'img/tv-1600.webp', wide: true, sort: 4 }
  ];
  const DEFAULT_SERVICES = [
    { id: 'bg', name: 'Background illustration', description: 'One full scene, 3840×2160, 7–10 days', price: 60, commission: true, active: true, image: 'img/showcase-1-800.webp', details: 'A complete painted scene, from sketch to final lighting. Ideal for game screens, visual novel backgrounds, music video stills or cover art. You get a high-resolution PNG plus a web-ready copy.', sort: 1 },
    { id: 'bgchar', name: 'Background + character', description: 'Scene with one character, 10–14 days', price: 90, commission: true, active: true, image: 'img/night-800.webp', details: 'A full background with one character placed in the scene, as a silhouette or with simple detail. Good for key art, song covers and story moments.', sort: 2 },
    { id: 'concept', name: 'Location concept art', description: 'Three colour thumbnails, 3–5 days', price: 30, commission: true, active: true, image: 'img/study-800.webp', details: 'Three quick colour thumbnails to explore the mood, light and layout of a place before a full painting. Handy for game and film pre-production.', sort: 3 },
    { id: 'stream', name: 'Stream background', description: 'Layered PSD for overlays or VTubers, 7–10 days', price: 50, commission: true, active: true, image: 'img/stream-800.webp', details: 'A background made for live streams and VTubers, delivered as a layered PSD so you can move elements, add your model or place screens and alerts.', sort: 4 },
    { id: 'brush', name: 'Brush pack', description: '30 brushes for Clip Studio & Procreate, instant download', price: 5, commission: false, active: true, image: 'img/tv-800.webp', details: 'The brushes used in our paintings: rubble, leaves, haze, light rays and paper. For Clip Studio Paint and Procreate. Download right after payment.', sort: 5 },
    { id: 'wall', name: 'Wallpaper pack', description: '10 wallpapers for desktop (4K) and phone, instant download', price: 3, commission: false, active: true, image: 'img/night-800.webp', details: 'Ten wallpapers from the studio portfolio, sized for 4K desktops and phones. Download right after payment.', sort: 6 }
  ];

  const listeners = [];
  let user = null, admin = false, sb = null, recovery = false;

  const emit = () => listeners.forEach(f => f(user));
  const ls = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d } catch (e) { return d } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch (e) { return false } }
  };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const newCode = () => {
    const d = new Date(), p = x => String(x).padStart(2, '0');
    return 'LEO-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + Math.floor(1000 + Math.random() * 9000);
  };
  const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
  const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b) });
  const need = cond => { if (!cond) throw new Error('Only the studio can do this.') };

  async function loadAdmin() {
    if (!user) { admin = false; return }
    if (!live) { admin = user.email.toLowerCase() === String(C.DEMO_STUDIO_EMAIL).toLowerCase(); return }
    const { data } = await sb.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    admin = !!(data && data.is_admin);
  }

  let readyP = null;
  function ready() {
    return readyP || (readyP = (async () => {
      if (live) {
        if (!window.supabase) {
          await new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
            s.onload = res; s.onerror = rej; document.head.appendChild(s);
          });
        }
        sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
        const { data } = await sb.auth.getSession();
        user = data.session ? { id: data.session.user.id, email: data.session.user.email } : null;
        await loadAdmin();
        sb.auth.onAuthStateChange(async (ev, session) => {
          if (ev === 'PASSWORD_RECOVERY') recovery = true;
          user = session ? { id: session.user.id, email: session.user.email } : null;
          await loadAdmin(); emit();
        });
      } else {
        user = ls.get('leoUser', null);
        await loadAdmin();
      }
      emit();
    })());
  }

  const redirect = page => location.origin + location.pathname.replace(/[^/]*$/, '') + page;

  const cleanEmail = e => String(e || '').trim().toLowerCase();
  const checkPw = pw => { if (String(pw || '').length < 8) throw new Error('Password must be at least 8 characters.') };
  // Demo only: accounts live in this browser. The hash keeps passwords out of plain sight,
  // but it is NOT real security. Real protection comes from Supabase Auth.
  const hash = async (email, pw) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('leo-demo|' + email + '|' + pw));
    return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
  };
  const demoAccounts = async () => {
    const acc = ls.get('leoAccounts', {});
    const se = cleanEmail(C.DEMO_STUDIO_EMAIL);
    if (se && !acc[se]) { acc[se] = { name: 'Leo Studio', hash: await hash(se, C.DEMO_STUDIO_PASSWORD || 'leostudio-demo') }; ls.set('leoAccounts', acc) }
    return acc;
  };
  const demoLogin = async (email, name) => {
    user = { id: 'demo-' + email, email };
    ls.set('leoUser', user);
    if (name) ls.set('leoProfile:' + user.id, { name });
    await loadAdmin(); emit();
  };

  // Create a client account. Returns { confirm: true } when Supabase wants the email confirmed first.
  async function signUp(email, password, name, page = 'dashboard.html') {
    email = cleanEmail(email); checkPw(password); name = String(name || '').trim().slice(0, 80);
    if (live) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: redirect(page) } });
      if (error) throw error;
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('An account with this email already exists. Sign in instead.');
      return { confirm: !data.session };
    }
    const acc = await demoAccounts();
    if (acc[email]) throw new Error('An account with this email already exists. Sign in instead.');
    acc[email] = { name, hash: await hash(email, password) }; ls.set('leoAccounts', acc);
    await demoLogin(email, name);
    return { confirm: false };
  }

  async function signInPassword(email, password) {
    email = cleanEmail(email);
    if (!password) throw new Error('Please enter your password.');
    if (live) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/confirm/i.test(error.message) ? 'Please confirm your email first. Check your inbox.' : 'Wrong email or password.');
      return;
    }
    const acc = await demoAccounts();
    if (!acc[email] || acc[email].hash !== await hash(email, password)) throw new Error('Wrong email or password.');
    await demoLogin(email);
  }

  async function resetPassword(email, page = 'dashboard.html') {
    email = cleanEmail(email);
    if (!live) throw new Error('Password reset by email works once Supabase is connected.');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect(page) });
    if (error) throw error;
  }

  async function updatePassword(password) {
    checkPw(password);
    if (!user) throw new Error('Please sign in first.');
    if (live) { const { error } = await sb.auth.updateUser({ password }); if (error) throw error; recovery = false; emit(); return }
    const acc = await demoAccounts(); const e = cleanEmail(user.email);
    acc[e] = { ...(acc[e] || {}), hash: await hash(e, password) }; ls.set('leoAccounts', acc);
  }

  async function signInGoogle(page = 'dashboard.html') {
    if (!live) throw new Error('Google sign-in works once Supabase is connected.');
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect(page) } });
    if (error) throw error;
  }

  async function signOut() {
    if (live) await sb.auth.signOut();
    user = null; admin = false; ls.set('leoUser', null); emit();
  }

  /* ---------- orders ---------- */
  const normOrder = r => ({ ...r, id: r.code || r.id, key: r.id });

  async function createOrder(o) {
    if (!user) throw new Error('Please sign in first.');
    const row = { code: newCode(), user_id: user.id, email: user.email, name: o.name, brief: o.brief || '', items: o.items, total: o.total, due_now: o.due, deposit: !!o.deposit, method: o.method, status: 'pending' };
    const extra = live ? {} : { paid_amount: 0, delivery_url: '', studio_note: '' };
    if (live) {
      const { data, error } = await sb.from('orders').insert(row).select().single();
      if (error) throw error;
      return normOrder(data);
    }
    const full = { ...row, ...extra, id: row.code, created_at: new Date().toISOString() };
    const all = ls.get('leoOrders', []); all.unshift(full); ls.set('leoOrders', all);
    demoNotify('admin', full, 'New order ' + full.id, (o.name || user.email) + ' ordered ' + (o.items || []).map(x => x.name).join(', ') + ' ($' + o.total + ').');
    return normOrder(full);
  }

  async function myOrders() {
    if (!user) return [];
    if (live) {
      const { data, error } = await sb.from('orders').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data.map(normOrder);
    }
    return ls.get('leoOrders', []).filter(o => o.user_id === user.id).map(normOrder);
  }

  async function allOrders() {
    if (!admin) return [];
    if (live) {
      const { data, error } = await sb.from('orders').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data.map(normOrder);
    }
    return ls.get('leoOrders', []).map(normOrder);
  }

  // Studio-only changes to an order: status, amount received, delivery link, note to the client.
  async function updateOrder(key, patch) {
    need(admin);
    const row = {};
    if (patch.status !== undefined) { if (!STATUSES.includes(patch.status)) throw new Error('Unknown status.'); row.status = patch.status }
    if (patch.paid_amount !== undefined) { const n = Math.round(Number(patch.paid_amount) * 100) / 100; if (!(n >= 0)) throw new Error('Amount received must be 0 or more.'); row.paid_amount = n }
    if (patch.delivery_url !== undefined) {
      const u = String(patch.delivery_url).trim();
      if (u && !/^https:\/\//i.test(u)) throw new Error('The delivery link must start with https://');
      row.delivery_url = u;
    }
    if (patch.studio_note !== undefined) row.studio_note = String(patch.studio_note).slice(0, 2000);
    if (live) { const { error } = await sb.from('orders').update(row).eq('id', key); if (error) throw error; return }
    const all = ls.get('leoOrders', []);
    const o = all.find(x => x.id === key);
    if (o) { const notes = changeNotes(o, row); Object.assign(o, row); ls.set('leoOrders', all); notes.forEach(([t, b]) => demoNotify(o.user_id, o, t, b)) }
  }

  /* ---------- profile ---------- */
  async function getProfile() {
    if (!user) return null;
    if (live) {
      const { data } = await sb.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
      return { email: user.email, name: (data && data.display_name) || '' };
    }
    return { email: user.email, name: ls.get('leoProfile:' + user.id, {}).name || '' };
  }
  async function saveProfile(p) {
    if (!user) throw new Error('Please sign in first.');
    const name = String(p.name || '').trim().slice(0, 80);
    if (live) { const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', user.id); if (error) throw error; return }
    ls.set('leoProfile:' + user.id, { name });
  }

  // Demo only: a few made-up orders so the dashboards can be tried out.
  function seedDemoOrders() {
    if (live) return;
    const mk = (days, email, name, items, status, paidShare, extra = {}) => {
      const total = items.reduce((t, x) => t + x.price * x.qty, 0);
      const d = new Date(Date.now() - days * 864e5);
      return { id: 'DEMO-' + Math.floor(1000 + Math.random() * 9000), code: '', user_id: 'demo-' + email, email, name, brief: 'Sample order for the demo.', items, total, due_now: total / 2, deposit: true, method: 'Card', status, paid_amount: total * paidShare, delivery_url: '', studio_note: '', created_at: d.toISOString(), ...extra };
    };
    const S = DEFAULT_SERVICES, it = (i, q = 1) => ({ id: S[i].id, name: S[i].name, qty: q, price: S[i].price });
    const me = user && !admin ? user.email : 'client@example.com';
    const rows = [
      mk(2, me, 'Sample client', [it(0)], 'sketch', .5, { studio_note: 'Sketch is ready, have a look and reply with changes.' }),
      mk(9, me, 'Sample client', [it(3)], 'delivered', 1, { delivery_url: 'https://example.com/your-files', studio_note: 'Thank you! Final files are in the link.' }),
      mk(1, 'mika@example.com', 'Mika', [it(1)], 'pending', 0),
      mk(5, 'ren@example.com', 'Ren', [it(2), it(4)], 'revision', .5),
      mk(14, 'sora@example.com', 'Sora', [it(0)], 'final', .5),
      mk(20, 'ari@example.com', 'Ari', [it(5, 2)], 'delivered', 1)
    ];
    ls.set('leoOrders', [...rows, ...ls.get('leoOrders', [])].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }

  async function setStatus(key, status) {
    need(admin);
    if (!STATUSES.includes(status)) return;
    if (live) {
      const { error } = await sb.from('orders').update({ status }).eq('id', key);
      if (error) throw error;
      return;
    }
    const all = ls.get('leoOrders', []);
    const o = all.find(x => x.id === key);
    if (o) { const notes = changeNotes(o, { status }); o.status = status; ls.set('leoOrders', all); notes.forEach(([t, b]) => demoNotify(o.user_id, o, t, b)) }
  }

  /* ---------- notifications ---------- */
  // Live: rows are written by database triggers (see supabase/schema.sql) and pushed over Realtime.
  // Demo: kept in this browser; other tabs hear about them through the storage event.
  const noteListeners = [];
  const fireNotes = n => noteListeners.forEach(f => { try { f(n) } catch (e) {} });
  function demoNotify(to, order, title, body) {
    const all = ls.get('leoNotes', []);
    all.unshift({ id: uid(), to, order_id: order.id, title, body, created_at: new Date().toISOString(), read_at: null });
    ls.set('leoNotes', all.slice(0, 200));
    fireNotes(all[0]);
  }
  function changeNotes(before, row) {
    const out = [];
    if (row.status !== undefined && row.status !== before.status) out.push(['Order ' + before.id + ': ' + LABEL[row.status], row.status === 'delivered' ? 'Your final files are ready to download.' : row.status === 'paid' ? 'Payment confirmed. We are starting soon.' : 'Your order moved to ' + LABEL[row.status] + '.']);
    if (row.delivery_url && row.delivery_url !== before.delivery_url && row.status === undefined) out.push(['Files ready for ' + before.id, 'Download them from your dashboard.']);
    if (row.studio_note && row.studio_note !== before.studio_note) out.push(['New note on ' + before.id, row.studio_note.slice(0, 140)]);
    if (row.paid_amount !== undefined && Number(row.paid_amount) > Number(before.paid_amount || 0) && !(row.status && row.status !== before.status)) out.push(['Payment received for ' + before.id, 'Thank you, we recorded $' + row.paid_amount + ' in total.']);
    return out;
  }
  async function listNotifications() {
    if (!user) return [];
    if (live) {
      const { data, error } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    }
    return ls.get('leoNotes', []).filter(n => n.to === user.id || (admin && n.to === 'admin')).slice(0, 50);
  }
  async function markNotificationsRead() {
    if (!user) return;
    const now = new Date().toISOString();
    if (live) { await sb.from('notifications').update({ read_at: now }).is('read_at', null); return }
    const all = ls.get('leoNotes', []);
    all.forEach(n => { if (!n.read_at && (n.to === user.id || (admin && n.to === 'admin'))) n.read_at = now });
    ls.set('leoNotes', all);
  }
  let rtChannel = null;
  function watchNotifications() {
    if (live) {
      if (rtChannel || !user) return;
      rtChannel = sb.channel('notes-' + user.id)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, p => fireNotes(p.new))
        .subscribe();
    }
  }
  window.addEventListener('storage', e => {
    if (e.key !== 'leoNotes' || !user) return;
    const n = ls.get('leoNotes', [])[0];
    if (n && (n.to === user.id || (admin && n.to === 'admin'))) fireNotes(n);
  });

  /* ---------- portfolio ---------- */
  async function listWorks() {
    if (live) {
      await ready();
      const { data, error } = await sb.from('works').select('*').order('sort');
      if (error) throw error;
      return data;
    }
    return ls.get('leoWorks', DEFAULT_WORKS).slice().sort(bySort);
  }

  async function uploadImage(blob, name) {
    const path = `${uid()}-${name}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) throw error;
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  // w: {id?, title, category, alt, wide, blob800?, blob1600?}
  async function saveWork(w) {
    need(admin);
    const list = await listWorks();
    const old = w.id ? list.find(x => x.id === w.id) : null;
    const row = { title: w.title, category: w.category, alt: w.alt || w.title, wide: !!w.wide };
    if (w.blob800 && w.blob1600) {
      if (live) { row.src800 = await uploadImage(w.blob800, '800.webp'); row.src1600 = await uploadImage(w.blob1600, '1600.webp') }
      else { row.src800 = await blobToDataURL(w.blob800); row.src1600 = await blobToDataURL(w.blob1600) }
    } else if (!old) throw new Error('Please choose an image.');
    if (live) {
      if (old) { const { error } = await sb.from('works').update(row).eq('id', old.id); if (error) throw error }
      else {
        row.sort = (list.reduce((m, x) => Math.max(m, x.sort || 0), 0)) + 1;
        const { error } = await sb.from('works').insert(row); if (error) throw error
      }
      return;
    }
    if (old) Object.assign(old, row);
    else list.push({ id: uid(), sort: (list.reduce((m, x) => Math.max(m, x.sort || 0), 0)) + 1, ...row });
    if (!ls.set('leoWorks', list)) throw new Error('This browser is out of space for demo images. Connect Supabase to store real uploads.');
  }

  async function deleteWork(id) {
    need(admin);
    if (live) { const { error } = await sb.from('works').delete().eq('id', id); if (error) throw error; return }
    ls.set('leoWorks', (await listWorks()).filter(x => x.id !== id));
  }

  async function categories() {
    const seen = [];
    (await listWorks()).forEach(w => { if (!seen.includes(w.category)) seen.push(w.category) });
    return seen;
  }

  // Move a whole section (all works of one category) before or after its neighbour.
  async function moveCategory(cat, dir) {
    need(admin);
    const list = await listWorks(), cats = [];
    list.forEach(w => { if (!cats.includes(w.category)) cats.push(w.category) });
    const i = cats.indexOf(cat), j = i + dir;
    if (i < 0 || j < 0 || j >= cats.length) return;
    [cats[i], cats[j]] = [cats[j], cats[i]];
    const sorted = cats.flatMap(c => list.filter(w => w.category === c));
    sorted.forEach((w, k) => w.sort = k + 1);
    if (live) { for (const w of sorted) { const { error } = await sb.from('works').update({ sort: w.sort }).eq('id', w.id); if (error) throw error } return }
    ls.set('leoWorks', sorted);
  }

  async function renameCategory(from, to) {
    need(admin);
    to = String(to || '').trim(); if (!to || to === from) return;
    if (live) { const { error } = await sb.from('works').update({ category: to }).eq('category', from); if (error) throw error; return }
    const list = await listWorks(); list.forEach(w => { if (w.category === from) w.category = to }); ls.set('leoWorks', list);
  }

  async function moveItem(kind, id, dir) {
    need(admin);
    const list = kind === 'works' ? await listWorks() : await listServices(true);
    const i = list.findIndex(x => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    if (kind === 'works' && list[i].category !== list[j].category) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((x, k) => x.sort = k + 1);
    if (live) {
      for (const x of [list[i], list[j]]) { const { error } = await sb.from(kind).update({ sort: x.sort }).eq('id', x.id); if (error) throw error }
      return;
    }
    ls.set(kind === 'works' ? 'leoWorks' : 'leoServices', list);
  }

  /* ---------- services ---------- */
  async function listServices(includeHidden = false) {
    let list;
    if (live) {
      await ready();
      const { data, error } = await sb.from('services').select('*').order('sort');
      if (error) throw error;
      list = data;
    } else {
      list = ls.get('leoServices', DEFAULT_SERVICES).slice().sort(bySort);
      list.forEach(x => { const d = DEFAULT_SERVICES.find(y => y.id === x.id); if (d && x.image === undefined) { x.image = d.image; x.details = d.details } });
    }
    return includeHidden ? list : list.filter(s => s.active);
  }

  // s: {id?, name, description, price, commission, active}
  async function saveService(s) {
    need(admin);
    const price = Math.round(Number(s.price) * 100) / 100;
    if (!s.name || !(price >= 0)) throw new Error('Please enter a name and a price.');
    const row = { name: s.name, description: s.description || '', details: s.details || '', price, commission: !!s.commission, active: s.active !== false };
    if (s.blob800) row.image = live ? await uploadImage(s.blob800, 'service.webp') : await blobToDataURL(s.blob800);
    else if (s.removeImage) row.image = '';
    const list = await listServices(true);
    const old = s.id ? list.find(x => x.id === s.id) : null;
    if (live) {
      if (old) { const { error } = await sb.from('services').update(row).eq('id', old.id); if (error) throw error }
      else {
        row.sort = (list.reduce((m, x) => Math.max(m, x.sort || 0), 0)) + 1;
        const { error } = await sb.from('services').insert(row); if (error) throw error
      }
      return;
    }
    if (old) Object.assign(old, row);
    else list.push({ id: uid(), sort: (list.reduce((m, x) => Math.max(m, x.sort || 0), 0)) + 1, ...row });
    ls.set('leoServices', list);
  }

  async function deleteService(id) {
    need(admin);
    if (live) { const { error } = await sb.from('services').delete().eq('id', id); if (error) throw error; return }
    ls.set('leoServices', (await listServices(true)).filter(x => x.id !== id));
  }

  function resetDemo() { if (!live) { ls.set('leoWorks', null); ls.set('leoServices', null) } }

  window.Store = {
    live, STATUSES, LABEL, ready, signUp, signInPassword, resetPassword, updatePassword, signInGoogle, signOut,
    createOrder, myOrders, allOrders, setStatus, updateOrder, getProfile, saveProfile, seedDemoOrders,
    listWorks, saveWork, deleteWork, categories, moveCategory, renameCategory, listServices, saveService, deleteService, moveItem, resetDemo,
    user: () => user, isAdmin: () => admin, inRecovery: () => recovery, listNotifications, markNotificationsRead, watchNotifications, onNotify: f => noteListeners.push(f), onAuth: f => listeners.push(f)
  };
})();
