// Notification list + live toasts for the dashboards.
// LeoNotify.mount({ list, pill, onOpen(orderKey), onNew() })
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ago = iso => {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  function toast(n, onOpen) {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box) }
    const t = document.createElement('button');
    t.className = 'toast';
    t.innerHTML = `<b>${esc(n.title)}</b><span>${esc(n.body)}</span>`;
    t.addEventListener('click', () => { t.remove(); if (onOpen && n.order_id) onOpen(n.order_id) });
    box.appendChild(t);
    setTimeout(() => t.remove(), 8000);
  }

  function mount({ list, pill, onOpen, onNew }) {
    let items = [];
    async function refresh() {
      try { items = await Store.listNotifications() } catch (e) { items = [] }
      const unread = items.filter(n => !n.read_at).length;
      if (pill) pill.textContent = unread || '';
      if (!list) return;
      const canAlert = 'Notification' in window && Notification.permission === 'default';
      list.innerHTML = (canAlert ? '<p class="note nalert"><button class="link sm" data-alerts>Turn on desktop alerts</button> to hear about updates while this page is open in another tab.</p>' : '') +
        (items.length ? `<div class="nlist">${items.map(n => `<button class="nrow${n.read_at ? '' : ' unread'}" ${n.order_id ? `data-o="${esc(n.order_id)}"` : ''}><span class="ndot" aria-hidden="true"></span><span class="nc"><b>${esc(n.title)}</b><span class="muted">${esc(n.body)}</span></span><span class="muted nt">${ago(n.created_at)}</span></button>`).join('')}</div>`
          : '<p class="muted">No notifications yet. New orders and updates will show up here.</p>');
      const a = list.querySelector('[data-alerts]');
      if (a) a.addEventListener('click', () => Notification.requestPermission().then(refresh));
    }
    async function markRead() {
      if (!items.some(n => !n.read_at)) return;
      await Store.markNotificationsRead();
      setTimeout(refresh, 1500); // keep the highlight visible for a moment
    }
    Store.onNotify(n => {
      toast(n, onOpen);
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification('Leo Studio: ' + n.title, { body: n.body }) } catch (e) {}
      }
      refresh(); if (onNew) onNew(n);
    });
    Store.watchNotifications();
    refresh();
    return { refresh, markRead };
  }
  window.LeoNotify = { mount };
})();
