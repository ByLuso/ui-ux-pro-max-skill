// Informe diario: estado del mercado cripto y qué dice cada regla del sistema. Datos gratis de Binance.
// Uso: node bot/scripts/informe.mjs <carpeta-de-salida>
// Escribe resumen.json, activos.json y candidatas.json, cada uno {rows, meta} con este código dentro.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = process.argv[2] || ".";
const API = "https://data-api.binance.vision/api/v3";
const SELF = fs.readFileSync(fileURLToPath(import.meta.url), "utf8");
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`HTTP ${r.status} ${u}`); return r.json(); };
const kl = async (s, i, n) => (await get(`${API}/klines?symbol=${s}&interval=${i}&limit=${n}`)).slice(0, -1).map((k) => ({ t: +k[0], h: +k[2], l: +k[3], c: +k[4] }));

// Reglas del sistema (probadas con el historial; ver bot/README.md)
const CRIPTO_SMA = 200, CRIPTO_BANDA = 0.05; // bloque cripto: BTC/ETH solo por encima de su media de 200 días (margen ±5 %)
const AGRESIVA_EMA_H = 720, AGRESIVA_BANDA = 0.02; // cartera agresiva del bot: BTC sobre su media de 30 días (±2 %)
const UNIVERSO = 150, TOP = 8;
const MIS = ["BTC", "ETH", "SOL", "SUI"];
const STABLE = /^(USDT|USDC|FDUSD|TUSD|BUSD|DAI|USDP|USD1|EUR|EURI|AEUR|PAXG|XUSD|USDE|BFUSD|RLUSD|USDS|PYUSD|U|RWUSD|XAUT|WBTC|WBETH|BETH)$/;
const STOCK = /^(GOOGL|QQQ|NVDA|TSLA|TSM|CRCL|SPCX|BNC|MSTR|MU|AMD|DRAM|INTC|CBRS|TQQQ|SNDK|LITE|SKHY|NBIS|AAOI|SOXS|SOXL|SNXX|KORU|AAPL|MSFT|AMZN|META|COIN|HOOD|SPY|PLTR|NFLX)B$/;

