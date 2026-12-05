#!/usr/bin/env bash
# Monta o site estático em dist/: interface, pacote soliLang e exemplos.
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
destino="$raiz/dist"

rm -rf "$destino"
mkdir -p "$destino/py/solilang" "$destino/examples"

cp "$raiz/web/index.html" "$raiz/web/style.css" "$raiz/web/app.js" "$destino/"
cp "$raiz/web/logo-solilang.png" "$raiz/web/logo-simbolo.png" "$raiz/web/favicon.png" "$destino/"
cp "$raiz"/solilang/*.py "$destino/py/solilang/"
cp "$raiz/web/api.py" "$destino/py/api.py"
cp "$raiz"/examples/*.soli "$raiz/examples/index.json" "$destino/examples/"

echo "dist pronto: $destino"
