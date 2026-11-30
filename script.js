// ===== Settings you can change =====
const IMPORT_DUTY = 0.15;    // India's gold import duty (15%)
const LOCAL_ADJUST = 1.00;   // Kolkata match: jeweller's rate ÷ rate shown here
const REFRESH_MS = 60000;    // check again every 60 seconds
// ===================================

const GOLD_URL = "https://api.gold-api.com/price/XAU";   // US$ per troy ounce
const FX_URL = "https://open.er-api.com/v6/latest/USD";  // updates once a day
const GRAMS_PER_OUNCE = 31.1034768;
const FX_CACHE_MS = 60 * 60 * 1000;

const TEXT = {
  en: {
    title: "Gold Price in Kolkata",
    c22: "22 Carat (jewellery) · 10 grams",
    c24: "24 Carat (pure) · 10 grams",
    c18: "18 Carat · 10 grams",
    gram: "1 gram",
    refresh: "Refresh price",
    note: "These are <strong>estimated</strong> prices, including import duty but <strong>without GST and making charges</strong>. Please confirm the rate with your jeweller before buying or selling.",
    source: "Gold price",
    loading: "Loading…",
    asOf: "Price as of ",
    stale: "Could not update. Showing the earlier price. Check the internet.",
    fail: "Could not get the price. Check the internet and press Refresh.",
    other: "বাংলায় দেখুন"
  },
  bn: {
    title: "কলকাতায় সোনার দাম",
    c22: "২২ ক্যারাট (গয়নার সোনা) · ১০ গ্রাম",
    c24: "২৪ ক্যারাট (খাঁটি সোনা) · ১০ গ্রাম",
    c18: "১৮ ক্যারাট · ১০ গ্রাম",
    gram: "১ গ্রাম",
    refresh: "নতুন দাম দেখুন",
    note: "এগুলি <strong>আনুমানিক</strong> দাম। আমদানি শুল্ক ধরা আছে, কিন্তু <strong>জিএসটি ও মজুরি ধরা নেই</strong>। কেনা বা বেচার আগে আপনার গয়নার দোকানে দাম যাচাই করে নিন।",
    source: "সোনার দামের সূত্র",
    loading: "দাম আনা হচ্ছে…",
    asOf: "দামের সময়: ",
    stale: "নতুন দাম আনা গেল না। আগের দাম দেখানো হচ্ছে। ইন্টারনেট দেখে নিন।",
    fail: "দাম আনা গেল না। ইন্টারনেট দেখে আবার বোতাম টিপুন।",
    other: "View in English"
  }
};

const $ = (id) => document.getElementById(id);
let lang = "en";
try { if (localStorage.getItem("goldLang") === "bn") lang = "bn"; } catch (e) {}
const locale = () => lang === "bn" ? "bn-IN" : "en-IN";
const rupees = (n) => "₹" + Math.round(n).toLocaleString(locale());

let fxCache = null;
let hasPrice = false;
let busy = false;
let lastGram = null;
let lastTime = null;
let state = "loading";   // loading, ok, stale or fail

async function getJSON(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getUsdToInr() {
  if (fxCache && Date.now() - fxCache.time < FX_CACHE_MS) return fxCache.rate;
  const data = await getJSON(FX_URL);
  const rate = data && data.rates && data.rates.INR;
  if (!(rate > 0)) throw new Error("No exchange rate");
  fxCache = { rate, time: Date.now() };
  return rate;
}

// Price of 1 gram of 24K gold in rupees
function pricePerGram(usdPerOunce, usdToInr) {
  return (usdPerOunce / GRAMS_PER_OUNCE) * usdToInr
         * (1 + IMPORT_DUTY) * LOCAL_ADJUST;
}

function show(gram24) {
  for (const carat of [24, 22, 18]) {
    const gram = gram24 * carat / 24;
    $("g" + carat).textContent = rupees(gram);
    $("p" + carat).textContent = rupees(gram * 10);
  }
}

function showStatus() {
  const t = TEXT[lang];
  $("status").textContent =
    state === "ok" ? t.asOf + formatTime(lastTime) : t[state];
  $("status").className = state === "stale" || state === "fail" ? "error" : "";
}

function applyLanguage() {
  document.documentElement.lang = lang;
  document.title = TEXT[lang].title;
  for (const el of document.querySelectorAll("[data-t]")) {
    el.innerHTML = TEXT[lang][el.dataset.t];
  }
  $("lang").textContent = TEXT[lang].other;
  if (lastGram !== null) show(lastGram);
  showStatus();
}

const formatTime = (date) =>
  date.toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

async function update() {
  if (busy) return;
  busy = true;
  $("refresh").disabled = true;
  try {
    const [gold, rate] = await Promise.all([getJSON(GOLD_URL), getUsdToInr()]);
    if (!(gold.price > 0)) throw new Error("No gold price");

    lastGram = pricePerGram(gold.price, rate);
    lastTime = gold.updatedAt ? new Date(gold.updatedAt) : new Date();
    show(lastGram);
    state = "ok";
    showStatus();
    hasPrice = true;
  } catch (err) {
    console.error(err);
    state = hasPrice ? "stale" : "fail";
    showStatus();
  } finally {
    busy = false;
    $("refresh").disabled = false;
  }
}

$("refresh").addEventListener("click", update);
$("lang").addEventListener("click", () => {
  lang = lang === "en" ? "bn" : "en";
  try { localStorage.setItem("goldLang", lang); } catch (e) {}
  applyLanguage();
});
applyLanguage();
update();
setInterval(update, REFRESH_MS);
