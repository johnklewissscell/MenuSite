const PRODUCT_CATALOG = {
  "0028400042437": [
    "Doritos",
    "Reduced Fat Nacho Cheese Flavored Tortilla Chips",
    "https://foods.fatsecret.com/calories-nutrition/doritos/reduced-fat-nacho-cheese",
  ],
  "0016571954369": [
    "Sparkling Ice",
    "Fruit Punch Sparkling Water",
    "https://foods.fatsecret.com/calories-nutrition/talking-rain/sparkling-ice---black-raspberry",
  ],
  "0041900072827": [
    "TruMoo",
    "Chocolate Fat Free Milk",
    "https://foods.fatsecret.com/calories-nutrition/trumoo/chocolate-fat-free-milk",
  ],
  "0028400239349": [
    "Lay's",
    "Kettle Cooked Potato Chips",
    "https://foods.fatsecret.com/calories-nutrition/lays/kettle-cooked-original-40%25-less-fat",
  ],
  "0016571959203": [
    "Sparkling Ice",
    "Sparkling Ice",
    "https://foods.fatsecret.com/calories-nutrition/talking-rain/sparkling-ice-orange-mango-(bottle)",
  ],
  "0016571940355": [
    "Sparkling Ice",
    "Classic Lemonade Flavored Sparkling Water",
    "https://foods.fatsecret.com/calories-nutrition/talking-rain/sparkling-ice-lemonade-(bottle)",
  ],
  "0028400243063": [
    "Lay's",
    "Kettle Cooked Jalapeno Cheddar Flavored Potato Chips",
    "https://foods.fatsecret.com/calories-nutrition/lays/kettle-cooked-jalapeño-cheddar-potato-chips",
  ],
  "0076183003145": [
    "Bluetriton Brands",
    "Pure Life",
    "https://foods.fatsecret.com/calories-nutrition/snapple/diet-peach-iced-tea-(16-oz)",
  ],
  "0853004004952": [
    "Core",
    "Nutrient Enhanced Water",
    "https://foods.fatsecret.com/calories-nutrition/core/core-hydration",
  ],
  "0000006827465": [
    "Snapple",
    "Peach Tea",
    "https://foods.fatsecret.com/calories-nutrition/nestle/pure-life-purified-water-(bottle)",
  ],
  "0025293001398": [
    "Silk",
    "Very Vanilla Soymilk, Single Serve",
    "https://foods.fatsecret.com/calories-nutrition/silk/very-vanilla-soymilk",
  ],
  "0030100215981": [
    "Kellogg's",
    "Scooby-Doo! Graham Cracker Snacks Cinnamon",
    "https://foods.fatsecret.com/calories-nutrition/keebler/scooby-doo-baked-cinnamon-graham-cracker-sticks",
  ],
};

if (typeof window !== "undefined") window.productCatalog = PRODUCT_CATALOG;

let allProducts = [];

async function readFirebaseMappings() {
  if (window.firebaseReady) await window.firebaseReady;
  if (!window.fb || !window.db) throw new Error("Firebase is not initialized.");
  const snapshot = await window.fb.get(window.fb.ref(window.db, "mappings"));
  return snapshot.exists() ? snapshot.val() || {} : {};
}

async function writeFirebaseMapping(upc, mapping) {
  if (window.firebaseReady) await window.firebaseReady;
  if (!window.auth?.currentUser)
    throw new Error("Sign in through the Product Manager first.");
  await window.fb.set(window.fb.ref(window.db, `mappings/${upc}`), mapping);
}

