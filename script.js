/* ===== BADSHAH STOCKS - MAIN SCRIPT ===== */

// ── HAMBURGER MENU ──────────────────────────────────────────────
const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');
if (hamburger) {
  hamburger.addEventListener('click', () => mobileMenu.classList.toggle('open'));
}

// ── AUTH STATE ───────────────────────────────────────────────────
function checkAuthState() {
  const user = JSON.parse(localStorage.getItem('bs_user') || 'null');
  const loginBtn = document.querySelector('.btn-outline[onclick*="auth"]');
  const signupBtn = document.querySelector('.btn-gold[onclick*="auth"]');
  const avatar = document.getElementById('userAvatar');
  const initial = document.getElementById('userInitial');
  if (user && avatar) {
    if (loginBtn) loginBtn.classList.add('hidden');
    if (signupBtn) signupBtn.classList.add('hidden');
    avatar.classList.remove('hidden');
    if (initial) initial.textContent = user.name.charAt(0).toUpperCase();
  }
}

function logout() {
  localStorage.removeItem('bs_user');
  window.location.reload();
}

// ── LIVE PRICES STATE ────────────────────────────────────────────
const PRICES = { gold: 0, silver: 0, btc: 0, eth: 0, sol: 0 };
const PREV   = { gold: 0, silver: 0, btc: 0, eth: 0, sol: 0 };
const CHANGES = { gold: 0, silver: 0, btc: 0, eth: 0, sol: 0 };

// ── FETCH GOLD & SILVER (CryptoCompare API key — accurate real-time)
async function fetchMetals() {
  const CC_KEY = '207fc6eed6914339a16fe254596a5534';
  try {
    const url  = `https://min-api.cryptocompare.com/data/pricemultifull?fsyms=XAU,XAG&tsyms=USD&api_key=${CC_KEY}`;
    const json = await (await fetch(url, { cache:'no-store' })).json();
    const xau  = json?.RAW?.XAU?.USD;
    const xag  = json?.RAW?.XAG?.USD;

    if (xau) {
      PREV.gold   = PRICES.gold;
      PRICES.gold = parseFloat(xau.PRICE);
      const goldChg = parseFloat(xau.CHANGEPCT24HOUR || 0).toFixed(2);
      CHANGES.gold  = goldChg;
      applyGoldToDOM(PRICES.gold, goldChg);
    }
    if (xag) {
      PREV.silver   = PRICES.silver;
      PRICES.silver = parseFloat(xag.PRICE);
      const silvChg = parseFloat(xag.CHANGEPCT24HOUR || 0).toFixed(2);
      CHANGES.silver = silvChg;
      updatePriceEl('silverPrice', PRICES.silver, PREV.silver, '$', 3);
      updateChangeEl('silverChange', silvChg);
    }
  } catch (_) {
    await fetchGoldFallback();
  }
}

async function fetchGoldFallback() {
  try {
    // goldprice.org free endpoint — returns current XAU/USD
    const res = await fetch(
      'https://data-asg.goldprice.org/dbXRates/USD',
      { cache: 'no-store' }
    );
    const data = await res.json();
    // xauPrice is per troy ounce in USD
    if (data && data.items && data.items[0]) {
      PREV.gold   = PRICES.gold;
      PRICES.gold = parseFloat(data.items[0].xauPrice);
      const goldChg = data.items[0].pcXau?.toFixed(2) || '0.00';
      CHANGES.gold = goldChg;
      applyGoldToDOM(PRICES.gold, goldChg);

      PREV.silver   = PRICES.silver;
      PRICES.silver = parseFloat(data.items[0].xagPrice);
      const silvChg = data.items[0].pcXag?.toFixed(2) || '0.00';
      updatePriceEl('silverPrice', PRICES.silver, PREV.silver, '$', 3);
      updateChangeEl('silverChange', silvChg);
    }
  } catch (_) { /* both sources failed — keep last known price */ }
}

