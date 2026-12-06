$ErrorActionPreference = 'Stop'
function Check { if ($LASTEXITCODE -ne 0) { throw 'Flutter command failed' } }
Push-Location $PSScriptRoot
try {
  flutter pub get --enforce-lockfile; Check
  flutter analyze --no-pub; Check
  flutter test --no-pub; Check
  flutter build apk --debug --no-pub; Check
  Get-Item 'build/app/outputs/flutter-apk/app-debug.apk'
} finally {
  Pop-Location
}
