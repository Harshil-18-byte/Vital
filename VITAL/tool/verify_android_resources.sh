#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$sdk" ]]; then
  echo "Set ANDROID_HOME or ANDROID_SDK_ROOT before running this check." >&2
  exit 1
fi
aapt="$sdk/build-tools/36.0.0/aapt2"
platform="$sdk/platforms/android-36/android.jar"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
python3 - "$stage/AndroidManifest.xml" <<'PY'
import sys
from pathlib import Path
import xml.etree.ElementTree as ET

source = Path("android/app/src/main/AndroidManifest.xml")
root = ET.parse(source).getroot()
attrs = "{http://schemas.android.com/apk/res/android}"
app = root.find("application")
assert app.get(attrs + "label") == "VITAL"
assert app.get(attrs + "allowBackup") == "false"
assert any(x.get(attrs + "name") == "android.permission.CAMERA"
           for x in root.findall("uses-permission"))
assert any(x.get(attrs + "name") == "android.hardware.camera.any"
           and x.get(attrs + "required") == "false" for x in root.findall("uses-feature"))
assert "${applicationName}" in source.read_text()
root.set("package", "dev.vitalapp.vital")
# A resource link does not run the Flutter manifest merger.
app.set(attrs + "name", "android.app.Application")
ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
ET.ElementTree(root).write(sys.argv[1], encoding="utf-8", xml_declaration=True)
PY
"$aapt" compile --dir android/app/src/main/res -o "$stage/resources.zip"
"$aapt" link -o "$stage/resources-only.apk" -I "$platform" --manifest "$stage/AndroidManifest.xml" --min-sdk-version 24 --target-sdk-version 36 "$stage/resources.zip"
"$aapt" dump badging "$stage/resources-only.apk" > "$stage/badging.txt"
grep -F "package: name='dev.vitalapp.vital'" "$stage/badging.txt"
grep -F "targetSdkVersion:'36'" "$stage/badging.txt"
grep -F "application-label:'VITAL'" "$stage/badging.txt"
echo "Android resources and manifest linked successfully; no executable app or install was tested."
