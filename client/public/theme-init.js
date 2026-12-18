(function () {
  try {
    var path = window.location.pathname || "/";
    if (/\/(?:admin|404)(?:\/|$)/.test(path)) return;
    if (window.localStorage.getItem("theme") !== "dark") return;

    var raw =
      window.localStorage.getItem("hb.displaySettings.v1") ||
      window.localStorage.getItem("hb.migrationPreview.hb.displaySettings.v1");
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.variants && parsed.variants.colorTheme === "legacy") {
        return;
      }
    }

    document.documentElement.classList.add("dark");
  } catch (_) {
    // Ignore storage/parsing failures and fall back to default light theme.
  }
})();
