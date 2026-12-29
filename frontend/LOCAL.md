# FitCheck-AI local frontend

From the repository root in VS Code, run `node frontend/serve.mjs`. Open http://127.0.0.1:4173/ on the same device. Stop with Ctrl+C. No package installation or backend is needed. Tested with Node 26 on Windows and installed Chrome. The server binds only to loopback. Phone-sized layout tests do not make this a phone installation.

## Offline use and installation

Open the root URL online first and wait for **Ready offline**. Use the browser install option where offered (often Install app or Add to Home Screen). On iOS, look in Safari's Share menu. Browser support, prompts, storage quotas and private browsing behavior vary. Test by reopening with the server stopped after the first successful load. Imports from the web still need a connection. Normal offline use includes local photos, saved-page imports, recommendations and favorites.

Service workers require a secure context, normally HTTPS or a trusted loopback origin such as localhost. A phone's localhost refers to the phone. This desktop server is loopback-only. To use a separate phone, a trusted HTTPS origin serving the app at the site root or an equivalent local server on that device is needed. No endpoint was published. Plain HTTP from a laptop LAN address generally cannot provide the installable offline experience. A new device, browser profile, installed web app container or origin (including hostname or port changes) can have a separate empty store. There is no automatic migration.

The service worker precaches only the ten exact shell paths listed in `sw.js`. It ignores other requests, including shop links. IndexedDB keeps the existing database name, version and structure. To update the app, bump the worker's version with each shell change, serve the complete new set, then close all old app windows after the update downloads and reopen. Activation retires older FitCheck shell caches only. Clearing site storage can still erase everything.

## Profiles and personal color

Select the profile name at the top right. **Create profile** offers an optional centered face photo. A supported touch device may offer **Take selfie**. Existing profiles have **Change photo** and **Remove photo** actions. Press **Save profile** to apply them. This is a local profile, without login or access control. The last profile name stays in localStorage. IndexedDB stores a cropped 256 × 256 JPEG and a swatch in that profile. Other users of the same browser profile can see them.

The browser uses face bounds if the native FaceDetector API is available, otherwise the centered square. It takes median color samples at expected cheek and forehead positions, then selects the nearest of seven swatches. It cannot check the presence or alignment of a face reliably. Shadows, filters, makeup, backgrounds and other objects affect the estimate. Tap a cheek to resample or choose a swatch manually. **Style me** starts with the profile swatch and high contrast, both editable. Off or No preference skips this ranking signal. Removing the photo clears the profile estimate. Saved outfits retain their historical preferences, never a copy of the portrait.

## Outfit images

Select **View & export** on any recommendation or saved look to create a 2048 × 2560 portrait board. The browser draws your actual garment photos, category labels, occasion, style, weather and color palette, even offline. **Download PNG** saves the result using your device's download controls. Neither face nor skin swatch is placed on the board. Export resolution does not restore detail missing from a source photo.

Outfit boards show actual resized wardrobe photos, including offline. No avatar or try-on is used. **GPT Image illustration** is an optional paid interpretation of category and color labels. Garment type, print and design can differ. No images, item names, URLs, user ID, face, swatch or other preferences are part of the OpenAI request. The service receives a fixed flat-lay prompt with the approved labels.