function applyGoldToDOM(price, change) {
  updatePriceEl('goldPrice', price, PREV.gold, '$', 2);
  updateChangeEl('goldChange', change);

  const heroGold = document.getElementById('heroGold');
  if (heroGold) heroGold.textContent = '$' + price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  updateTicker();
}

// ── FETCH CRYPTO (CoinGecko free API) ────────────────────────────
async function fetchCrypto() {
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true',
      { cache: 'no-store' }
    );
    const data = await res.json();

    PREV.btc = PRICES.btc;
    PREV.eth = PRICES.eth;
    PREV.sol = PRICES.sol;

    PRICES.btc = data.bitcoin?.usd  || PRICES.btc;
    PRICES.eth = data.ethereum?.usd || PRICES.eth;
    PRICES.sol = data.solana?.usd   || PRICES.sol;

    const btcChg = parseFloat(data.bitcoin?.usd_24h_change  || 0).toFixed(2);
    const ethChg = parseFloat(data.ethereum?.usd_24h_change || 0).toFixed(2);
    const solChg = parseFloat(data.solana?.usd_24h_change   || 0).toFixed(2);

    CHANGES.btc = btcChg;
    CHANGES.eth = ethChg;
    CHANGES.sol = solChg;

    updatePriceEl('btcPrice', PRICES.btc, PREV.btc, '$', 0);
    updatePriceEl('ethPrice', PRICES.eth, PREV.eth, '$', 2);
    updatePriceEl('solPrice', PRICES.sol, PREV.sol, '$', 2);

    updateChangeEl('btcChange', btcChg);
    updateChangeEl('ethChange', ethChg);
    updateChangeEl('solChange', solChg);

    const heroBTC = document.getElementById('heroBTC');
    if (heroBTC) heroBTC.textContent = '$' + PRICES.btc.toLocaleString();
    const heroETH = document.getElementById('heroETH');
    if (heroETH) heroETH.textContent = '$' + PRICES.eth.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    updateTicker();
  } catch (_) { /* silent */ }
}

// ── FETCH ALL PRICES ─────────────────────────────────────────────
async function fetchPrices() {
  await Promise.allSettled([fetchMetals(), fetchCrypto()]);
}

function updatePriceEl(id, price, prev, prefix = '$', decimals = 2) {
  const el = document.getElementById(id);
  if (!el || !price) return;
  el.textContent = prefix + price.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  el.style.color = price >= prev ? 'var(--green)' : 'var(--red)';
  setTimeout(() => el.style.color = '', 1200);
}

function updateChangeEl(id, change) {
  const el = document.getElementById(id);
  if (!el) return;
  const val = parseFloat(change);
  el.textContent = (val >= 0 ? '+' : '') + val + '%';
  el.className = el.className.replace(/\bup\b|\bdown\b/g, '').trim();
  el.classList.add(val >= 0 ? 'up' : 'down');
}

