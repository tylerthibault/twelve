ALTER TABLE accounts ADD COLUMN verified_at timestamptz;
CREATE TABLE account_tokens (
  owner_id uuid REFERENCES accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK(purpose IN ('verify','reset')),
  digest text NOT NULL UNIQUE,
  expires timestamptz NOT NULL,
  PRIMARY KEY(owner_id,purpose)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON account_tokens TO twelve_runtime;
-- Remove per-account metering on explicit deletion. Global reserved budget remains.
ALTER TABLE ai_usage DROP CONSTRAINT ai_usage_owner_id_fkey,
  ADD FOREIGN KEY (owner_id) REFERENCES accounts(id) ON DELETE CASCADE;
-- Constrain deletion to the request viewer even for the API role.
CREATE FUNCTION delete_self() RETURNS void LANGUAGE sql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
  DELETE FROM public.accounts WHERE id=public.viewer()
$$;
REVOKE ALL ON FUNCTION delete_self() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_self() TO twelve_runtime;
