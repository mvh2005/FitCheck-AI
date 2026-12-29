# FitCheck-AI

Organize clothing photos, build outfit boards and save looks in a local browser wardrobe.

## Run locally

From the repository root, run `node frontend/serve.mjs` and open [FitCheck](http://127.0.0.1:4173/) on the same device. No package installation is required. Tested with Node 26 and desktop Chrome.

Wardrobes live in IndexedDB for this browser profile and origin. Clearing site data can erase them. Browser link imports depend on retailer CORS permissions. Optional online illustration generation is disabled by default.

See [the local guide](frontend/LOCAL.md) for offline setup, privacy, limitations and browser tests.

## Test

```sh
node --test frontend/import.test.mjs frontend/personalization.test.mjs frontend/stylist.test.mjs
node frontend/browser-test.mjs
node frontend/offline-test.mjs
```

The browser tests use disposable profiles and the Windows Chrome installation path.
