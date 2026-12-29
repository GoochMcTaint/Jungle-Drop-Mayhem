#!/usr/bin/env bash
# Packs dist/jungle-drop-mayhem.html into dist/Jungle-Drop-Mayhem.apk. No Gradle: the app is one page and one class.
# Uses the Android SDK in $ANDROID_HOME, or else Debian's packages:
#   apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java
: "${KEYSTORE:?the file with the signing key}" "${KEYSTORE_PASS:?its password}" "${KEY_ALIAS:?which key in it}" # never in this repository: it is public
export KEYSTORE_PASS
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").version'); IFS=. read -r a b c <<< "$version"; code=$((a * 10000 + b * 100 + c))
if [ -d "${ANDROID_HOME:-}/build-tools" ]; then
  platform=$(ls -d "$ANDROID_HOME"/platforms/android-3[4-6] | sort -V | tail -1)/android.jar # finished ones, not previews
  for t in $(ls -d "$ANDROID_HOME"/build-tools/* | sort -V); do case $t in *rc*) ;; *) [ -x "$t/d8" ] && [ -x "$t/aapt" ] && [ -x "$t/apksigner" ] && tools=$t ;; esac; done # not every version has them all
  PATH="${tools:?no Android build-tools with aapt, d8 and apksigner}:$PATH"; echo "using $tools and $platform"
  dex() { d8 --release --min-api 24 --lib "$platform" --output "$1" $(find "$2" -name '*.class'); }
else
  platform=/usr/lib/android-sdk/platforms/android-23/android.jar
  dex() { dalvik-exchange --dex --min-sdk-version=24 --output="$1/classes.dex" "$2"; }
fi
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT; mkdir "$out/assets" "$out/classes" "$out/dex"
cp dist/jungle-drop-mayhem.html "$out/assets/index.html"
javac -nowarn -source 8 -target 8 -bootclasspath "$platform" -d "$out/classes" $(find android/java android/github -name '*.java') 2> "$out/log" || { cat "$out/log"; exit 1; }
dex "$out/dex" "$out/classes"
aapt package -f -M android/AndroidManifest.xml -S android/res -A "$out/assets" -I "$platform" --version-name "$version" --version-code "$code" -0 arsc -F "$out/raw.apk" "$out/dex"
zipalign -f 4 "$out/raw.apk" "$out/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --ks-key-alias "$KEY_ALIAS" --out dist/Jungle-Drop-Mayhem.apk "$out/aligned.apk"
rm -f dist/Jungle-Drop-Mayhem.apk.idsig
echo "dist/Jungle-Drop-Mayhem.apk  $(($(stat -c %s dist/Jungle-Drop-Mayhem.apk) / 1024)) KB  version $version ($code)"
