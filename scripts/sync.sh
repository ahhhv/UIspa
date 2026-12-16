#!/usr/bin/env bash
# UIspa · copia los archivos comunes de chrome/ a firefox/ y safari/.
# Se trabaja siempre en chrome/; cada navegador conserva lo suyo:
#   manifest.json, background.js, offscreen.* (solo Chrome) e icons/.
# Uso:  scripts/sync.sh          copia
#       scripts/sync.sh --check  solo comprueba (sale con error si hay diferencias)
set -euo pipefail
cd "$(dirname "$0")/.."
OWN='^(manifest\.json|background\.js|offscreen\.(html|js)|icons)$'
check=false; [ "${1:-}" = "--check" ] && check=true
bad=0
for f in chrome/*; do
  name=$(basename "$f")
  [[ "$name" =~ $OWN ]] && continue
  for d in firefox safari; do
    if $check; then
      if ! cmp -s "$f" "$d/$name"; then echo "Distinto: $d/$name"; bad=1; fi
    else
      cp "$f" "$d/$name"
    fi
  done
done
# archivos que sobran en firefox/ o safari/ (borrados en chrome/)
for d in firefox safari; do
  for f in "$d"/*; do
    name=$(basename "$f")
    [[ "$name" =~ $OWN ]] && continue
    if [ ! -e "chrome/$name" ]; then echo "Sobra: $d/$name"; bad=1; fi
  done
done
if $check; then
  [ $bad = 0 ] && echo "firefox/ y safari/ están al día con chrome/"
  exit $bad
fi
[ $bad = 0 ] || echo "(revisa los que sobran: no se borran solos)"
echo "Copiado a firefox/ y safari/"
