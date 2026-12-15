# Leo Studio

Portfolio and commission shop for Leo Studio. Static site (GitHub Pages) + Supabase for client sign-in and orders.

## Pages
- `index.html` – home: hero, selected work, featured services.
- `showcase.html`, `about.html`, `services.html`, `contact.html` – one page per menu item.
- `js/site.js` – shared menu, footer, cart, checkout and artwork viewer used by every public page. Clients sign in with email before placing an order.
- `dashboard.html` – clients see their orders and progress.
- `admin.html` – studio only: manage orders and their status, upload/reorder/delete portfolio artworks (resized to WebP in the browser), and add/edit/hide services and prices.

## Demo mode
With `js/config.js` left empty, everything runs in the visitor's browser (localStorage). Sign in on `admin.html` with `studio@leostudio.example` / `leostudio-demo` to try the studio admin; clients can create accounts on `dashboard.html` or at checkout. Demo accounts and changes stay in that browser only, and the demo password check is **not** real security (the code is public). Real protection starts once Supabase is connected.

## Going live
1. **Supabase**: create a project at supabase.com. In SQL Editor run `supabase/schema.sql` (creates orders, works, services, the `portfolio` image bucket and seeds the current portfolio and services).
2. In Supabase > Authentication > URL Configuration, set Site URL to your GitHub Pages URL (e.g. `https://USERNAME.github.io/leo-studio/`) and add `.../*` to Redirect URLs (used by email confirmation and password reset). Authentication > Providers > Email: keep Email enabled with "Confirm email" on.
3. Copy Project URL and the **anon public** key into `js/config.js`. Never use the service_role key in this site.
4. Create your account on the site (`dashboard.html` > Create account) with a strong password, then in SQL Editor run
   `update public.profiles set is_admin = true where email = 'you@example.com';`
5. **Payments**: create a Stripe Payment Link and/or PayPal.me link and put them in `js/config.js`. Mark orders as Paid in the studio view after checking the payment. (Automatic payment confirmation needs a webhook, e.g. a Supabase Edge Function – a later step.)
6. **GitHub Pages**: repository Settings > Pages > Deploy from branch `main`, folder `/ (root)`.
