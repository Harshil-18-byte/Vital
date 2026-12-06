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
