(function (root, factory) {
  const apiConfig = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = apiConfig;
  }

  root.MenuSiteApi = apiConfig;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function getProductionOrigin() {
    const configured =
      (typeof globalThis !== "undefined" && globalThis.MENU_API_URL) || "";
    if (configured) return configured;

    // Live Server and other local static previews are separate from the local API.
    const location =
      typeof globalThis !== "undefined" ? globalThis.location : null;
    if (
      location &&
      ["localhost", "127.0.0.1"].includes(location.hostname) &&
      location.port !== "3000"
    ) {
      return `${location.protocol}//${location.hostname}:3000`;
    }
    return "";
  }

  function getApiOriginCandidates() {
    const origin = getProductionOrigin();
    return origin ? [origin] : [];
  }

  function getApiUrls(path) {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const origins = getApiOriginCandidates();

    return [
      ...origins.map((origin) => `${origin}${normalizedPath}`),
      normalizedPath,
    ];
  }

  return {
    getProductionOrigin,
    getApiOriginCandidates,
    getApiUrls,
  };
});
