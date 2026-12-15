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
    { id: 'bg', name: 'Background illustration', description: 'One full scene, 3840×2160, 7–10 days', price: 60, commission: true, active: true, sort: 1 },
    { id: 'bgchar', name: 'Background + character', description: 'Scene with one character, 10–14 days', price: 90, commission: true, active: true, sort: 2 },
    { id: 'concept', name: 'Location concept art', description: 'Three colour thumbnails, 3–5 days', price: 30, commission: true, active: true, sort: 3 },
    { id: 'stream', name: 'Stream background', description: 'Layered PSD for overlays or VTubers, 7–10 days', price: 50, commission: true, active: true, sort: 4 },
    { id: 'brush', name: 'Brush pack', description: '30 brushes for Clip Studio & Procreate, instant download', price: 5, commission: false, active: true, sort: 5 },
    { id: 'wall', name: 'Wallpaper pack', description: '10 wallpapers for desktop (4K) and phone, instant download', price: 3, commission: false, active: true, sort: 6 }
  ];

  const listeners = [];
  let user = null, admin = false, sb = null;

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
            s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
            s.onload = res; s.onerror = rej; document.head.appendChild(s);
          });
        }
        sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
        const { data } = await sb.auth.getSession();
        user = data.session ? { id: data.session.user.id, email: data.session.user.email } : null;
        await loadAdmin();
        sb.auth.onAuthStateChange(async (_e, session) => {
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

  async function signIn(email, page = 'account.html') {
    if (live) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect(page) } });
      if (error) throw error;
      return { sent: true };
    }
    user = { id: 'demo-' + email.toLowerCase(), email };
    ls.set('leoUser', user); await loadAdmin(); emit();
    return { sent: false };
  }

  async function signInGoogle(page = 'account.html') {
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
    if (live) {
      const { data, error } = await sb.from('orders').insert(row).select().single();
      if (error) throw error;
      return normOrder(data);
    }
    const full = { ...row, id: row.code, created_at: new Date().toISOString() };
    const all = ls.get('leoOrders', []); all.unshift(full); ls.set('leoOrders', all);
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

  async function setStatus(key, status) {
    need(admin);
    if (!STATUSES.includes(status)) return;
    if (live) {
      const { error } = await sb.from('orders').update({ status }).eq('id', key);
      if (error) throw error;
      return;
    }
    const all = ls.get('leoOrders', []);
    const o = all.find(x => x.id === key); if (o) o.status = status;
    ls.set('leoOrders', all);
  }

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

  async function moveItem(kind, id, dir) {
    need(admin);
    const list = kind === 'works' ? await listWorks() : await listServices(true);
    const i = list.findIndex(x => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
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
    } else list = ls.get('leoServices', DEFAULT_SERVICES).slice().sort(bySort);
    return includeHidden ? list : list.filter(s => s.active);
  }

  // s: {id?, name, description, price, commission, active}
  async function saveService(s) {
    need(admin);
    const price = Math.round(Number(s.price) * 100) / 100;
    if (!s.name || !(price >= 0)) throw new Error('Please enter a name and a price.');
    const row = { name: s.name, description: s.description || '', price, commission: !!s.commission, active: s.active !== false };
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
    live, STATUSES, LABEL, ready, signIn, signInGoogle, signOut,
    createOrder, myOrders, allOrders, setStatus,
    listWorks, saveWork, deleteWork, listServices, saveService, deleteService, moveItem, resetDemo,
    user: () => user, isAdmin: () => admin, onAuth: f => listeners.push(f)
  };
})();
