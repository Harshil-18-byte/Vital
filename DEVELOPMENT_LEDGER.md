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

## Iteration 004: Native compile baseline (in progress)

- **Defect found:** Dart 3.11 could not parse the Flutter onboarding layout because its outer Center widget was missing a closing parenthesis.
- **Repair:** `VITAL/lib/main.dart` now parses, along with all other native source and current tests. The targeted repair is on `main` in `c633916e363fe3872a44a580d25531383ca6e35c`.
- **Verification still required:** Flutter analysis and test execution, native project build and runtime acceptance are not yet verified. This in-progress entry does not count as a completed iteration.
