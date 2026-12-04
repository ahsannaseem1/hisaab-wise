# HisaabWise

A private, animated income & expense tracker (React + Vite + Supabase), installable on your phone as an app.
Live at <https://hisaab-wise.netlify.app>.

**Features:** email/password login · monthly overview with closing balance · Personal / Family / Savings / Others (customisable) · multiple income entries per month · loans (paid / pending) · per-category monthly budgets with alerts · charts · Excel import · dark/light mode · PWA ("Add to Home Screen").

---

## 1. Set up Supabase (free) – ~5 minutes

1. Go to <https://supabase.com>, sign up and click **New project** (any name and region; save the DB password somewhere).
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   This creates the tables and **Row Level Security**, so each user can only ever see their own rows.
   *Already set up before December 2026?* Also run [`supabase/migrations/2026-12-02_security_hardening.sql`](supabase/migrations/2026-12-02_security_hardening.sql) once (safe to re-run, keeps your data).
3. Create **your** login: **Authentication → Users → Add user → Create new user**.
   Enter your email + a strong password and tick **Auto Confirm User**.
4. **Lock the door:** go to **Authentication → Sign In / Providers** and turn **off** *"Allow new users to sign up"*.
   Now nobody else can create an account, even if they find your site.
5. Go to **Project Settings → API** (or **Data API**) and copy:
   - **Project URL**
   - **anon / public** key

## 2. Run it locally

```bash
cp .env.example .env.local     # then paste your URL + anon key into .env.local
npm install
npm run dev                    # opens http://localhost:5173
```

## 3. Deploy to Netlify

**Option 0 – tested deploys via GitHub Actions (recommended)**

Every push to `main` runs all tests (see *Testing* below) and deploys to Netlify **only if they all pass**
(`.github/workflows/ci.yml`). One-time setup – GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Where to get it |
| --- | --- |
| `NETLIFY_AUTH_TOKEN` | Netlify → avatar → **User settings → Applications → Personal access tokens → New access token** |
| `NETLIFY_SITE_ID` | Netlify → your site → **Site configuration → Site details → Site ID** |
| `VITE_SUPABASE_URL` | same value as in `.env.local` |
| `VITE_SUPABASE_ANON_KEY` | same value as in `.env.local` |

Then stop drag-and-drop deploys (and don't also link the repo in Netlify – that would deploy without waiting for tests).

**Option A – via GitHub (auto-deploys on every push, but without waiting for tests)**

1. Push this folder to a **private** GitHub repo.
2. In Netlify: **Add new site → Import an existing project → GitHub** and pick the repo.
   Build settings are read from `netlify.toml` automatically.
3. **Site configuration → Environment variables** → add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as `.env.local`).
4. **Deploys → Trigger deploy**.

**Option B – drag & drop**

```bash
npm run build      # bakes the URL + anon key from .env.local into dist/
```
Then drag the `dist/` folder onto <https://app.netlify.com/drop> (or, for an existing site: **Deploys → drag the folder** onto the deploy area).
No environment variables are needed in Netlify for this option – they're already inside the build.
Re-run `npm run build` and drag again after every change.

> Drag & drop ignores `netlify.toml`. That's why the page-refresh redirect and security headers live in
> `public/_redirects` and `public/_headers` – they're copied into `dist/` and work with every deploy method.

**After the first deploy (any option):** Supabase → **Authentication → URL Configuration** → set **Site URL** to your
Netlify address (e.g. `https://your-site.netlify.app`), so password-reset emails link to the live site, not localhost.

## 4. Install it on your phone

Open your Netlify URL →
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ menu → *Install app*

## 5. Import your existing Excel file

**Settings → Import from Excel** → pick your `.xlsx`.
Each sheet should be named like `Sep-26` / `Nov-25`, laid out like the original sheet:

| Row | Content |
|-----|---------|
| "Salary Received" row | either `10,000 + 165,939 + 250,000` (split into 3 income entries) or a single number |
| Header row | `Personal Expenses`, `Family Expenses`, `Savings`, `Others`, `Closing Balance`, `Totals`, `Loan` |
| Below | name + amount pairs; the trailing total row is detected and skipped. Loans read `amount` + `paid`/`pending` |