function toTitleCase(str) {
  if (!str) return "";
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const imageLookupsInProgress = new Set();
const NO_IMAGE_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'%3E%3Crect width='300' height='300' fill='%23f1f5f9'/%3E%3Cpath d='M85 190l45-50 35 38 24-25 35 37H85z' fill='%23cbd5e1'/%3E%3Ccircle cx='185' cy='105' r='17' fill='%23cbd5e1'/%3E%3C/svg%3E";
const productImageCacheKey = "menu_product_images";

function readProductImageCache() {
  try {
    const cache = JSON.parse(
      localStorage.getItem(productImageCacheKey) || "{}",
    );
    return cache && typeof cache === "object" && !Array.isArray(cache)
      ? cache
      : {};
  } catch (e) {
    return {};
  }
}

function getCachedProductImage(upc, cache = null) {
  return (cache || readProductImageCache())[upc] || "";
}

function cacheProductImage(upc, image) {
  if (!upc || !image || image.startsWith("data:")) return;
  try {
    const cache = readProductImageCache();
    cache[upc] = image;
    localStorage.setItem(productImageCacheKey, JSON.stringify(cache));
  } catch (e) {
    // Image caching is only an optimization; the live database remains authoritative.
  }
}

function removeCachedProductImage(upc) {
  try {
    const cache = readProductImageCache();
    delete cache[upc];
    localStorage.setItem(productImageCacheKey, JSON.stringify(cache));
  } catch (e) {
    // The failed cache entry will be bypassed by the refresh request regardless.
  }
}

async function fetchUploadedProductImage(upc) {
  if (!window.fb || !window.db) return "";
  try {
    const snapshot = await window.fb.get(
      window.fb.ref(window.db, `productImages/${upc}`),
    );
    const uploaded = snapshot.exists() ? snapshot.val() : "";
    return typeof uploaded === "string"
      ? uploaded
      : uploaded?.image || uploaded?.url || "";
  } catch (e) {
    return "";
  }
}

async function fetchProductImage(
  upc,
  { refresh = false, uploadedImageChecked = false } = {},
) {
  const uploadedImage = uploadedImageChecked
    ? ""
    : await fetchUploadedProductImage(upc);
  if (uploadedImage) return uploadedImage;

  const cachedImage = refresh ? "" : getCachedProductImage(upc);
  if (cachedImage) return cachedImage;

  const variants = Array.from(
    new Set([upc, String(upc).replace(/^0+/, ""), String(upc).slice(-12)]),
  ).filter(Boolean);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), refresh ? 5000 : 6500);
  try {
    const responses = await Promise.all(
      variants.map((variant) =>
        fetch(
          `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(variant)}.json`,
          { signal: controller.signal },
        ).catch(() => null),
      ),
    );
    const payloads = await Promise.all(
      responses.map((response) =>
        response?.ok ? response.json().catch(() => null) : null,
      ),
    );
    for (const result of payloads) {
      const product = result?.product;
      const candidates = [
        product?.image_front_url,
        product?.image_url,
        product?.image_front_small_url,
        product?.image_small_url,
      ].filter((image, index, list) => image && list.indexOf(image) === index);
      if (result?.status === 1 && candidates.length) {
        for (const image of candidates) {
          if (image !== cachedImage && image !== NO_IMAGE_PLACEHOLDER) {
            cacheProductImage(upc, image);
            return image;
          }
        }
      }
    }
  } catch (e) {
    // Keep the product card responsive if the external catalog is slow/unavailable.
  } finally {
    clearTimeout(timeout);
  }

  return "";
}

function loadMissingProductImages(mappings, items) {
  const pending = items.filter(
    (item) => item.UPC && !imageLookupsInProgress.has(item.UPC),
  );
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < pending.length) {
      const item = pending[nextIndex++];
      imageLookupsInProgress.add(item.UPC);
      try {
        const uploadedImage = await fetchUploadedProductImage(item.UPC);
        if (!uploadedImage && item.productImg) continue;
        const image =
          uploadedImage ||
          (await fetchProductImage(item.UPC, {
            uploadedImageChecked: true,
          }));
        if (!image) {
          const card = Array.from(document.querySelectorAll(".menu-item")).find(
            (element) => element.dataset.upc === item.UPC,
          );
          const imageElement = card?.querySelector(".product-img");
          if (imageElement) {
            imageElement.src = NO_IMAGE_PLACEHOLDER;
            imageElement.parentElement?.classList.add("image-loaded");
          }
          continue;
        }

        item.productImg = image;
        item.IMAGES = image;
        const mapping = mappings[item.UPC];
        const data = mapping?.data || mapping;
        if (data) {
          data.image = image;
          data.images = [image];
        }
        const card = Array.from(document.querySelectorAll(".menu-item")).find(
          (element) => element.dataset.upc === item.UPC,
        );
        const imageElement = card?.querySelector(".product-img");
        if (imageElement && imageElement.dataset.upc === item.UPC) {
          imageElement.src = image;
          imageElement.parentElement?.classList.remove("image-loaded");
        }
      } finally {
        imageLookupsInProgress.delete(item.UPC);
      }
    }
  };
  return Promise.all(
    Array.from({ length: Math.min(6, pending.length) }, worker),
  );
}

