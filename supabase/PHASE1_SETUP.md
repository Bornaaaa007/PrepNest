# PrepNest backend, phase 1: Supabase setup

Moves to a real backend: **sign-up / login (Supabase Auth), user profiles, and finished interview reports** (including the camera feedback summary).
Still on localStorage for now: MCQ results, organizations, admin, payments, quota rules.

## 0. Add the phase 1 files to the project
1. Unzip `phase1` into the project root (the folder with `package.json`). It adds files only; nothing is overwritten.
2. Run the patch script. It edits three of your files in place and saves `.bak` copies:
   `python apply_phase1.py`
   If it prints FAILED, nothing in that file was changed; send me the file.
3. `npm install @supabase/supabase-js`

## 1A. Run Supabase locally (you already ran `supabase init`)
Needs Docker Desktop running.
1. `supabase start` (first run downloads images; wait for it to print the URLs and keys)
2. `supabase db reset` (applies `supabase/migrations/20261211000000_phase1_accounts_reports.sql`)
3. Copy `.env.example` to `.env.local` and fill in:
   - `VITE_SUPABASE_URL=http://127.0.0.1:54321`
   - `VITE_SUPABASE_ANON_KEY=` the anon / publishable key printed by `supabase start` (or run `supabase status`)
4. Studio (see your tables): http://127.0.0.1:54323
Your `config.jsonc` already has email confirmation off, so sign-ups log in immediately.

## 1B. Or use a hosted project (supabase.com)
1. New project (Singapore region). Save the database password.
2. SQL Editor -> paste the migration file -> Run. Or: `supabase link --project-ref YOUR_REF` then `supabase db push`.
3. Authentication -> Providers -> Email: turn **Confirm email OFF** for now (phone sign-ups use a placeholder email and could not confirm it). Turn it on again before launch, with SMTP.
4. Project Settings -> API: copy the Project URL and the anon / publishable key into `.env.local`. Never put the service_role / secret key in the frontend.

## 2. Try it
`npm run dev`, sign up, finish an interview. `profiles` and `interview_reports` should have rows (Studio -> Table Editor).
Without `.env.local` the app runs exactly as before in demo mode.

## How the two modes coexist
- Real accounts have UUID ids and use Supabase. Demo accounts (`admin@prepnest.test`, ...) stay on localStorage.
- If the network fails when an interview ends, the report is kept on the device and uploaded the next time the list is opened.

## Camera feedback column
`delivery.camera` is saved in the `camera` column. Shape:
`{ version, seconds, postureGoodPct, postureNormalPct, postureBadPct, alerts:[{at,type,q}], topIssues:[{issue,sec}], eyeContactPct, eyesClosedPct, smilePct, lookedAway:[{at,len}] }`
The `camera_trend` view returns these numbers per interview (1st, 2nd, ... 5th) for the analytics page.

## Known gaps (do before launch)
1. **Quota and coins are still writable by the user** (they live in `profiles.data`). Move spending into database functions.
2. **Interview scores are computed in the browser** and saved as-is. Score on the server later.
3. **Phone numbers are not verified.** Supabase needs an SMS provider for phone login; until then a phone number becomes a placeholder email (`<digits>@phone.prepnest.invalid`), so anyone can register a number they don't own. The OTP screen is still the demo code 123456. If Supabase rejects the `.invalid` domain, change it in `authEmail()` in `src/api/cloud.js`.
4. **Password reset** for real accounts needs Supabase's email link; the old OTP reset only works for demo accounts.
5. **Organizations, referral seat counts, 2FA, Google sign-in, MCQ history and mistakes** are still localStorage.
6. The **GitHub question server** (`src/backend/server.py`) is separate and unchanged. When it goes live, protect its endpoint (it spends your Gemini and GitHub quota).
7. Before launch: confirm email + SMTP, rate limiting / CAPTCHA on sign-up, and re-check Row Level Security.
