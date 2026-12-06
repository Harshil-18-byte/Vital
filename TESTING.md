# VITAL verification

Run from the repository root:

```sh
node --check web/app.js
node --check web/sw.js
node tests/engine.cjs
```

For the browser regression, make Playwright available to Node and install its Chromium build, then run `node tests/pwa-offline.cjs`. Set `CHROMIUM_PATH` to use an existing compatible Chromium. The test starts a temporary localhost server and uses an isolated browser context with synthetic test inputs. It does not contact the public internet, use personal records, or mutate any deployed app.

Verified scenarios include offline entry links, IndexedDB writes on both sides of a reload, and rejecting invalid backups before confirmed replacement. The development ledger records actual execution and distinguishes these local checks from deployed HTTPS, Android Chrome installability, and Android runtime verification.

The existing web GitHub Actions workflow runs syntax and engine checks. The browser smoke is currently a separate command. Native Flutter analysis, tests and APK compilation must also run before release; the presence of workflow configuration is not a successful build.

## Native checks

In `VITAL/`, use Flutter 3.41.0 for this baseline:

```sh
flutter pub get
flutter analyze
flutter test --reporter expanded
```

The unit tests cover finite-number parsing and local date keys. The onboarding widget test renders the actual first-run screen and checks that the Get Started action invokes profile setup. This does not replace a SQLite integration test or an install on Android.

Use `ANDROID_HOME=/path/to/sdk bash VITAL/tool/verify_android_resources.sh` to compile and link the checked-in Android resources. It checks package, label, permission declaration and backup flag without claiming a runnable APK. The Android APK workflow separately runs the pinned Flutter checks and attempts the debug build.
