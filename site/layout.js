(function () {
  const NAV_ITEMS = [
    { id: "index", label: "Overview", href: "./index.html" },
    { id: "ports", label: "Playable Ports", href: "./ports.html" },
    { id: "recompilers", label: "CLI Recompilers", href: "./recompilers.html" },
    { id: "guide", label: "Install Guide", href: "./guide.html" },
    { id: "support", label: "Support", href: "./support.html" },
  ];

  const DISCORD_URL = "https://discord.gg/7kH6V2SfUG";
  const GITHUB_URL = "https://github.com/no5tyle/hand-compiled";

  function detectActivePage() {
    const explicit = document.body?.dataset?.page;
    if (explicit) return explicit;
    const file = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (file === "" || file === "index.html") return "index";
    return file.replace(/\.html$/, "");
  }

  function renderHeader() {
    const mount = document.getElementById("site-header");
    if (!mount) return;
    const active = detectActivePage();
    mount.className = "site-header";
    mount.innerHTML = `
      <div class="wrap site-nav">
        <a class="site-brand" href="./index.html">
          <span class="site-brand-icon">
            <svg viewBox="0 0 64 64" width="20" height="20" aria-hidden="true">
              <path d="M20 22 L11 32 L20 42" fill="none" stroke="#F4F4F5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="29" y="22" width="6" height="20" rx="1.5" fill="#2563EB"/>
              <rect x="22" y="29" width="20" height="6" rx="1.5" fill="#2563EB"/>
              <path d="M44 22 L53 32 L44 42" fill="none" stroke="#F4F4F5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
          <span>Hand Compiled</span>
        </a>
        <nav class="site-tabs" aria-label="Main navigation">
          ${NAV_ITEMS.map(
            (item) =>
              `<a class="site-tab${item.id === active ? " active" : ""}" href="${item.href}">${item.label}</a>`
          ).join("")}
        </nav>
        <div class="site-actions">
          <a class="btn" href="${DISCORD_URL}" target="_blank" rel="noreferrer">Discord</a>
          <a class="btn" href="${GITHUB_URL}" target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </div>
    `;
  }

  function renderFooter() {
    const mount = document.getElementById("site-footer");
    if (!mount) return;
    mount.className = "site-footer";
    mount.innerHTML = `
      <div class="wrap site-footer-inner">
        <span>Hand Compiled · MIT License · No copyrighted ROMs, BIOS, keys, or binaries distributed.</span>
        <div class="site-footer-links">
          ${NAV_ITEMS.map((item) => `<a href="${item.href}">${item.label}</a>`).join("")}
          <a href="${DISCORD_URL}" target="_blank" rel="noreferrer">Discord</a>
          <a href="${GITHUB_URL}" target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </div>
    `;
  }

  renderHeader();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderFooter);
  } else {
    renderFooter();
  }
})();
