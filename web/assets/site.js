// Shared code for the Twirly Tiles website: backend connection, account, sign-in dialog.
// Same account as the app: sign in with the same email and everything is shared.
(function () {
  const cfg = window.TWIRLY_CONFIG;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'twirly-web-auth' },
  });

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => `$${Number(n).toFixed(2)}`;
  const dateText = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

  /** Everything about the signed-in player, or null for visitors (and app-only guest sessions). */
  async function loadAccount() {
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return null;
    const [profile, priv, ent] = await Promise.all([
      sb.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
      sb.from('accounts_private').select('birth_year').eq('id', user.id).maybeSingle(),
      sb.from('entitlements').select('premium,premium_lifetime,plus_active,plus_expires_at,plus_will_renew,plus_in_grace,plus_store,plus_product').eq('user_id', user.id).maybeSingle(),
    ]);
    const birthYear = priv.data?.birth_year ?? null;
    return {
      id: user.id,
      email: user.email,
      name: profile.data?.display_name ?? null,
      birthYear,
      under13: birthYear != null && new Date().getFullYear() - birthYear < 13,
      ent: ent.data ?? { premium: false, premium_lifetime: false, plus_active: false },
    };
  }

  /** Where each store's subscriptions are managed. */
  const MANAGE = {
    app_store: 'in the App Store on your iPhone (Settings → your name → Subscriptions)',
    play_store: 'in Google Play on your Android phone (Payments & subscriptions)',
    stripe: 'here on this page',
    test: 'here on this page',
  };

  function planText(ent) {
    if (ent?.plus_active) {
      const name = ent.plus_product === 'plus_yearly' ? 'Premium Plus (yearly)' : 'Premium Plus';
      if (ent.plus_in_grace) return `${name}: payment problem, please update your card`;
      return ent.plus_will_renew ? `${name}: renews on ${dateText(ent.plus_expires_at)}` : `${name}: ends on ${dateText(ent.plus_expires_at)}`;
    }
    if (ent?.premium_lifetime) return 'Premium: yours forever';
    return 'Free';
  }

  /**
   * Buy a product for the signed-in account. Test mode goes through the server like a real
   * purchase (store "STRIPE", so it's managed on the website); live mode opens RevenueCat's checkout.
   */
  async function purchase(product, account) {
    if (cfg.testPurchases) {
      const { data, error } = await sb.functions.invoke('test-purchase', { body: { product, store: 'STRIPE' } });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return;
    }
    const link = cfg.purchaseLinks[product];
    if (!link) throw new Error('Checkout is not set up yet.');
    location.href = `${link}${link.includes('?') ? '&' : '?'}app_user_id=${encodeURIComponent(account.id)}&email=${encodeURIComponent(account.email)}`;
  }

  /** Test mode only: subscription changes a real store would send (cancel, resume). */
  async function testEvent(product, type) {
    const { data, error } = await sb.functions.invoke('test-purchase', { body: { product, type, store: 'STRIPE' } });
    if (error || data?.error) throw new Error(error?.message ?? data.error);
  }

  // ---- Header: "Sign in" or the player's name ----
  async function fillHeader() {
    const link = document.querySelector('[data-account-link]');
    if (!link) return;
    const acc = await loadAccount();
    link.textContent = acc?.name ?? (acc ? 'Account' : 'Sign in');
  }

  // ---- Sign-in dialog: email → code → (new accounts) name + birth year ----
  const dialogHtml = `
    <dialog id="signin-dialog" aria-labelledby="signin-title">
      <button class="link-btn dialog-close" type="button" data-close aria-label="Close">✕</button>
      <h3 id="signin-title">Sign in</h3>
      <p class="muted small" style="margin-top:6px">Use the same email as in the app, so it's the same account.</p>

      <form data-step="email" class="form-row">
        <label for="si-email">Email</label>
        <input id="si-email" type="email" autocomplete="email" required placeholder="you@example.com" />
        <button class="btn block form-row" type="submit">Send me a code</button>
      </form>

      <form data-step="code" class="form-row" hidden>
        <p class="muted" data-code-line></p>
        <label for="si-code" class="form-row">6-digit code</label>
        <input id="si-code" class="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required />
        <button class="btn block form-row" type="submit">Continue</button>
        <button class="link-btn" type="button" data-back>Use a different email</button>
      </form>

      <form data-step="profile" class="form-row" hidden>
        <p class="muted">New here! Pick the name other players see on the League board.</p>
        <label for="si-name" class="form-row">Name</label>
        <input id="si-name" type="text" maxlength="16" required />
        <p class="muted small" style="margin-top:4px">3–16 letters, numbers or spaces.</p>
        <label for="si-year" class="form-row">Year you were born</label>
        <input id="si-year" type="number" inputmode="numeric" min="1900" max="${new Date().getFullYear()}" required placeholder="2010" />
        <p class="muted small" style="margin-top:4px">Only used to keep younger players safe.</p>
        <button class="btn block form-row" type="submit">Create account</button>
      </form>

      <p class="error" data-error hidden></p>
    </dialog>`;

  /** Opens the sign-in dialog; resolves with the account once signed in (or null if closed). */
  function signIn() {
    let dlg = document.getElementById('signin-dialog');
    if (!dlg) {
      document.body.insertAdjacentHTML('beforeend', dialogHtml);
      dlg = document.getElementById('signin-dialog');
    }
    const steps = {
      email: dlg.querySelector('[data-step=email]'),
      code: dlg.querySelector('[data-step=code]'),
      profile: dlg.querySelector('[data-step=profile]'),
    };
    const err = dlg.querySelector('[data-error]');
    const show = (name) => {
      Object.entries(steps).forEach(([k, el]) => (el.hidden = k !== name));
      err.hidden = true;
      steps[name].querySelector('input')?.focus();
    };
    const fail = (e) => {
      err.textContent = e?.message ?? String(e);
      err.hidden = false;
    };
    const busy = (form, on) => form.querySelectorAll('button').forEach((b) => (b.disabled = on));
    let email = '';

    return new Promise((resolve) => {
      const finish = async (ok) => {
        dlg.close();
        resolve(ok ? await loadAccount() : null);
        fillHeader();
      };
      steps.email.onsubmit = async (ev) => {
        ev.preventDefault();
        email = dlg.querySelector('#si-email').value.trim();
        busy(steps.email, true);
        const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
        busy(steps.email, false);
        if (error) return fail(error);
        dlg.querySelector('[data-code-line]').textContent = `We sent a code to ${email}.`;
        show('code');
      };
      steps.code.onsubmit = async (ev) => {
        ev.preventDefault();
        busy(steps.code, true);
        const token = dlg.querySelector('#si-code').value.trim();
        const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
        busy(steps.code, false);
        if (error) return fail(new Error('That code is wrong or has expired.'));
        const acc = await loadAccount();
        if (acc && !acc.name) show('profile');
        else finish(true);
      };
      steps.profile.onsubmit = async (ev) => {
        ev.preventDefault();
        busy(steps.profile, true);
        const { error } = await sb.rpc('complete_profile', {
          p_name: dlg.querySelector('#si-name').value,
          p_birth_year: Number(dlg.querySelector('#si-year').value),
        });
        busy(steps.profile, false);
        if (error) return fail(error);
        finish(true);
      };
      dlg.querySelector('[data-back]').onclick = () => show('email');
      dlg.querySelector('[data-close]').onclick = () => finish(false);
      dlg.oncancel = (ev) => {
        ev.preventDefault();
        finish(false);
      };
      show('email');
      dlg.showModal();
    });
  }

  window.Twirly = { sb, cfg, esc, money, dateText, loadAccount, planText, purchase, testEvent, signIn, fillHeader, MANAGE };
  document.addEventListener('DOMContentLoaded', fillHeader);
})();