async function loadMappings() {
  const container = document.getElementById("menu-container");

  try {
    const renderMappings = (mappings) => {
      const cachedImages = readProductImageCache();
      const upcs = Object.keys(mappings || {}).reverse();
      const items = upcs
        .map((upc) => {
          const savedMapping = mappings[upc]?.data || mappings[upc] || {};
          const catalog = PRODUCT_CATALOG[upc] || [];
          const title =
            savedMapping.product_name ||
            savedMapping.title ||
            savedMapping.food_name ||
            savedMapping.name ||
            catalog[1] ||
            `UPC ${upc}`;
          const brand =
            savedMapping.brands ||
            savedMapping.brand_name ||
            savedMapping.brand ||
            catalog[0] ||
            "";
          const images = Array.isArray(savedMapping.images)
            ? savedMapping.images
            : typeof savedMapping.images === "string"
              ? [savedMapping.images]
              : [];
          const img =
            savedMapping.image ||
            savedMapping.productImg ||
            savedMapping.IMAGES ||
            images[0] ||
            savedMapping.image_url ||
            savedMapping.image_front_url ||
            getCachedProductImage(upc, cachedImages);
          const description =
            savedMapping.description || savedMapping.generic_name || "";

          return {
            UPC: upc,
            TITLE: title,
            BRAND: brand,
            DESCRIPTION: description,
            IMAGES: img,
            imageCandidates: Array.from(
              new Set(
                [
                  savedMapping.image,
                  savedMapping.image_url,
                  savedMapping.image_front_url,
                  ...images,
                  getCachedProductImage(upc, cachedImages),
                ].filter(Boolean),
              ),
            ),
            name: toTitleCase(title),
            brand,
            description,
            productImg: img,
            foodUrl: savedMapping.food_url || catalog[2] || "",
            productUrl: savedMapping.product_url || savedMapping.url || "",
          };
        })
        .sort((a, b) => {
          const brandCompare = String(a.brand || "")
            .trim()
            .localeCompare(String(b.brand || "").trim(), undefined, {
              sensitivity: "base",
              numeric: true,
            });
          if (brandCompare !== 0) return brandCompare;
          return String(a.name || "")
            .trim()
            .localeCompare(String(b.name || "").trim(), undefined, {
              sensitivity: "base",
              numeric: true,
            });
        });
      allProducts = items;
      window.allProducts = allProducts;
      renderProducts(allProducts);
    };

    if (window.firebaseReady) await window.firebaseReady;
    if (!window.db || !window.fb?.onValue)
      throw new Error("Firebase Realtime Database is unavailable.");
    window.fb.onValue(
      window.fb.ref(window.db, "mappings"),
      (snapshot) => {
        const mappings = snapshot.exists() ? snapshot.val() || {} : {};
        renderMappings(mappings);
        loadMissingProductImages(mappings, allProducts);
      },
      (error) => {
        console.error("Realtime Database subscription failed:", error);
        container.innerHTML = `<p style="color:red;">Database error: ${error.message}</p>`;
      },
    );
  } catch (err) {
    console.error("Failed to load mappings:", err.message);
    container.innerHTML = `<p style="color:red;">Connection error: ${err.message}</p>`;
  }
}

