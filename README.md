# Worthington Online Nutrition Menu

A public, searchable product menu for browsing food products, viewing product images, and finding nutrition information. Product records and manually entered nutrition tables are stored in Firebase Realtime Database, so updates made in the Product Manager appear on the menu without editing or redeploying a static product list.

The deployed site is intentionally a browser-based static application: Firebase Hosting serves the files, Firebase Authentication signs in editors, and the Firebase Realtime Database stores live menu data. It does not need the Express server or Firebase Cloud Functions to serve the production site. This keeps the deployed architecture compatible with Firebase's Spark (no-cost) plan, subject to Firebase's current free-tier quotas and policies.

## What the site is for

The site addresses a practical information problem: people need a simple place to look up foods on a menu and then find the nutrition information for the exact product. It brings a searchable product list, product images, manually curated nutrition labels, and links to FatSecret together in one page.

It also provides an editor workflow so a site maintainer can add or remove products, update expiry dates, supply a better image, and create or remove a manual nutrition table. The shared database - not a checked-in JSON catalogue - is the live source of products.

### What visitors can do

- Browse the current product list and search products by name.
- Open a product card to see its name, brand, and image.
- View an in-site nutrition facts table when an editor has entered and saved a manual table for that product.
- Open the product's known FatSecret page, or search FatSecret using the product title when no known product page is available.
- See images already stored with the product or images found through Open Food Facts when the product has no uploaded image.

### What editors can do

- Sign in to the Product Manager using Firebase Authentication Email/Password.
- Add or replace a product using its UPC/barcode and optional name and brand.
- Scan a barcode on supported devices, or type the UPC manually.
- Set or clear a product expiry date.
- Upload a product-specific image from its row in the saved-products list.
- Enter or edit a manual nutrition facts table from a product's nutrition view.
- Remove a saved manual nutrition table and switch that product back to its FatSecret page/search.
- Delete a product from the menu.

## Visitor guide

1. Open the hosted site.
2. Type part of a product name into the search box. The list filters as you type.
3. Select a product card to open its details.
4. Select **View Nutrition Facts**.
   - If the product has a manual nutrition table saved by an editor, the table is shown in the popup.
    - The manual table also includes a FatSecret link beneath it for a second reference.
   - If there is no manual table, the browser opens the product's known FatSecret page, or searches FatSecret by the product title.
5. Close the product popup to return to the menu.

The site does not fabricate a nutrition table when none has been manually verified. The external FatSecret page/search is the fallback for products without a saved manual table.

## Editor guide

### Sign in

1. Select the floating **+** Product Manager button.
2. Enter the Firebase Authentication email and password for the editor account.
3. If entering a username instead of an email, the page appends `@worthingtonnutrition.com`. This only works if that exact email is the account's Firebase Authentication email.
4. The Product Manager opens after Firebase confirms the sign-in.

Enable **Email/Password** in Firebase Authentication and create the editor account in Firebase Console. The page has no public account-registration form and does not contain editor passwords. Never put a password in source code or commit it to the repository.

### Add a product

1. In the Product Manager, enter a UPC/barcode. Product name and brand are optional.
2. Select **Add**. On supported browsers, **Scan** can use the camera; if barcode detection is unavailable, the page asks for the code instead.
3. If that UPC is already present, confirm whether to replace it. Choosing **No** cancels the add; choosing **Yes** updates the existing product record.
4. The site saves the product into Realtime Database and tries Open Food Facts for product metadata and images. If metadata is unavailable, the record can still use the name/brand provided by the editor.

UPC is the stable product key. Use the same barcode for later edits so that the change applies to the existing product rather than creating a second entry.

### Upload or replace an image

Each saved-product row has an **Upload image** button.

1. Choose an image file. It must be an image and no larger than 12 MB before resizing.
2. The browser resizes it to at most 640 pixels on the longest side and encodes it as JPEG.
3. The compressed image is limited to 350 KB.
4. The editor must be signed in. The image is saved with the product in Realtime Database and displayed on the current page.

Custom uploads are stored separately from the main product record at `/productImages/<UPC>` so downloading the product list does not also download every image's base64 data. If database rules disallow that separate location but allow writes to the product record, the upload code falls back to the product's `/mappings/<UPC>` record. Older uploaded images that were embedded directly in product mappings are moved to `/productImages/<UPC>` when an editor opens the Product Manager after the migration code is deployed.

### Enter or edit manual nutrition

