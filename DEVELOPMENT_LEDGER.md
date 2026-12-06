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
