// Sign-in / create-account form, shared by the account page, checkout and the studio admin.
// LeoAuth.mount(el, { page, signup, intro })
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const okMail = m => /^\S+@\S+\.\S+$/.test(m);

  function mount(el, opt = {}) {
    const page = opt.page || 'dashboard.html';
    const C = window.LEO_CONFIG || {};
    let mode = opt.start || 'in';
    el.classList.add('authbox');

    function draw(msg = '') {
      const signupOn = opt.signup !== false;
      const head = mode === 'up' ? 'Create account' : mode === 'reset' ? 'Reset password' : mode === 'newpw' ? 'Set a new password' : 'Sign in';
      el.innerHTML = `
        ${signupOn && (mode === 'in' || mode === 'up') ? `<div class="seg" role="tablist"><button type="button" role="tab" data-m="in" aria-selected="${mode === 'in'}">Sign in</button><button type="button" role="tab" data-m="up" aria-selected="${mode === 'up'}">Create account</button></div>` : (opt.heading === false ? '' : `<h2 class="authh">${head}</h2>`)}
        ${opt.intro && (mode === 'in' || mode === 'up') ? `<p class="muted authi">${esc(opt.intro)}</p>` : ''}
        ${mode === 'reset' ? '<p class="muted authi">Enter your email and we will send a link to set a new password.</p>' : ''}
        <form class="auth" novalidate>
          ${mode === 'up' ? '<label>Name<input name="name" autocomplete="name" maxlength="80"></label>' : ''}
          ${mode !== 'newpw' ? '<label>Email<input name="email" type="email" autocomplete="email" required></label>' : ''}
          ${mode !== 'reset' ? `<label>${mode === 'newpw' ? 'New password' : 'Password'}<span class="pw"><input name="pw" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required minlength="8"><button type="button" class="link sm" data-show>Show</button></span></label>` : ''}
          ${mode === 'up' || mode === 'newpw' ? '<small class="muted" style="margin-top:-8px">At least 8 characters.</small>' : ''}
          <button class="btn" type="submit">${mode === 'up' ? 'Create account' : mode === 'reset' ? 'Send reset link' : mode === 'newpw' ? 'Save password' : 'Sign in'}</button>
          ${mode === 'in' ? '<button type="button" class="link sm" data-m="reset" style="align-self:flex-start">Forgot password?</button>' : ''}
          ${mode === 'reset' ? '<button type="button" class="link sm" data-m="in" style="align-self:flex-start">Back to sign in</button>' : ''}
          <div class="err" role="status">${esc(msg)}</div>
          ${!Store.live && mode !== 'newpw' ? `<p class="note" style="margin:0">Demo mode: accounts are saved only in this browser.${opt.studioHint ? ` Studio login: ${esc(C.DEMO_STUDIO_EMAIL)} / ${esc(C.DEMO_STUDIO_PASSWORD || 'leostudio-demo')}` : ''}</p>` : ''}
        </form>`;
      const f = el.querySelector('form'), err = el.querySelector('.err');
      el.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; draw() }));
      const sh = el.querySelector('[data-show]');
      if (sh) sh.addEventListener('click', () => { const i = f.pw; i.type = i.type === 'password' ? 'text' : 'password'; sh.textContent = i.type === 'password' ? 'Show' : 'Hide' });
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const email = f.email ? f.email.value.trim() : '', pw = f.pw ? f.pw.value : '';
        if (f.email && !okMail(email)) { err.textContent = 'Please enter a valid email.'; f.email.focus(); return }
        if (mode !== 'reset' && mode !== 'in' && pw.length < 8) { err.textContent = 'Password must be at least 8 characters.'; f.pw.focus(); return }
        const btn = f.querySelector('button[type=submit]'); btn.disabled = true; err.textContent = '';
        try {
          if (mode === 'in') await Store.signInPassword(email, pw);
          else if (mode === 'up') { const r = await Store.signUp(email, pw, f.name.value, page); if (r.confirm) { mode = 'in'; draw('Account created. Check your inbox to confirm your email, then sign in.'); return } }
          else if (mode === 'reset') { await Store.resetPassword(email, page); draw('If that email has an account, a reset link is on its way.'); return }
          else if (mode === 'newpw') { await Store.updatePassword(pw); if (opt.onPassword) opt.onPassword(); return }
          mode = 'in'; draw();
          if (opt.onDone) opt.onDone();
          return;
        } catch (ex) { err.textContent = ex.message || 'Something went wrong.' }
        btn.disabled = false;
      });
    }
    draw();
    return { setMode: m => { mode = m; draw() } };
  }
  window.LeoAuth = { mount };
})();
