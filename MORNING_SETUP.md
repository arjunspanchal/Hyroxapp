# Morning setup — get Arcus running on your phone

## TL;DR (90 seconds)

1. Make sure laptop + phone are on the same Wi-Fi network.
2. Find your laptop's LAN IP: `ipconfig getifaddr en0` (Mac).
3. Update `.env` `EXPO_PUBLIC_API_URL` to `http://<that-ip>:3001` if it changed.
4. Open three terminals:
   - **Terminal 1 (API):** `cd server && npm run dev`
   - **Terminal 2 (Metro):** `npm start`
   - **Terminal 3 (free)** — for anything you need
5. Scan the QR code in Terminal 2 with Expo Go on your phone.
6. Sign in (your account is `arjunspanchal@icloud.com`, OTP via email).

---

## Detailed setup

### Step 1 — Network alignment

The phone reaches Metro (port 8081) and the Fastify API (port 3001) over LAN. Both must be on the same Wi-Fi.

```bash
# On laptop:
ipconfig getifaddr en0   # primary Wi-Fi (most likely)
ipconfig getifaddr en1   # secondary
```

Current `.env` is set to **`http://192.168.1.5:3001`** (the laptop IP at the time of this writeup).

If your laptop IP has changed since (you reconnected, switched to hotspot, restarted router), update the file:

```bash
# Pick the right interface for your network:
IP=$(ipconfig getifaddr en0)
sed -i.bak "s|EXPO_PUBLIC_API_URL=.*|EXPO_PUBLIC_API_URL=http://$IP:3001|" .env && rm .env.bak
grep API_URL .env
```

### Step 2 — Start the API server

```bash
cd server
npm run dev
```

Expected output:
```
{"level":30,"time":..., "msg":"Server listening at http://0.0.0.0:3001"}
```

Verify reachable from laptop:
```bash
curl -sS http://localhost:3001/health
# → {"status":"ok","timestamp":"..."}
```

Verify reachable from phone (open Safari on phone):
```
http://192.168.1.5:3001/health
```
Should return `{"status":"ok",...}`. If the page hangs, your Wi-Fi is blocking phone-to-laptop traffic — switch to hotspot or use Expo tunnel (see "If LAN doesn't work" below).

### Step 3 — Start Metro bundler

In a second terminal (back at project root):

```bash
npm start
```

Expected: a big lime QR code in the terminal. Metro listening on `:8081`.

### Step 4 — Open Expo Go on your phone

1. Install **Expo Go** from App Store if not already.
2. Open Expo Go → tap "Scan QR Code".
3. Scan the QR from terminal 2.
4. The app should bundle and open. First bundle takes ~30-60 seconds.

### Step 5 — Sign in

You're already a user (`arjunspanchal@icloud.com`). Sign in via email OTP.

---

## If LAN doesn't work — tunnel mode

Some Wi-Fi networks (corporate, guest networks, certain routers) block phone-to-laptop traffic. Workaround:

```bash
# Kill any running Metro first, then:
npx expo start --tunnel
```

This routes through ngrok and bypasses local network entirely. Slower (~2x bundle time) but works on any network.

**Note:** when using tunnel, your API at `http://192.168.1.5:3001` may not be reachable from the phone. You'd need to also tunnel the API (e.g. with `ngrok http 3001`) and update `.env` to that ngrok URL.

For a quick test where you don't need the API live (just visual smoke), tunnel mode alone is fine — the app will boot, you can browse screens, but data calls will fail.

---

## What to test (priority order)

### Critical path (8 minutes)

1. **Today screen** — loads cleanly, calendar visible, greeting renders, race countdown card visible.
2. **Tap into a workout** from Today. Logs work. Tap Save & Finish → workout-summary appears.
3. **Settings** (Profile → My Preferences → General):
   - TRAINING section: training days pill grid shows your training days lime-filled.
   - RUN TRACKING section: toggle "Use Runna for runs" on. Pick "Strava" from the bottom sheet picker. Toggle off.
4. **Activities tab** — Recent activity + Personal Records + Progress charts visible.
5. **PR Library** — tap the Running category card → list of running PRs. Tap "+ Add" → Add PR modal opens.

### Smoke (5 minutes)

