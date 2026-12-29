-- Apply with a migration role. The API runs as a separate non-owner.
CREATE TABLE accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL UNIQUE,
 display_name text NOT NULL,
 password_hash text NOT NULL,
 space uuid NOT NULL DEFAULT gen_random_uuid(),
 partner uuid UNIQUE REFERENCES accounts(id),
 start_date date NOT NULL DEFAULT date_trunc('month',current_date)::date,
 revision integer NOT NULL DEFAULT 0,
 invite_digest text UNIQUE,
 invite_expires timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (partner IS DISTINCT FROM id)
);
CREATE TABLE sessions (
 digest text PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE login_windows (
 bucket text PRIMARY KEY, attempts integer NOT NULL, expires timestamptz NOT NULL
);
-- Every connection has isolated owner documents. Only application-validated
-- commands may mutate them. Prior spaces are archived on disconnect.
CREATE TABLE journals (
 owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 space uuid NOT NULL,
 document jsonb NOT NULL CHECK(jsonb_typeof(document)='object'),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,space)
);
CREATE TABLE publications (
 owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 space uuid NOT NULL,
 profile jsonb NOT NULL,
 reveals jsonb NOT NULL,
 reactions jsonb NOT NULL,
 PRIMARY KEY(owner_id,space)
);
CREATE TABLE ai_usage (
 request_id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 model text NOT NULL, task text NOT NULL,
 reserved_micros bigint NOT NULL CHECK(reserved_micros>0),
 status text NOT NULL CHECK(status IN ('reserved','completed','uncertain')),
 input_tokens integer, output_tokens integer, cached_tokens integer,
 estimated_micros bigint,
 input_rate integer NOT NULL, output_rate integer NOT NULL
);
CREATE INDEX usage_by_period ON ai_usage(owner_id,created_at);
CREATE FUNCTION viewer() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('twelve.viewer',true),'')::uuid
$$;
ALTER TABLE journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE journals FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_access ON journals USING(owner_id=viewer()) WITH CHECK(owner_id=viewer());
ALTER TABLE publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE publications FORCE ROW LEVEL SECURITY;
CREATE POLICY author_access ON publications USING(owner_id=viewer()) WITH CHECK(owner_id=viewer());
CREATE POLICY active_partner ON publications FOR SELECT USING(
 EXISTS(SELECT 1 FROM accounts a JOIN accounts b ON a.partner=b.id AND b.partner=a.id
 WHERE a.id=viewer() AND b.id=publications.owner_id AND b.space=publications.space)
);
ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage FORCE ROW LEVEL SECURITY;
CREATE POLICY usage_owner ON ai_usage USING(owner_id=viewer()) WITH CHECK(owner_id=viewer());
-- A non-login group, granted to the actual service login by the operator.
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='twelve_runtime') THEN CREATE ROLE twelve_runtime NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO twelve_runtime;
GRANT SELECT,INSERT,UPDATE ON accounts,journals,publications,ai_usage TO twelve_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON sessions,login_windows TO twelve_runtime;

CREATE TABLE usage_budget (
 period date PRIMARY KEY, reserved bigint NOT NULL CHECK(reserved>=0)
);
GRANT SELECT,INSERT,UPDATE ON usage_budget TO twelve_runtime;