1. For normal offline use, start the server without flags. This keeps generation disabled and hides the paid controls.
2. To enable the optional feature, supply OPENAI_API_KEY only in the server environment through your normal secret manager. Never put the key in frontend code, a browser field or Git. Start `node frontend/serve.mjs --images` on loopback with an account that has image access and billing. Restart without the flag to disable it.
3. Open a recommendation or favorite, expand **GPT Image illustration**, choose **Generate illustration** and check the labels before confirming. Each confirmation can incur a charge, including regenerations. The server sends one [Images API](https://developers.openai.com/api/reference/resources/images/methods/generate/) request with gpt-image-2.5-sunburst at 2048 × 2048 and maximum quality. Check your account's pricing before confirming. The [DALL·E endpoints were retired](https://developers.openai.com/api/docs/deprecations/).
4. Save the look to keep the generated preview on device. Generating on a favorite updates that saved preview. Changing a piece's color clears affected illustrations. The worker never caches generation requests. The image service requires an internet connection and the configured local server. Browser tests use synthetic image responses and do not verify a paid call or live model access.

## Shopping links

Choose **Add clothing**, enter a public HTTP(S) product or direct photo URL and press **Import from link**. The browser contacts the retailer and possibly a separate image host. They can see your IP, requested URLs and browser origin. No credentials, cookies, referrer or wardrobe photos are sent. Avoid private or signed links. The running app has no shopping proxy. Both responses need CORS permission when cross-origin. Redirects, mixed content, authentication, bot protection and script-only pages can prevent imports. Use a saved .mhtml page or local upload instead.

The importer reads Product JSON-LD, Open Graph or Twitter metadata from inert HTML. Text hints in metadata and filenames suggest a category, including Shoes and Accessory. A clear match automatically saves a new piece with its source link. Tap a card to correct mistakes. The browser checks streamed and declared sizes, image type, signature and decode. Limits are 12 seconds per fetch, 1 MiB HTML and 12 MiB per downloaded photo. The 40-megapixel check happens after decode.

## Try it

1. Choose **My closet** to create or switch local closets. The last active closet opens after a reload when browser storage is available. These are independent collections, without passwords or access control. For privacy on a shared device, use separate browser or OS profiles.
2. Add a dress or a top and bottom. Choose a photo or paste a bitmap into the dialog. The browser resizes to at most 1600 pixels on the longest side for new uploads and stores JPEG. Center the garment and verify the nearest palette color estimated from the central square. Patterns, backgrounds and lighting can skew it. Choose category, occasion, style and weather yourself.
3. Optionally enter an HTTP(S) source link before choosing a saved MHTML page. The app checks direct links against embedded Content-Location headers. If the link matches Snapshot-Content-Location, it can suggest an embedded image matching og:image or twitter:image metadata in plain or quoted-printable HTML. Confirm the photo manually. Archive matching is entirely local. The parser supports a subset of MHTML, up to 30 MB and 60 distinct base64 JPEG, PNG, WebP or AVIF images. Missing assets, redirects, variant URLs and unsupported archives may prevent suggestions. Use a screenshot or local image instead. Avoid private or signed source links because the full URL is stored locally.
4. Search by name, color, category and tags. Tap a wardrobe card to edit or delete. Choose **Style this piece** to use that saved item in every recommendation, or choose a starting item in **Build around**. If you have unsaved edits, save them first. A category change or deletion asks before removing affected favorites. Other changes update saved looks and explanations.
5. **Style me** ranks up to ten unique combinations. Every look requires a dress or a top and bottom. Footwear and one accessory are suggested from your own pieces if present. Uncheck either option to exclude it. Repeating a base color earns four points per finishing piece and other neutral pairings earn two. Cold and rainy requests include a layer when available. Weather is entered manually. Tags describe preferences and do not guarantee weather protection. The board displays the selected photos with a reason for each finishing piece.
6. Save a look to review it with its preferences. Data stays in IndexedDB for this browser profile and origin. Clearing site data, private browsing or browser eviction can remove it. There is no sync or backup. Saving rewrites the current closet. High-resolution uploads use more browser storage than earlier versions. Existing photos are unchanged.

## Scoring

The recommender keeps up to 64 candidates at each stage (core outfit, weather layer and footwear), then picks the strongest available accessory per candidate. This limits work in a large wardrobe, though pruning can miss a combination that would have scored higher with later additions. If several results use the same dress or top and bottom, distinct bases appear before shoe or layer variations. A selected starting piece is required, even if it is a layer in mild weather.

Occasion contributes up to 40 points, style 25 and weather 25. Each active criterion averages full credit for a matching item, half for a flexible item and zero for a mismatch. A palette with at most one non-neutral color gets 10 points, two get 5, more get zero. An optional profile or manually selected skin swatch plus high or low contrast preference contributes up to 15 points based on the brightness difference from the outer upper garment. These weights are design choices, without validation against user ratings.

## MCN assessment

The local file `frontend/models/mcn/model_train_relation_vse_type_cond_scales.pth` is 121,910,355 bytes (116.3 MiB). Its SHA-256 is `659920c6fa47141b88bdb56d78929ea240e9e4beb990f3ccc8661576c32e86e8`. This identifies the local bytes only. No trusted upstream digest was available.

**Evidence.** Inspection was limited to hashing and reading raw strings and byte patterns in the first 128 KiB. No pickle or tensor deserialization, research code, model conversion or inference was performed. Public search and GitHub requests failed, so the source revision, authorship, license and preprocessing contract remain unverified. No license accompanied the local file. Do not distribute it or assume permission for commercial use.

- The protocol-2 header and torch._utils, _rebuild_tensor_v2, FloatStorage and cuda:0 strings suggest a legacy PyTorch checkpoint with GPU storage tags. These do not establish a CUDA requirement or a particular Python or PyTorch version.
- The cnn.layer1 through layer4 keys show 3, 4, 6 and 3 blocks with bottleneck convolution names, consistent with ResNet-50. Nearby byte sequences suggest a 64 × 3 × 7 × 7 first convolution and 1000 × 2048 projection. This supports three-channel images, without establishing RGB/BGR order or pixel dimensions.
- masks_l1, masks_l2, masks_l3 and masks appear to contain 15 rows at widths 256, 512, 1024 and 1000. The two predictor weights suggest 60 → 60 → 1, consistent with four scales of 15 comparisons and a scalar compatibility output. The exact comparison function, output activation and meaning of the score are unknown. The image_embedding and sem_embedding keys suggest visual-semantic training. They do not prove that text is required at inference.
- **Missing input contract.** Verify outfit slot count and order, category mapping, missing-item representation, batch layout, resize/crop and background handling, channel order, pixel scaling and normalization, and any vocabulary or text inputs. Do not derive slots from 15 alone or assume standard ImageNet transforms.
- **Before any mobile trial.** Obtain the matching audited source, provenance, license for code and weights, known test vectors and an authenticated safe tensor export. Only after separate approval, validate in isolation, select a supported mobile or browser runtime, check operator availability and parity with reference scores, then benchmark download size, peak memory, latency, battery and accuracy on target devices. Check quantization effects and reranking quality against the local rules on user-rated outfits.

The worker and server exclude the model. The app uses only local rules. A validated MCN could rerank eligible combinations, while wardrobe constraints, occasion, weather, personal contrast and explanations remain separate.

## Tests

- `node --test frontend/import.test.mjs` covers request policy, signature and type checks, stream limits, blocked requests and timeouts.
- `node frontend/offline-test.mjs` uses a synthetic cross-origin shop with CORS. It checks a blocked request, direct image, inert product metadata, automatic saving, the shell allowlist, and profile, photo and favorite persistence after taking the app server offline. The optional --live flag contacts an actual shop and is subject to its CORS policy.
- `node --test frontend/personalization.test.mjs` covers accessory and shoe ranking, color sampling, strict generation labels, the disabled state and mocked OpenAI requests.
- `node --test frontend/stylist.test.mjs` exercises ranking, references, archive handling and the server allowlist.
- `node frontend/browser-test.mjs` runs the synthetic browser flow at 390 and 1280 CSS pixels in disposable profiles using the installed Windows Chrome path. The test-only server embeds the app in a same-origin frame. Normal serving disallows frames and excludes test scripts.
