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
      
      const imgMatches = html.match(/<img[^>]+src="([^"]+)"/g) || [];
      const appIdMatches = html.match(/app-([a-zA-Z0-9]+)/g) || [];
      const nameMatches = html.match(/alt="([^"]+)"/g) || [];
      
      const seen = new Set();
      
      for (let i = 0; i < Math.min(imgMatches.length, 50); i++) {
        const imgMatch = imgMatches[i];
        const srcMatch = imgMatch.match(/src="([^"]+)"/);
        if (!srcMatch) continue;
        
        let imgUrl = srcMatch[1];
        if (imgUrl.startsWith('//')) {
          imgUrl = 'https:' + imgUrl;
        }
        if (!imgUrl.includes('miaoda.cn') && !imgUrl.startsWith('http')) continue;
        
        const appIdMatch = appIdMatches[i] ? appIdMatches[i].replace('app-', '') : '';
        const nameMatch = nameMatches[i] ? nameMatches[i].replace(/alt="/, '').replace(/"/, '') : '';
        
        const id = `app-${appIdMatch}`;
        const key = id + '-' + nameMatch;
        
        if (seen.has(key) || !imgUrl) continue;
        seen.add(key);
        
        if (imgUrl && nameMatch) {
          results.push({
            id,
            name: nameMatch,
            project: nameMatch,
            img: imgUrl
          });
        }
      }

      const titleMatches = html.match(/<a[^>]+href="\/apps\/app-([^"]+)"[^>]*>([^<]+)/g) || [];
      for (const match of titleMatches.slice(0, 30)) {
        const hrefMatch = match.match(/href="\/apps\/app-([^"]+)"/);
        const textMatch = match.match(/>([^<]+)</);
        
        if (hrefMatch && textMatch) {
          const appId = hrefMatch[1];
          const title = textMatch[1].trim();
          const id = `app-${appId}`;
          const key = id + '-' + title;
          
          if (!seen.has(key) && title && title.length > 1) {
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