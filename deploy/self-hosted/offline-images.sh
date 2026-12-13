#!/usr/bin/env bash
set -euo pipefail
umask 077

die() { printf '%s\n' "$1" >&2; exit 1; }
mode=${1:-}
revision=${2:-}
bundle=${3:-}
[[ $revision =~ ^[0-9a-f]{40}$ && -n $bundle ]] || die 'Usage: offline-images.sh pack|import COMMIT BUNDLE_DIR [TRUSTED_MANIFEST_SHA256]'
images=("dena-offline-web:$revision" "dena-offline-migrate:$revision" "dena-offline-postgres:$revision" "dena-offline-caddy:$revision")

inventory() {
  local image
  for image in "${images[@]}"; do
    docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}}' "$image" \
      | awk -v ref="$image" '$2 == "linux/amd64" && $1 ~ /^sha256:[0-9a-f]+$/ && length($1)==71 { print $1 " " $2 " " ref; found=1 } END { if (!found) exit 1 }'
  done
}

case $mode in
  pack)
    [[ $# -eq 3 ]] || die 'pack expects COMMIT and a new BUNDLE_DIR'
    [[ $(git rev-parse --verify "${revision}^{commit}") == "$revision" ]] || die 'Commit not found'
    mkdir -- "$bundle"
    # Build exactly the committed tree; working-tree credentials are never included.
    git archive --format=tar "$revision" | docker build --platform linux/amd64 --target runner -t "${images[0]}" -
    git archive --format=tar "$revision" | docker build --platform linux/amd64 --target migrator -t "${images[1]}" -
    docker pull --platform linux/amd64 postgres:16-bookworm
    docker image tag postgres:16-bookworm "${images[2]}"
    docker pull --platform linux/amd64 caddy:2
    docker image tag caddy:2 "${images[3]}"
    inventory > "$bundle/images.lock"
    docker image save -o "$bundle/images.tar" "${images[@]}"
    git archive --format=tar.gz "$revision" deploy/self-hosted scripts/bootstrap-first-admin.mjs scripts/verify-stage-smoke.mjs > "$bundle/install-files.tar.gz"
    (cd -- "$bundle"; sha256sum -- images.lock images.tar install-files.tar.gz > SHA256SUMS; sha256sum -- SHA256SUMS)
    ;;
  import)
    [[ $# -eq 4 && $4 =~ ^[0-9a-f]{64}$ ]] || die 'Set the trusted SHA256SUMS hash from the build host'
    expected=$4
    cd -- "$bundle"
    actual=$(sha256sum -- SHA256SUMS)
    [[ ${actual%% *} == "$expected" ]] || die 'Manifest does not match the trusted hash'
    [[ $(awk '{ print $2 }' SHA256SUMS) == $'images.lock\nimages.tar\ninstall-files.tar.gz' ]] || die 'Unexpected manifest entries'
    sha256sum --check --strict -- SHA256SUMS
    docker image load -i images.tar
    [[ $(inventory) == "$(cat images.lock)" ]] || die 'Imported images do not match the selected commit/platform'
    printf '%s\n' 'Offline images verified. No containers started.'
    ;;
  *) die 'Mode must be pack or import';;
esac
