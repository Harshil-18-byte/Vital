# VITAL — Android source starter

Requires Flutter stable, Android SDK and JDK. From PowerShell in this directory:

```powershell
flutter create --platforms=android --project-name vital .
flutter pub get
flutter analyze
flutter run
flutter build apk --release
```

Before running, add `<uses-permission android:name="android.permission.CAMERA" />` directly under the manifest root in android/app/src/main/AndroidManifest.xml. Set android minSdk to at least 23 if required by dependencies. APK output: build/app/outputs/flutter-apk/app-release.apk.

SQLite stores logs locally. No account or network is required. Barcode scanning matches your own catalog; unknown codes require nutrition-label entry. Recipe totals are manually entered. Photos are copied into private app storage. JSON export contains sensitive information and photo paths, not photo bytes. Uninstalling clears local data. Export is not a restorable backup. No seeded food composition data, reminders, automatic tracking, encryption beyond Android app sandbox, or adaptive prescription engine are implemented. This source has not been compiled or tested in Flutter. Review and test before relying on it. Initial profile is a configurable estimate, not medical advice.

Training expansion: 15 bodyweight movements, category/search filters, persistent favorites, weekly plan, guided instructions, manual repetitions, elapsed and rest timers, SQLite set logging. Exercise cards currently use icons, not photos; no photographic assets are included. Flutter compilation has not been verified.

## Repair update
Adds full JSON backup with photo bytes and transactional replacement restore, persistent theme, profile replacement, finite numeric checks, exercise duration totals, calendar-day average and workout save error feedback. Backups are unencrypted; store privately. Restore does not remove old orphan photo files. Run `powershell -ExecutionPolicy Bypass -File build_android.ps1` to generate Android files and run checks. The SDK is not available in the authoring environment; tests and build remain unexecuted. No verified food dataset or exercise photographs are bundled.

## Expansion update
Ingredient-based recipes use the personal catalogue and cooked yield. CSV export, custom workout selection, breathing timer with persistent sessions, and four-week weight trend insights added. No Flutter SDK was available for compilation. Exercise photographs, verified food dataset, notifications, encryption, and exact reference recreation remain outstanding.

Adaptive update: adult profile goal, activity multiplier, equipment and pause settings; estimated calorie target with conservative goal offsets and underweight loss guard. Existing Android training library is not yet dynamically filtered. PWA adds equipment-dependent exercise options and barcode lookup from Open Food Facts (network required, user verifies values). Sources: https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/ and https://www.cdc.gov/healthy-weight-growth/physical-activity/. Offsets are application heuristics, not prescriptions. No personal data is transmitted by the barcode lookup. Flutter compilation and live API tests not performed. Existing Android profiles should be edited to fill new fields before use.
