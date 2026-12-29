# Review and release guide

These instructions apply after approval. Keep production on the reviewed release until the staging checks pass.

## Upgrade from the first schema

1. Pin the candidate commit. Use a separate Compose project and synthetic data to rehearse the upgrade. Never reuse production volumes for staging. Keep registration closed and outbound integrations disabled.
2. Before a production cutover, pause writes and take a consistent PostgreSQL backup and a separate protected copy of the matching administrator credential and runtime password. Restore to an isolated instance to verify the backup. Record the previous image digest, Compose configuration and migration hashes.
3. Preserve both project-scoped volumes and the existing restricted login. Keep the original origin, proxy route and internal port 4000. The migration job applies checksummed SQL in order and refuses changed history. Migration 002 adds verification, recovery and deletion. Migration 003 pins existing records to the first monthly edition. Migration 004 adds opt-in device subscriptions and an outbox. Do not run application traffic with the migration credential.
4. Wait for DB health, migration exit 0, then app health. Require a fresh client load because sessions, confirmation requests, planning details and feature policy responses changed. On staging, run the phone walkthrough, recovery, export and disconnect checks. Confirm partners see only selected fields and shared summaries. Verify existing journal and enrollment counts before resuming writes.
5. If upgrade fails, keep writes paused. A failed migration transaction rolls back. If no new-format writes occurred, verify compatibility with the old image on a clone before switching back. Otherwise roll forward with a reviewed fix or restore the verified pre-cutover snapshot into an isolated replacement and reconcile subsequent writes before switching traffic. Preserve both originals. Never delete volumes, reverse migrations by hand or revert to code that would ignore privacy revocations or new records.

## Operator-owned editions

Give a separate non-superuser maintenance login membership only in the NOLOGIN group `twelve_editor`. It must have no application or migration role. Use the checked-out repository and Node 24 with dependencies installed. Set EDITOR_DATABASE_URL only for the editor process. Do not put it on the app, in the client or in git. The editor uses SET LOCAL ROLE. The runtime can read published versions but cannot read drafts or publish. The editor cannot query participant tables.

```sh
node --experimental-strip-types server/program.ts list
node --experimental-strip-types server/program.ts save next ./edition.json
node --experimental-strip-types server/program.ts preview next
node --experimental-strip-types server/program.ts publish next
```

Use a version's content from list as the starting document. Include id (lowercase slug), name, optional purpose and twelve ordered pairs of title and prompt in steps. Saving the same draft slug edits it. Discard an unpublished draft with `discard next`. Publish consumes the draft and atomically replaces the one current version. Prior editions are archived by retaining immutable rows. To restore prior content, publish a copy as another edition. Existing accounts stay pinned. On acceptance, the joining account adopts the inviter's edition and start month. Private plans keep their relative slots. There is no mass enrollment migration or browser administration panel.

## Reminders and integrations

- Today and Actions work without push. Private birthday and anniversary preferences use MM-DD. Setting the spending guide to zero hides local gift ideas. It does not block creating a gift. Preferences are stored separately from shared profile fields.
- Push is off by default. Native builds require a configured Expo project, a public EXPO_PUBLIC_EAS_PROJECT_ID, the HTTPS EXPO_PUBLIC_API_URL, app identifiers, APNs/FCM credentials and a development or release build. Expo Go and web are not delivery targets. Enable Expo push security before supplying PUSH_ENABLED=true and EXPO_PUSH_ACCESS_TOKEN on the server. No provider secrets belong in public build variables.
- Activating reminders requires user consent and OS permission. One device per account receives a generic check-in at or after 09:00 in its saved IANA time zone on due days. Re-enroll after a time zone change. Sign-out on that device, password reset, session expiry, disconnect and opt-out stop future delivery. Delivery already in flight cannot be recalled. The default session lasts seven days. Missed prior days are skipped. The worker claims up to 20 per minute and never automatically retries an ambiguous delivery. A ticket acknowledges submission only. Verify provider receipts on physical devices before a pilot.
- Configure mail, AI and push only when separately authorized. For Compose, explicitly map any approved server variables listed in the README and this guide into app.environment in both Compose files. Keep keys out of build arguments, migration services, logs and screenshots. The stock files intentionally supply none. Validate email verification and recovery on a controlled address before opening registration. Check relay abuse controls, delivery and reset revocation. Compare metering with provider invoices, test caps and keep manual features available.
- Browser speech uses a provider-neutral, interruptible turn with explicit transcript review. Native users can type or use OS keyboard dictation. No hosted live voice session is enabled. Test permission denial, interruptions, backgrounding, screen readers, large text and lock-screen previews on real devices.
- Protect database backups, including archived workspaces. The server role is trusted. Review database access, expired-session cleanup, retention, rate limits behind the trusted proxy, and data deletion from backups with the operator. No media upload path is enabled.

## Repeatable local checks

Use an isolated PostgreSQL cluster only. Run the README tests and these additional checks from the repository. The editor test requires an isolated migrated owner URL named with the suffix _test and rolls its enrollment fixtures back. Do not pass that URL to the web server.

```sh
node --experimental-strip-types --test server/catalog.test.ts
python3 tests/deployment.py --upgrade
python3 tests/deployment.py
cmp docker-compose.yaml docker-compose.yml
docker compose -f docker-compose.yaml config --quiet
docker compose -f docker-compose.yml config --quiet
```

The deployment checks require PostgreSQL binaries on PATH and a non-root user. The intentional incorrect-password test reports 28P01. Compose validation requires an example HTTPS origin and a fresh disposable password. A successful export does not establish mobile signing, store approval, push delivery or live proxy behavior.
