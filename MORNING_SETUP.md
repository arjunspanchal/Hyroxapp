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
- **PR 12** (in progress) — multi-race support, race day playbook, pacing calculator, aesthetic revamp

## Apple Dev / TestFlight

Not yet enrolled. When you're ready:
1. https://developer.apple.com/programs/enroll/ ($99/yr, 24-48h activation)
2. Sign up for Expo account: https://expo.dev/signup
3. Ping me — I run `eas login` + `eas build --profile preview` + share the install link.

For tomorrow morning, Expo Go is enough to test everything.
