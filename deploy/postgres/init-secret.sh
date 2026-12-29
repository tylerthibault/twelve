#!/bin/bash
set -euo pipefail
# Only this container and the one-shot migration job mount this private volume.
# The postgres user in the pinned Debian image and the migrator use UID 999.
file="${POSTGRES_PASSWORD_FILE:?}"
if [[ ! -f "$file" ]]; then
  if [[ -e "$PGDATA/PG_VERSION" ]]; then
    echo "Existing database has no matching admin volume. Restore it before starting." >&2
    exit 1
  fi
  (
    umask 077
    tmp=$(mktemp "${file}.XXXXXXXX")
    od -An -N48 -tx1 /dev/urandom | tr -d ' \n' > "$tmp"
    chown postgres:postgres "$tmp"
    chmod 0400 "$tmp"
    mv "$tmp" "$file"
  )
fi
[[ $(wc -c < "$file") == 96 ]] || { echo 'Invalid bootstrap secret file' >&2; exit 1; }
exec /usr/local/bin/docker-entrypoint.sh "$@"
