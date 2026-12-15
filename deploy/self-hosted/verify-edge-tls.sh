#!/usr/bin/env bash
# Read-only: test a staged edge certificate before starting any services.
set +x
set -euo pipefail

fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $# -ge 1 && $# -le 2 ]] || fail 'Usage: verify-edge-tls.sh DOMAIN [TRUSTED_CA_FILE]'
domain=$1
[[ $domain =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$ && ${#domain} -le 253 ]] \
  || fail 'Provide the deployment DNS hostname, without scheme or port.'
command -v openssl >/dev/null || fail 'OpenSSL is required.'
dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
cert="$dir/secrets/edge/fullchain.pem"
key="$dir/secrets/edge/privkey.pem"
[[ -s $cert && -f $cert && -r $cert ]] || fail 'Edge certificate chain is missing or unreadable.'
[[ -s $key && -f $key && -r $key ]] || fail 'Edge private key is missing or unreadable.'

trust=()
if [[ $# -eq 2 ]]; then
  [[ -f $2 && -r $2 && -s $2 ]] || fail 'The operator-provided CA bundle is missing or unreadable.'
  trust=(-CAfile "$2" -no-CApath -no-CAstore)
fi

san=$(openssl x509 -in "$cert" -noout -ext subjectAltName 2>/dev/null) \
  || fail 'Edge certificate cannot be read.'
[[ $san == *DNS:* ]] || fail 'Edge certificate has no DNS subject alternative name.'

openssl verify "${trust[@]}" -purpose sslserver -verify_hostname "$domain" -untrusted "$cert" "$cert" >/dev/null 2>&1 \
  || fail 'Edge certificate is not trusted, not valid now, or does not match the hostname.'
cert_public=$(openssl x509 -in "$cert" -noout -pubkey 2>/dev/null | openssl pkey -pubin -outform DER 2>/dev/null | openssl dgst -sha256 -r) \
  || fail 'Could not extract the edge certificate public key.'
key_public=$(openssl pkey -in "$key" -passin pass: -pubout -outform DER 2>/dev/null | openssl dgst -sha256 -r) \
  || fail 'The edge private key is invalid or requires a passphrase.'
[[ $cert_public == "$key_public" ]] || fail 'Edge certificate and private key do not match.'
printf '%s\n' 'Edge certificate trust, hostname and key match verified locally.'
