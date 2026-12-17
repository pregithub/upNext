export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        }
      });
    }

    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword') || '';

    if (!keyword) {
      return Response.json({ success: false, error: 'Missing keyword', results: [] });
    }

    try {
      const response = await fetch(
        `https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          }
        }
      );

      const html = await response.text();
      const results = parseResults(html);

      return Response.json({
        success: true,
        keyword,
        count: results.length,
        results
      }, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
        }
      });
    } catch (error) {
      return Response.json({
        success: false,
        error: error.message,
        results: []
      }, {
        headers: {
          'Access-Control-Allow-Origin': '*',
        }
      });
    }
  }
};

function parseResults(html) {
  const results = [];
  const seen = new Set();

  // 解析 SSR 渲染的应用卡片
  const appItemRegex = /<a\s+href="(\/apps\/app-[^"]+)"\s+class="app-item"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3>[\s\S]*?<p>([^<]*)<\/p>[\s\S]*?<\/a>/g;
  let match;

  while ((match = appItemRegex.exec(html)) !== null) {
    const href = match[1];
    const title = match[2]?.trim() || '';
    const desc = match[3]?.trim() || '';
    
    const appId = href.match(/app-([a-zA-Z0-9]+)/)?.[1] || '';
    const key = title.toLowerCase();
    
    if (title && !seen.has(key)) {
      seen.add(key);
      results.push({
        id: appId,
        name: title,
        project: desc || title,
        img: ''
      });
    }
  }

  // 备用解析：直接从链接中提取
  if (results.length < 5) {
    const linkRegex = /<a[^>]+href="(\/apps\/app-[^"]+)"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3>/g;
    while ((match = linkRegex.exec(html)) !== null && results.length < 30) {
      const href = match[1];
      const title = match[2]?.trim() || '';
      const appId = href.match(/app-([a-zA-Z0-9]+)/)?.[1] || '';
      const key = title.toLowerCase();
      
      if (title && !seen.has(key)) {
        seen.add(key);
        results.push({
          id: appId,
          name: title,
          project: title,
          img: ''
        });
      }
    }
  }

  return results.slice(0, 30);
}