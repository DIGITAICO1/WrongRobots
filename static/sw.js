// Minimal service worker: only here so browsers offer "Install app". It caches nothing (the game needs the live server anyway).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* network only */ });