function renderProducts(items) {
  const container = document.getElementById("menu-container");
  const placeholder = NO_IMAGE_PLACEHOLDER;
  container.innerHTML = "";

  if (items.length === 0) {
    container.innerHTML =
      "<p style='text-align:center; padding:20px;'>No items found.</p>";
    return;
  }

  items.forEach((item) => {
    const card = document.createElement("div");
    card.className = "menu-item";
    card.dataset.upc = item.UPC || "";

    let finalProductImg = placeholder;
    if (item.productImg && item.productImg !== "undefined") {
      finalProductImg = item.productImg.split("^")[0].trim();
    }
    const imageCandidates = Array.from(
      new Set(
        [finalProductImg, ...(item.imageCandidates || [])].filter(Boolean),
      ),
    );

    card.innerHTML = `
      <div class="image-wrapper">
        <span class="image-spinner" aria-hidden="true"></span>
        <img src="${finalProductImg}" class="product-img" data-upc="${item.UPC || ""}" alt="${escapeNutritionHtml([item.brand, item.name].filter(Boolean).join(" ") || `Product UPC ${item.UPC || "unknown"}`)}" loading="eager" decoding="async" fetchpriority="high">
      </div>
      <div class="info-tray">
        <div class="brand-name">${item.brand || "Generic"}</div>
        <div class="product-name">${item.name}</div>
      </div>
    `;

    const imageElement = card.querySelector(".product-img");
    imageElement.dataset.fallbackImages = JSON.stringify(imageCandidates);
    imageElement.onload = () =>
      imageElement.parentElement?.classList.add("image-loaded");
    imageElement.onerror = async () => {
      const fallbacks = JSON.parse(imageElement.dataset.fallbackImages || "[]");
      const nextImage = fallbacks.find(
        (candidate) => candidate && candidate !== imageElement.src,
      );
      if (nextImage) {
        imageElement.dataset.fallbackImages = JSON.stringify(
          fallbacks.filter((candidate) => candidate !== nextImage),
        );
        imageElement.src = nextImage;
        return;
      }
      if (imageElement.dataset.refreshAttempted === "1") {
        imageElement.src = placeholder;
        imageElement.parentElement?.classList.add("image-loaded");
        return;
      }
      removeCachedProductImage(item.UPC);
      imageElement.dataset.refreshAttempted = "1";
      imageElement.parentElement?.classList.remove("image-loaded");
      const refreshedImage = item.UPC
        ? await fetchProductImage(item.UPC, { refresh: true })
        : "";
      if (refreshedImage && refreshedImage !== imageElement.src) {
        item.productImg = refreshedImage;
        item.IMAGES = refreshedImage;
        cacheProductImage(item.UPC, refreshedImage);
        imageElement.src = refreshedImage;
      } else {
        imageElement.src = placeholder;
        imageElement.parentElement?.classList.add("image-loaded");
      }
    };

    card.onclick = () => showPopup(item);
    container.appendChild(card);
  });
}

async function loadNutrition(item, fallbackTab = null) {
  try {
    const mappings = await readFirebaseMappings();
    const mapping = mappings?.[item.UPC];
    const savedData = mapping?.data || mapping || {};
    if (
      savedData.nutrition_source === "manual" &&
      savedData.servings?.serving
    ) {
      if (fallbackTab && !fallbackTab.closed) fallbackTab.close();
      showNutritionPopup(savedData, item);
      return;
    }
    openFatSecretNutritionPage(item, fallbackTab);
  } catch (err) {
    if (fallbackTab && !fallbackTab.closed) fallbackTab.close();
    alert(
      "Nutrition lookup failed: " + (err.message || "Check your connection"),
    );
  }
}

async function openFatSecretNutritionPage(item, tab = null) {
  const openOrNavigate = (url) => {
    if (tab && !tab.closed) tab.location.href = url;
    else window.open(url, "_blank", "noopener,noreferrer");
  };
  if (item.foodUrl) {
    try {
      const foodUrl = new URL(item.foodUrl);
      if (
        foodUrl.hostname === "fatsecret.com" ||
        foodUrl.hostname.endsWith(".fatsecret.com")
      ) {
        openOrNavigate(foodUrl.href);
        return;
      }
    } catch (e) {}
  }
  const catalogUrl = PRODUCT_CATALOG[item.UPC]?.[2];
  if (catalogUrl) {
    openOrNavigate(catalogUrl);
    return;
  }

  const productName = String(item.name || "").trim();
  const hasRealName = productName && !/^UPC\s+\d+$/i.test(productName);
  if (!hasRealName) {
    if (item.UPC) {
      openOrNavigate(
        `https://world.openfoodfacts.org/product/${encodeURIComponent(item.UPC)}`,
      );
    }
    return;
  }

  const query = productName || item.UPC || "";
  const directSearchUrl = `https://foods.fatsecret.com/calories-nutrition/search?q=${encodeURIComponent(query)}`;
  openOrNavigate(directSearchUrl);
}

const MANUAL_NUTRIENTS = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "fat", label: "Total fat", unit: "g" },
  { key: "saturated_fat", label: "Saturated fat", unit: "g" },
  { key: "trans_fat", label: "Trans fat", unit: "g" },
  { key: "polyunsaturated_fat", label: "Polyunsaturated fat", unit: "g" },
  { key: "monounsaturated_fat", label: "Monounsaturated fat", unit: "g" },
  { key: "cholesterol", label: "Cholesterol", unit: "mg" },
  { key: "sodium", label: "Sodium", unit: "mg" },
  { key: "carbohydrate", label: "Total carbohydrate", unit: "g" },
  { key: "fiber", label: "Fiber", unit: "g" },
  { key: "sugar", label: "Total sugars", unit: "g" },
  { key: "added_sugars", label: "Added sugars", unit: "g" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "vitamin_d", label: "Vitamin D", unit: "%" },
  { key: "calcium", label: "Calcium", unit: "%" },
  { key: "iron", label: "Iron", unit: "%" },
  { key: "potassium", label: "Potassium", unit: "%" },
];