const sma = (a, n) => a.slice(-n).reduce((s, x) => s + x, 0) / n;
const emaSeries = (a, n, seed = 200) => { let e = a.slice(0, seed).reduce((s, x) => s + x, 0) / seed; const k = 2 / (n + 1); return a.map((x) => (e = x * k + e * (1 - k))); };
const rsi = (a, n = 14) => { let g = 0, l = 0; for (let i = 1; i <= n; i++) { const d = a[i] - a[i - 1]; d > 0 ? (g += d) : (l -= d); } g /= n; l /= n; for (let i = n + 1; i < a.length; i++) { const d = a[i] - a[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); };
// Estado de una regla con margen, recorriendo la serie para saber si ya estaba encendida
function conMargen(closes, medias, banda) { let on = false; for (let i = 0; i < closes.length; i++) { if (!medias[i]) continue; const r = closes[i] / medias[i] - 1; on = on ? r > -banda : r > banda; } return on; }
const r3 = (x) => Math.round(x * 1000) / 1000, r2 = (x) => Math.round(x * 100) / 100;

const eurUsd = +(await get(`${API}/ticker/price?symbol=EURUSDT`)).price;
const all = await get(`${API}/ticker/24hr`);

// ---------- tus monedas ----------
const activos = [];
const estados = {};
for (const m of MIS) {
  const d = await kl(`${m}USDT`, "1d", 400), c = d.map((x) => x.c), px = c.at(-1);
  const smas = c.map((_, i) => (i >= CRIPTO_SMA - 1 ? sma(c.slice(0, i + 1), CRIPTO_SMA) : null));
  const h = await kl(`${m}USDT`, "1h", 1000), hc = h.map((x) => x.c), e720 = emaSeries(hc, AGRESIVA_EMA_H);
  const ult14 = d.slice(-14);
  const vs30 = hc.at(-1) / e720.at(-1) - 1, vs200 = px / smas.at(-1) - 1;
  const en200 = conMargen(c, smas, CRIPTO_BANDA);
  estados[m] = { en200, vs200, vs30, e720: e720.at(-1), hc, e720s: e720 };
  const estado = vs30 > 0 && vs200 > 0 ? "Alcista" : vs30 > 0 ? "Rebotando" : vs30 > -0.05 ? "En base" : "Bajista";
  activos.push({
    moneda: m, precio_eur: r2(px / eurUsd), precio_usd: r2(px),
    cambio_24h: r3(px / c.at(-2) - 1), cambio_7d: r3(px / c.at(-8) - 1), cambio_30d: r3(px / c.at(-31) - 1),
    vs_media_30d: r3(vs30), vs_media_200d: r3(vs200), rsi_diario: Math.round(rsi(c.slice(-120))),
    soporte_14d_usd: r2(Math.min(...ult14.map((x) => x.l))), resistencia_14d_usd: r2(Math.max(...ult14.map((x) => x.h))),
    estado, regla_cripto: en200 ? "Dentro" : "Fuera",
  });
}

// ---------- señal de la cartera agresiva ----------
const btc = estados.BTC;
const agresivaOn = conMargen(btc.hc, btc.e720s, AGRESIVA_BANDA);

// ---------- amplitud y candidatas (las 150 de más volumen) ----------
const top = all.filter((t) => t.symbol.endsWith("USDT") && !STABLE.test(t.symbol.slice(0, -4)) && !STOCK.test(t.symbol.slice(0, -4)) && !/(UP|DOWN|BULL|BEAR)USDT$/.test(t.symbol) && +t.count > 0)
  .sort((a, b) => b.quoteVolume - a.quoteVolume).slice(0, UNIVERSO);
const fila = [];
for (const t of top) {
  try {
    const h = await kl(t.symbol, "1h", 300); if (h.length < 200) continue;
    const c = h.map((x) => x.c), e50 = emaSeries(c, 50, 50).at(-1), px = c.at(-1);
    fila.push({ moneda: t.symbol.slice(0, -4), r7: px / c.at(-169) - 1, d50: px / e50 - 1, r24: px / c.at(-25) - 1 });
  } catch {}
  await new Promise((r) => setTimeout(r, 60));
}
const candidatas = fila.filter((x) => x.d50 > 0).sort((a, b) => b.r7 - a.r7).slice(0, TOP)
  .map((x, i) => ({ puesto: i + 1, moneda: x.moneda, sube_7d: r3(x.r7), cambio_24h: r3(x.r24), sobre_ema50: r3(x.d50) }));
const amplitud = fila.length ? fila.filter((x) => x.d50 > 0).length / fila.length : null;
const suben7 = fila.length ? fila.filter((x) => x.r7 > 0).length / fila.length : null;

// ---------- veredicto y qué hacer en cada bloque ----------
const ethEn = estados.ETH.en200, btcEn = estados.BTC.en200;
const nivelAgresiva = btc.e720 * (1 + AGRESIVA_BANDA);
const btcSma200 = activos[0].precio_usd / (1 + activos[0].vs_media_200d);
let veredicto, tono;
if (btcEn && agresivaOn) { veredicto = "Mercado alcista: las reglas permiten estar dentro."; tono = "ok"; }
else if (agresivaOn) { veredicto = "Rebote con fuerza a corto plazo, pero la tendencia larga sigue bajista."; tono = "warn"; }
else if (activos[0].vs_media_30d > -0.03) { veredicto = "BTC está a punto de recuperar su media de 30 días; aún sin señal."; tono = "warn"; }
else { veredicto = "Mercado bajista: toca esperar en liquidez."; tono = "bad"; }
const resumen = [{
  fecha: new Date().toISOString(), eur_usd: r3(eurUsd), veredicto, tono,
  btc_usd: activos[0].precio_usd, btc_eur: activos[0].precio_eur,
  agresiva: agresivaOn ? "Invertida" : "En liquidez", btc_vs_media_30d: activos[0].vs_media_30d, nivel_entrada_agresiva_usd: Math.round(nivelAgresiva),
  cripto_btc: btcEn ? "Dentro" : "Fuera", cripto_eth: ethEn ? "Dentro" : "Fuera", btc_vs_media_200d: activos[0].vs_media_200d, nivel_entrada_cripto_usd: Math.round(btcSma200 * (1 + CRIPTO_BANDA)),
  amplitud: amplitud == null ? null : r3(amplitud), suben_7d: suben7 == null ? null : r3(suben7),
  accion_nucleo: "Sigue el plan mensual del MSCI World. No se vende nunca por una caída.",
  accion_crecimiento: "Sigue los planes de semiconductores y Broadcom. Revisa el peso una vez al año.",
  accion_cripto: btcEn || ethEn
    ? `La regla permite tener ${[btcEn && "BTC", ethEn && "ETH"].filter(Boolean).join(" y ")}. Si aún no lo tienes, compra el bloque cripto en una sola orden.`
    : `Fuera: BTC está un ${Math.round(-activos[0].vs_media_200d * 100)} % por debajo de su media de 200 días. No compres cripto nueva; la señal llega por encima de ${Math.round(btcSma200 * (1 + CRIPTO_BANDA)).toLocaleString("es-ES")} $.`,
  accion_bot: agresivaOn ? "La cartera agresiva del bot está invertida en las candidatas." : `La cartera agresiva espera: entra cuando BTC pase de ${Math.round(nivelAgresiva).toLocaleString("es-ES")} $.`,
}];

const meta = [{ label: "informe.mjs", value: SELF, type: "code", lang: "javascript" }, { label: "Fuente", value: "API pública de Binance (data-api.binance.vision)" }];
fs.mkdirSync(OUT, { recursive: true });
for (const [n, rows] of [["resumen", resumen], ["activos", activos], ["candidatas", candidatas]]) fs.writeFileSync(path.join(OUT, `${n}.json`), JSON.stringify({ rows, meta }));
console.log(JSON.stringify({ resumen: resumen[0], activos: activos.map((a) => `${a.moneda} ${a.precio_eur}€ ${a.estado} 30d ${a.vs_media_30d} 200d ${a.vs_media_200d} ${a.regla_cripto}`), candidatas: candidatas.map((c) => `${c.moneda} ${c.sube_7d}`) }, null, 1));
