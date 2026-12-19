// WebSocket bağlantısı: JSON mesajları, olay dinleyicileri, otomatik ping.
export class Net {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.pingTimer = null;
    this.connected = false;
    this.myId = null;
  }

  on(type, fn) {
    this.handlers.set(type, fn);
  }

  connect() {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) return resolve();
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; try { ws.close(); } catch (e) {} reject(new Error("timeout")); }
      }, 25000);   // Render ücretsiz planda uyuyan sunucuyu uyandırmak birkaç on saniye sürebilir
      ws.onopen = () => {
        this.connected = true;
        clearTimeout(timer);
        if (!settled) { settled = true; resolve(); }
        this.pingTimer = setInterval(() => this.send({ t: "ping" }), 20000);
      };
      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.t === "hi") this.myId = m.id;
        const h = this.handlers.get(m.t);
        if (h) h(m);
        const any = this.handlers.get("*");
        if (any) any(m);
      };
      ws.onclose = () => {
        this.connected = false;
        clearInterval(this.pingTimer);
        clearTimeout(timer);
        if (!settled) { settled = true; reject(new Error("closed")); }
        const h = this.handlers.get("_close");
        if (h) h();
      };
      ws.onerror = () => {};
    });
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  close() {
    if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch (e) {} }
    this.connected = false;
    clearInterval(this.pingTimer);
  }
}