1. Sign in through the Product Manager.
2. Open the product card and choose **View Nutrition Facts**. In editor mode, the nutrition choices are shown.
3. Choose **Enter Nutrition Manually**.
4. Enter the serving description and any nutrient values you have verified, then choose one of the save options:
  - **Save and show table** stores the table and makes it the in-site nutrition display for visitors.
  - **Save for later; use FatSecret** stores the values for editors but leaves the product in FatSecret-link mode for visitors.
5. A table saved for later is kept in `saved_manual_nutrition`. It is not shown to visitors until an editor chooses **Use saved table on the site**. Editors can reopen and revise the saved values from the nutrition choices.

An active in-site table is stored in the UPC's Realtime Database mapping and marked with `nutrition_source: "manual"`. Saving a later-only table removes the active marker and `servings` field while preserving the saved values separately.

Manual values include calories, fat subtypes, cholesterol, sodium, carbohydrates, fiber, sugars, protein, and selected vitamins/minerals. Empty fields remain empty; the table is not presented as an automatically verified source.

### Remove a manual table

When a product has a saved manual table, editor mode offers **Remove manual table and use FatSecret**. Confirming removes only the `nutrition_source` marker and `servings` data from that product record; the product name, brand, expiry, image reference, and other metadata are preserved. The browser then opens the known FatSecret page or searches FatSecret by product title. If the editor cancels the confirmation, nothing is changed.

### Expiry and deletion

- **Set Expiry** in the Product Manager sets an expiry date for the UPC currently entered. Enter a date or use `NONE` to clear it.
- Expired mappings are removed when the Product Manager loads while signed in. The visitor menu reads the current database state and therefore no longer displays removed products.
- **Delete** removes the product mapping and its `/productImages/<UPC>` image entry. This action is permanent unless the record is recreated.

## How data is stored

Firebase Realtime Database is the production source of truth.

### Product mappings

Products live under `/mappings`, keyed by UPC. The common record shape is:

```json
{
  "mappings": {
    "0123456789012": {
      "source": "manual product",
      "data": {
        "UPC": "0123456789012",
        "barcode": "0123456789012",
        "product_name": "Example Product",
        "brands": "Example Brand",
        "_insertedAt": "ISO-8601 timestamp",
        "_expiresAt": "optional ISO-8601 timestamp",
        "nutrition_source": "manual",
        "servings": {
          "serving": [
            {
              "serving_description": "1 package (30 g)",
              "calories": 120,
              "fat": 4,
              "carbohydrate": 18,
              "protein": 2,
              "is_default": "1"
            }
          ]
        }
      }
    }
  }
}
```

Fields vary by product; the example illustrates the shape, not required values. Existing records may use slightly different metadata field names, which the renderer tolerates. An active manual nutrition table is displayed only when the record is explicitly marked `nutrition_source: "manual"` and has serving data. An editor's optional saved-for-later table is stored separately in `saved_manual_nutrition` and does not change the visitor-facing FatSecret behavior until activated.

### Uploaded product images

New custom uploads are stored at `/productImages/<UPC>` as a compressed JPEG data URL. They are read per product, rather than bundled into the `/mappings` list. External image URLs may also be cached in the visitor's browser for faster subsequent page visits. Browser cache is only an optimization; Realtime Database and the external image source remain authoritative.

### Live updates

The menu subscribes to the Realtime Database `/mappings` node using Firebase's live value listener. When a product is added, replaced, or removed, the open menu receives the updated list without a separate API server or a hard-coded product JSON file.

## Product metadata and nutrition sources

- **Realtime Database:** product list, editor-supplied product details, expiry dates, manual nutrition tables, and uploaded images.
- **Open Food Facts:** browser-based product metadata and fallback image discovery. Availability and coverage vary by product; the lookup can fail or return incomplete data.
- **FatSecret:** direct product links where known, otherwise a title-based search link. The deployed Spark site does not run server-side FatSecret scraping or proxy FatSecret's API.
- **Manual entry:** editors can create the in-site nutrition table when they have verified product nutrition values.

The frontend includes a small UPC fallback catalogue for a few known products. It can supply a display name, brand, or known FatSecret URL when those fields are missing from a database record. It does not add products to the menu: product membership is determined by `/mappings` in Realtime Database.

A search result, image, or nutrition fact from an external provider is not guaranteed to be present or correct. Editors should verify manually entered values and any product match before relying on them.

## Firebase setup and security

This application uses the Firebase project configured in [public/index.html](public/index.html), currently `worthingtonnutrition`, for the web SDK. The Firebase web configuration is visible to browsers by design; access control must be enforced by Firebase Authentication and Realtime Database Security Rules, not by hiding the web config.

Required Firebase services:

1. Firebase Hosting for the static page.
2. Firebase Realtime Database for `/mappings` and `/productImages`.
3. Firebase Authentication with the Email/Password provider for editor sign-in.

