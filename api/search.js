export const runtime = 'edge';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get('keyword') || '';

  if (!keyword) {
    return Response.json({ success: false, error: 'Missing keyword', results: [] });
  }

  try {
    const response = await fetch(
      `https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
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
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: error.message,
      results: []
    });
  }
}

function parseResults(html) {
  const results = [];
  const seen = new Set();

  const appItemRegex = /<a\s+href="(\/apps\/app-[^"]+)"\s+class="app-item"[^>]*>[\s\S]*?<h3>([^<]+)<\/h3>[\s\S]*?<p>([^<]*)<\/p>/g;
  let match;

  while ((match = appItemRegex.exec(html)) !== null && results.length < 30) {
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

  return results;
}