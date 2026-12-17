export const runtime = 'edge';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get('keyword') || '';

  if (!keyword) {
    return Response.json({ success: false, error: 'Missing keyword', results: [] });
  }

  try {
    const response = await fetch(`https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'text/html',
      }
    });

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

  const imgAltRegex = /<img[^>]+alt="([^"]+)"[^>]+src="([^"]+\.(?:png|jpg|jpeg|webp|svg))"[^>]*>/g;
  let match;
  while ((match = imgAltRegex.exec(html)) !== null) {
    const alt = match[1]?.trim();
    const src = match[2];
    if (alt && alt.length > 1 && alt.length < 40 && src) {
      const key = alt;
      if (!seen.has(key) && !src.includes('data:')) {
        seen.add(key);
        results.push({ id: '', name: alt, project: alt, img: src });
      }
    }
  }

  return results.slice(0, 30);
}