# Twelve launch checklist

Working branch only. Keep production registration closed, one private PostgreSQL database, both volumes and existing secrets intact. Test with fictional accounts and offline transports.

## 1 · Reliability and privacy
- [x] Retry unchanged private edits once on an invitation race. Preserve conflicting drafts.
- [x] Revalidate partner access on foreground and navigation. Reject stale responses.
- [x] Resume account-scoped onboarding drafts. Test account changes.
- [x] Test decline, expiration, revoke and disconnect without merging old workspaces.
- [x] Verify email, reset password, export own data and explicitly delete with reauthentication.

## 2 · Personalization
- [x] Editable preferences, optional voice and typed fallback
- [x] Permission-aware ideas, dated memory corrections and relocation review
- [x] Adaptive logistics, deadlines and bounded provider use with fixtures

## 3 · Launch features
- [x] Discreet opt-in reminder scheduling and delivery controls
- [x] Stable guided plan versions and protected owner publishing
- [x] Optional special dates and budget preferences
- [x] Free feature enforcement, mobile accessibility and lifecycle handling

## 4 · Release review
- [x] Migration from the prior release, fresh bootstrap and repeat startup
- [x] Cross-account checks and two independent phone-sized sessions
- [x] Document deployment prerequisites, rollback and unverified external dependencies

Checked items refer to local implementation and fixture testing. The speech implementation handles interruptible browser turns and transcript review. The editor is an operator CLI. Push, email and AI remain disabled without separate provider configuration. Native exports do not validate physical hardware. See RELEASE.md for release gates.
