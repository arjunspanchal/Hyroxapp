# Deploying the Arcus API

The mobile app talks to this Fastify server. For TestFlight, the server must
be reachable on the public internet (testers' phones can't reach your laptop).

You deploy `server/` only — not the whole repo.

---

## What the server needs (2 secrets)

The host must have these environment variables set:

| Var | Value | Secret? |
|---|---|---|
| `SUPABASE_URL` | `https://frpfgpdknrxxxvyojyev.supabase.co` | No |
| `SUPABASE_SERVICE_KEY` | copy from `server/.env` (the long `eyJ…` string) | **YES — never commit** |
| `PORT` | auto-injected by the host — don't set manually | — |

Copy the service key value out of `server/.env` and paste it into the host's
env-var UI. Do not put it in any committed file.

---

## Path A — Railway via CLI (fastest, no GitHub needed)

```bash
# One-time: install + login
npm i -g @railway/cli
railway login           # opens browser

# From the server directory:
cd "/Users/arjunpanchal/Desktop/Hyrox app/server"
railway init            # creates a new project, name it "arcus-api"
railway up              # builds the Dockerfile + deploys

# Set the secrets (service key value from server/.env):
railway variables set SUPABASE_URL=https://frpfgpdknrxxxvyojyev.supabase.co
railway variables set SUPABASE_SERVICE_KEY=<paste-from-server/.env>

# Generate a public domain:
railway domain          # prints something like arcus-api-production.up.railway.app
```

Your public API base is `https://<that-domain>`.

---

## Path B — Render via GitHub (more reproducible)

Requires the repo pushed to GitHub first.

1. Push repo to a **private** GitHub repo.
2. Render dashboard → New → Web Service → connect the repo.
3. Settings:
   - **Root Directory:** `server`
   - **Runtime:** Docker (it'll find the Dockerfile)
   - **Health Check Path:** `/health`
4. Environment → add `SUPABASE_URL` + `SUPABASE_SERVICE_KEY`.
5. Create Web Service → wait for build → copy the `onrender.com` URL.

Render's free tier spins down when idle (~30s cold start on first request).
Fine for 5 testers; upgrade to keep it warm later.

---

## After the server is live

1. Verify it's up — open in any browser:
   `https://<your-domain>/health` → should return `{"status":"ok",...}`

2. Point the app at it. Edit the repo-root `.env`:
   ```
   EXPO_PUBLIC_API_URL=https://<your-domain>
   ```
   (No trailing slash, no `:3001`.)

3. Rebuild the app (the next `eas build` picks up the new URL).

---

## Important: this URL gets baked into the build

`EXPO_PUBLIC_*` vars are embedded at build time, not read at runtime. So:
- Set `EXPO_PUBLIC_API_URL` to the production URL **before** running `eas build`.
- If the API URL changes later, you must rebuild + resubmit.

For local Expo Go dev, keep using your LAN IP. For TestFlight builds, it must
be the public URL. (You can keep two `.env` files or just swap the value
before building.)
