#!/bin/sh
# Build REMO3000 Watch, the kit as an Android app, into android/remo3000-watch.apk.
#   sh android/build.sh
# Needs Node 18, a JDK 17 and the Android command-line tools with build-tools 34 and platform 34:
#   sdkmanager "build-tools;34.0.0" "platforms;android-34"
# No Gradle. The signing key is made on the first build and kept OUTSIDE this folder (KEYDIR below). Android only
# installs an update over an app signed with the same key, so keep it.
set -e
cd "$(dirname "$0")"
JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"; export JAVA_HOME; PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"; BT="$SDK/build-tools/34.0.0"; JAR="$SDK/platforms/android-34/android.jar"
[ -x "$BT/aapt2" ] && [ -f "$JAR" ] || { echo "missing build-tools 34 / platform 34 under $SDK" >&2; exit 1; }
read CODE NAME < VERSION
KEYDIR="${WATCHKIT_KEYDIR:-$HOME/.watch-kit-key}"; KS="$KEYDIR/release.keystore"; PASS="$KEYDIR/keystore.pass"
if [ ! -f "$KS" ]; then
  mkdir -p "$KEYDIR"; chmod 700 "$KEYDIR"; ( umask 077; openssl rand -hex 24 > "$PASS" )
  keytool -genkeypair -keystore "$KS" -storepass "$(cat "$PASS")" -keypass "$(cat "$PASS")" -alias watch-kit \
    -keyalg RSA -keysize 3072 -validity 36500 -dname "CN=Watch Kit" >/dev/null 2>&1
  chmod 600 "$KS"; echo "made the signing key: $KS (keep it)"
fi
# ZXing reads the QR code (ScanActivity). Fetched once into .deps/ and checked; Maven Central's own sha1 matched.
DEPS=.deps; mkdir -p "$DEPS"; ZX="$DEPS/zxing-core-3.5.3.jar"; ZXSUM=8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82
if [ ! -f "$ZX" ] || [ "$(shasum -a 256 "$ZX" | cut -d' ' -f1)" != "$ZXSUM" ]; then
  curl -sfL -o "$ZX.part" https://repo1.maven.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar && mv "$ZX.part" "$ZX"
  [ "$(shasum -a 256 "$ZX" | cut -d' ' -f1)" = "$ZXSUM" ] || { echo "zxing: wrong checksum, not used" >&2; rm -f "$ZX"; exit 1; }
fi
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/assets"
node ../build-web.mjs "$PWD/$OUT/assets/kit" >/dev/null
rm -f "$OUT/assets/kit/intro.mp4"          # the intro never plays on the watch
"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/app.unsigned.apk" -I "$JAR" --manifest AndroidManifest.xml "$OUT/res.zip" -A "$OUT/assets" \
  --java "$OUT/gen" --min-sdk-version 26 --target-sdk-version 28 --version-code "$CODE" --version-name "$NAME"
javac -source 8 -target 8 -nowarn -encoding UTF-8 -classpath "$JAR:$ZX" -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java') 2>&1 \
  | grep -v -E "bootstrap classpath|^1 warning|source value 8|target value 8|To suppress warnings" || true
[ -f "$OUT/classes/com/remo3000/watchkit/MainActivity.class" ] || { echo "build stopped: javac failed"; exit 1; }
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class') "$ZX"
( cd "$OUT/dex" && zip -q -j ../app.unsigned.apk classes.dex )
"$BT/zipalign" -f 4 "$OUT/app.unsigned.apk" "$OUT/app.aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "file:$PASS" --ks-key-alias watch-kit --out remo3000-watch.apk "$OUT/app.aligned.apk"
"$BT/apksigner" verify remo3000-watch.apk; rm -f remo3000-watch.apk.idsig
echo "built remo3000-watch.apk  v$NAME ($CODE)  $(wc -c < remo3000-watch.apk | tr -d ' ') bytes"
