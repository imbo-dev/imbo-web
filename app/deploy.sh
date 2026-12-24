#!/bin/sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
(cd "$here" && pnpm install --frozen-lockfile && pnpm run build)
token=$(bw get password IMBO_PAGES_DEPLOY_TOKEN)
CLOUDFLARE_API_TOKEN=$token CLOUDFLARE_ACCOUNT_ID=627a6218f132dffc9cb22dd50c2fe1a6 \
  pnpm dlx wrangler@4 pages deploy "$here/dist" --project-name imbo-app --branch main --commit-dirty=true
