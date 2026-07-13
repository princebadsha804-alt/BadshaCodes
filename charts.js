/* ============================================================
   BADSHAH STOCKS — LIVE CHARTS ENGINE
   Gold/Silver : goldprice.org (tick every 3s) → live candles
   Crypto      : Binance WebSocket (real-time kline stream)
   Forex/Oil   : CryptoCompare REST (poll every 5s)
   Chart lib   : Lightweight Charts v4 (MIT, open source)
   ============================================================ */
'use strict';

// ── PAIR CONFIG ──────────────────────────────────────────────────
const PAIR_CONFIG = {
  XAUUSD: { label:'XAU/USD', sub:'Gold Spot',       type:'metal',  dec:2, icon:'fas fa-coins',         color:'#FFD700' },
  XAGUSD: { label:'XAG/USD', sub:'Silver Spot',     type:'metal',  dec:3, icon:'fas fa-circle-dot',    color:'#c0c0c0' },
  USOIL:  { label:'WTI/USD', sub:'Crude Oil',       type:'oil',    dec:2, icon:'fas fa-oil-well',      color:'#c87941' },
  UKOIL:  { label:'BRENT',   sub:'Brent Crude',     type:'oil',    dec:2, icon:'fas fa-oil-well',      color:'#c87941' },
  BTCUSD: { label:'BTC/USD', sub:'Bitcoin',         type:'crypto', dec:0, icon:'fab fa-bitcoin',       color:'#f7931a', binance:'BTCUSDT' },
  ETHUSD: { label:'ETH/USD', sub:'Ethereum',        type:'crypto', dec:2, icon:'fab fa-ethereum',      color:'#627eea', binance:'ETHUSDT' },
  SOLUSD: { label:'SOL/USD', sub:'Solana',          type:'crypto', dec:2, icon:'fas fa-sun',           color:'#9945ff', binance:'SOLUSDT' },
  BNBUSD: { label:'BNB/USD', sub:'BNB Chain',       type:'crypto', dec:2, icon:'fas fa-coins',         color:'#f3ba2f', binance:'BNBUSDT' },
  XRPUSD: { label:'XRP/USD', sub:'Ripple',          type:'crypto', dec:4, icon:'fas fa-water',         color:'#00aae4', binance:'XRPUSDT' },
  ADAUSD: { label:'ADA/USD', sub:'Cardano',         type:'crypto', dec:4, icon:'fas fa-circle',        color:'#0033ad', binance:'ADAUSDT' },
  EURUSD: { label:'EUR/USD', sub:'Euro / Dollar',   type:'forex',  dec:5, icon:'fas fa-euro-sign',     color:'#0078ff' },
  GBPUSD: { label:'GBP/USD', sub:'Pound / Dollar',  type:'forex',  dec:5, icon:'fas fa-sterling-sign', color:'#00b464' },
  USDJPY: { label:'USD/JPY', sub:'Dollar / Yen',    type:'forex',  dec:3, icon:'fas fa-yen-sign',      color:'#ff3c3c' },
  USDCHF: { label:'USD/CHF', sub:'Dollar / Franc',  type:'forex',  dec:5, icon:'fas fa-franc-sign',    color:'#dc143c' },
  AUDUSD: { label:'AUD/USD', sub:'Aussie / Dollar', type:'forex',  dec:5, icon:'fas fa-dollar-sign',   color:'#00b4d8' },
  USDCAD: { label:'USD/CAD', sub:'Dollar / CAD',    type:'forex',  dec:5, icon:'fas fa-dollar-sign',   color:'#ff6b35' },
  NZDUSD: { label:'NZD/USD', sub:'Kiwi / Dollar',   type:'forex',  dec:5, icon:'fas fa-dollar-sign',   color:'#2ed573' },
  AAPL:   { label:'AAPL',    sub:'Apple Inc.',       type:'stock',  dec:2, icon:'fab fa-apple',         color:'#c8c8c8' },
  TSLA:   { label:'TSLA',    sub:'Tesla Inc.',       type:'stock',  dec:2, icon:'fas fa-car',           color:'#cc0000' },
  MSFT:   { label:'MSFT',    sub:'Microsoft',        type:'stock',  dec:2, icon:'fab fa-microsoft',     color:'#0078d4' },
  NVDA:   { label:'NVDA',    sub:'NVIDIA',           type:'stock',  dec:2, icon:'fas fa-microchip',     color:'#76b900' },
  AMZN:   { label:'AMZN',    sub:'Amazon',           type:'stock',  dec:2, icon:'fab fa-amazon',        color:'#ff9900' },
  GOOGL:  { label:'GOOGL',   sub:'Alphabet',         type:'stock',  dec:2, icon:'fab fa-google',        color:'#4285f4' },
};