### Realtime Database Security Rules

The menu needs public read access to products and product images. Writes should require authentication. A basic starting point is:

```json
{
  "rules": {
    "mappings": {
      ".read": true,
      "$upc": {
        ".write": "auth != null"
      }
    },
    "productImages": {
      ".read": true,
      "$upc": {
        ".write": "auth != null"
      }
    }
  }
}
```

This simple policy lets any signed-in Firebase Authentication user write products. If only designated editors should write, add an editor allowlist/role check to the rules and provision that role securely. Do not rely on the overlay login UI alone to protect the database. Test rules in Firebase Console's Rules simulator before publishing them. The legacy-image migration also needs the authenticated editor to read `/mappings`, write image nodes, and remove old embedded image fields.

Firebase Authentication Email/Password sign-in verifies identity; it does not automatically make a user an editor. The authorization policy is the database rules.

## Deploying on the no-cost architecture

The current [firebase.json](firebase.json) declares Firebase Hosting only. There are no Cloud Functions rewrites in the deployed site; the public product, image, and manual nutrition flows communicate directly with Realtime Database and external browser APIs.

1. Confirm the selected Firebase project is `worthingtonnutrition` (see [.firebaserc](.firebaserc)).
2. Enable Realtime Database and Firebase Authentication Email/Password in Firebase Console.
3. Configure and publish the Database Rules described above, adjusted to your editor authorization needs.
4. Deploy the static site from the repository root:

   ```powershell
   firebase deploy --only hosting
   ```

5. Open the hosted site and verify that products load. Sign in to the Product Manager and test adding, uploading an image, setting an expiry, saving a manual table, removing one, and deleting a product.

Do not deploy Firebase Functions for this architecture. Firebase's free quotas and product policies can change; remain within the current Spark plan allowances and check the Firebase billing/project plan before enabling additional services. Realtime Database stores image data in the database itself, so uploaded images consume database storage and bandwidth even though the site uses no Firebase Storage bucket.

## Local development and checks

- For a quick visual preview, use a static development server such as the Five Server extension. The app still needs network access to Firebase, and the domain/origin must be authorized for Firebase Authentication.
- To publish changes to the hosted site, run the Hosting-only deploy command from the repository root.
- Basic syntax checks:

  ```powershell
  node --check public/index.js
  node --check public/extension-overlay.js
  ```

The repository also contains legacy Express/FatSecret server code and API tests under `fatsecret-server/` and related test files. Those are not part of the current production Hosting-only architecture, and server/API tests do not validate Firebase Database Security Rules or the hosted browser UI. The older API/test scripts may refer to a backend that is not deployed by this site. To verify the deployed app, test in a browser against the live Firebase project with the rules and an editor account configured.

## Troubleshooting

### Product list is empty or shows a database error

- Confirm Firebase Realtime Database is enabled and the URL in [public/index.html](public/index.html) matches the actual database.
- Confirm `/mappings` has product children keyed by UPC.
- Check that Database Rules allow public reads of `/mappings`.
- Open the browser developer console for Firebase errors.

### Add, delete, manual nutrition save, or expiry update is denied

- Sign in with the intended Firebase Authentication Email/Password account.
- Confirm Database Rules allow authenticated writes under `/mappings`.
- Check the browser console or the inline Product Manager message for `PERMISSION_DENIED`.

### Image upload is denied

- The preferred path is `/productImages/<UPC>`; the UI falls back to updating the product record under `/mappings/<UPC>` if that separate path is denied.
- Confirm signed-in users can write to at least one of those paths, and can read product image data.
- If old inline images make product loading slow, sign in and open the Product Manager once after deploying the image-migration version. Verify permissions for both the image path and the affected mapping cleanup fields.

### Product image is missing

- Check whether a custom image is stored at `/productImages/<UPC>` or on the product mapping.
- If there is no custom image, the browser tries Open Food Facts and may show a local placeholder if no usable image is found or the request fails.
- A browser's cached external image URL is local to that browser and is not shared with other visitors.

### FatSecret opens a search instead of a product page

- A known product URL is used when one is present in the product catalog or record.
- Otherwise, FatSecret is searched using the product title. The site cannot guarantee FatSecret has a matching entry.

### Login does not work

- Enable Email/Password in Firebase Authentication and create the editor account in the same Firebase project used by the site.
- Enter the account's exact email. A username without `@` is expanded to `<username>@worthingtonnutrition.com`; this is only correct if that is the Firebase account email.
- Ensure the hosted domain is listed under Firebase Authentication's authorized domains.
