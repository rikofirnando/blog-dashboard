#!/bin/sh
set -eu

node dist/migrate.js
node dist/seed-admin.js
exec node server.js