// ── TICKER TAPE ──────────────────────────────────────────────────
function fmt(price, dec) {
  if (!price) return '--';
  return '$' + price.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
function fmtChg(c) {
  const v = parseFloat(c);
  return { text: (v >= 0 ? '+' : '') + v + '%', up: v >= 0 };
}
function updateTicker() {
  const ticker = document.getElementById('ticker');
  if (!ticker) return;
  const items = [
    { name: 'XAU/USD', price: fmt(PRICES.gold, 2),   ...fmtChg(CHANGES.gold)  },
    { name: 'BTC/USD', price: fmt(PRICES.btc, 0),    ...fmtChg(CHANGES.btc)   },
    { name: 'ETH/USD', price: fmt(PRICES.eth, 2),    ...fmtChg(CHANGES.eth)   },
    { name: 'XAG/USD', price: fmt(PRICES.silver, 3), ...fmtChg(CHANGES.silver)},
    { name: 'SOL/USD', price: fmt(PRICES.sol, 2),    ...fmtChg(CHANGES.sol)   },
    { name: 'EUR/USD', price: '1.0842',  text: '+0.12%', up: true  },
    { name: 'GBP/USD', price: '1.2734',  text: '-0.08%', up: false },
    { name: 'USD/JPY', price: '149.82',  text: '+0.22%', up: true  },
    { name: 'S&P 500', price: '5,248',   text: '+0.55%', up: true  },
    { name: 'NASDAQ',  price: '16,421',  text: '+0.78%', up: true  },
  ];
  const html = [...items, ...items].map(i => `
    <div class="ticker-item">
      <span class="t-name">${i.name}</span>
      <span class="t-price">${i.price}</span>
      <span class="${i.up ? 't-up' : 't-down'}">${i.text}</span>
    </div>
  `).join('');
  ticker.innerHTML = html;
}

// ── CHART SWITCHER ───────────────────────────────────────────────
function switchChart(name, btn) {
  document.querySelectorAll('.chart-container').forEach(c => c.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  const target = document.getElementById('chart-' + name);
  if (target) target.classList.add('active');
  if (btn) btn.classList.add('active');
}

// ── AUTH HELPERS ─────────────────────────────────────────────────
function switchAuth(mode) {
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const loginTab = document.getElementById('loginTab');
  const signupTab = document.getElementById('signupTab');
  if (!loginForm) return;

  if (mode === 'login') {
    loginForm.classList.add('active');
    signupForm.classList.remove('active');
    loginTab.classList.add('active');
    signupTab.classList.remove('active');
  } else {
    signupForm.classList.add('active');
    loginForm.classList.remove('active');
    signupTab.classList.add('active');
    loginTab.classList.remove('active');
  }
  clearErrors();
}

function clearErrors() {
  document.querySelectorAll('.field-error').forEach(e => e.textContent = '');
  document.querySelectorAll('.form-msg').forEach(e => { e.className = 'form-msg'; e.textContent = ''; });
  document.querySelectorAll('input').forEach(i => i.classList.remove('error'));
}

function showMsg(id, msg, type) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = 'form-msg ' + type;
}

function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled = loading;
  btn.style.opacity = loading ? '0.7' : '1';
  btn.querySelector('span').textContent = loading ? 'Please wait...' : btn.dataset.label || btn.querySelector('span').textContent;
}

// ── LOGIN ────────────────────────────────────────────────────────
function handleLogin(e) {
  e.preventDefault();
  clearErrors();
  const email = document.getElementById('loginEmail').value.trim();
  const pass  = document.getElementById('loginPassword').value;
  let valid = true;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    document.getElementById('loginEmailErr').textContent = 'Enter a valid email address.';
    document.getElementById('loginEmail').classList.add('error');
    valid = false;
  }
  if (!pass || pass.length < 6) {
    document.getElementById('loginPassErr').textContent = 'Password must be at least 6 characters.';
    document.getElementById('loginPassword').classList.add('error');
    valid = false;
  }
  if (!valid) return;

  setLoading('loginBtn', true);

  setTimeout(() => {
    const users = JSON.parse(localStorage.getItem('bs_users') || '[]');
    const user = users.find(u => u.email === email && u.password === btoa(pass));

    if (user) {
      localStorage.setItem('bs_user', JSON.stringify({ name: user.name, email: user.email }));
      if (document.getElementById('rememberMe')?.checked) {
        localStorage.setItem('bs_remember', email);
      }
      showMsg('loginMsg', '✓ Login successful! Redirecting...', 'success');
      setTimeout(() => window.location.href = 'index.html', 1200);
    } else {
      showMsg('loginMsg', '✗ Invalid email or password. Please try again.', 'error');
      setLoading('loginBtn', false);
    }
  }, 900);
}

