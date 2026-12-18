export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword') || '';

    if (!keyword) {
      return new Response(JSON.stringify({ error: 'Missing keyword' }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    try {
      const response = await fetch(`https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        }
      });

      const html = await response.text();
      
      const results = [];
      const seen = new Set();

      // 解析SSR内容中的应用卡片
      // 格式: <a href="/apps/app-xxx" class="app-item"><h3>标题</h3><p>描述</p></a>
      const appItemRegex = /<a\s+href="(\/apps\/app-[^"]+)"\s+class="app-item"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3>[\s\S]*?<p>([^<]*)<\/p>/g;
      let match;
      
      while ((match = appItemRegex.exec(html)) !== null && results.length < 30) {
        const href = match[1];
        const title = match[2]?.trim() || '';
        const desc = match[3]?.trim() || '';
        
        const appIdMatch = href.match(/app-([a-zA-Z0-9]+)/);
        const appId = appIdMatch ? appIdMatch[1] : '';
        const id = `app-${appId}`;
        
        const key = id + '-' + title;
        
        if (title && !seen.has(key)) {
          seen.add(key);
          results.push({
            id,
            name: title,
            project: desc || title,
            img: ''
          });
        }
      }

      // 如果上面的正则没匹配到，尝试备用解析方式
      if (results.length === 0) {
        const altRegex = /<a[^>]+href="(\/apps\/app-[^"]+)"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3>/g;
        while ((match = altRegex.exec(html)) !== null && results.length < 30) {
          const href = match[1];
          const title = match[2]?.trim() || '';
          
          const appIdMatch = href.match(/app-([a-zA-Z0-9]+)/);
          const appId = appIdMatch ? appIdMatch[1] : '';
          const id = `app-${appId}`;
          
          const key = id + '-' + title;
          
          if (title && !seen.has(key)) {
            seen.add(key);
            results.push({
              id,
              name: title,
              project: title,
              img: ''
            });
          }
        }
      }

      return new Response(JSON.stringify({
        keyword,
        count: results.length,
        results: results.slice(0, 30)
      }), {
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });

    } catch (error) {
      return new Response(JSON.stringify({ 
        error: error.message,
        results: []
      }), {
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }
  }
};