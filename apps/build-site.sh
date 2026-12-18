#!/usr/bin/env bash
# Ensambla el sitio público (_site/) del hub de apps para GitHub Pages:
# el hub en la raíz y cada app en su subcarpeta (/slug/), con un index.html.
#
# UmbraFinder debe estar compilado antes (apps/umbrafinder-eclipses/dist);
# el workflow de CI lo hace. Si no existe dist, esa app se omite con aviso.
set -euo pipefail

APPS="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$APPS/_site}"
rm -rf "$OUT"; mkdir -p "$OUT"

# 1) Hub de portada + metadatos
cp "$APPS/index.html" "$OUT/index.html"
cp "$APPS/apps.json"  "$OUT/apps.json" 2>/dev/null || true

copydir()  { mkdir -p "$OUT/$1"; cp -r "$APPS/$2/." "$OUT/$1/"; echo "  dir   $1 ← $2"; }
copyfile() { mkdir -p "$OUT/$1"; cp "$APPS/$2" "$OUT/$1/index.html"; echo "  file  $1 ← $2"; }

echo "Ensamblando en $OUT"

# 2) Apps estáticas: carpeta completa
copydir enfermeria        enfermeria
copydir muscle-tracker    muscle-tracker
copydir viajes-voyageai   viajes-voyageai

# 3) Apps estáticas: contenido de una subcarpeta (para que index.html quede en la raíz del slug)
copydir dinosaurios-fosiles  dinosaurios-fosiles/frontend
copydir pesca-rioja          pesca-rioja/pesca-rioja

# 4) Apps de un solo fichero HTML → index.html
copyfile hormigas-calendario  hormigas-calendario/ant-nuptial-flights.html
copyfile hormigas-logrono     hormigas-logrono/vuelos-nupciales-logrono.html
copyfile observatorio-solar   observatorio-solar/solar-observatory.html
copyfile dashboard-3d         dashboard-3d/dashboard-impresion-3d.html

# 5) Mini-páginas explicativas (apps que necesitan servidor)
for slug in plantas-espana trading-bot-ia conversor-ebooks monitor-coste-claude; do
  copydir "$slug" "_landings/$slug"
done

# 6) UmbraFinder (SPA compilada con Vite)
if [ -d "$APPS/umbrafinder-eclipses/dist" ]; then
  copydir umbrafinder-eclipses umbrafinder-eclipses/dist
else
  echo "  AVISO: umbrafinder-eclipses/dist no existe; omitida (compílala antes)."
fi

echo "Listo. Subcarpetas:"
ls -1 "$OUT"
