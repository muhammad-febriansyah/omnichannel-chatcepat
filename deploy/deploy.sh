#!/usr/bin/env bash
# Deploy ChatCepat di server: cek .env, backup database, ambil main terbaru, build,
# migrasi, nyalakan ulang, lalu cek hasilnya.
#
#   bash deploy/deploy.sh           deploy
#   bash deploy/deploy.sh --check   hanya cek .env, tidak mengubah apa pun
#
# Gagal sebelum langkah 5 = layanan lama tetap berjalan.
set -euo pipefail
umask 077 # backup berisi data pelanggan
cd "$(dirname "${BASH_SOURCE[0]}")/.."

BACKUP_DIR=${BACKUP_DIR:-backups}
dc() { docker compose -f docker-compose.prod.yml "$@"; }
step() { printf '\n==> %s\n' "$*"; }
warn() { printf 'PERINGATAN: %s\n' "$*" >&2; }
die() { printf '\nGAGAL: %s\n' "$*" >&2; exit 1; }

# Nilai satu variabel dari .env, tanpa komentar dan tanda kutip.
val() {
  sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r' |
    sed -E "s/[[:space:]]+#.*$//; s/[[:space:]]+$//; s/^\"(.*)\"$/\1/; s/^'(.*)'$/\1/"
}

check_env() {
  [ -f .env ] || die ".env tidak ada. Salin dari .env.production.example lalu isi."
  local bad=0 key value
  for key in POSTGRES_PASSWORD DATABASE_URL DATABASE_URL_SYNC REDIS_URL SERVICE_TOKEN \
    CHANNEL_CRED_KEY NEXTAUTH_SECRET APP_BASE_URL NEXT_PUBLIC_WS_URL; do
    value=$(val "$key")
    case "$value" in
      "" | *[Cc][Hh][Aa][Nn][Gg][Ee][-_][Mm][Ee]*) warn "$key belum diisi di .env"; bad=1 ;;
    esac
  done
  # Mode sandbox menerima pembayaran uji coba, jadi paket bisa aktif tanpa uang masuk.
  [ "$(val DUITKU_ENV)" = production ] || { warn "DUITKU_ENV harus production"; bad=1; }
  value=$(val REDIS_PASSWORD)
  if [ -n "$value" ]; then
    case "$(val REDIS_URL)" in
      *":$value@"*) ;;
      *) warn "REDIS_PASSWORD diisi, tetapi REDIS_URL tidak memakai password yang sama"; bad=1 ;;
    esac
  fi
  case "$(val DATABASE_URL)" in
    *":$(val POSTGRES_PASSWORD)@"*) ;;
    *) warn "POSTGRES_PASSWORD berbeda dari password di DATABASE_URL (abaikan kalau di URL ditulis dengan kode %)" ;;
  esac
  [ -n "$(val MAILKETING_API_TOKEN)" ] || warn "MAILKETING_API_TOKEN kosong: email pengingat tidak terkirim"
  [ "$bad" = 0 ] || die "Perbaiki .env dulu. Belum ada yang diubah."
  echo ".env aman."
}

backup() {
  local user db
  user=$(val POSTGRES_USER) db=$(val POSTGRES_DB)
  mkdir -p "$BACKUP_DIR"
  BACKUP="$BACKUP_DIR/chatcepat-$(date +%Y%m%d-%H%M%S).dump"
  dc exec -T postgres pg_dump -Fc -U "${user:-chatcepat}" -d "${db:-chatcepat}" >"$BACKUP.part" ||
    die "Backup database gagal. Belum ada yang diubah."
  # Pastikan file bisa dibaca kembali, bukan hanya ada.
  dc exec -T postgres pg_restore -l <"$BACKUP.part" >/dev/null || die "File backup rusak. Belum ada yang diubah."
  mv "$BACKUP.part" "$BACKUP"
  echo "Tersimpan: $BACKUP ($(du -h "$BACKUP" | cut -f1))"
}

wait_url() { # nama url
  local i
  for i in $(seq 1 60); do
    curl -fsS -o /dev/null --max-time 5 "$2" 2>/dev/null && { echo "$1 siap."; return 0; }
    sleep 2
  done
  warn "$1 tidak menjawab di $2"
  return 1
}

check_running() {
  local ok=0 down
  wait_url engine http://127.0.0.1:8000/healthz || ok=1
  wait_url gateway http://127.0.0.1:8080/healthz || ok=1
  wait_url web http://127.0.0.1:3000/login || ok=1
  down=$(comm -23 <(dc config --services | sort) <(dc ps --services --status running | sort))
  [ -z "$down" ] || { warn "Layanan tidak berjalan: $(echo $down)"; ok=1; }
  return "$ok"
}

# Dibungkus fungsi: git mengganti file ini saat skrip sedang berjalan.
main() {
  local previous
  case "${1:-}" in
    --check) check_env; return ;;
    "") ;;
    *) die "Pilihan tidak dikenal: $1" ;;
  esac
  command -v curl >/dev/null || die "curl belum terpasang."
  docker compose version >/dev/null || die "docker compose belum terpasang."

  step "1/5 Cek .env dan kode"
  check_env
  git diff --quiet HEAD || { git status --short --untracked-files=no; die "Ada file yang diubah langsung di server. Simpan atau batalkan dulu."; }

  step "2/5 Backup database"
  backup

  step "3/5 Ambil main terbaru"
  previous=$(git rev-parse --short HEAD)
  git fetch origin main
  git switch main
  git merge --ff-only origin/main
  # umask 077 di atas membuat file baru dari git hanya bisa dibaca root, padahal engine
  # berjalan sebagai user biasa di dalam container.
  { git ls-files -z; git ls-tree -rdz --name-only HEAD; } | xargs -0 chmod go+rX
  echo "$previous -> $(git rev-parse --short HEAD)"

  step "4/5 Build dan migrasi (layanan lama masih berjalan)"
  dc build || die "Build gagal. Layanan lama masih berjalan."
  dc run --rm --no-deps -T engine alembic upgrade head ||
    die "Migrasi gagal. Layanan lama masih berjalan. Backup: $BACKUP"

  step "5/5 Nyalakan versi baru"
  dc up -d || die "Gagal menyalakan layanan. Lihat: docker compose -f docker-compose.prod.yml ps"
  if ! check_running; then
    dc ps
    dc logs --tail 40 engine gateway web
    die "Ada layanan yang bermasalah, lihat log di atas. Versi sebelumnya: $previous. Backup: $BACKUP"
  fi
  printf '\nSelesai. Versi %s sudah berjalan. Backup: %s\n' "$(git rev-parse --short HEAD)" "$BACKUP"
}

main "$@"; exit