You'll see a preview of every month first. *Replace existing entries* (on by default) swaps those months' old entries for the imported ones, so running it twice won't duplicate anything. New rows are saved **before** old ones are removed, so a failed import never loses data. Imported entries are dated the 1st of their month. Max file size 5 MB; titles are trimmed to 120 characters and category names to 40.

---

## Hisaab AI online (Google Gemini) – optional

Signed-in users get smarter chat answers and receipt reading from Google Gemini (free tier). The key lives
in a Supabase Edge Function (`supabase/functions/hisaab-ai/index.ts`), never in the app. Without it,
everything still works on the phone. One-time setup:

1. **Free Gemini key:** <https://aistudio.google.com> → **Get API key** → **Create API key** → copy it.
2. **Supabase → Edge Functions → Secrets** → add `GEMINI_API_KEY` = your key.
   (Optional `GEMINI_MODEL` to pin a model; default is Google's latest Flash.)
3. **Supabase → Edge Functions → Deploy a new function → Via Editor** → name it exactly `hisaab-ai` →
   replace the sample code with the contents of `supabase/functions/hisaab-ai/index.ts` → **Deploy**.
   Leave **Verify JWT** on (only signed-in users can call it).

What is sent: a money summary (totals, categories, budgets, goals, recent titles + amounts) and receipt
photos – never names, emails or notes. Users can switch it off in **Profile → Hisaab AI preferences**.
Guests never use it. Google's free tier has daily limits; when they're reached the app answers on the phone.

## Testing

```bash
npm test            # everything: lint → unit tests → build → end-to-end tests (~15 min)
npm run test:unit   # offline-sync rules, under a second
npm run test:e2e    # browser tests against the built app (run `npm run build` first)
npm run test:e2e -- offline dupes   # just some suites
```

- `tests/` – unit tests (Node's built-in runner) for the offline outbox: an add queued twice is one add, add-then-delete never reaches the server, etc.
- `e2e/` – Playwright suites run against `dist/` with Netlify's headers: offline + sync, duplicate protection,
  swipe to delete, themes, 18 phones/tablets/computers in light and dark, Safari engine, and more.
- Tests **never use a real account**: they run as a guest (data in memory) or against a simulated Supabase.
- **Rule:** every bug fix comes with a test that failed before the fix, so the same bug can't come back.

## How the numbers work

- **Closing balance** = income − expenses − paid loans (turn off *Deduct paid loans* in Settings if loans shouldn't reduce your balance).
- **Budgets:** set a monthly limit on any category. You'll get a warning toast at 80% and an alert above 100%; the overview shows a banner too.

## Security notes

- The **anon key is meant to be public**. It's safe in the browser because every table has Row Level Security (`user_id = auth.uid()`).
- Sign-ups are disabled (step 1.4), so the only account is the one you created.
- The database rejects anything outside the rules: duplicate category names (any capitals), expenses pointing at someone else's category, non-hex colours, blank titles, and entries whose month doesn't match their date.
- Strict security headers (`public/_headers`): a Content-Security-Policy that only allows this site's own scripts and Supabase, HSTS, no framing, no camera/mic/location.
- The site sends `noindex` so search engines won't list it.
- Forgot your password? Reset it in Supabase → Authentication → Users → *Send password recovery* or edit the user.

## Project structure

```
src/
  lib/        supabase client, API, formatting, stats, Excel parser, palette
  context/    Auth, Theme, Data (all app state + save/delete)
  components/ Layout (sidebar / bottom tabs), Sheet (bottom sheet), EntrySheet, CategorySheet, ImportSheet…
  pages/      Login, Overview, Insights, Loans, Settings
supabase/schema.sql   database + security policies (fresh install)
supabase/migrations/  one-off upgrades for an existing database
public/_redirects     SPA redirect (works with drag & drop)
public/_headers       security headers (works with drag & drop)
netlify.toml          build settings for Git / CLI deploys
```
