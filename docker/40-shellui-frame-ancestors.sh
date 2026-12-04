#!/bin/sh
# Writes the frame-ancestors policy at container start.
# FRAME_ANCESTORS lists the exact origins allowed to embed this app,
# separated by spaces (for example "https://dashboard.shellui.com").
# Each entry must be 'self' or an http(s) origin. A bare * is refused.
# Exact http(s) origins are also written for the app parent allowlist.
# A one-label wildcard stays in the header only. The app matches exact origins.
# An http IPv6 origin is omitted unless DEV is 1 or true.
# ::ffff:a.b.c.d (and the hex form ::ffff:hhhh:hhhh) is written as IPv4.
set -euf

OUT="${FRAME_ANCESTORS_CONF:-/etc/nginx/snippets/frame-ancestors.conf}"
ORIGINS_JSON="${PARENT_ORIGINS_JSON:-/usr/share/nginx/html/parent-origins.json}"
# Hostname, one-label wildcard, or an IPv6 address in brackets, plus an optional port.
ORIGIN_RE='^https?://((\*\.)?[A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+])(:[0-9]+)?$'

dev_mode=0
case "${DEV:-}" in
  1|true|TRUE) dev_mode=1 ;;
esac

# Decimal value of a 1-4 digit hex group. Prints nothing when the group is invalid.
hex_int() {
  h=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')
  n=0
  while [ -n "$h" ]; do
    c=${h%"${h#?}"}
    h=${h#?}
    case $c in
      [0-9]) d=$c ;;
      a) d=10 ;;
      b) d=11 ;;
      c) d=12 ;;
      d) d=13 ;;
      e) d=14 ;;
      f) d=15 ;;
      *) return 0 ;;
    esac
    n=$((n * 16 + d))
  done
  printf '%s' "$n"
}

# IPv4 form of an IPv4-mapped IPv6 host, or nothing.
mapped_ipv4() {
  addr=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')
  ipv4=
  case $addr in
    ::ffff:*.*.*.*) ipv4=${addr#::ffff:} ;;
    0:0:0:0:0:ffff:*.*.*.*) ipv4=${addr#0:0:0:0:0:ffff:} ;;
    ::ffff:*:*)
      hex_to_ipv4 "${addr#::ffff:}"
      return 0
      ;;
    0:0:0:0:0:ffff:*:*)
      hex_to_ipv4 "${addr#0:0:0:0:0:ffff:}"
      return 0
      ;;
    *) return 0 ;;
  esac
  o1=${ipv4%%.*}
  rest=${ipv4#*.}
  o2=${rest%%.*}
  rest=${rest#*.}
  o3=${rest%%.*}
  o4=${rest#*.}
  case $o4 in *.*) return 0 ;; esac
  for octet in "$o1" "$o2" "$o3" "$o4"; do
    case $octet in
      [0-9]|[1-9][0-9]|1[0-9][0-9]|2[0-4][0-9]|25[0-5]) ;;
      *) return 0 ;;
    esac
  done
  printf '%s' "$ipv4"
}

hex_to_ipv4() {
  hi=${1%%:*}
  lo=${1#*:}
  case $hi in ''|*[!0-9a-fA-F]*) return 0 ;; esac
  case $lo in ''|*:*|*[!0-9a-fA-F]*) return 0 ;; esac
  [ "${#hi}" -le 4 ] && [ "${#lo}" -le 4 ] || return 0
  hi_n=$(hex_int "$hi")
  lo_n=$(hex_int "$lo")
  [ -n "$hi_n" ] && [ -n "$lo_n" ] || return 0
  printf '%s.%s.%s.%s' \
    $((hi_n / 256)) $((hi_n % 256)) \
    $((lo_n / 256)) $((lo_n % 256))
}

# Rewrite an IPv4-mapped IPv6 origin to IPv4. Other values are unchanged.
normalize_origin() {
  entry=$1
  case $entry in
    http://\[*\]|http://\[*\]:*|https://\[*\]|https://\[*\]:*) ;;
    *)
      printf '%s' "$entry"
      return 0
      ;;
  esac
  scheme=${entry%%://*}
  rest=${entry#*://}
  case $rest in
    *\]:*)
      port=${rest##*:}
      bracket=${rest%:*}
      ;;
    *)
      port=
      bracket=$rest
      ;;
  esac
  addr=${bracket#\[}
  addr=${addr%\]}
  ipv4=$(mapped_ipv4 "$addr")
  if [ -z "$ipv4" ]; then
    printf '%s' "$entry"
    return 0
  fi
  if [ -n "$port" ]; then
    printf '%s://%s:%s' "$scheme" "$ipv4" "$port"
  else
    printf '%s://%s' "$scheme" "$ipv4"
  fi
}

ancestors="${FRAME_ANCESTORS:-}"
if [ -z "$ancestors" ]; then
  echo "shellui: FRAME_ANCESTORS is not set, only same-origin framing is allowed" >&2
  ancestors="'self'"
fi

policy=""
json='['
sep=''
for entry in $ancestors; do
  entry="${entry%/}"
  entry=$(normalize_origin "$entry")
  if [ "$entry" != "'self'" ] && ! printf '%s' "$entry" | grep -Eq "$ORIGIN_RE"; then
    echo "shellui: FRAME_ANCESTORS entry is not an http(s) origin: $entry" >&2
    exit 1
  fi
  case $entry in
    http://\[*)
      if [ "$dev_mode" -eq 0 ]; then
        echo "shellui: omitting http IPv6 origin outside dev: $entry" >&2
        continue
      fi
      ;;
  esac
  policy="$policy $entry"
  if [ "$entry" != "'self'" ] && ! printf '%s' "$entry" | grep -q '[*]'; then
    json="$json$sep\"$entry\""
    sep=','
  fi
done

printf 'add_header Content-Security-Policy "frame-ancestors%s" always;\n' "$policy" > "$OUT"
printf '%s]\n' "$json" > "$ORIGINS_JSON"
