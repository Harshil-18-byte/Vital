$ErrorActionPreference = 'Stop'
function Check { if ($LASTEXITCODE -ne 0) { throw 'Flutter command failed' } }
if (!(Test-Path android)) { flutter create --platforms=android --project-name vital .; Check }
$manifest='android/app/src/main/AndroidManifest.xml'
$s=Get-Content $manifest -Raw
if ($s -notmatch 'android.permission.CAMERA') { $s=$s -replace '(<manifest[^>]*>)', '$1`n    <uses-permission android:name="android.permission.CAMERA" />'; $s=$s.Replace('`n',"`n"); Set-Content $manifest $s }
flutter pub get; Check
flutter analyze --no-fatal-infos; Check
flutter test; Check
flutter build apk --release; Check
