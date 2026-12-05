#!/bin/sh
# Baut die Windows-Version (Ordner mit Ameisenreich.exe) als ZIP – ohne npm install.
# Lädt dazu das fertige Electron für Windows herunter und legt das Spiel hinein.
set -e
VERSION=44.5.1
OUT=${1:-dist}
ZIP=electron-v$VERSION-win32-x64.zip
mkdir -p "$OUT"
[ -f "$OUT/$ZIP" ] || curl -L -o "$OUT/$ZIP" "https://github.com/electron/electron/releases/download/v$VERSION/$ZIP"
rm -rf "$OUT/Ameisenreich"
mkdir -p "$OUT/Ameisenreich"
unzip -q "$OUT/$ZIP" -d "$OUT/Ameisenreich"
mv "$OUT/Ameisenreich/electron.exe" "$OUT/Ameisenreich/Ameisenreich.exe"
APP="$OUT/Ameisenreich/resources/app"
mkdir -p "$APP"
cp -r index.html src tools electron bilder package.json "$APP/"
rm -f "$OUT/Ameisenreich-Windows.zip"
(cd "$OUT" && zip -qr Ameisenreich-Windows.zip Ameisenreich)
echo "Fertig: $OUT/Ameisenreich-Windows.zip"
