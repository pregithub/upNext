const http = require('http');
const https = require('https');

function fetchURL(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(20000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

function parseResults(html) {
  const results = [];
  const seen = new Set();

  const patterns = [
    /<img[^>]+alt="([^"]+)"[^>]+src="([^"]+\.(?:png|jpg|jpeg|webp|gif))"[^>]*>/g,
    /<img[^>]+src="([^"]+\.(?:png|jpg|jpeg|webp|gif))"[^>]+alt="([^"]+)"[^>]*>/g,
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(html)) !== null) {
      const alt = (match[1] || match[2])?.trim();
      const src = (match[2] || match[1]);
      
      if (!alt || alt.length < 2 || alt.length > 50) continue;
      if (!src || src.includes('data:')) continue;
      if (src.includes('logo') || src.includes('icon') || src.includes('avatar')) continue;
      
      const key = alt.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      
      const cleanSrc = src.startsWith('//') ? 'https:' + src : src;
      
      results.push({
        id: '',
        name: alt,
        project: alt,
        img: cleanSrc
      });
      
      if (results.length >= 30) break;
    }
    if (results.length >= 30) break;
  }

  const appPattern = /<a[^>]+href="(\/apps\/app-[^"]+)"[^>]*>[\s\S]*?<[^>]*>([^<]+)</g;
  let match;
  while ((match = appPattern.exec(html)) !== null && results.length < 30) {
    const name = match[2]?.trim();
    if (name && name.length > 1 && name.length < 50) {
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: match[1].replace('/apps/', ''),
          name: name,
          project: name,
          img: ''
        });
      }
    }
  }

  return results.slice(0, 30);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const keyword = url.searchParams.get('keyword') || '';

  if (!keyword) {
    res.writeHead(400);
    res.end(JSON.stringify({ success: false, error: 'Missing keyword', results: [] }));
    return;
  }

  try {
    console.log(`Searching: ${keyword}`);
    const html = await fetchURL(`https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`);
    const results = parseResults(html);
    
    console.log(`Found ${results.length} results`);
    
    res.writeHead(200);
    res.end(JSON.stringify({
      success: true,
      keyword,
      count: results.length,
      results
    }));
  } catch (error) {
    console.error('Error:', error.message);
    res.writeHead(500);
    res.end(JSON.stringify({
      success: false,
      error: error.message,
      results: []
    }));
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  秒哒作品搜索 API 服务`);
  console.log(`  运行地址: http://localhost:${PORT}`);
  console.log(`  使用方法: http://localhost:${PORT}/?keyword=关键词`);
  console.log(`========================================`);
});