// TF in minutes for candle bucket calculation
const TF_MINUTES = { '1':1,'5':5,'15':15,'60':60,'240':240,'D':1440,'W':10080 };

// ── STATE ────────────────────────────────────────────────────────
let currentPair  = 'XAUUSD';
let currentTF    = '60';
let currentType  = 'candle';
let chart        = null;
let candleSeries = null;
let volumeSeries = null;
let ws           = null;
let pollTimer    = null;
let goldTimer    = null;
let liveCandle   = null;   // current building candle for gold
let goldPrev     = 0;

// ── INIT ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const urlPair = new URLSearchParams(window.location.search).get('pair');
  if (urlPair && PAIR_CONFIG[urlPair]) {
    currentPair = urlPair;
    document.querySelectorAll('.pair-item').forEach(el =>
      el.classList.toggle('active', el.dataset.pair === currentPair)
    );
  }
  initChart();
  loadPair(currentPair);
  startSidebarPrices();
  setInterval(startSidebarPrices, 20000);
});

// ── BUILD CHART ──────────────────────────────────────────────────
function initChart() {
  const container = document.getElementById('chartContainer');
  container.innerHTML = '';

  chart = LightweightCharts.createChart(container, {
    width:  container.clientWidth,
    height: container.clientHeight || 480,
    layout: {
      background: { color: '#0a0a0a' },
      textColor:  '#888',
      fontFamily: 'Inter, sans-serif',
      fontSize:   11,
    },
    grid: {
      vertLines: { color: 'rgba(255,255,255,0.03)' },
      horzLines: { color: 'rgba(255,255,255,0.03)' },
    },
    crosshair: {
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: { color: 'rgba(255,215,0,0.5)', labelBackgroundColor: '#1c1c1c' },
      horzLine: { color: 'rgba(255,215,0,0.5)', labelBackgroundColor: '#1c1c1c' },
    },
    rightPriceScale: { borderColor: 'rgba(255,255,255,0.06)' },
    timeScale: {
      borderColor:    'rgba(255,255,255,0.06)',
      timeVisible:    true,
      secondsVisible: false,
    },
    handleScroll: true,
    handleScale:  true,
  });

  new ResizeObserver(() => {
    if (chart) chart.applyOptions({
      width:  container.clientWidth,
      height: container.clientHeight || 480,
    });
  }).observe(container);

  chart.subscribeCrosshairMove(param => {
    if (!param?.time || !candleSeries) return;
    const d    = param.seriesData.get(candleSeries);
    if (!d) return;
    const dec  = PAIR_CONFIG[currentPair].dec;
    const fmt  = v => v?.toFixed(dec) ?? '--';
    document.getElementById('ohlcO').textContent = fmt(d.open);
    document.getElementById('ohlcH').textContent = fmt(d.high);
    document.getElementById('ohlcL').textContent = fmt(d.low);
    document.getElementById('ohlcC').textContent = fmt(d.close ?? d.value);
    const dt = new Date(param.time * 1000);
    document.getElementById('ohlcTime').textContent =
      dt.toLocaleString('en-US', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
  });
}

// ── LOAD PAIR ────────────────────────────────────────────────────
async function loadPair(pair) {
  currentPair = pair;
  const cfg   = PAIR_CONFIG[pair];
  if (!cfg) return;

  document.getElementById('chartPairName').textContent = cfg.label;
  document.getElementById('chartPairSub').textContent  = cfg.sub;
  document.getElementById('chartIcon').innerHTML = `<i class="${cfg.icon}" style="color:${cfg.color}"></i>`;

  showLoading(true);
  stopAllFeeds();

  if (candleSeries) { try { chart.removeSeries(candleSeries); } catch(_){} candleSeries = null; }
  if (volumeSeries) { try { chart.removeSeries(volumeSeries); } catch(_){} volumeSeries = null; }

  // Volume behind candles
  volumeSeries = chart.addHistogramSeries({
    priceFormat:  { type: 'volume' },
    priceScaleId: 'vol',
    scaleMargins: { top: 0.85, bottom: 0 },
  });

  if (currentType === 'candle') {
    candleSeries = chart.addCandlestickSeries({
      upColor:         '#00d084', downColor:        '#ff4757',
      borderUpColor:   '#00d084', borderDownColor:  '#ff4757',
      wickUpColor:     '#00d084', wickDownColor:    '#ff4757',
    });
  } else {
    candleSeries = chart.addLineSeries({
      color: cfg.color, lineWidth: 2,
      crosshairMarkerVisible: true, crosshairMarkerRadius: 5,
    });
  }

  const candles = await fetchHistory(pair, currentTF);
  if (candles.length) {
    setChartData(candles);
    chart.timeScale().fitContent();
    liveCandle = { ...candles[candles.length - 1] };
    updateOHLC(liveCandle);
    updateHeaderPrice(liveCandle.close);
  }

  showLoading(false);
  startLiveFeed(pair);
}

function setChartData(candles) {
  if (currentType === 'candle') {
    candleSeries.setData(candles);
    volumeSeries.setData(candles.map(c => ({
      time:  c.time,
      value: c.volume || 0,
      color: c.close >= c.open ? 'rgba(0,208,132,0.2)' : 'rgba(255,71,87,0.2)',
    })));
  } else {
    candleSeries.setData(candles.map(c => ({ time: c.time, value: c.close })));
  }
}

// ── FETCH HISTORY ────────────────────────────────────────────────
async function fetchHistory(pair, tf) {
  const cfg = PAIR_CONFIG[pair];
  try {
    if (cfg.type === 'crypto') return await fetchBinanceHistory(cfg.binance, tf);
    return await fetchCCHistory(pair, tf);
  } catch(e) { console.warn('fetchHistory:', e); return []; }
}

// Binance klines REST
async function fetchBinanceHistory(symbol, tf) {
  const imap = { '1':'1m','5':'5m','15':'15m','60':'1h','240':'4h','D':'1d','W':'1w' };
  const url  = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${imap[tf]||'1h'}&limit=300`;
  const data = await (await fetch(url)).json();
  return data.map(k => ({
    time:   Math.floor(k[0]/1000),
    open:   +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5],
  }));
}

// ── CRYPTOCOMPARE API KEY ────────────────────────────────────────
const CC_KEY = '207fc6eed6914339a16fe254596a5534';

// CryptoCompare OHLCV — gold, silver, forex, oil, stocks
async function fetchCCHistory(pair, tf) {
  const symMap = {
    XAUUSD:{ f:'XAU',  t:'USD' }, XAGUSD:{ f:'XAG',  t:'USD' },
    USOIL: { f:'OIL',  t:'USD' }, UKOIL: { f:'OIL',  t:'USD' },
    EURUSD:{ f:'EUR',  t:'USD' }, GBPUSD:{ f:'GBP',  t:'USD' },
    USDJPY:{ f:'USD',  t:'JPY' }, USDCHF:{ f:'USD',  t:'CHF' },
    AUDUSD:{ f:'AUD',  t:'USD' }, USDCAD:{ f:'USD',  t:'CAD' },
    NZDUSD:{ f:'NZD',  t:'USD' },
    AAPL:  { f:'AAPL', t:'USD' }, TSLA:  { f:'TSLA', t:'USD' },
    MSFT:  { f:'MSFT', t:'USD' }, NVDA:  { f:'NVDA', t:'USD' },
    AMZN:  { f:'AMZN', t:'USD' }, GOOGL: { f:'GOOGL',t:'USD' },
  };
  const s = symMap[pair]; if (!s) return [];
  const ep  = (tf==='D'||tf==='W') ? 'histoday' : +tf>=60 ? 'histohour' : 'histominute';
  const url = `https://min-api.cryptocompare.com/data/v2/${ep}?fsym=${s.f}&tsym=${s.t}&limit=300&api_key=${CC_KEY}`;
  const json = await (await fetch(url)).json();
  if (!json?.Data?.Data) return [];
  return json.Data.Data.filter(c => c.open > 0).map(c => ({
    time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volumeto||0,
  }));
}

// CryptoCompare latest price — used for live gold/silver/forex tick
async function fetchCCPrice(fsym, tsym) {
  const url  = `https://min-api.cryptocompare.com/data/price?fsym=${fsym}&tsyms=${tsym}&api_key=${CC_KEY}`;
  const json = await (await fetch(url, { cache:'no-store' })).json();
  return json?.[tsym] || null;
}

// ── LIVE FEEDS ───────────────────────────────────────────────────
function startLiveFeed(pair) {
  const cfg = PAIR_CONFIG[pair];
  if (cfg.type === 'crypto' && cfg.binance) {
    startBinanceWS(pair, cfg.binance);
  } else if (cfg.type === 'metal') {
    startGoldLiveFeed(pair);
  } else {
    startPollingFeed(pair);
  }
}

// ── BINANCE WEBSOCKET (crypto) ───────────────────────────────────
function startBinanceWS(pair, symbol) {
  closeWS();
  const imap = { '1':'1m','5':'5m','15':'15m','60':'1h','240':'4h','D':'1d','W':'1w' };
  ws = new WebSocket(`wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@kline_${imap[currentTF]||'1h'}`);

  ws.onmessage = e => {
    const k = JSON.parse(e.data).k;
    if (!k) return;
    const candle = {
      time: Math.floor(k.t/1000),
      open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v,
    };
    pushCandle(candle);
    updateHeaderPrice(candle.close);
    updateSidebarPrice(pair, candle.close);
  };
  ws.onerror = () => { closeWS(); setTimeout(() => startBinanceWS(pair, symbol), 3000); };
}

// ── GOLD LIVE FEED (CryptoCompare API key → accurate live candles)
function startGoldLiveFeed(pair) {
  clearInterval(goldTimer);
  liveCandle = null;
  goldPrev   = 0;

  const fsym = pair === 'XAGUSD' ? 'XAG' : 'XAU';

  const fetchTick = async () => {
    if (currentPair !== pair) { clearInterval(goldTimer); return; }
    try {
      // Primary: CryptoCompare live price with API key
      const url  = `https://min-api.cryptocompare.com/data/price?fsym=${fsym}&tsyms=USD&api_key=${CC_KEY}`;
      const json = await (await fetch(url, { cache:'no-store' })).json();
      const price = parseFloat(json?.USD);
      if (!price || isNaN(price)) throw new Error('no price');
      applyGoldTick(pair, price);
    } catch(_) {
      // Fallback: goldprice.org (no key needed)
      try {
        const res  = await fetch('https://data-asg.goldprice.org/dbXRates/USD', { cache:'no-store' });
        const data = await res.json();
        if (!data?.items?.[0]) return;
        const price = pair === 'XAGUSD'
          ? parseFloat(data.items[0].xagPrice)
          : parseFloat(data.items[0].xauPrice);
        if (!price || isNaN(price)) return;
        applyGoldTick(pair, price);
      } catch(_) {}
    }
  };

  fetchTick();
  goldTimer = setInterval(fetchTick, 3000);
}

function applyGoldTick(pair, price) {
  const tfMin  = TF_MINUTES[currentTF] || 60;
  const now    = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(now / (tfMin * 60)) * (tfMin * 60);

  if (!liveCandle || liveCandle.time !== bucket) {
    liveCandle = { time: bucket, open: price, high: price, low: price, close: price, volume: 1 };
  } else {
    liveCandle.close  = price;
    liveCandle.high   = Math.max(liveCandle.high, price);
    liveCandle.low    = Math.min(liveCandle.low,  price);
    liveCandle.volume += 1;
  }

  pushCandle(liveCandle);
  updateHeaderPrice(price);
  updateSidebarPrice(pair, price);

  const chgEl = document.getElementById('chartLiveChange');
  if (chgEl && goldPrev) {
    const pct = (((price - goldPrev) / goldPrev) * 100).toFixed(2);
    chgEl.textContent = (pct >= 0 ? '+' : '') + pct + '%';
    chgEl.className   = 'chart-live-change ' + (pct >= 0 ? 'up' : 'down');
  }
  goldPrev = price;
}

// ── POLLING FEED (forex / oil / stocks) ─────────────────────────
function startPollingFeed(pair) {
  clearInterval(pollTimer);
  const run = async () => {
    if (currentPair !== pair) { clearInterval(pollTimer); return; }
    const candles = await fetchHistory(pair, currentTF);
    if (!candles.length) return;
    const last = candles[candles.length - 1];
    pushCandle(last);
    updateHeaderPrice(last.close);
    updateSidebarPrice(pair, last.close);
  };
  run();
  pollTimer = setInterval(run, 5000);
}

// ── PUSH CANDLE TO CHART ─────────────────────────────────────────
function pushCandle(candle) {
  if (!candleSeries) return;
  try {
    if (currentType === 'candle') {
      candleSeries.update(candle);
      if (volumeSeries) volumeSeries.update({
        time:  candle.time,
        value: candle.volume || 0,
        color: candle.close >= candle.open ? 'rgba(0,208,132,0.2)' : 'rgba(255,71,87,0.2)',
      });
    } else {
      candleSeries.update({ time: candle.time, value: candle.close });
    }
    updateOHLC(candle);
  } catch(_) {}
}

// ── STOP ALL FEEDS ───────────────────────────────────────────────
function stopAllFeeds() {
  closeWS();
  clearInterval(pollTimer);
  clearInterval(goldTimer);
  pollTimer = null;
  goldTimer = null;
}

function closeWS() {
  if (ws) { try { ws.close(); } catch(_){} ws = null; }
}

// ── UI HELPERS ───────────────────────────────────────────────────
function updateHeaderPrice(price) {
  const cfg = PAIR_CONFIG[currentPair];
  const el  = document.getElementById('chartLivePrice');
  if (!el) return;
  const prev = parseFloat(el.dataset.prev || price);
  el.textContent  = '$' + price.toFixed(cfg.dec);
  el.dataset.prev = price;
  el.style.color  = price >= prev ? 'var(--green)' : 'var(--red)';
  setTimeout(() => el.style.color = 'var(--text)', 700);
}

function updateOHLC(c) {
  if (!c) return;
  const d = PAIR_CONFIG[currentPair].dec;
  document.getElementById('ohlcO').textContent = c.open?.toFixed(d)  ?? '--';
  document.getElementById('ohlcH').textContent = c.high?.toFixed(d)  ?? '--';
  document.getElementById('ohlcL').textContent = c.low?.toFixed(d)   ?? '--';
  document.getElementById('ohlcC').textContent = (c.close ?? c.value)?.toFixed(d) ?? '--';
}

function updateSidebarPrice(pair, price) {
  const el = document.getElementById('sp-' + pair);
  if (el) el.textContent = '$' + price.toFixed(PAIR_CONFIG[pair].dec);
}

function showLoading(show) {
  const el = document.getElementById('chartLoading');
  if (el) el.style.display = show ? 'flex' : 'none';
}

// ── SIDEBAR PRICES ───────────────────────────────────────────────
async function startSidebarPrices() {
  // Crypto — CoinGecko
  try {
    const res  = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin,ripple,cardano&vs_currencies=usd&include_24hr_change=true');
    const data = await res.json();
    const map  = { BTCUSD:'bitcoin', ETHUSD:'ethereum', SOLUSD:'solana', BNBUSD:'binancecoin', XRPUSD:'ripple', ADAUSD:'cardano' };
    for (const [pair, id] of Object.entries(map)) {
      const d = data[id]; if (!d) continue;
      const cfg = PAIR_CONFIG[pair];
      const pe  = document.getElementById('sp-' + pair);
      const ce  = document.getElementById('sc-' + pair);
      if (pe) pe.textContent = '$' + d.usd.toFixed(cfg.dec);
      if (ce) {
        const chg = parseFloat(d.usd_24h_change || 0).toFixed(2);
        ce.textContent = (chg >= 0 ? '+' : '') + chg + '%';
        ce.className   = 'pi-change ' + (chg >= 0 ? 'up' : 'down');
      }
    }
  } catch(_) {}

  // Gold & Silver — CryptoCompare with API key (accurate)
  try {
    const url  = `https://min-api.cryptocompare.com/data/pricemultifull?fsyms=XAU,XAG&tsyms=USD&api_key=${CC_KEY}`;
    const json = await (await fetch(url, { cache:'no-store' })).json();
    const xau  = json?.RAW?.XAU?.USD;
    const xag  = json?.RAW?.XAG?.USD;
    if (xau) setSidebarItem('XAUUSD', xau.PRICE, xau.CHANGEPCT24HOUR?.toFixed(2) || '0.00', 2);
    if (xag) setSidebarItem('XAGUSD', xag.PRICE, xag.CHANGEPCT24HOUR?.toFixed(2) || '0.00', 3);
  } catch(_) {
    // Fallback goldprice.org
    try {
      const res  = await fetch('https://data-asg.goldprice.org/dbXRates/USD', { cache:'no-store' });
      const data = await res.json();
      if (data?.items?.[0]) {
        setSidebarItem('XAUUSD', parseFloat(data.items[0].xauPrice), parseFloat(data.items[0].pcXau||0).toFixed(2), 2);
        setSidebarItem('XAGUSD', parseFloat(data.items[0].xagPrice), parseFloat(data.items[0].pcXag||0).toFixed(2), 3);
      }
    } catch(_) {}
  }
}

function setSidebarItem(pair, price, chg, dec) {
  const pe = document.getElementById('sp-' + pair);
  const ce = document.getElementById('sc-' + pair);
  if (pe) pe.textContent = '$' + parseFloat(price).toFixed(dec);
  if (ce) {
    ce.textContent = (parseFloat(chg) >= 0 ? '+' : '') + chg + '%';
    ce.className   = 'pi-change ' + (parseFloat(chg) >= 0 ? 'up' : 'down');
  }
}

// ── CONTROLS ─────────────────────────────────────────────────────
function selectPair(pair, el) {
  if (pair === currentPair) return;
  document.querySelectorAll('.pair-item').forEach(i => i.classList.remove('active'));
  if (el) el.classList.add('active');
  loadPair(pair);
}

function setTimeframe(tf, btn) {
  document.querySelectorAll('.tf-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  currentTF = tf;
  loadPair(currentPair);
}

function setChartType(type, btn) {
  document.querySelectorAll('.ct-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  currentType = type;
  loadPair(currentPair);
}

function filterPairs(query) {
  const q = query.toLowerCase();
  document.querySelectorAll('.pair-item').forEach(el => {
    el.style.display = el.querySelector('.pi-name')?.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
  document.querySelectorAll('.pair-group').forEach(grp => {
    grp.style.display = [...grp.querySelectorAll('.pair-item')].some(e => e.style.display !== 'none') ? '' : 'none';
  });
}
