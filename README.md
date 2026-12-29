# Twelve

A monthly practice for two romantic partners. Notice something, plan a gesture, give it, then choose what to share. Either partner can give. Only the recipient can leave feedback.

The Expo client and TypeScript API live together. **The default web build uses real accounts and PostgreSQL.** For a quick look without a database, choose the separate demo below. This is early development software. Use synthetic information until the remaining security and account lifecycle work is complete.

For an existing installation, see [upgrade and rollback](RELEASE.md) before changing the app. Keep this branch isolated until it passes review.

**Cloudflare origin split.** When Cloudflare terminates public HTTPS and a trusted private tunnel uses HTTP to reach Coolify, keep APP_ORIGIN set to the public HTTPS origin without a port. Keep the working HTTP route to app port 4000 on the private side. Do not expose PostgreSQL or publish 4000 to the internet. If Coolify terminates TLS itself, use the HTTPS routing instructions below.

## Coolify with one private database

Use **one Git-based Docker Compose application**. A Dockerfile build alone expects an existing database. The Compose stack builds the web/API, a short-lived migration job and one private PostgreSQL 17 service. This path creates a new installation. Do not point it at a pre-existing database or manually bind it to an existing volume.

1. If replacing a failed Dockerfile app, stop it, disable its automatic deployments and detach its public domain. Save without deleting that resource, any database or any volumes. Keep your existing DNS.
2. In the same project and environment choose **New resource → Public repository**, check the repository URL, and select branch `main`. Choose **Docker Compose** as build strategy. Use base directory `/` and the default Compose location `/docker-compose.yaml`. Save and load the definition. Do not use a raw Compose paste, as the build contexts need the repository.
3. Under Environment Variables, set `APP_ORIGIN` to the exact external HTTPS origin, e.g. `https://twelve.example.org` (no trailing slash or internal port). Keep `ALLOW_REGISTRATION=false`. Coolify should generate `SERVICE_PASSWORD_64_TWELVE` once for the runtime role. If your version leaves it empty, generate and save a unique 64-character alphanumeric value with a password manager before first deployment. Preserve it across deployments. Do not add database URLs or admin credentials to the resource.
4. In **Domains** route only **app** to `https://twelve.example.org:4000`, substituting your hostname. The suffix selects internal port 4000. If your UI has a separate internal port field, enter 4000 there. Leave host port mappings empty. No domain or published port for db or migrate. Keep the default proxy network setting.
5. Deploy. Expect db healthy, migrate exiting once with status 0 after “Twelve migrations and runtime access verified.”, then app healthy. Open `https://twelve.example.org/health` and the sign-in page over normal HTTPS. New account creation is closed until the operator explicitly opens it. Leave registration closed on public installations pending abuse and account lifecycle controls.

**Compose file compatibility.** Existing resources using `/docker-compose.yml` can keep that path. Both files are regular files. After editing the default, run `cp docker-compose.yaml docker-compose.yml` and `npm test` before committing both.

**How it starts.** PostgreSQL generates an administrator password only on first creation. Its private credential volume is mounted read-only by the migration job and never mounted on app. The migration job creates a restricted login if absent, checks the saved password before upgrades, applies checksummed migrations under a lock and grants the runtime group. Startup waits for PostgreSQL readiness and successful migration. App and db restart unless stopped. Use **Redeploy** on the same Compose resource for updates. A direct container restart alone does not rerun migrations.

**Recovery.** Preserve both project-scoped volumes (`twelve-data` and `twelve-admin`) and the saved runtime password. Take verified PostgreSQL backups and protect the matching credential backup independently. Never reset volumes to clear a deployment error. A bootstrap error 28P01 means authentication failed. Check that the original credentials and matching volumes were retained. If a stack already has records, plan a separate backup and restore operation before changing resources. Roll back code only after checking schema compatibility.

