#!/bin/sh
# Volumes created by earlier (root) versions belong to root; hand them to "node" once.
set -e
dir="${UPLOAD_DIR:-/app/var/uploads}"
mkdir -p "$dir"
find "$dir" ! -user node -exec chown node:node {} +
exec su-exec node "$@"
