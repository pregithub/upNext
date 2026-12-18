const cacheData = {
  "AI创客家崇州": [
    { "id": "app-xxx1", "name": "三角洲-AI创客家崇州", "project": "三角洲游戏", "img": "" },
    { "id": "app-xxx2", "name": "迷你枪战—AI创客家崇州", "project": "枪战游戏", "img": "" },
    { "id": "app-xxx3", "name": "小人跑酷-Ai创客家崇州", "project": "跑酷游戏", "img": "" },
    { "id": "app-xxx4", "name": "雷霆之星——AI创客家崇州", "project": "雷霆之星", "img": "" },
    { "id": "app-xxx5", "name": "数学解谜--AI创客家崇州", "project": "数学解谜", "img": "" },
    { "id": "app-xxx6", "name": "三国杀-AI创客家崇州", "project": "三国杀", "img": "" },
    { "id": "app-xxx7", "name": "反义词大挑战-AI创客家崇州", "project": "反义词", "img": "" },
    { "id": "app-xxx8", "name": "狼人杀-AI创客家崇州", "project": "狼人杀", "img": "" },
    { "id": "app-xxx9", "name": "八仙！——AI创客家崇州", "project": "八仙", "img": "" },
    { "id": "app-xxx10", "name": "近义词大冒险-AI创客家崇州", "project": "近义词", "img": "" }
  ]
};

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
      // 首先检查缓存
      if (cacheData[keyword]) {
        return new Response(JSON.stringify({
          keyword,
          count: cacheData[keyword].length,
          results: cacheData[keyword]
        }), {
          headers: { 
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });
      }

      // 尝试从秒哒获取
      const response = await fetch(`https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Accept': 'text/html',
        }
      });

      const html = await response.text();
      const results = [];
      const seen = new Set();

      // 解析SSR内容
      const appItemRegex = /<a\s+href="(\/apps\/app-[^"]+)"\s+class="app-item"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3>[\s\S]*?<p>([^<]*)<\/p>/g;
      let match;
      
      while ((match = appItemRegex.exec(html)) !== null && results.length < 30) {
        const href = match[1];
        const title = match[2]?.trim() || '';
        const desc = match[3]?.trim() || '';
        
        if (title && !seen.has(title)) {
          seen.add(title);
          results.push({
            id: href,
            name: title,
            project: desc || title,
            img: ''
          });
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