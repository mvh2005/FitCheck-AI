# FitCheck-AI

FitCheck-AI helps you choose outfits from clothes you already own. Add photos to a digital wardrobe, pick an occasion and see ranked outfit boards with an explanation for each suggestion. You can save favorites and export a board as a PNG.

## Quick start

From the repository root, run the local Node.js server. No package installation is required.

```sh
node frontend/serve.mjs
```

Open [FitCheck](http://127.0.0.1:4173/) on the same device. Tested with Node 26 and desktop Chrome.

1. In **Wardrobe**, choose **Add clothing**. Upload a photo, check the color and category, and save the piece. Start with a top and bottom or a dress.
2. Open **Style me**, choose your occasion, style and weather, then select **Find outfits**. For example, try Work, Classic and Cold to see combinations with a layer if you own one.
3. Choose **Save outfit** to revisit a look under **Saved**, or **View & export** to download its photo board.

## How it works

| Feature | Implementation |
| --- | --- |
| Clothing photos | [Canvas processing](frontend/closet.mjs) resizes photos and matches the average center color to the nearest wardrobe swatch. |
| Product links | [The importer](frontend/import.mjs) reads product metadata or a direct image and suggests a category from garment words in the title, category or URL. |
| Outfit ranking | [Local JavaScript rules](frontend/stylist.mjs) score combinations by occasion (up to 40 points), style (25), weather (25) and color palette (10). Optional contrast, footwear and accessories can add points. |
| Offline storage | IndexedDB keeps photos, profiles and saved looks in the current browser. A [service worker](frontend/sw.js) caches the app so you can use your wardrobe offline after setup. |

**Link imports** require an internet connection. Paste a public URL and press **Import from link**. The browser needs cross-origin permission (CORS) from the shop and image host. Links from Myntra, Amazon India and Flipkart can fail. You can still upload a photo directly.

**Privacy** — Clearing site data can erase the wardrobe. Optional online illustration generation is off by default. See the [local guide](frontend/LOCAL.md) for offline setup, privacy and limitations.

## Test

```sh
node --test frontend/import.test.mjs frontend/personalization.test.mjs frontend/stylist.test.mjs
node frontend/browser-test.mjs
node frontend/offline-test.mjs
```

The browser tests use disposable profiles and the Windows Chrome installation path.