function escapeNutritionHtml(value) {
  if (value === 0) return "0";
  if (value === undefined || value === null || value === "") return "";
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

async function isAdminSession() {
  try {
    if (window.firebaseReady) await window.firebaseReady;
    if (window.authReady) await window.authReady;
    return Boolean(window.auth?.currentUser);
  } catch (e) {
    return false;
  }
}

async function showNutritionChoices(item) {
  const details = document.getElementById("popup-details");
  let hasManualTable = false;
  let hasSavedTableForLater = false;
  try {
    const mappings = await readFirebaseMappings();
    const mapping = mappings?.[item.UPC];
    const data = mapping?.data || mapping || {};
    hasManualTable =
      data.nutrition_source === "manual" && Boolean(data.servings?.serving);
    hasSavedTableForLater = Boolean(
      data.saved_manual_nutrition?.servings?.serving ||
      data.saved_manual_nutrition?.serving,
    );
  } catch (error) {
    console.warn(
      "Could not check for a manual nutrition table:",
      error.message,
    );
  }

  details.innerHTML = `
    <div class="nutrition-container nutrition-choice">
      <p class="nutrition-choice-prompt">Choose how to provide nutrition facts for this product.</p>
      <div class="nutrition-choice-actions">
        <button id="nutrition-fatsecret" class="nutrition-btn" type="button">Use FatSecret Link</button>
        <button id="nutrition-manual" class="nutrition-btn" type="button">${hasSavedTableForLater ? "Edit saved nutrition table" : "Enter Nutrition Manually"}</button>
        ${hasSavedTableForLater && !hasManualTable ? '<button id="nutrition-use-saved-table" class="nutrition-btn secondary" type="button">Use saved table on the site</button>' : ""}
        ${hasManualTable ? '<button id="nutrition-remove-manual" class="nutrition-btn secondary" type="button">Remove manual table and use FatSecret</button>' : ""}
      </div>
      <div id="nutrition-choice-message" role="status" aria-live="polite"></div>
    </div>`;
  document.getElementById("nutrition-fatsecret").onclick = () =>
    openFatSecretNutritionPage(item);
  document.getElementById("nutrition-manual").onclick = () =>
    showManualNutritionEditor(item);

  const useSavedTableButton = document.getElementById(
    "nutrition-use-saved-table",
  );
  if (useSavedTableButton) {
    useSavedTableButton.onclick = async () => {
      useSavedTableButton.disabled = true;
      const message = document.getElementById("nutrition-choice-message");
      if (message) message.textContent = "Activating saved table…";
      try {
        if (!(await isAdminSession()))
          throw new Error("Log in through the Product Manager first.");
        const mappings = await readFirebaseMappings();
        const mapping = mappings?.[item.UPC];
        if (!mapping)
          throw new Error("This product is no longer in the database.");
        const data = { ...(mapping.data || mapping) };
        const savedTable = data.saved_manual_nutrition;
        const servings = savedTable?.servings || {
          serving: Array.isArray(savedTable?.serving)
            ? savedTable.serving
            : [savedTable?.serving].filter(Boolean),
        };
        if (!servings.serving?.length)
          throw new Error("No saved nutrition values were found.");
        data.servings = servings;
        data.nutrition_source = "manual";
        delete data.saved_manual_nutrition;
        await writeFirebaseMapping(item.UPC, {
          source: mapping.source || "manual nutrition",
          data,
        });
        showNutritionPopup(
          {
            ...data,
            food_name: data.product_name || item.name,
            brand_name: data.brands || item.brand,
          },
          item,
        );
      } catch (error) {
        if (message)
          message.textContent =
            error.message || "Could not activate saved nutrition table.";
        useSavedTableButton.disabled = false;
      }
    };
  }

  const removeButton = document.getElementById("nutrition-remove-manual");
  if (removeButton) {
    removeButton.onclick = async () => {
      if (
        !confirm(
          "Remove this product's saved manual nutrition table and open its FatSecret page?",
        )
      ) {
        return;
      }

      const tab = window.open("about:blank", "_blank");
      removeButton.disabled = true;
      const message = document.getElementById("nutrition-choice-message");
      if (message) message.textContent = "Removing manual table…";

      try {
        const mappings = await readFirebaseMappings();
        const mapping = mappings?.[item.UPC];
        if (!mapping)
          throw new Error("This product is no longer in the database.");
        const data = { ...(mapping.data || mapping) };
        if (data.nutrition_source !== "manual") {
          throw new Error(
            "This product no longer has a manual nutrition table.",
          );
        }
        delete data.nutrition_source;
        delete data.servings;
        await writeFirebaseMapping(item.UPC, {
          source: mapping.source || "manual product",
          data,
        });
        openFatSecretNutritionPage(item, tab);
      } catch (error) {
        if (tab && !tab.closed) tab.close();
        if (message)
          message.textContent =
            error.message || "Could not remove the manual table.";
        removeButton.disabled = false;
      }
    };
  }
}

async function showManualNutritionEditor(item) {
  const details = document.getElementById("popup-details");
  let existing = {};
  let savedForLater = false;
  try {
    const mappings = await readFirebaseMappings();
    const mapping = mappings?.[item.UPC];
    const data = mapping?.data || mapping || {};
    if (data.nutrition_source === "manual") {
      const servings = Array.isArray(data.servings?.serving)
        ? data.servings.serving
        : [data.servings?.serving];
      existing =
        servings.find((serving) => serving?.is_default === "1") ||
        servings[0] ||
        {};
    } else if (data.saved_manual_nutrition) {
      const savedTable = data.saved_manual_nutrition;
      const servings = savedTable.servings?.serving || savedTable.serving;
      existing =
        (Array.isArray(servings) ? servings : [servings]).find(Boolean) || {};
      savedForLater = true;
    }
  } catch (e) {
    // The form remains available when saved mappings cannot be loaded.
  }

  const fields = MANUAL_NUTRIENTS.map(
    ({ key, label, unit }) => `
      <label class="manual-nutrition-field">
        <span>${label} <small>(${unit})</small></span>
        <input type="number" min="0" step="any" name="${key}" value="${escapeNutritionHtml(existing[key] ?? "")}" />
      </label>`,
  ).join("");
  details.innerHTML = `
    <form id="manual-nutrition-form" class="manual-nutrition-form">
      <h3>Manual Nutrition Facts</h3>
      <p class="nutrition-choice-prompt">${savedForLater ? "This table is saved for editors; visitors currently use the FatSecret link." : "Choose whether to display this table on the site or save it for editors while visitors continue to FatSecret."}</p>
      <label class="manual-nutrition-serving">Serving size
        <input name="serving_description" maxlength="100" placeholder="e.g. 1 package (28 g)" value="${escapeNutritionHtml(existing.serving_description)}" required />
      </label>
      <div class="manual-nutrition-grid">${fields}</div>
      <div class="actions">
        <button class="nutrition-btn" type="submit" name="saveMode" value="active">Save and show table</button>
        <button class="nutrition-btn secondary" type="submit" name="saveMode" value="later">Save for later; use FatSecret</button>
        <button class="nutrition-btn secondary" id="nutrition-back" type="button">Back</button>
      </div>
      <div id="manual-nutrition-message" role="status" aria-live="polite"></div>
    </form>`;
  document.getElementById("nutrition-back").onclick = () =>
    showNutritionChoices(item);
  document.getElementById("manual-nutrition-form").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const message = document.getElementById("manual-nutrition-message");
    const saveButtons = form.querySelectorAll('[type="submit"]');
    const saveMode = event.submitter?.value === "later" ? "later" : "active";
    saveButtons.forEach((button) => (button.disabled = true));
    message.textContent =
      saveMode === "later" ? "Saving table for later…" : "Saving table…";
    try {
      if (!(await isAdminSession()))
        throw new Error(
          "Log in through the admin overlay to save nutrition facts.",
        );
      const mappings = await readFirebaseMappings();
      const mapping = mappings?.[item.UPC] || {};
      const data = { ...(mapping.data || mapping) };
      const serving = {
        serving_description: String(
          formData.get("serving_description") || "",
        ).trim(),
        is_default: "1",
      };
      MANUAL_NUTRIENTS.forEach(({ key }) => {
        const value = String(formData.get(key) || "").trim();
        serving[key] = value === "" ? "" : Number(value);
      });
      data.product_name = data.product_name || item.name || `UPC ${item.UPC}`;
      data.brands = data.brands || item.brand || "";
      data.nutrition_source = "manual";
      data.servings = { serving: [serving] };
      data._insertedAt = data._insertedAt || new Date().toISOString();
      if (saveMode === "later") {
        data.saved_manual_nutrition = {
          servings: data.servings,
          savedAt: new Date().toISOString(),
        };
        delete data.nutrition_source;
        delete data.servings;
      } else {
        delete data.saved_manual_nutrition;
      }
      await writeFirebaseMapping(item.UPC, {
        source: "manual nutrition",
        data,
      });
      if (saveMode === "later") {
        showNutritionChoices(item);
      } else {
        showNutritionPopup(
          {
            food_name: data.product_name,
            brand_name: data.brands,
            nutrition_source: "manual",
            servings: data.servings,
          },
          item,
        );
      }
    } catch (error) {
      message.textContent = error.message || "Could not save nutrition facts.";
    } finally {
      saveButtons.forEach((button) => (button.disabled = false));
    }
  };
}

