// Basit çeviri katmanı. Varsayılan dil İngilizce; kaptan lobide oda dilini seçer.
import en from "./lang_en.js";
import tr from "./lang_tr.js";

const TABLES = { en, tr };
let cur = "en";

export function lang() { return cur; }
export function setLang(code) { if (TABLES[code]) cur = code; }
export function hasLang(code) { return !!TABLES[code]; }

// "room.l0.locker" gibi noktalı anahtarlar da çözülür: her düzeyde kalan yolun tamamı bir anahtar olabilir.
function dig(obj, path) {
  if (obj == null || typeof obj !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, path)) return obj[path];
  const i = path.indexOf(".");
  if (i < 0) return undefined;
  const parts = path.split(".");
  for (let n = 1; n < parts.length; n++) {
    const head = parts.slice(0, n).join(".");
    if (Object.prototype.hasOwnProperty.call(obj, head)) {
      const r = dig(obj[head], parts.slice(n).join("."));
      if (r !== undefined) return r;
    }
  }
  return undefined;
}

// Düz metin ya da {n} yer tutuculu çeviri; yoksa İngilizceye, o da yoksa anahtara düşer.
export function t(path, vars) {
  let v = dig(TABLES[cur], path);
  if (v === undefined) v = dig(TABLES.en, path);
  if (typeof v !== "string") return v === undefined ? path : v;
  if (vars) v = v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ""));
  return v;
}

// Dizi/nesne döndürür (notlar, konuşmalar vb.)
export function tt(path) {
  const v = dig(TABLES[cur], path);
  return v === undefined ? dig(TABLES.en, path) : v;
}

// [temiz, küfürlü] çifti ya da düz metin
export function pick(v, mature) {
  if (Array.isArray(v)) return mature ? v[1] : v[0];
  return v;
}

export function applyStatic(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((e) => { e.textContent = t(e.dataset.i18n); });
  root.querySelectorAll("[data-i18n-ph]").forEach((e) => { e.placeholder = t(e.dataset.i18nPh); });
  document.documentElement.lang = cur;
}
