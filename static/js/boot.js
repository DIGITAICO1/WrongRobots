// Three.js'i yerel kopyadan ya da CDN'den yükler, sonra oyunu başlatır.
// Yerel kopya kullanmak istersen three.module.js dosyasını static/vendor/ klasörüne koy.
(async function () {
  const VERSION = "0.160.0";
  const candidates = [
    "/static/vendor/three.module.js",
    `https://cdn.jsdelivr.net/npm/three@${VERSION}/build/three.module.js`,
    `https://unpkg.com/three@${VERSION}/build/three.module.js`,
  ];
  const status = document.getElementById("boot-status");

  async function reachable(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const local = url.startsWith("/");
      const res = await fetch(url, { method: "HEAD", mode: local ? "same-origin" : "no-cors", signal: ctrl.signal });
      return local ? res.ok : true;
    } catch (e) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  let chosen = null;
  for (const url of candidates) {
    if (await reachable(url)) { chosen = url; break; }
  }
  if (!chosen) {
    if (status) status.textContent = "Three.js yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.";
    return;
  }
  const map = document.createElement("script");
  map.type = "importmap";
  map.textContent = JSON.stringify({ imports: { three: chosen } });
  document.head.appendChild(map);
  try {
    await import("/static/js/main.js");
    if (status) status.remove();
  } catch (e) {
    console.error(e);
    if (status) status.textContent = "Oyun başlatılamadı: " + (e && e.message ? e.message : e);
  }
})();