async function showProductNutrition(item) {
  const fallbackTab = window.open("about:blank", "_blank");
  if (await isAdminSession()) {
    if (fallbackTab && !fallbackTab.closed) fallbackTab.close();
    showNutritionChoices(item);
    return;
  }
  await loadNutrition(item, fallbackTab);
}

document.addEventListener("input", (e) => {
  if (e.target && e.target.id === "search-input") {
    const searchTerm = e.target.value.toLowerCase().trim();

    if (!searchTerm) {
      renderProducts(allProducts);
      return;
    }

    const regex = new RegExp("\\b" + escapeRegExp(searchTerm), "i");

    const filteredItems = allProducts.filter((item) => {
      return regex.test(item.name);
    });

    renderProducts(filteredItems);
  }
});

function getFatSecretProductUrl(item, food) {
  const catalogUrl = item?.UPC && PRODUCT_CATALOG[item.UPC]?.[2];
  if (catalogUrl) return catalogUrl;

  const foodUrl = food?.food_url;
  if (foodUrl) {
    try {
      const parsed = new URL(foodUrl);
      if (
        parsed.hostname === "fatsecret.com" ||
        parsed.hostname.endsWith(".fatsecret.com")
      ) {
        return parsed.href;
      }
    } catch (e) {}
  }

  const query = String(
    item?.name || food?.food_name || food?.product_name || item?.UPC || "",
  ).trim();
  return `https://foods.fatsecret.com/calories-nutrition/search?q=${encodeURIComponent(query)}`;
}

