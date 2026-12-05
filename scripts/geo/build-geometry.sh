#!/bin/bash
# Builds the map geometry of the Steuerkarte: public/geo/ch-<year>.topo.json
#
# Source: npm package swiss-maps (Interactive Things), which packages the generalized
# municipality boundaries of the Federal Statistical Office (BFS, GEOSTAT) per year.
# Output: TopoJSON in LV95 coordinates (pre-projected, EPSG:2056) with the objects
#   municipalities (id = BFS number), cantons (id = canton number 1..26), lakes, country.
# Municipality polygons include the lake surface, the page draws the lakes on top.
#
# Usage: scripts/geo/build-geometry.sh [year] [swiss-maps version] [simplify %]
# Needs: node/npx (mapshaper is fetched with npx), tar.
set -euo pipefail

YEAR="${1:-2026}"
VERSION="${2:-4.7.0}"
SIMPLIFY="${3:-10}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/public/geo/ch-$YEAR.topo.json"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$WORK"
npm pack "swiss-maps@$VERSION" --silent >/dev/null
tar -xzf swiss-maps-*.tgz "package/$YEAR"
G="package/$YEAR"

npx -y mapshaper@0.8.17 -i "$G/municipalities.shp" "$G/lakes.shp" combine-files snap \
  -rename-layers municipalities,lakes \
  -simplify "${SIMPLIFY}%" weighted keep-shapes target=municipalities,lakes \
  -clean target=municipalities \
  -each 'id=+id, canton=+KTNR' target=municipalities \
  -dissolve canton copy-fields=canton + name=cantons target=municipalities \
  -each 'id=canton' target=cantons \
  -dissolve + name=country target=municipalities \
  -each 'id=+id' target=lakes \
  -filter-fields id target=municipalities,cantons \
  -filter-fields id,name target=lakes \
  -o "$OUT" format=topojson id-field=id quantization=10000 \
  target=municipalities,cantons,lakes,country

# The id is already the TopoJSON id: drop the redundant id property (saves about 50 KB)
node -e '
const fs = require("fs");
const topo = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
for (const name of ["municipalities", "cantons"]) {
  for (const geometry of topo.objects[name].geometries) delete geometry.properties;
}
fs.writeFileSync(process.argv[1], JSON.stringify(topo));
' "$OUT"

echo "$OUT: $(wc -c <"$OUT") bytes raw, $(gzip -9c "$OUT" | wc -c) bytes gzip"

# Population and label point of every municipality (the names on the map)
node "$ROOT/scripts/geo/build-labels.mjs" "$YEAR"
