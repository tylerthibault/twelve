-- No plan identifiers, titles, locations, dates of birth or journal content in delivery payloads.
CREATE TABLE reminder_devices (
 owner_id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
 session_digest text NOT NULL UNIQUE REFERENCES sessions ON DELETE CASCADE,
 space uuid NOT NULL,
 token text NOT NULL UNIQUE,
 zone text NOT NULL
);
CREATE TABLE reminder_jobs (
 owner_id uuid REFERENCES reminder_devices ON DELETE CASCADE,
 local_day date NOT NULL,
 due_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','claimed','sent','uncertain')),
 PRIMARY KEY(owner_id,local_day)
);
CREATE INDEX pending_reminders ON reminder_jobs(due_at) WHERE state='pending';
GRANT SELECT,INSERT,DELETE,UPDATE ON reminder_devices,reminder_jobs TO twelve_runtime;
CREATE FUNCTION revoke_old_device() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM reminder_devices WHERE owner_id=NEW.id AND space<>NEW.space;
 RETURN NEW;
END $$;
CREATE TRIGGER revoke_after_disconnect AFTER UPDATE OF space ON accounts
 FOR EACH ROW EXECUTE FUNCTION revoke_old_device();