function showNutritionPopup(food, item = null) {
  let serving = null;

  if (food.servings && food.servings.serving) {
    const servings = Array.isArray(food.servings.serving)
      ? food.servings.serving
      : [food.servings.serving];
    serving = servings.find((s) => s.is_default === "1") || servings[0];
  }

  // Safely formats numerical values, preserving 0 as a valid number
  const formatVal = (val, unit = "") => {
    if (val === undefined || val === null || val === "") return "";
    const rawNum = String(val).replace(/[^0-9.]/g, "");
    if (!rawNum) return "";
    const parsed = parseFloat(rawNum);
    return isNaN(parsed) ? "" : `${parsed}${unit}`;
  };
  const formatPercentDV = (key) => formatVal(serving?.[key], "%");
  const nutritionRow = (label, value, options = {}) => `
    <div class="label-row ${options.indent ? "indent" : ""} ${options.percentOnly ? "percent-only-row" : ""}">
      <span class="nutrient-name">${options.bold ? `<strong>${label}</strong>` : label}</span>
      ${
        options.percentOnly
          ? `<span class="nutrient-dv">${formatPercentDV(options.key)}</span>`
          : `<span class="nutrient-amount">${value}</span>`
      }
    </div>`;

  const fatSecretUrl = getFatSecretProductUrl(item, food);
  const addedSugarsValue = formatVal(serving?.added_sugars, "g");
  const html = `
    <div class="nutrition-result">
      <div class="nutrition-label">
      <h1 class="label-title">Nutrition Facts</h1>
      <div class="label-divider thick"></div>
      
      <div class="label-row serving-size">
        <span class="bold">Serving Size</span>
        <span>${escapeNutritionHtml(serving?.serving_description || (serving?.metric_serving_amount ? `${serving.metric_serving_amount}${serving.metric_serving_unit || "g"}` : "1 serving"))}</span>
      </div>
      <div class="label-divider medium"></div>
      
      <div class="label-header">Amount Per Serving</div>
      <div class="label-row calories-row">
        <span class="bold calories-title">Calories</span>
        <span class="calories-val">${formatVal(serving?.calories)}</span>
      </div>
      <div class="label-divider medium"></div>

      <!-- Total Fat -->
      ${nutritionRow("Total Fat", formatVal(serving?.fat, "g"), { bold: true })}
      <div class="label-divider thin"></div>

      <!-- Saturated Fat -->
      ${nutritionRow("Saturated Fat", formatVal(serving?.saturated_fat, "g"), { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Trans Fat -->
      ${nutritionRow("Trans Fat", formatVal(serving?.trans_fat, "g"), { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Polyunsaturated Fat -->
      ${nutritionRow("Polyunsaturated Fat", formatVal(serving?.polyunsaturated_fat, "g"), { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Monounsaturated Fat -->
      ${nutritionRow("Monounsaturated Fat", formatVal(serving?.monounsaturated_fat, "g"), { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Cholesterol -->
      ${nutritionRow("Cholesterol", formatVal(serving?.cholesterol, "mg"), { bold: true })}
      <div class="label-divider thin"></div>

      <!-- Sodium -->
      ${nutritionRow("Sodium", formatVal(serving?.sodium, "mg"), { bold: true })}
      <div class="label-divider thin"></div>

      <!-- Total Carbohydrate -->
      ${nutritionRow("Total Carbohydrate", formatVal(serving?.carbohydrate, "g"), { bold: true })}
      <div class="label-divider thin"></div>

      <!-- Fiber -->
      ${nutritionRow("Fiber", formatVal(serving?.fiber, "g"), { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Total Sugars -->
      ${nutritionRow("Total Sugars", formatVal(serving?.sugar, "g"), { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Added Sugars -->
      ${nutritionRow(addedSugarsValue ? `Includes ${addedSugarsValue} Added Sugars` : "Added Sugars", "", { indent: true })}
      <div class="label-divider thin"></div>

      <!-- Protein -->
      ${nutritionRow("Protein", formatVal(serving?.protein, "g"), { bold: true })}
      <div class="label-divider medium"></div>
      <div class="label-divider thin"></div>

      <!-- Vitamins & Minerals -->
      <div class="label-section-heading">Vitamins &amp; Minerals <span>% Daily Value</span></div>
      ${nutritionRow("Vitamin D", "", { percentOnly: true, key: "vitamin_d" })}
      <div class="label-divider thin"></div>
      ${nutritionRow("Calcium", "", { percentOnly: true, key: "calcium" })}
      <div class="label-divider thin"></div>
      ${nutritionRow("Iron", "", { percentOnly: true, key: "iron" })}
      <div class="label-divider thin"></div>
      ${nutritionRow("Potassium", "", { percentOnly: true, key: "potassium" })}
      <div class="label-divider medium"></div>
      </div>
      <div class="nutrition-link">
        <a class="nutrition-btn" href="${escapeNutritionHtml(fatSecretUrl)}" target="_blank" rel="noopener noreferrer">View this product on FatSecret</a>
      </div>
    </div>
  `;

  document.getElementById("popup-details").innerHTML = html;
}