**Local verification.** Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`. Run `python3 tests/deployment.py` as a non-root user with PostgreSQL 17 tools (initdb and pg_ctl) on PATH. It creates a temporary loopback-only cluster, checks permissions and persistence, and deliberately checks a rejected password. For Compose, set the required origin and runtime password locally and run `docker compose config --quiet`. This validates configuration without printing secrets. The Docker daemon and Coolify proxy need a separate live smoke test.

See [Coolify Compose configuration and domain routing](https://coolify.io/docs/applications/builds/docker-compose) and [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/).

## Try the local demo

Use Node 24 LTS and npm on macOS or Linux. From the repository root, run

```sh
npm ci
npm run demo
```

Choose **Explore the demo**. Open Alex’s plan, reschedule it, mark it ready and given, then preview and reveal a short summary. Tap the account name to switch to Sam and reflect. Try **Journey** to plan another month. **Reset local demo** clears both sample accounts. **Start from scratch** simulates an invitation and onboarding.

The explicit demo build uses unencrypted AsyncStorage on one device. Anyone can switch roles. No real registration, provider requests or email occur in that build. To make a single-file copy, run `npm run demo:file` and open `dist-demo/Twelve-demo.html` in a browser. Local persistence for downloaded files depends on browser settings.

## Run the real app

Use one private PostgreSQL database, a migration login, and a separate unprivileged service login. In an isolated local PostgreSQL instance, an operator can run these commands in psql as an administrator. Skip role creation if an equivalent service login exists.

```sql
CREATE DATABASE twelve;
CREATE ROLE twelve_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
\password twelve_app
```

1. Set `MIGRATION_DATABASE_URL` in the migration shell to the connection URI for the new database using the schema owner with role creation privileges. Run `npm run migrate`. This creates the non-login `twelve_runtime` group. Migrations are ordered, transactional and checksum checked.
2. As the administrator, run `GRANT twelve_runtime TO twelve_app;`. Remove `MIGRATION_DATABASE_URL` from the runtime environment. Set `DATABASE_URL` to the connection URI for the **service** login. Do not use a superuser or the table owner.
3. Build and start the web app with local registration enabled. Set secrets through your environment, never through EXPO_PUBLIC variables or source control.

```sh
npm ci
npm run build
ALLOW_REGISTRATION=true APP_ORIGIN=http://127.0.0.1:4000 npm run api
```

Open **http://127.0.0.1:4000**. Use exactly the configured origin. The API serves the compiled web client and `/api` on the same port. After client edits, rebuild or use `npm run web` to build and start together. Registration is closed unless explicitly enabled. For networked access, use an HTTPS origin and a TLS reverse proxy. The Dockerfile builds one app/API image for a future private deployment. Run migrations separately before startup. The runtime listens on `HOST` and `PORT` and exposes a database health check at `/health`.

Use two browser profiles. Register, review profile visibility, choose a start month, and generate a single-use invitation. Give the code directly to the other person. **Anyone holding the code can accept it for 24 hours.** The recipient accepts in their own session and adopts the inviter’s start month. Active clients periodically revalidate partner access. Refresh account is also available. Disconnect archives both current workspaces and starts fresh ones. Archived records remain in the database and there is no restore screen yet.

For native development set `EXPO_PUBLIC_API_URL` to the API’s HTTPS origin without a trailing slash and run `npm run ios` or `npm run android` with the respective development tools installed. For local fixtures only, use `EXPO_PUBLIC_DEMO=true npm start`. Keep credentials and provider secrets out of the Expo bundle.

## What works

- **Today** presents the next action, personal progress and in-app reminders. **Journey** has one rolling, 12-month program. View future months, skip, edit, pause, move or cancel. The API reads the enrolled PostgreSQL edition. The built-in edition remains the demo default.
- **Journal** holds observations and ideas. Only the owner sees them. Mark observations inactive, edit or delete them. **Us** manages profiles, connections, shared history and memory. Current inputs and completed gestures remain separate.
- The guided interview accepts typed answers. Supported web browsers offer optional question readout and dictation. Browser speech services may process audio externally. Native users can use keyboard dictation. Full conversational voice is unfinished.
- Local prompts use shared interests, current observations and permitted feedback. Templates adapt questions and checklist lead times to the gesture. Adjust estimated dates and prerequisites before saving. Rescheduling keeps completed tasks intact.
- **Given** records delivery. **Reveal** shares only an explicit summary and date. Only the receiving partner can submit, edit or withdraw a reflection. Sharing and use for suggestions are separate choices.

## Boundaries

`App.tsx` selects the authenticated client or the explicit local build. `src/domain.ts` is shared business logic. The server receives validated commands, checks session ownership, locks the account and rejects stale revisions. Sensitive owner documents are stored as JSONB in `journals`, with PostgreSQL row-level policies. A separate `publications` projection contains only selected profile fields, revealed summaries and shared reactions. A live reciprocal link is required for partner access. The runtime login is trusted server infrastructure. Never distribute it to clients.

Passwords are salted and hashed with scrypt. Sessions use opaque, expiring, revocable tokens, stored as digests on the server. Web uses an HttpOnly SameSite cookie with Secure and a host prefix on HTTPS. Native bearer tokens use Expo SecureStore. Configure proxy rate limiting and trusted proxy handling before public use. Mail delivery is opt-in and requires a private relay. Independent security review remains outstanding.

### Optional AI

Manual prompts, profile editing and planning work with no configuration. The server adapter for OpenAI Responses is off by default. There is no automatic fallback to paid calls. The app asks for consent for each request. The context builder uses only the selected theme, optional title, at most two active observation excerpts and two past gesture dates/types. Shared partner answers and recipient feedback are excluded from external inference. Suggestions and questions are validated before display. There are no external action tools.

For a future authorized trial, the server requires **all** of the following environment values. Never put them in web or native client settings.

| Variable | Purpose |
| --- | --- |
| AI_ENABLED | Explicit opt-in with `true` |
| OPENAI_API_KEY, TWELVE_MODEL | Server credential and compatible Responses model |
| AI_INPUT_MICROS_PER_TOKEN, AI_OUTPUT_MICROS_PER_TOKEN | Positive integer conservative cost ceilings in millionths of a currency unit per token |
| AI_USER_MONTHLY_MICROS, AI_TOTAL_MONTHLY_MICROS | Positive integer monthly budgets per account and across the service |

Reservations serialize in PostgreSQL and use a conservative text byte estimate plus output cap. Repeated request IDs are rejected. The ledger records reported usage, including cached input, with conservative estimates at configured rates. Failed or uncertain requests retain reserves. These estimates require comparison against actual invoices before a paid rollout. No live model or pricing has been verified. Access policy keys are in `src/features.ts`. All shipped features are free.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm run build:demo
npx expo export --clear --platform ios --platform android --output-dir dist-native
```

