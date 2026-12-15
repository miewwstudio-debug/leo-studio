// Leo Studio settings.
// Fill SUPABASE_URL and SUPABASE_ANON_KEY (Supabase > Project Settings > API) to turn on
// real sign-in and saved orders. Both values are public by design; never put the
// service_role key here. While they are empty the site runs in demo mode and keeps
// everything in the visitor's own browser.
window.LEO_CONFIG = {
  SUPABASE_URL: 'https://cujtfizilqbrfrbfajgf.supabase.co',
  // Publishable (anon) key: public by design, protected by row-level security.
  SUPABASE_ANON_KEY: 'sb_publishable_Wx9a4Zxe66Y5vv6KHyVzgw_ZHy-cKz2',
  // Demo mode only: signing in with this email shows the studio's order view.
  DEMO_STUDIO_EMAIL: 'studio@leostudio.example',
  // Demo mode only (before Supabase is connected). Not a real secret: anyone can read this file.
  DEMO_STUDIO_PASSWORD: 'leostudio-demo',
  // Commission status shown next to Services. SLOTS_LEFT: a number, or null to hide.
  COMMISSIONS_OPEN: true,
  SLOTS_LEFT: null,
  // Optional: Stripe Payment Link or PayPal.me link shown after an order is placed.
  PAYMENT_LINK_CARD: '',
  PAYMENT_LINK_PAYPAL: ''
};