function showPopup(item) {
  const popup = document.getElementById("popup");
  const details = document.getElementById("popup-details");
  const placeholder = NO_IMAGE_PLACEHOLDER;

  const cleanProdImg =
    item.productImg && item.productImg !== "undefined"
      ? item.productImg.split("^")[0].trim()
      : placeholder;

  document.getElementById("popup-title").innerText = toTitleCase(item.name);

  details.innerHTML = `
    <div class="popup-image-container">
      <img src="${cleanProdImg}" alt="${escapeNutritionHtml([item.brand, item.name].filter(Boolean).join(" ") || `Product UPC ${item.UPC || "unknown"}`)}" onerror="this.src='${placeholder}';">
    </div>

    <div class="popup-brand">${item.brand || ""}</div>

        <button id="nutrition-btn" class="ext-btn" style="background-color:#002855;color:#fff;border:none;padding:10px 16px;cursor:pointer;border-radius:4px;width:100%;">
  View Nutrition Facts
</button>
  `;

  document.getElementById("nutrition-btn").onclick = () =>
    showProductNutrition(item);
  popup.classList.remove("hidden");
}

document.getElementById("close-popup").onclick = () => {
  document.getElementById("popup").classList.add("hidden");
};

window.renderProducts = renderProducts;
window.allProducts = allProducts;
loadMappings();
