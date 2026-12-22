#!/usr/bin/env bash
# Isolated, disposable integration environment. Do not run against a production DB.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
export COMPOSE_PROJECT_NAME=dtf-pedigree-integration
dc() { docker compose -f pedigree-studio/wordpress/integration.compose.yml "$@"; }
wp() { dc run --rm -T cli "$@"; }
cleanup() { dc logs --no-color --tail=100 || true; dc down -v --remove-orphans; }
trap cleanup EXIT
dc up -d db wordpress
ready=0
for i in $(seq 1 90); do
  if curl -fsS --max-time 4 http://127.0.0.1:18765/wp-admin/install.php >/dev/null; then ready=1; break; fi
  sleep 2
done
test "$ready" = 1
wp core install --url=http://127.0.0.1:18765 --title="Pedigree integration fixture" --admin_user=fixtureowner --admin_password=Fixture-only-owner-24 --admin_email=owner@example.invalid --skip-email
wp user create fixtureother other@example.invalid --role=administrator --user_pass=Fixture-only-other-24
wp user create fixtureviewer viewer@example.invalid --role=subscriber --user_pass=Fixture-only-viewer-24
dc cp pedigree-studio/wordpress/dtf-pedigree-storage wordpress:/var/www/html/wp-content/plugins/
dc cp pedigree-studio/index.html wordpress:/var/www/html/wp-content/plugins/dtf-pedigree-storage/studio.html
wp plugin activate dtf-pedigree-storage
wp eval 'if (!dtf_pedigree_schema_ready() || !dtf_pedigree_verify_schema()) { exit(1); } echo "Real schema verified\n";'
python pedigree-studio/wordpress/real_storage_acceptance.py
