#!/bin/sh
set -e

node prisma/bootstrap-db.mjs

echo "Iniciando servidor Next.js (Campanha de Natal)..."
exec node server.js
