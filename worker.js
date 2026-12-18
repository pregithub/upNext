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
  ],
  "AI创客家": [
    { "id": "app-yyy1", "name": "AI神话故事生成器-AI创客家", "project": "AI神话故事", "img": "" },
    { "id": "app-yyy2", "name": "战火前线-AI创客家", "project": "战火前线", "img": "" },
    { "id": "app-yyy3", "name": "赤壁.三国-AI创客家", "project": "赤壁三国", "img": "" },
    { "id": "app-yyy4", "name": "四角洲行动-青少年AI创客家-小南街", "project": "四角洲行动", "img": "" },
    { "id": "app-yyy5", "name": "百角洲行动——AI创客家", "project": "百角洲行动", "img": "" },
    { "id": "app-yyy6", "name": "贪吃蛇大作战-青少年AI创客家-小南街", "project": "贪吃蛇大作战", "img": "" },
    { "id": "app-yyy7", "name": "枪战射击游戏-青少年AI创客家619", "project": "枪战射击", "img": "" },
    { "id": "app-yyy8", "name": "超级跑酷-青少年AI创客家-小南街", "project": "超级跑酷", "img": "" },
    { "id": "app-yyy9", "name": "跑酷-青少年AI创客家-小南街", "project": "跑酷", "img": "" },
    { "id": "app-yyy10", "name": "逃离豆包-青少年AI创客家-小南街", "project": "逃离豆包", "img": "" }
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