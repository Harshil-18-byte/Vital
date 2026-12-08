# VITAL development ledger

## Acceptance status

**Incomplete.** A completed iteration requires distinct production changes, executed affected and regression tests, file-specific commits on `main`, and remote verification. Archived calculation output and baseline restoration do not count toward 100.

## Source reconciliation

The prior 21-file Git bundle and `VITAL_QA.zip` matched byte for byte. Fifteen files on `main` already matched Git blob hashes; the six missing files were restored in separate commits. All 21 source paths matched both originals on GitHub at `b34339e74d005bc387ba5ac5a4f4d6c748c82226`. Existing repository history was preserved.

## Iteration 001: Offline launch URLs

- **Requirement and defect:** A precached PWA could not reopen offline from a normal launch URL with a query string, although the plain path worked. The old worker matched the full URL in the cache.
- **Changes:** `web/sw.js` serves the versioned shell for the two app entry paths, including launch queries. It fetches fresh bytes during precache, leaves unrelated requests alone and removes only older VITAL-version caches. `tests/pwa-offline.cjs` exercises the real browser flow. `REQUIREMENTS_TRACEABILITY.md` maps the outstanding work.
- **Tests:** Chromium 158.0.8127.0 reproduced offline navigation failure (`net::ERR_FAILED`) against the unmodified archive. The updated Chromium smoke test passed first visit, worker activation, correct online 404 behavior, offline startup from both query-bearing entry paths, persisted IndexedDB water record, offline edit and correct reload. `node --check` passed for the worker and PWA scripts; `node tests/engine.cjs` passed 800 assertions across 100 test profiles.
- **Remote evidence:** Worker [201d311](https://github.com/Harshil-18-byte/Vital/commit/201d311a540da967a9ede47aa1fb83661441e314), browser smoke [6c676ab](https://github.com/Harshil-18-byte/Vital/commit/6c676ab158b913cb8e54c862f0d95314ee986376), traceability [a96125f](https://github.com/Harshil-18-byte/Vital/commit/a96125f4d3a8eff8e0bed2664ec30849453969e9).
- **Remaining:** This is a local Chromium result, not Android Chrome installation or deployed-HTTPS evidence. Android builds, deployment and the other acceptance criteria remain unverified.
- **Next objective:** Prevent malformed or duplicate-ID backups from replacing healthy IndexedDB records.

## Iteration 002: Safe PWA backup restoration

- **Requirement and defect:** Backup import previously accepted duplicate record IDs and array-shaped record data. Duplicate records could overwrite one another when replacing IndexedDB contents.
- **Changes:** Validate backup version, record types, IDs, date, data shape, known field types and a single profile before asking to replace anything. Reject duplicate IDs and use inserts inside one transaction, so conflicts cannot silently replace records. Bump the worker cache for the changed app and document the verification commands.
- **Tests:** The iteration-001 app failed the browser regression by asking to replace all records on a duplicate-ID file. Updated Chromium test passed duplicate and malformed rejection, preservation of a saved water record, valid offline restore from a real export, and persistence after reload. Offline-launch regression, JavaScript syntax checks and 800 calculation assertions also passed.
- **Remote evidence:** `f21bdeada1c5f1341e722ba029e14c52f55635a7` (backup validation), `204f259b17ce2ebe4b6543daea82bc4663ce416f` (cache), `e0f8f93f876dcd61f2183001f03f75738da84e23` (test), and `c25987e074f906df5f0ef85deb281a6502bf8b69` (test documentation).
- **Remaining:** This iteration did not add encrypted backups, schema migrations, native restore verification or Android Chrome installation.
- **Next objective:** Keep local app and data access functional when service worker registration fails.

## Iteration 003: Preserve local access when offline setup fails

- **Requirement and defect:** A service worker registration error used the same catch path as failed database startup and replaced the rendered VITAL interface. A temporary server failure could block access to otherwise working local records.
- **Changes:** Separate IndexedDB initialization from service worker registration, report degraded offline capability in an accessible live status, style the status for light and dark themes, and bump the precache version.
- **Tests:** The previous version failed the browser regression with an HTTP 503 response for the worker script. Updated Chromium passed first-time setup, saving and reloading a water record with the worker still unavailable. Offline launch/edit and backup regressions, syntax checks and 800 calculation assertions also passed.
- **Remote evidence:** `f6081667e13ad6a0eff78f47cdc84b92b992162a`, `7ee37609fd134bff3419ef762384e960234285bc`, `beb5409a4d92a344db4ec4bce78282151ba0fd5d`, `77a4a85af140f17431b598ba16fac9b363cc3c9d`, `360da310d3d4344449aa9e716eb289983a07f7f3`.
- **Remaining:** A failed cache install after successful script registration is separate; Android Chrome install and deployment still need verification.
- **Next objective:** Run Flutter analysis and tests, fix the first native build blocker, and check in the Android project once the toolchain can validate it.

## Iteration 004: Repair the Flutter compile and onboarding baseline

- **Requirement and defects:** Dart could not parse the Flutter layout because the onboarding Center was missing a closing parenthesis. After the parser repair, Flutter analysis and compilation found a second error: the native edit form's ambiguous ternary treated a nullable record map as a bool.
- **Changes:** Repair both native source errors and make the first-run widget directly testable without altering its layout or profile action. Record the verified minimum toolchain and lock the resolved Flutter dependencies.
- **Tests:** Flutter 3.41.0 / Dart 3.11.0 analysis finished with no issues. All 3 Flutter tests passed (numeric parsing, date keys and the first-run widget action). Offline locked dependency resolution passed. JavaScript syntax, Chromium browser regressions and all 800 calculation assertions also passed.
- **Remote evidence:** `c633916e363fe3872a44a580d25531383ca6e35c`, `85f247473f58c7eed3f51eed0a75e5fc07bb1600`, `59f72190dcf6391715353cb40457402a9b80ff8b`, `4fb29b8c6a04b7fb4d8e297c58817ac681550015`, `e9781ee7b3238e8ce7c91686752a3a5ee146a90a`, `de7ebf7609b913792252439f9c1e936e580f83b1`.
- **Remaining:** Actual `assembleDebug` was attempted with a staged Android project, but Gradle could not resolve the Kotlin DSL plugin marker version 5.2.0. No APK was produced. This iteration verifies Flutter compilation for the tests, not native installation or persistence across device restarts.
- **Next objective:** Resolve Android build dependency access, verify the checked-in Android scaffold and compile an APK, then test installation and runtime persistence.

## Iteration 005: Android packaging (in progress, not counted)

A Flutter-generated Android project is staged for build verification. Its manifest declares optional camera hardware and disables the default application backup flag; the launcher assets use the existing VITAL artwork. The Android SDK archives and Gradle distribution were verified against publisher checksums. The first debug build reached Gradle but failed to resolve the Kotlin DSL plugin marker version 5.2.0 from the plugin repository. A retry is testing dependency access. No Android scaffold was pushed as verified, and there is no verified APK or device install yet.

## Iteration 006: Isolate PWA offline caches by installation path

- **Requirement and defect:** Workers on the same site used one cache name and could delete caches belonging to another VITAL deployment. The browser regression reproduced the cache isolation failure with the old code.
- **Changes:** Include the registration path in cache names, retire only older numbered caches for the worker's own path, and keep legacy caches whose ownership cannot be established. Do not change IndexedDB storage.
- **Tests:** Chromium verified that two registrations stored only their own assets, old caches were cleaned up only for the correct scope, and both apps reopened offline. Existing offline navigation, backup, record edits and 800 calculation assertions passed.
- **Remote evidence:** `08c4bb370b0c324f0b475c1f5b84ec0a974f2e30` and `32339f3a5cdbab4181461c810886a5af3da54035`.
- **Open Android work:** The retry in iteration 005 was denied access to the Gradle artifact host (`plugins-artifacts.gradle.org`) by the cloud environment. GitHub Actions has no visible run for the verified native commit. Continue packaging separately; iteration 005 has not been counted.

## Iteration 007: Check in the Android build project

- **Defect:** The repository asked CI to regenerate default Android files at build time. Permission, launcher, project identity and build behavior depended on whichever template was installed.
- **Changes:** Check in the Android Gradle wrapper and configuration, Flutter activity, manifests and VITAL launcher assets. Use a stable native package, optional camera support, explicit backup default, a checksummed Gradle distribution, no debug signing for release builds, and the locked Flutter SDK and dependencies in the debug APK workflow. Added runnable native resource verification and adjusted the setup documentation.
- **Tests:** Android SDK 36 AAPT2 compiled and linked all resources and verified the package and VITAL application label. The source manifest passed camera permission, optional camera hardware and backup flag checks. Flutter analysis and all 3 Flutter tests passed again. Workflow YAML configuration was parsed and verified.
- **Remote evidence:** 28 verified one-file commits from `79773eb8fa2ac4a368edcf1bb61feb93ece24303` through `a369526a1bfe48bc7b021422f6de3d2dac8a9425`; all 28 blob hashes on main matched the tested workspace.
- **Remaining:** This is platform and resource validation, not a distributable or runtime-tested APK. The separate full build and install in iteration 005 remain open.

## Iteration 008: Report and recover incomplete offline installation

- **Defect:** A worker script could register successfully but fail to install when an asset was missing, leaving offline setup failure invisible.
- **Changes:** Watch the first worker's installation state and display the accessible existing offline notice on failure without blocking IndexedDB. Keep a previously active worker usable and refresh cached application assets.
- **Tests:** Chromium reproduced the missing notice with the prior app. With the fix, an icon returning HTTP 503 showed the offline notice without blocking a saved record. After restoring the icon, reload installed a worker, a later offline reload showed the same record, and the warning was gone. Both-scope cache, backup and reload smoke checks, JavaScript syntax and 800 calculation assertions also passed.
- **Remote evidence:** `72cc279403d3608a192d0b4433d2dea0b362b067`, `b4e077c2b28986a5159a011f7d68f9bd8a69d181`, `3d110002805aa4a3299ae241658b564b81ef031e`.
- **Next objective:** Start the checked-in Android APK workflow and verify the artifact, then continue persistence and feature acceptance tests. Seven distinct iterations are complete; iteration 005 remains in progress and is not included in that count.

## Iteration 009: Publish content-versioned PWA updates

- **Requirement and defect:** GitHub Pages already served the VITAL application and manifest over HTTPS. Its worker was still at cache version 8 even after newer `app.js` and `engine.js` deployments. An already installed client with that worker could keep serving old assets because only the app files had changed. The initial Chromium retry also reproduced a recovered first install without a controller.
- **Changes:** `scripts/stage-pwa.cjs` stages a deterministic release based on the exact deployed asset bytes. `web/sw.js` uses the resulting version, retires recognized caches only for its scope and claims clients after activation. The Pages workflow stages the upload. Existing tabs continue on their old worker until they close. Updated `tests/pwa-offline.cjs` and `TESTING.md`.
- **Tests:** Local staging produced identical fingerprints for identical inputs and a different fingerprint for a single HTML change. Chromium observed the new worker waiting, verified the old active tab still saw its original shell, then reopened offline using the new shell and its original IndexedDB water record. Worker registration failure, partial precache recovery, scope isolation, offline edits and backup restore also passed. JavaScript syntax, workflow staging checks, 800 engine assertions and recovery-mode boundary assertions passed.
- **Remote evidence:** `61099bca27d1e87980420d97f3ca4f9a82a9d15b`, `ef1b60e62d851d938110720dea831009624428ce`, `70fd6c109c1382b8c574d25e260ce0c351ced574`, `91435bad561731e74f208a437e3bc82347840efb`, `8bd406a540388aeaf7e4d22419b1464a96047586`. Each commit changed only its intended file and each remote blob matched the tested bytes.
- **Remaining:** The existing public Pages URL returned HTTP 200 and its app/engine blobs matched the pre-iteration repository. The connector did not show a Pages run for this iteration when queried, so publication of the new worker and Android Chrome install remain unverified. The cloud headless browser did not connect to the hosted URL on its first attempt. The native APK and runtime evidence are still outstanding. Eight distinct iterations are complete; iteration 005 is not counted.
- **Next objective:** Confirm the Pages workflow publishes the new fingerprint, then verify Android APK availability. Continue implementation independently around release blockers.

## Iteration 010: Preserve the date of a historical PWA log edit

- **Requirement and defect:** Editing a past Weight, Measurements, or other record through an all-dates list used the currently selected day for the write, silently moving the record out of its original day. Clearing the date control also allowed an empty date for later entries.
- **Changes:** Forms carry the original record date for edits and capture the selected date for new entries. The date control retains the last valid day if cleared and has an accessible name. Updated the service worker and added an offline historical-edit regression.
- **Tests:** The regression against the previous app reproduced the missing historical entry after an edit. Chromium on the updated app verified that a weight entry kept its original day on edit, after an empty date selection and after an offline reload. Backup, first-visit recovery, both cache scopes, the service worker release upgrade, JavaScript syntax and the engine suite (800 assertions plus recovery boundaries) passed.
- **Remote evidence:** `4a2685c6462657be5863557ad445427684b300db`, `f1e5801e00cf5917c3512d90d07edae90e0d8065`, `6ebd7966514785b68752162f93410dfdc26c4a87`. Each commit changed exactly the intended file and matched the verified bytes. Nine distinct iterations are complete; 005 remains open.
- **Deployment check:** GitHub Pages now serves iteration 009's exact release fingerprint `ac44956a8fd14ff90a7ff9682ca6631c960e198a03e49da70549e6757f3668e7`. Chromium opened the deployed HTTPS page and activated the expected cache. Hosted offline navigation returned `ERR_INTERNET_DISCONNECTED` in that environment, so hosted offline and Android Chrome installation remain unverified. Iteration 010's deployment is not yet verified.
- **Next objective:** Preserve original dates for edits in Flutter as well, then check Android CI after the native change.

## Iteration 011: Preserve historical native entries and remove dialog disposal races

- **Requirement and defects:** The Flutter edit dialog updated the original record date to the selected date. The widget regression also triggered a disposed text controller while the route was closing because the app released controllers using a fixed timer.
- **Changes:** Native edits update only the existing entry's payload, leaving its kind and date intact. Flutter owns the form fields for their full lifecycle and collects values only on validated Save. Cancel discards changes. The production form and its persistence call are exercised by a new Flutter widget test.
- **Tests:** Before the change, the test observed an update payload containing the wrong date and a controller-disposal assertion. Afterward, Flutter 3.41.0 analysis reported no issues and all four unit/widget tests passed. The historical edit kept the saved date and a subsequent Cancel did not overwrite the record. The widget test records storage calls; it is not a SQLite-on-device test.
- **Remote evidence:** `dd4e73d57faf202ea8e281dcdaf45db9097e51d4` and `50b827a86c7efa3c954389e301aa064845f79ea2` each changed one file and their remote blobs matched the tested files. Ten distinct iterations are verified; 005 remains open.
- **Remaining and next:** The connector returned no Android run for the new commit during the immediate check. Verify the Android build and APK artifact when available. Next, verify SQL persistence across restarts and bring native historical calculations into line with the selected day. The live Pages release check had confirmed 009; publication of 010 had not yet matched the local fingerprint at the follow-up check.

## Iteration 012: Calculate native weight progress as of the selected date

- **Requirement and defect:** Selecting a past day still used the newest weigh-in and a seven-day average anchored to the current day, so newer entries could influence historical views.
- **Changes:** Native weight and trend displays use entries on or before the selected date. The average spans that date and the preceding six calendar days, without subtracting elapsed hours across time changes. The recorded history stays editable across dates. Progress shows signed change from starting weight instead of describing a gain as negative weight loss.
- **Tests:** The Flutter date-picker regression failed against the previous app because the historical view still used the latest weigh-in. It passed after the change: the selected-day entry and six-day boundary counted, later and older entries did not enter the seven-day average, and a date before any weigh-in showed the profile start and a genuine empty-average state. Flutter 3.41.0 analysis was clean and all five tests passed.
- **Remote evidence:** `a61151492dd16ffc409df4d8e05bf9fed803f170` and `732377e4d66b1cda20b32a43b235e1a4ac8a1622` each changed one file and matched the tested blobs on main. Eleven distinct iterations are verified.
- **Android build evidence for open iteration 005:** [Actions run 47915707023](https://github.com/Harshil-18-byte/Vital/actions/runs/47915707023) completed the locked build, analysis, tests, debug APK compilation and upload for commit `50b827a86c7efa3c954389e301aa064845f79ea2`. The downloaded artifact archive matched GitHub's SHA-256 digest (`995a7cba71fc7f72fd9dc84c2d89108d3606980723eb603be61563d6d83a2668`). Android SDK tools verified the APK v2 debug signature, package `dev.vitalapp.vital`, launcher activity and APK SHA-256 `54df0c1e2fe69a795fbdfe3f90cddf8bd502ae7dc5c26ac190dab1de7474a89b`. This is a debug build, not a production release or installation test. Device installation, restart/update persistence and 005 remain open.
- **Deployment check and next:** The [first Pages run for 010](https://github.com/Harshil-18-byte/Vital/actions/runs/47915455642) built and uploaded the staged files but could not find the artifact in the deploy step. Requested a failed-job retry; verify the public bytes afterward. Next verify installation/runtime of the APK and continue with native persistence.

## Iteration 013: Restore reliable Pages publication after an upload race

- **Requirement and defect:** The 010 Pages run and its retry each reported a successful upload, but the immediate deployment found no artifact. The Actions API later showed both uploaded records from different attempts under the same name. The previous PWA therefore remained live.
- **Changes:** Separate staging/upload and publication into jobs. Name each upload by run and attempt, pass the exact name and ID between jobs, and verify the exact unexpired artifact from that run is visible before publishing. The deploy job has scoped Actions read, Pages write and identity permissions; the build job does not have publishing permissions. Serialize overlapping publication runs.
- **Tests:** Three Node tests exercised delayed visibility, mismatched or expired results, temporary HTTP failure, an authorization error and an ambiguous result using a local HTTP server. Workflow wiring and JavaScript syntax checked out. Local staging, browser offline/restore/upgrade/historical-edit regressions, 800 engine assertions and recovery boundaries passed.
- **Remote evidence:** `ce566cf20765d7226df21ff8fac5e665a01c0873`, `52ec0a31a5752eff5f81824e5a5f1598fe59e6d8` and `6780823dfd5ee0e365253b6d936e56baf6b9a602` each changed one intended file and matched the tested local blobs. [Pages run 47937918992](https://github.com/Harshil-18-byte/Vital/actions/runs/47937918992) verified the upload, ran the readiness check and deployed successfully. Live HTTPS `app.js` and `sw.js` matched the staged artifacts byte for byte; the published worker fingerprint is `c7dafebc56d4732f8ea01f25dd9bc05eaf1d2821748de41ab3387379ba94cdee`. Twelve distinct iterations are verified.
- **Android follow-up:** [Actions run 47920041321](https://github.com/Harshil-18-byte/Vital/actions/runs/47920041321) successfully built and uploaded the debug APK with the iteration 012 change. Device runtime verification, update persistence and production signing are still open.
- **Next objective:** Install the Android build in an emulator and add a cold-launch SQLite persistence test. The Pages deploy is verified, but Android Chrome PWA installation and hosted offline operation on that browser remain open.

## Iteration 014: Persist the native theme before reporting success

- **Requirement and defect:** The native switch had no accessible label and changed the visible theme before the SQLite write committed. An interrupted or failed write could leave the next launch in a different theme than the last visible state.
- **Changes:** The switch announces the target theme, waits for the transaction before applying it, ignores duplicate taps while saving and reports a failed write. Added a dedicated Android Actions job to install the exact debug artifact into a fresh emulator, open VITAL in airplane mode, toggle the theme, force-stop and relaunch, then reinstall the same signed APK in place and check the preference again. The test refuses a physical device or an emulator with an existing VITAL installation.
- **Verified locally:** Flutter 3.41.0 analysis was clean and all six tests passed. The new widget regression held the transaction open and verified the accessible action remained unchanged until commit. The Python test verified the emulator driver selects visible VITAL controls, and the embedded shell and workflow wiring passed syntax and consistency checks.
- **Remote files:** `f1eb5e8e73ca19ea87e5322cb172b4fc85a9a60a`, `703868328fdd54b315bc650998cb2cc6bdaa1d48`, `2fce64c1523a78b3920fd47d31e47950728f9877`, `edf8636e92ccd0776ab312bd7e842f447e0c9519`, `771c6f6cd669a98e2e2db427508cb594496404cd` each changed one intended file and matched the tested local blobs.
- **Pending release evidence:** [Android Actions run 47941650148](https://github.com/Harshil-18-byte/Vital/actions/runs/47941650148) was in progress at last check. Do not count emulator execution, restart or reinstall until its results are available. The same-APK reinstall check is not a version upgrade, and theme persistence does not verify health record persistence. Keep 014 pending for its runtime objective; the completed count remains twelve.

### Iteration 014 follow-up: resolve the emulator runner's missing adb path

The [first Android runtime run](https://github.com/Harshil-18-byte/Vital/actions/runs/47941650148) compiled and uploaded its APK and installed the emulator system image. It stopped before launching VITAL because the SDK's Platform-Tools directory was not on the runtime runner's PATH. Commit `cf53beedbfb3c5e0c9b167193c11b4767e548db8` adds that directory only after SDK installation and verifies the executable before running the test. The runtime script passed Bash syntax validation, and a command with a clean PATH resolved the genuine Android Debug Bridge from the SDK. [Replacement run 47951425193](https://github.com/Harshil-18-byte/Vital/actions/runs/47951425193) was still building at this check; the runtime objective remains open.

## Iteration 015: Distinguish missing nutrient values from measured zero in the PWA

- **Requirement and defect:** The food form required calories even when users did not know them, and the nutrition screen presented zero identically for no logs and unknown values.
- **Changes:** Accept absent energy rather than forcing a guess. Count known values separately from recorded entries, distinguish no logs, unknown values, actual zero and partial totals, and exclude unknown values from calculations. Do not show remaining calories when logged energy is incomplete. No external nutritional values or sample records were added.
- **Tests:** The new Chromium regression failed against the previous PWA on the misleading empty total. Updated Chromium verified the empty state, retained unknown energy after local entry, distinguished an explicit measured zero, calculated the known serving contribution, withheld the remaining-calories value, and retained the same partial total after offline reload. Existing browser offline and backup regressions, JavaScript syntax, 800 engine assertions and three Pages readiness tests passed.
- **Remote evidence:** `bd75c9c1b2532edcd7664fa73f2d1c4d84da2ee3`, `373a295031f99c1acbc364a80145081a3290eb39`, `9b75d4ba553f29f1096a84210aff4ff21c9e64d6` each changed one intended file and their blobs matched tested bytes. Thirteen iterations are verified, excluding open 005 and 014.
- **Next objective:** Verify the updated production PWA and the Android runtime job, then apply the same unknown-nutrient handling in Flutter.

### Iterations 014 and 015: release and runtime evidence

[Android run 47951425193](https://github.com/Harshil-18-byte/Vital/actions/runs/47951425193) passed both jobs. The Android 35 emulator installed the exact compiled debug APK, opened VITAL in airplane mode, saved the dark theme, retained it after a force-stop and cold relaunch, and retained it after same-version in-place reinstallation. This closes 014. The test covers one SQLite preference, not a health record, device reboot, a version-changing upgrade, or a physical device. Public HTTPS `app.js` and `sw.js` also matched iteration 015's staged release exactly (fingerprint `497fa0e48a29471233543e11bab9e83a7e1ff04c81d7e5524b1a3f9ea91dca8f`).

## Iteration 016: Keep unknown nutrient values distinct in Android

- **Requirement and defect:** The Android food diary required users to enter every nutrient and presented missing intake as zero. It also displayed a calorie remainder regardless of missing energy.
- **Changes:** Food diary records can store unknown nutrient fields as null; serving amount is still required. Daily totals track valid known values separately from the number of entries, show unknown/partial states, and suppress a calculated calorie remainder and progress bar for incomplete energy. Native backup parsing accepts null for those food-diary nutrient fields. Catalog and recipe rules are unchanged.
- **Tests:** Flutter analysis and all nine tests passed. The new widget test opened the actual native food form, saved a record with absent energy, verified the storage call retained null and checked both the Food screen and Home dashboard. Unit tests covered true zero, unknown, empty days, serving conversion and invalid inputs. This is not an Android SQLite restore/runtime test for the new food flow.
- **Remote:** `f6ab6b6724406f7dd52a6c9c116789964793a284`, `6b6de0449cb9a1baa4144a6f8891d7e38c54a737`, `e16f1cef7c2d8ade78e9480ef3c3d522345fac79` each changed exactly one file and matched the tested blobs on main. Fifteen distinct iterations are verified; 005 is not counted separately.
- **Next:** Extend the Android runtime check to a health log and a version-changing install, then verify the hosted PWA install and offline on Android Chrome.

## Iteration 017: Test a real Android package version increase

- **Requirement and verification gap:** The successful 014 test reinstalled the same APK. It did not prove Android accepted a higher version or retained the SQLite preference through that update.
- **Changes:** Build a temporary second debug APK with the same package and key but an incremented Android version code. Verify the emulator's installed version before and after the in-place update, then reopen offline and check the previously saved theme. Keep the candidate separate from the ordinary downloadable debug artifact.
- **Verified locally:** Both Python driver tests, the Android version-code extraction, workflow artifact wiring and shell syntax passed. [Iteration 016 Android run](https://github.com/Harshil-18-byte/Vital/actions/runs/47964640268) also completed successfully.
- **Remote files:** `25abbdc1439ac183c8f974b30607197b98973a59`, `9d995c5d07b9481a620310ca0269f6bfdae2ebdc`, `9fcc9b2077deb70bc329968d02362609b35fb000` each changed one file and matched the local tested blobs.
- **Pending runtime evidence:** [Upgrade test run 47973867703](https://github.com/Harshil-18-byte/Vital/actions/runs/47973867703) was in progress at this check. Count remains fifteen until the emulator result is verified. This upgrades the package, not the SQLite schema. A real health record and physical Android Chrome installation still need their own tests.

### Iteration 017: Android runtime outcome

[Run 47973867703](https://github.com/Harshil-18-byte/Vital/actions/runs/47973867703) built both APKs and passed the emulator job. Android reported a package version-code change from 1 to 2; the saved dark theme remained available after reopening offline. This closes iteration 017 (sixteen verified total). It did not exercise a database-schema migration or a health record.

## Iteration 018: Verify a user-entered Android weigh-in across upgrades

- **Requirement and gap:** The Android upgrade smoke covered the theme but did not enter or verify a health record. The native form had no stable identifier usable by an external accessibility-driven test.
- **Changes:** Add stable identifiers to native form fields without replacing their visible labels. The Android emulator smoke now attempts to fill the real first-run profile, enter a weigh-in through the Progress UI, and check the same weight after upgrading the actual APK while offline. Synthetic input is confined to the isolated test emulator.
- **Verified locally:** Flutter analysis and all nine tests passed, including the weight-edit form identifier. All three Python tests passed; the new test covers identifier matching and multiline accessibility text. No Android health-record persistence is claimed from these checks.
- **Remote files:** `a52ead70f38aa1a100afd0e73e57c06bda34babb`, `6bb93e5c15fd7a94ac01124d739e6c24364a888c`, `af8af0f02052b01e0b18dabda3a2541aaa7a8e34`, `11280c7f43f9c1e4927541da981a2c126534e4c9` each changed one intended file and matched tested bytes.
- **Pending:** [Run 47980090329](https://github.com/Harshil-18-byte/Vital/actions/runs/47980090329) was in progress and 018 remains uncounted. Verify the Android end-to-end result, then check Chrome install and offline launch on Android.

### Iteration 018: First Android UI run and retry

The [first weigh-in job](https://github.com/Harshil-18-byte/Vital/actions/runs/47980090329) built both APKs and passed installation, same-version reinstall and the offline theme restart. It could not find the Progress control after attempting setup, so no weigh-in was verified. Verified file-specific commits `40629022784d5fd7d9210939410fdd2a28c0c4f2`, `74e7b86f3ba4a99cae172cd7d1a2a08d42bffa04`, `e691bc725acddd4058015bbc2601efa44a10221c` add a stable Progress identifier, test it in Flutter, and give the isolated emulator a taller viewport and useful failure diagnostics. Flutter analysis and all nine tests passed. [Replacement run 47987133557](https://github.com/Harshil-18-byte/Vital/actions/runs/47987133557) is pending. Keep 018 uncounted.

## Iteration 019: Reuse saved barcode labels offline

- **Requirement and defect:** The packaged-food lookup always sent a request to Open Food Facts even if the user had already saved that barcode in their local catalog. The barcode entry path therefore failed offline.
- **Changes:** Trim the entered barcode and use a matching saved catalog label directly to open the serving form. Only an uncached lookup contacts the existing external source. No reference values were fabricated.
- **Tests:** Chromium saved a test label locally, reopened the app offline, entered its barcode, logged a serving from the matched label, and confirmed the expected known contribution without any Open Food Facts request. Other Chromium regressions, all calculation assertions, the Pages artifact tests and JavaScript syntax checks passed.
- **Remote:** `6c6be46fd8271b26dab106c814777d405b05224b`, `72a15f8997d90ad2eb456e79fd7abd5c508889d4`, `bfa23fcccbe896095dc8c909940838323fe5a125` each changed one file and matched the verified local blobs. Seventeen distinct iterations are verified; 018 is pending and 005 is not counted separately.
- **Next:** Verify this PWA deployment and the Android weigh-in retry. Android Chrome installation and offline launch remain open.

### Iterations 018 and 019: Verified outcomes

[Android run 47987133557](https://github.com/Harshil-18-byte/Vital/actions/runs/47987133557) built both APKs and passed the full Android runtime check. It opened VITAL in airplane mode, entered a profile and weigh-in through the app UI, upgraded Android package version 1 to 2, then reopened offline and confirmed the same recorded weight and theme. This closes 018. It is emulator evidence, not a physical-device test or database-schema migration. The deployed HTTPS `app.js` byte-matched the tested 019 commit, confirming offline saved-barcode lookup is published.

## Iteration 020: Let eligible browsers open the VITAL installation prompt in-app

- **Requirement and gap:** The PWA had a manifest but no discoverable in-app control for browsers that offer a native install prompt.
- **Changes:** The header shows Install VITAL only while a usable browser prompt is available. Consumes each prompt once, hides the control after installation, and announces prompt errors without blocking the app. It does not claim install success from a click or attempt it without the user.
- **Tests:** Chromium exercised the real app UI with controlled browser lifecycle events: unavailable prompt, single use, dismissal, prompt error, and installed state. The browser offline, nutrition, saved-barcode, backup and update regressions, Pages artifact tests, calculation assertions and syntax checks passed. These lifecycle tests do not substitute for native Android Chrome installation.
- **Remote:** `94e7f4b88b276c46ebd20cd5e42587c02326b078`, `20c1bbd6bc240c172a7c35bf01176732ecaef50b`, `0be4feb6f20f6d20f0a6e907af2edcec76d68e82`, `bd17ac5ff2e74a336f8bd1e072c5786ddf42b6aa`, `1a29dbb3eaf74430d1fb9a21fe0c74d412300b96` each changed one file and matched verified local bytes. Nineteen distinct iterations are verified; 005 is not counted separately.
- **Next:** Confirm publication of the new install control, then verify the standalone PWA on Android Chrome and add an actual SQLite reboot/backup test.

### Iteration 020: Live install control

The public HTTPS `index.html`, `app.js` and `sw.js` byte-matched the staged build, fingerprint `a65d5b63e7786d682ce72b4e9e564bc6b59e861895e7fa38edf149ee0d8770ca`. The PWA install control is deployed. A real standalone install on Android Chrome is still unverified.

## Iteration 021: Recover from Android read failures and verify a full device reboot

- **Requirement and defect:** A native record read failure could leave a loading indicator indefinitely. Earlier runtime tests confirmed app-process restart and package upgrade, but not persistence through an Android device reboot.
- **Changes:** Show a local-record read error with a retry action instead of treating unreadable records as empty or keeping the spinner. Extend the pristine-device emulator test to verify a new Android boot marker, airplane mode, and the same weigh-in and theme after reboot.
- **Local tests:** Flutter analysis and all ten tests passed. The new widget regression made the first native read fail and verified retry succeeded without incorrectly starting onboarding. The Android driver syntax and its three Python tests also passed.
- **Remote:** `3cb93bb1f294f87302c0f7a9e27e35d0f7f40652`, `dee2b032a2d137a5f1e31245b87147a4d0bd7c9a`, `c784486aa6b75b549c4cf5857519e62fa07174ad` each changed exactly one file and matched local tested bytes.
- **Pending:** [Android run 48004480751](https://github.com/Harshil-18-byte/Vital/actions/runs/48004480751) has not yet verified the full reboot. Nineteen iterations remain counted, excluding 005 and the pending full objective for 021. After checking runtime evidence, verify standalone Chrome and proceed to actual backup restoration tests.

### Iteration 021: Cold-launch test correction

[Android run 48004480751](https://github.com/Harshil-18-byte/Vital/actions/runs/48004480751) passed build and Flutter tests but did not reach the reboot. The first `am start -W` timed out waiting for a window draw. The runtime driver now uses the launch request result and independently requires the expected VITAL UI before declaring success; unexpected launch errors still fail, and a missing control includes emulator crash diagnostics. All five Python tests passed. Remote one-file commits `5b95e25afe1264016a22b0668a34903711511171` and `0db2feeec57ab8494c0be0770e912925f3f7982b` matched verified blobs. [Android run 48013501418](https://github.com/Harshil-18-byte/Vital/actions/runs/48013501418) is rerunning the offline upgrade and reboot. This correction remains part of 021 and is not counted as a separate iteration.

## Iteration 022: Validate native backups before replacing existing records

- **Requirement and defect:** Android asked for destructive restore confirmation before validating individual records. Malformed data could fail late, after creating temporary photos.
- **Changes:** Validate the complete selected file before asking for confirmation, show the number of records to be restored, and check file version, record shapes, strict dates, field types, singleton duplicates, and base64 photo data. Preserve unknown nutrient values and legitimate repeated weigh-ins. Keep the SQLite replacement transactional and catch temporary-photo cleanup errors separately.
- **Tests:** Flutter analysis and all 13 tests passed. New tests exercised valid nullable nutrients, repeated weigh-ins, leap dates, invalid dates and types, duplicate themes, unknown kinds, malformed JSON, unsupported versions, and invalid photo encoding.
- **Remote:** `d0be2ff8bbda314fd77f7fd722528b0c54a49604` changes `VITAL/lib/main.dart`; `b724c1d786407d966fa1f451bd6fd7cf6df1d39d` adds `VITAL/test/backup_validation_test.dart`. Both single-file commits were verified against the local blobs.
- **Pending:** [Android run 48013559744](https://github.com/Harshil-18-byte/Vital/actions/runs/48013559744) is building the new sources. Next, verify an actual offline backup restoration and restart with Android SQLite, including rejection without replacing records. Encrypted backups, image-content validation, and Android Chrome standalone install are still open. Nineteen iterations are verified as of this check; 021 and 022 are pending their runtime evidence.

### Iterations 021 and 022: Emulator test correction and backup round-trip coverage

- [Android run 48013501418](https://github.com/Harshil-18-byte/Vital/actions/runs/48013501418) and [run 48013559744](https://github.com/Harshil-18-byte/Vital/actions/runs/48013559744) built both APKs and passed Flutter tests. Both runtime jobs stopped at the first launcher check when a transient missing or incomplete UI hierarchy was parsed as XML. Neither verified a reboot or restore.
- The driver now waits for a valid Android UI hierarchy and keeps activity and crash diagnostics on failure. It also exports a backup through the Android app, confirms the export contains the actual test weigh-in, logs a later weigh-in, then uses the native file picker to test rejection of an invalid backup and successful offline restoration followed by a full app-process restart. The test is restricted to a clean dedicated emulator and does not share health data with a third party.
- Eight Python tests passed. The exact one-file driver and test commits `3a68f9b2526f2027751d2167656a052c427b02a6` and `9c7a115dab97d83c97419ba57abc02c1d1882582` were verified. The restarted [Android run 48018166775](https://github.com/Harshil-18-byte/Vital/actions/runs/48018166775) is pending. The two iterations still require runtime evidence and are not counted here.

## Iteration 023: Prevent partial IndexedDB writes when an operation fails

- **Requirement and defect:** A local write callback could fail after changing IndexedDB but before completion, leaving a partially applied operation. This matters when a restore clears existing records before adding replacements.
- **Changes:** Explicitly abort on a callback failure and wait for completion or rollback before reporting the result. Return the original error without leaving an unhandled rejection.
- **Tests:** Real offline Chromium injected two failures after clearing the store: a callback exception and a duplicate-key request. In both cases every original record remained unchanged. The full PWA offline, update, and backup suite detected no page errors. The 800 calculation assertions, recovery boundaries, three Pages artifact tests, and JavaScript syntax checks also passed.
- **Remote:** `381febabc0333dbfc30bf3a45aaff53da7ea79ee` changes `web/app.js` and `6ee8abbf298d2307af8d257109e95777586ebf04` changes `tests/pwa-offline.cjs`. Both one-file commits matched verified local blobs. Twenty distinct iterations have verified source and tests; 005, 021 and 022 are not counted separately at this point.
- **Next:** Confirm the deployed PWA bytes match this release and verify native reboot and backup restoration on Android. Android Chrome installation and encrypted backups are still open.

### Iteration 023: Verified on the live PWA

[Web regression run 48018303442](https://github.com/Harshil-18-byte/Vital/actions/runs/48018303442) and [Pages run 48018303555](https://github.com/Harshil-18-byte/Vital/actions/runs/48018303555) succeeded. The public HTTPS `app.js`, `index.html`, and `sw.js` byte-matched the tested release, fingerprint `deb803202b98d37f6f0f71a2102e242778177cf4957d5f1483aff56b0855b6ca`.

### Iterations 021 and 022: Android theme-control readiness

[Android run 48018166775](https://github.com/Harshil-18-byte/Vital/actions/runs/48018166775) built both APKs. The runtime reached VITAL onboarding but the first theme action did not take effect, so it did not reach the reboot or restore steps. The native UI was announcing the theme action while the saved theme read could still be pending and the button was disabled. It now announces a loading state until the control is actionable. Flutter analysis and all 14 tests passed, including a delayed local-storage read. Remote single-file commits `86d635d3e50a40010afd2f686b78b76657fc38f8` and `b9454b5e94cab556a0c068232d31d74b03b0a5fd` matched the tested blobs. [Android run 48027127800](https://github.com/Harshil-18-byte/Vital/actions/runs/48027127800) is rechecking the full flow. Neither iteration is counted yet.

## Iteration 024: Passphrase-protect PWA backups offline

- **Requirement and gap:** PWA exports contained readable personal records and VITAL did not support an encrypted backup.
- **Changes:** Add masked passphrase creation and confirmation, local AES-256-GCM encryption with per-export random salt and IV, and passphrase-based restore. Validate the decrypted backup before any destructive confirmation. Plaintext imports remain supported and the UI warns that plaintext exports contain readable records. New `SECURITY.md` documents the envelope, security boundaries, and limitations.
- **Tests:** Real offline Chromium exported and restored a passphrase-protected backup after editing a record. It refused mismatched confirmation, an incorrect passphrase, and modified ciphertext. The original records remained after rejection; the successful restore survived a reload. Existing offline, update and plaintext backup regressions passed, along with calculation, Pages artifact, syntax checks, and [web CI 48027127530](https://github.com/Harshil-18-byte/Vital/actions/runs/48027127530).
- **Remote:** `f981e2e305f4313c007253e0d113d9e82d89e780` changes `web/app.js`, `22df29fffa8bd57124d1f6d1d3bb5b7673e95706` changes the offline browser tests, and `de19353b53422191f8692fe203d4cf956ece903f` adds `SECURITY.md`. Each single-file commit matched the tested blob. Twenty-one distinct iterations are verified; 005, 021 and 022 are not counted separately.
- **Next:** Match the [Pages release 48027127654](https://github.com/Harshil-18-byte/Vital/actions/runs/48027127654) to the tested assets. Native encrypted backups, on-device installation in Android Chrome, and real Android reboot and restore verification are open.

### Iteration 024: Encrypted backups verified live

[Pages run 48027127654](https://github.com/Harshil-18-byte/Vital/actions/runs/48027127654) succeeded. The public HTTPS `app.js`, `index.html`, and `sw.js` byte-matched the tested release, fingerprint `7a4f05f5bbb80a4cf1dfadc5d4fdf8fe5fbaf97813623700dc73721286ceec98`.