6. **About** (Profile → About) — shows version, What's New changelog.
7. **Add a PR manually** — pick "5km Run", enter 23:45, save. Verify it appears in PR list.
8. **Race countdown** on Today — verify text matches your race date (currently 2026-07-26).
9. **Plan tab** — shows your 12-week plan with current week highlighted.

### Things to check for aesthetics

- All buttons tappable and responsive
- All scroll views actually scroll (no content cut off)
- Tab bar visible and active tab highlighted
- Modals dismiss when you tap the backdrop or close button
- Loading spinners show when expected (data fetches)
- Empty states render gracefully (e.g. log out → sign up flow)

---

## If something is broken

### "Network request failed"
- API server is down. Restart `cd server && npm run dev`.
- API URL doesn't match laptop IP. Re-run the `sed` command in Step 1.

### "Cannot connect to Metro"
- Phone disconnected from Wi-Fi. Reconnect and reload Expo Go.
- IP changed. Restart Metro after updating `.env`.

### Red screen on phone
- Take a screenshot. The first 3 lines tell you what broke.
- Try shake → "Reload" or close + reopen Expo Go.

### Database errors (anything "relation does not exist")
- Migrations not applied. From earlier sessions, migrations 012-015 are applied to dev Supabase (`frpfgpdknrxxxvyojyev`). If you're seeing this, check the Supabase MCP `list_tables` for `pr_definitions`.

### Stale data
- Pull-to-refresh isn't wired on every screen yet. Easiest: close the app and reopen via Expo Go. State refreshes on cold boot.

---

## What's been built since you last looked

See `SESSIONS.md` for the per-PR log. Last entries:
- **PR 9** (012/013/014/015) — PR Library backend + auto-detect
- **PR 10** — PR Library UI (Activities tab + Add modal + history + sparklines + Today pill)
- **PR 11** — Race countdown card, Runna mode, Settings TRAINING/RUN TRACKING sections, celebration haptics + Share, ARCUS brand sweep, About screen
- **PR 12** — Profile cleanup (no more fake tiers), Fitness Baseline section, multi-race support (/races + /race-form), Race Day Playbook (/race-playbook) with pacing prediction calculator, pull-to-refresh on main tabs, login screen scroll fix, empty-state copy refresh
- **PR 13** — **Trainer-manages-clients feature** (migration 016 applied to dev) + cross-platform audit. Opens gym/coach onboarding path. iOS + Android both verified clean.
- **PR 14** — Migration 005 finally applied to dev (was missing — caused trainer dashboard to 500 and silently dropped onboarding data). User's `current_week` corrected from stale 1 → 6. Real Settings features: Privacy policy link, Haptics toggle, Local Notifications with time picker, Theme picker (preference-only for v1, full styling later). Plan tab render-error fixed (hooks-order bug).

## New things to test in PR 12

### Multi-race calendar
1. From Today tap race countdown card → opens `/races`.
2. Tap + in top right → opens `/race-form` modal.
3. Fill in name (e.g. "HYROX London 2026"), date, optional city, division.
4. Save → races list shows both your primary race + the new upcoming one.
5. Tap edit on an upcoming race → form pre-fills, change date, save.
6. Tap remove on an upcoming race → confirm → it's gone.

### Race Day Playbook
1. From `/races` screen → tap "Race playbook" CTA (visible when any race is upcoming).
2. Tab through: Taper / Race day / Pacing / Recovery.
3. **Pacing tab is the killer feature** — if you have a 5km PR, you get a predicted finish time + per-segment breakdown.
4. Without a 5km PR, the Pacing tab shows a CTA to add one.
5. Per-station segments show your time if you have the PR (lime), or an estimated default (italic).

### Profile
1. Open Profile tab — top-bar gear icon (was a fake gift) opens Settings.
2. No more Tier card.
3. FITNESS BASELINE section shows your onboarding data: 500m row, wall balls, plank hold.
4. MY TRAINING section has real rows: Personal Records, Plan, Connected Apps (Coming soon).
5. Send Feedback now opens mail.

### Pull-to-refresh
- Today / Activities / Plan tabs all support pull-down to refresh.

### Trainer feature — full flow test (PR 13)

This is the biggest new surface in PR 13. Test both sides.