// ── SIGNUP ───────────────────────────────────────────────────────
function handleSignup(e) {
  e.preventDefault();
  clearErrors();
  const first   = document.getElementById('signupFirst').value.trim();
  const last    = document.getElementById('signupLast').value.trim();
  const email   = document.getElementById('signupEmail').value.trim();
  const pass    = document.getElementById('signupPassword').value;
  const confirm = document.getElementById('signupConfirm').value;
  const agreed  = document.getElementById('agreeTerms').checked;
  let valid = true;

  if (!first || first.length < 2) {
    document.getElementById('firstErr').textContent = 'First name is required.';
    document.getElementById('signupFirst').classList.add('error');
    valid = false;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    document.getElementById('signupEmailErr').textContent = 'Enter a valid email address.';
    document.getElementById('signupEmail').classList.add('error');
    valid = false;
  }
  if (!pass || pass.length < 8) {
    document.getElementById('signupPassErr').textContent = 'Password must be at least 8 characters.';
    document.getElementById('signupPassword').classList.add('error');
    valid = false;
  }
  if (pass !== confirm) {
    document.getElementById('confirmErr').textContent = 'Passwords do not match.';
    document.getElementById('signupConfirm').classList.add('error');
    valid = false;
  }
  if (!agreed) {
    showMsg('signupMsg', 'You must agree to the Terms of Service.', 'error');
    valid = false;
  }
  if (!valid) return;

  setLoading('signupBtn', true);

  setTimeout(() => {
    const users = JSON.parse(localStorage.getItem('bs_users') || '[]');
    if (users.find(u => u.email === email)) {
      showMsg('signupMsg', '✗ An account with this email already exists.', 'error');
      setLoading('signupBtn', false);
      return;
    }
    users.push({ name: first + ' ' + last, email, password: btoa(pass) });
    localStorage.setItem('bs_users', JSON.stringify(users));
    localStorage.setItem('bs_user', JSON.stringify({ name: first + ' ' + last, email }));
    showMsg('signupMsg', '✓ Account created! Redirecting to dashboard...', 'success');
    setTimeout(() => window.location.href = 'index.html', 1400);
  }, 1000);
}

// ── PASSWORD TOGGLE ──────────────────────────────────────────────
function togglePass(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  btn.innerHTML = isPass ? '<i class="fas fa-eye-slash"></i>' : '<i class="fas fa-eye"></i>';
}

// ── PASSWORD STRENGTH ────────────────────────────────────────────
function checkStrength(val) {
  const fill  = document.getElementById('strengthFill');
  const label = document.getElementById('strengthLabel');
  if (!fill || !label) return;
  let score = 0;
  if (val.length >= 8) score++;
  if (/[A-Z]/.test(val)) score++;
  if (/[0-9]/.test(val)) score++;
  if (/[^A-Za-z0-9]/.test(val)) score++;
  const levels = [
    { w: '25%', color: '#ff4757', text: 'Weak' },
    { w: '50%', color: '#ffa502', text: 'Fair' },
    { w: '75%', color: '#eccc68', text: 'Good' },
    { w: '100%', color: '#2ed573', text: 'Strong' },
  ];
  const lvl = levels[score - 1] || { w: '0%', color: '', text: '' };
  fill.style.width = lvl.w;
  fill.style.background = lvl.color;
  label.textContent = lvl.text;
  label.style.color = lvl.color;
}

// ── SOCIAL LOGIN (DEMO) ──────────────────────────────────────────
function socialLogin(provider) {
  showMsg('loginMsg', `${provider} login coming soon. Use email login for now.`, 'error');
}

// ── CHECK URL HASH FOR SIGNUP ────────────────────────────────────
function checkHash() {
  if (window.location.hash === '#signup') switchAuth('signup');
}

// ── REMEMBER ME ─────────────────────────────────────────────────
function loadRemembered() {
  const saved = localStorage.getItem('bs_remember');
  const emailInput = document.getElementById('loginEmail');
  const rememberBox = document.getElementById('rememberMe');
  if (saved && emailInput) {
    emailInput.value = saved;
    if (rememberBox) rememberBox.checked = true;
  }
}

// ── INIT ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  checkAuthState();
  checkHash();
  loadRemembered();
  updateTicker();
  fetchPrices();

  setInterval(fetchPrices, 15000);
});
