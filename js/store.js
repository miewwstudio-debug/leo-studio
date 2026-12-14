// Data layer: Supabase when configured, otherwise a demo that lives in localStorage.
(() => {
  const C = window.LEO_CONFIG || {};
  const live = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
  const STATUSES = ['pending', 'paid', 'sketch', 'revision', 'final', 'delivered'];
  const LABEL = { pending: 'Awaiting payment', paid: 'Paid', sketch: 'Sketch', revision: 'Revision', final: 'Final', delivered: 'Delivered' };
  const listeners = [];
  let user = null, admin = false, sb = null;

  const emit = () => listeners.forEach(f => f(user));
  const ls = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} }
  };
  const newId = () => {
    const d = new Date(), p = x => String(x).padStart(2, '0');
    return 'LEO-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + Math.floor(1000 + Math.random() * 9000);
  };

  async function loadAdmin() {
    if (!user) { admin = false; return }
    if (!live) { admin = user.email.toLowerCase() === String(C.DEMO_STUDIO_EMAIL).toLowerCase(); return }
    const { data } = await sb.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    admin = !!(data && data.is_admin);
  }

  async function ready() {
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
  }

  async function signIn(email) {
    if (live) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'account.html' } });
      if (error) throw error;
      return { sent: true };
    }
    user = { id: 'demo-' + email.toLowerCase(), email };
    ls.set('leoUser', user); await loadAdmin(); emit();
    return { sent: false };
  }

  async function signInGoogle() {
    if (!live) throw new Error('Google sign-in works once Supabase is connected.');
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'account.html' } });
    if (error) throw error;
  }

  async function signOut() {
    if (live) await sb.auth.signOut();
    user = null; admin = false; ls.set('leoUser', null); emit();
  }

  async function createOrder(o) {
    if (!user) throw new Error('Please sign in first.');
    const row = { id: newId(), user_id: user.id, email: user.email, name: o.name, brief: o.brief || '', items: o.items, total: o.total, due_now: o.due, deposit: !!o.deposit, method: o.method, status: 'pending', created_at: new Date().toISOString() };
    if (live) {
      const { id, created_at, ...ins } = row;
      const { data, error } = await sb.from('orders').insert({ ...ins, code: id }).select().single();
      if (error) throw error;
      return norm(data);
    }
    const all = ls.get('leoOrders', []); all.unshift(row); ls.set('leoOrders', all);
    return row;
  }

  const norm = r => ({ ...r, id: r.code || r.id, key: r.id });

  async function myOrders() {
    if (!user) return [];
    if (live) {
      const { data, error } = await sb.from('orders').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data.map(norm);
    }
    return ls.get('leoOrders', []).filter(o => o.user_id === user.id).map(o => ({ ...o, key: o.id }));
  }

  async function allOrders() {
    if (!admin) return [];
    if (live) {
      const { data, error } = await sb.from('orders').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data.map(norm);
    }
    return ls.get('leoOrders', []).map(o => ({ ...o, key: o.id }));
  }

  async function setStatus(key, status) {
    if (!admin || !STATUSES.includes(status)) return;
    if (live) {
      const { error } = await sb.from('orders').update({ status }).eq('id', key);
      if (error) throw error;
      return;
    }
    const all = ls.get('leoOrders', []);
    const o = all.find(x => x.id === key); if (o) o.status = status;
    ls.set('leoOrders', all);
  }

  window.Store = {
    live, STATUSES, LABEL, ready, signIn, signInGoogle, signOut, createOrder, myOrders, allOrders, setStatus,
    user: () => user, isAdmin: () => admin, onAuth: f => listeners.push(f)
  };
})();
