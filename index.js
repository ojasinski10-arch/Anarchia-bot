const mineflayer = require('mineflayer');
const express = require('express');
const fs = require('fs');

// === KONFIGURACJA BOTA ===
const CONFIG = {
  host: 'anarchia.gg',
  port: 25565,
  username: 'TwojNickBota123', // ZMIEŃ NA UNIKALNY NICK NON-PREMIUM
  password: 'HasloDoBota123!', // ZMIEŃ NA HASŁO DO /register i /login
  version: '1.21.11',          // Wersja dla bota (działa przez ViaVersion)
  lobbySlot: 13,               // Slot w GUI wyboru trybu (środek = 13)
  scanIntervalMs: 60000        // Co 60 sekund (1 minuta) wpisuje /ah
};

const DB_FILE = './prices.json';
let marketData = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE)) : {};
let botStatus = 'Uruchamianie bota...';

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(marketData, null, 2));
}

// === SERWER WWW (PODGLĄD NA TELEFON + API DLA MODA) ===
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/api/prices', (req, res) => {
  res.json(marketData);
});

app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Anarchia.gg - Rynek 24/7</title>
  <script src="https://jsdelivr.net"></script>
  <style>
    body { font-family: sans-serif; background: #121212; color: #eee; margin: 0; padding: 15px; }
    h1 { color: #2ecc71; font-size: 20px; margin-bottom: 6px; }
    .status { background: #1e293b; color: #38bdf8; padding: 8px 12px; border-radius: 8px; font-size: 13px; margin-bottom: 12px; }
    input { width: 100%; padding: 10px; margin-bottom: 12px; border-radius: 8px; border: none; background: #222; color: #fff; box-sizing: border-box; }
    .card { background: #1e1e1e; padding: 12px; border-radius: 8px; margin-bottom: 10px; border-left: 4px solid #2ecc71; cursor: pointer; }
    .deal { border-left-color: #f1c40f; background: #262216; }
    .price { color: #2ecc71; font-weight: bold; }
    canvas { background: #1a1a1a; border-radius: 8px; padding: 8px; margin-bottom: 15px; }
  </style>
</head>
<body>
  <h1>📈 Anarchia.gg - Rynek Live (co 1 min)</h1>
  <div class="status">Status: <b>${botStatus}</b></div>
  <canvas id="priceChart" height="180"></canvas>
  <input type="text" id="search" placeholder="Szukaj przedmiotu..." oninput="renderList()">
  <div id="list"></div>

  <script>
    let allData = {};
    let chart = null;

    async function loadData() {
      const res = await fetch('/api/prices');
      allData = await res.json();
      renderList();
      const firstKey = Object.keys(allData)[0];
      if (firstKey && !chart) showChart(firstKey);
    }

    function renderList() {
      const q = document.getElementById('search').value.toLowerCase();
      const list = document.getElementById('list');
      list.innerHTML = '';

      Object.entries(allData)
        .filter(([name]) => name.toLowerCase().includes(q))
        .forEach(([name, samples]) => {
          if (!samples.length) return;
          const prices = samples.map(s => s.price);
          const avg = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
          const last = prices[prices.length - 1];
          const isDeal = last < avg * 0.85;

          const div = document.createElement('div');
          div.className = 'card' + (isDeal ? ' deal' : '');
          div.onclick = () => showChart(name);
          div.innerHTML = \`
            <div><strong>\${name}</strong> \${isDeal ? '🔥 OKAZJA (-15%+)' : ''}</div>
            <div style="font-size:13px; color:#aaa; margin-top:4px;">
              Aktualnie: <span class="price">\${last.toLocaleString()}$</span> | Średnia: \${avg.toLocaleString()}$
            </div>
          \`;
          list.appendChild(div);
        });
    }

    function showChart(name) {
      const samples = allData[name] || [];
      const ctx = document.getElementById('priceChart').getContext('2d');
      if (chart) chart.destroy();
      chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: samples.map(s => new Date(s.time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})),
          datasets: [{
            label: name + ' ($)',
            data: samples.map(s => s.price),
            borderColor: '#2ecc71',
            tension: 0.25,
            fill: false
          }]
        }
      });
    }

    loadData();
    setInterval(loadData, 30000);
  </script>
</body>
</html>
  `);
});

app.listen(PORT, () => console.log('Panel podglądu na telefon działa na porcie ' + PORT));

// === LOGIKA BOTA MINECRAFT ===
function startBot() {
  const bot = mineflayer.createBot({
    host: CONFIG.host,
    port: CONFIG.port,
    username: CONFIG.username,
    version: CONFIG.version
  });

  let inGame = false;

  bot.on('messagestr', (msg) => {
    const lower = msg.toLowerCase();
    console.log('[CZAT]', msg);

    if (lower.includes('/register')) {
      botStatus = 'Rejestracja na lobby...';
      bot.chat(\`/register \${CONFIG.password} \${CONFIG.password}\`);
    } else if (lower.includes('/login')) {
      botStatus = 'Logowanie na lobby...';
      bot.chat(\`/login \${CONFIG.password}\`);
    }

    const codeMatch = msg.match(/(?:kod|liczbe|wpisz)[:\s]+(\d{3,6})/i);
    if (codeMatch) {
      bot.chat(codeMatch[1]);
    }

    if (lower.includes('zalogowano') || lower.includes('pomyślnie')) {
      botStatus = 'Zalogowano! Wchodzenie na Anarchię...';
      setTimeout(() => {
        bot.setQuickBarSlot(0);
        bot.activateItem();
      }, 2000);
    }
  });

  bot.on('windowOpen', (window) => {
    const title = JSON.stringify(window.title).toLowerCase();

    if (!title.includes('rynek') && !title.includes('aukcj') && !title.includes('ah') && !inGame) {
      setTimeout(() => {
        if (window.slots[CONFIG.lobbySlot]) {
          bot.clickWindow(CONFIG.lobbySlot, 0, 0);
          inGame = true;
          botStatus = 'Online na Anarchia.gg! Skanowanie co 60s...';
        }
      }, 1500);
      return;
    }

    const now = Date.now();
    let count = 0;

    for (let i = 0; i < 45; i++) {
      const item = window.slots[i];
      if (!item || !item.nbt) continue;

      const rawText = JSON.stringify(item.nbt);
      const priceMatch = rawText.match(/(?:cena|koszt|price)[^0-9]{0,15}([0-9.,\s]+)/i) || rawText.match(/([0-9.,]+)\s*\$/);

      if (priceMatch) {
        const cleanPrice = parseFloat(priceMatch[1].replace(/[\s,]/g, ''));
        if (!isNaN(cleanPrice) && cleanPrice > 0) {
          const itemName = item.displayName || item.name;
          const unitPrice = Math.round(cleanPrice / (item.count || 1));

          if (!marketData[itemName]) marketData[itemName] = [];
          marketData[itemName].push({ time: now, price: unitPrice });

          if (marketData[itemName].length > 500) marketData[itemName].shift();
          count++;
        }
      }
    }

    if (count > 0) {
      saveDB();
      botStatus = \`Zeskanowano \${count} ofert (\${new Date().toLocaleTimeString('pl-PL')})\`;
    }
  });

  setInterval(() => {
    if (inGame) {
      bot.chat('/ah');
    }
  }, CONFIG.scanIntervalMs);

  bot.on('end', () => {
    botStatus = 'Rozłączono. Ponowne łączenie za 15s...';
    inGame = false;
    setTimeout(startBot, 15000);
  });

  bot.on('error', (err) => {
    botStatus = 'Błąd: ' + err.message;
    console.log('Błąd:', err.message);
  });
}

startBot();
