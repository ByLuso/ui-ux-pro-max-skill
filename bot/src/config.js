import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA = path.join(ROOT, "data");
fs.mkdirSync(DATA, { recursive: true });

function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith("#")) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = { ...readEnv(path.join(ROOT, ".env")), ...process.env };
const num = (k, d) => (env[k] !== undefined && env[k] !== "" ? Number(env[k]) : d);
const str = (k, d = "") => (env[k] !== undefined ? String(env[k]) : d);

export const cfg = {
  // Qué bot arranca: spot = radar de Binance + Binance Wallet (por defecto) · pumpfun = el bot antiguo de pump.fun
  bot: str("BOT", "spot").toLowerCase() === "pumpfun" ? "pumpfun" : "spot",
  spot: {
    topN: num("SPOT_TOP_N", 150),               // monedas de Binance con más volumen
    alphaTopN: num("ALPHA_TOP_N", 100),         // tokens de Binance Wallet (BNB Chain) con más volumen
    alphaMinLiq: num("ALPHA_MIN_LIQ", 100000), // liquidez mínima en dólares
    alphaMinVol: num("ALPHA_MIN_VOL", 200000), // volumen mínimo en 24 h
    horizonH: num("SPOT_HORIZON_H", 72),       // horas máximas por operación
    stopAtr: num("SPOT_STOP_ATR", 2),          // stop a 2 ATR por debajo
    targetAtr: num("SPOT_TARGET_ATR", 3),      // objetivo a 3 ATR por encima
    beAtr: num("SPOT_BE_ATR", 1.5),            // al avanzar 1,5 ATR el stop pasa a la entrada
    evMin: num("SPOT_EV_MIN", 0.01),           // beneficio esperado mínimo tras costes (+1%)
    minLabels: num("SPOT_MIN_LABELS", 300),    // casos medidos antes de dar señales
    trend: num("SPOT_TREND", 1),               // 1 = la cartera opera la estrategia «Tendencia de mercado» (0 = no)
    trendBreadth: num("SPOT_TREND_BREADTH", 0.75), // mínimo de monedas de Binance sobre su EMA 50 para comprar
    trendWeek: num("SPOT_TREND_WEEK", 0.75),   // mínimo de monedas de Binance que suben en 7 días
    aggro: num("SPOT_AGGRO", 1),               // 1 = segunda cartera de prueba «Agresiva» (rotación de momentum)
    aggroTop: num("AGGRO_TOP", 8),             // cuántas monedas mantiene a la vez
    aggroEvery: num("AGGRO_EVERY_H", 72),
    aggroUniverse: num("AGGRO_UNIVERSE", 150), // entre cuántas monedas de Binance (las de más volumen) elige
    aggroBand: num("AGGRO_BAND", 0.02),        // margen sobre la media de BTC para entrar (+2%) y salir (−2%)      // cada tramo cambia de monedas cada estas horas (= número de tramos)
    aggroStartEur: num("AGGRO_START_EUR", 1000), // saldo ficticio inicial
    maxDD: num("SPOT_MAX_DRAWDOWN", 0.25),     // freno: si la cartera cae este % desde su máximo, deja de comprar
    explore: num("SPOT_EXPLORE", 0),           // compras de prueba con el modelo (desactivado: compraba lo que caía)
    exploreEur: num("SPOT_EXPLORE_EUR", 2),    // euros ficticios por compra de prueba
    cexFee: num("BINANCE_FEE", 0.001),         // comisión de Binance por lado (0,1%)
    alphaFee: num("ALPHA_FEE", 0.0025),        // comisión estimada de Binance Wallet por lado
  },
  mode: str("MODE", "paper").toLowerCase() === "live" ? "live" : "paper",
  apiKey: str("PUMPPORTAL_API_KEY"),
  rpcUrl: str("RPC_URL"),
  // De dónde salen los datos: auto = PumpPortal si hay clave; si no, la blockchain en tiempo real (gratis)
  dataSource: ["chain", "dexscreener", "pumpportal"].includes(str("DATA_SOURCE")) ? str("DATA_SOURCE") : "auto",
  // Servidor para leer la blockchain en tiempo real. Vacío = el público de Solana (gratis, sin clave)
  chainRpc: str("CHAIN_RPC"),
  privateKey: str("PRIVATE_KEY"),
  tp: num("TP_PCT", 0.6),
  sl: num("SL_PCT", 0.3),
  horizonMin: num("HORIZON_MIN", 60),
  obsSeconds: num("OBS_SECONDS", 45),
  trackSample: num("TRACK_SAMPLE", 0.5),
  maxTracked: num("MAX_TRACKED", 400),
  evMin: num("EV_MIN", 0.05),
  // Momentos extra de decisión, en segundos desde el lanzamiento (además del de observación)
  checkpoints: str("CHECKPOINTS", "180,300,600").split(",").map(Number).filter((x) => x > 0),
  // auto = usa la estrategia de salida con mejor resultado en papel; fixed o ladder la fuerzan
  exitStrategy: ["fixed", "ladder"].includes(str("EXIT_STRATEGY")) ? str("EXIT_STRATEGY") : "auto",
  ladder: {
    tp1: num("LADDER_TP1", 0.25), tp1Frac: num("LADDER_TP1_FRAC", 0.5),
    tp2: num("LADDER_TP2", 0.6), tp2Frac: num("LADDER_TP2_FRAC", 0.25),
    trail: num("LADDER_TRAIL", 0.25), stop0: num("LADDER_STOP", 0.2),
  },
  guard: {
    maxEarly: num("GUARD_MAX_EARLY_SHARE", 0.6),
    maxTop10: num("GUARD_MAX_TOP10", 0.5),
    maxDev: num("GUARD_MAX_DEV_SHARE", 0.07),
    maxCreatorPrior: num("GUARD_MAX_CREATOR_PRIOR", 5),
  },
  // Cartera de prueba (dinero ficticio, en euros)
  paperStartEur: num("PAPER_START_EUR", 1000),
  paperTradeEur: num("PAPER_TRADE_EUR", 100),
  paperMaxOpen: num("PAPER_MAX_OPEN", 5),
  maxSolPerTrade: num("MAX_SOL_PER_TRADE", 0.03),
  maxOpen: num("MAX_OPEN", 2),
  dailyLossLimit: num("DAILY_LOSS_LIMIT_SOL", 0.1),
  reserveSol: num("WALLET_RESERVE_SOL", 0.02),
  slippagePct: num("SLIPPAGE_PCT", 15),
  priorityFee: num("PRIORITY_FEE_SOL", 0.0005),
  minLabelsLive: num("MIN_LABELS_LIVE", 1000),
  minGainLive: num("MIN_INFO_GAIN_LIVE", 0.02),
  minPaperTradesLive: num("MIN_PAPER_TRADES_LIVE", 30),
  pumpFee: num("PUMP_FEE", 0.0125),
  portalFee: 0.005,
  port: num("PORT", 8787),
};

// Seguridad básica: no aceptar tamaños absurdos por error de tipeo
if (!(cfg.maxSolPerTrade > 0 && cfg.maxSolPerTrade <= 1)) throw new Error("MAX_SOL_PER_TRADE debe estar entre 0 y 1 SOL");
if (!(cfg.dailyLossLimit > 0)) throw new Error("DAILY_LOSS_LIMIT_SOL debe ser mayor que 0");
