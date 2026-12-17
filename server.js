const http = require('http');
const https = require('https');

function fetchURL(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

function parseMiaodaHTML(html) {
  const results = [];
  const seen = new Set();

  const appLinksRegex = /<a[^>]+href="(\/apps\/app-[^"]+)"[^>]*>[\s\S]*?<img[^>]+alt="([^"]*)"[^>]*>[\s\S]*?<\/a>/g;
  let match;

  while ((match = appLinksRegex.exec(html)) !== null) {
    const href = match[1];
    const alt = match[2] || '';
    const appId = href.match(/app-([a-zA-Z0-9]+)/)?.[1] || '';
    
    if (alt && alt.length > 0 && alt.length < 50) {
      const key = appId + '-' + alt;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: `app-${appId}`,
          name: alt,
          project: alt,
          img: ''
        });
      }
    }
  }

  const imgWithAltRegex = /<img[^>]+src="([^"]+)"[^>]+alt="([^"]+)"[^>]*>/g;
  const imgMap = {};
  while ((match = imgWithAltRegex.exec(html)) !== null) {
    const src = match[1];
    const alt = match[2];
    if (alt && alt.length > 0) {
      imgMap[alt] = src;
    }
  }

  results.forEach(item => {
    if (item.name && imgMap[item.name]) {
      item.img = imgMap[item.name];
    }
  });

  const onlyImgRegex = /<img[^>]+alt="([^"]+)"[^>]+src="([^"]+\.(?:png|jpg|jpeg|webp))"[^>]*>/g;
  while ((match = onlyImgRegex.exec(html)) !== null) {
    const alt = match[1];
    const src = match[2];
    const key = 'img-' + alt;
    if (!seen.has(key) && alt && alt.length > 1 && alt.length < 30) {
      seen.add(key);
      results.push({
        id: '',
        name: alt,
        project: alt,
        img: src
      });
    }
  }

  return results.slice(0, 30);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const keyword = url.searchParams.get('keyword');

  if (!keyword) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing keyword parameter' }));
    return;
  }

  try {
    console.log(`Searching for: ${keyword}`);
    const html = await fetchURL(`https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`);
    const results = parseMiaodaHTML(html);
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      keyword,
      count: results.length,
      results
    }));
  } catch (error) {
    console.error('Error:', error.message);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: false,
      error: error.message,
      results: []
    }));
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Usage: http://localhost:${PORT}/?keyword=AI创客家崇州`);
});