#### As trainer (your own account):
1. Profile tab → **TRAINER MODE** section → tap "Trainer dashboard". Opens `/trainer` empty state.
2. Tap "Invite your first athlete" (or the **Invite** button in header).
3. Enter a real email (use a `+alias` like `arjunspanchal+coach-test@icloud.com` so you can sign up as the athlete on a fresh user).
4. Tap "Generate invite". You get an 8-character code on screen with Copy + Share buttons.
5. Copy the code. Tap "Done".
6. The dashboard now shows "1 pending invite" at the bottom — tap → routes to `/trainer/invitations` (sent list). Status pill should read "Pending".

#### As athlete (sign up as the alias above):
1. Sign out, sign up with `arjunspanchal+coach-test@icloud.com`, run through onboarding (or skip via the existing flow).
2. Once at Today screen → Profile tab → **MY TRAINING** → tap "Coaches" → opens `/coaches`.
3. Pending invite should appear at top with trainer's name + code.
4. Tap **Accept** → success alert. Now you're under their coaching.
5. Active coach should appear in "YOUR COACHES" section.
6. Try the **Enter invite code** modal (key icon in header) — paste a fresh code if testing the manual-entry flow.

#### Back as trainer:
1. Re-open trainer dashboard. The athlete should appear in the roster.
2. Tap the athlete card → opens `/trainer/client/[id]` (read-only view).
3. You should see: race countdown, plan progression (week X of 12, phase badge), quick stats (days/wk, PRs, 500m row), recent workouts.
4. Header ellipsis → "Remove athlete" prompt. Confirm. They disappear from roster.

#### Edge cases worth poking:
- Invite to your own email — should reject ("Self invite").
- Generate two invites to same email while one's pending — should reject ("Already invited").
- Enter wrong code — should say "Code not found".
- Enter expired code — should say "Expired" (can't actually test today; trust the server logic).
- Revoke an invite that was accepted — should be a no-op or graceful.

### Cross-platform audit (PR 13)
- Tab bar now sits flush with safe area on both iOS and Android (was iOS-tuned). Easiest visual check: open the app on iPhone with home indicator and on Android — bottom of the tab bar should be flush with the system bar, not floating above with empty space.
- Both Metro bundles (iOS + Android) build clean.

### Settings features now real (PR 14)

Open Settings (Profile → MY PREFERENCES → General).

#### Theme picker
1. PERSONALIZATION → Theme → opens picker with Dark / Match system / Light (Preview).
2. Tap Light → see honest alert: preference saved, full styling in v1.1.
3. Tap Dark → preference saved silently.

#### Haptics toggle
1. PERSONALIZATION → Haptics switch.
2. Toggle off, complete a workout that hits a PR → should NOT vibrate.
3. Toggle on, repeat → should vibrate (Success notification haptic).

#### Local Notifications
1. NOTIFICATIONS section → "Daily workout reminder" toggle.
2. Toggle on → iOS will prompt for notification permission. Allow.
3. "Reminder time" row appears with default 7:00 AM. Tap to change.
4. iOS opens spinner picker, Android default time picker.
5. To verify it actually fires, set the time to ~2 minutes from now. Lock your phone. At the scheduled time, banner notification appears.
6. Toggle off → reminder cancels.

#### Privacy policy
1. PERSONALIZATION → "Privacy policy" row.
2. Opens the privacy URL in Safari/Chrome via the system handler.

### What's now FIXED on your main account (PR 14)
- Plan tab — was throwing "Rendered more hooks than previous render". Now works.
- Trainer dashboard — was 500ing on the missing `division` column. Now works.
- Your stored `current_week` was 1 — now 6 (matches the math).
- Onboarding for new signups — was silently dropping 11 fields. Now actually saves them.

### What to test on your existing arjunspanchal@icloud.com account
1. **Plan tab** → should load without red screen, show your 12-week plan, Week 6 (build phase) highlighted.
2. **Today tab** → race countdown card should show ~6w to race (race date July 26 is in your DB).
3. **Profile → TRAINER MODE → Trainer dashboard** → should load (empty roster), not 500.
4. **Profile → MY TRAINING → Coaches** → should load (empty list), not 500.
5. **Settings → all the new toggles**.

## Apple Dev / TestFlight

Not yet enrolled. When you're ready:
1. https://developer.apple.com/programs/enroll/ ($99/yr, 24-48h activation)
2. Sign up for Expo account: https://expo.dev/signup
3. Ping me — I run `eas login` + `eas build --profile preview` + share the install link.

For tomorrow morning, Expo Go is enough to test everything.