For integration tests, provision an isolated database with a name ending in `_test` using the migration and grants above. Set `TEST_DATABASE_URL` to its runtime URI. Tests create synthetic accounts, which remain until the disposable database is discarded. AI tests inject a fixture provider.

```sh
npm run test:api
# With Python Playwright and Chromium installed
python3 tests/online.py
python3 tests/browser.py
```

The browser scripts accept `CHROMIUM` as an optional path to the browser executable. The first launches the actual server on loopback. The second serves the explicit demo locally.

## Before a live pilot

Review [release checks](RELEASE.md), including session retention, backup restoration, operator configuration, provider accounting, device testing and production rate limits. Private media, continuous voice and billing are outside the tested release. No automatic purchases or bookings.

### Development branch · account changes

The application checks for partner access changes every five seconds while active, and on return. A stale private edit is retried once only when its original item is unchanged. An unfinished profile is saved privately after a short pause. Wait for “Draft saved” before leaving. Disconnect archives each owner's separate workspace. Old profiles and gestures are never automatically shared again.

Verification and recovery require an operator-controlled HTTPS mail adapter. Configure server-only MAIL_RELAY_URL and MAIL_RELAY_KEY together. The adapter receives JSON with to, purpose (verify or reset), and code, authenticated by a bearer header. Deliver a single-use code, never log bodies or put codes in URLs. Codes expire after 15 minutes and requesting another replaces the previous one. Recovery is available only for verified addresses. Configure neither variable for local or disconnected use. No automatic signup mail is sent.

Export requires the current password. It includes the owner's profile, notes, plans and authored responses across current and archived workspaces. Deleting requires the password and explicit DELETE confirmation. It disconnects the partner, archives their own workspace, and removes the deleting account, sessions and linked documents. Plan encrypted backup retention separately. Account deletion cannot recall copies already downloaded.
