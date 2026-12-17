export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get('keyword') || '';

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      }
    });
  }

  if (!keyword) {
    return Response.json({ 
      success: false, 
      error: 'Missing keyword parameter', 
      results: [] 
    });
  }

  try {
    const response = await fetch(
      `https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Cache-Control': 'no-cache',
        }
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const results = parseResults(html, keyword);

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
    console.error('Miaoda search error:', error);
    return Response.json({
      success: false,
      error: error.message || 'Search failed',
      results: []
    }, {
      headers: {
        'Access-Control-Allow-Origin': '*',
      }
    });
  }
}

function parseResults(html, keyword) {
  const results = [];
  const seen = new Set();

  const imgAltPattern = /<img[^>]+alt="([^"]+)"[^>]+src="([^"]+)"[^>]*>/g;
  let match;
  
  while ((match = imgAltPattern.exec(html)) !== null) {
    const alt = match[1]?.trim();
    const src = match[2];
    
    if (!alt || alt.length < 2 || alt.length > 40) continue;
    if (!src || src.startsWith('data:') || src.includes('logo') || src.includes('icon')) continue;
    if (!src.includes('miaoda') && !src.includes('bos') && !src.includes('cloud') && !src.includes('baidu'))) continue;
    
    const key = alt.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    
    results.push({
      id: '',
      name: alt,
      project: alt,
      img: src.startsWith('//') ? 'https:' + src : src
    });
    
    if (results.length >= 30) break;
  }

  const linkPattern = /<a[^>]+href="\/apps\/app-([a-zA-Z0-9]+)"[^>]*>\s*<[^>]*>([^<]+)</g;
  const appNames = new Set();
  
  while ((match = linkPattern.exec(html)) !== null && results.length < 30) {
    const name = match[2]?.trim();
    if (name && name.length > 1 && name.length < 40) {
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: `app-${match[1]}`,
          name: name,
          project: name,
          img: ''
        });
      }
    }
  }

  return results.slice(0, 30);
}