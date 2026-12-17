export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword') || '';

    if (!keyword) {
      return Response.json({ success: false, error: 'Missing keyword', results: [] });
    }

    let browser = null;
    try {
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
      });

      const page = await browser.newPage();
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
      
      const searchUrl = `https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`;
      await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
      
      await page.waitForSelector('.app-card, .work-item, [class*="card"]', { timeout: 10000 }).catch(() => {});
      
      await new Promise(r => setTimeout(r, 2000));
      
      const results = await page.evaluate(() => {
        const items = [];
        const seen = new Set();
        
        const selectors = [
          '.app-card',
          '.work-item', 
          '[class*="card"]',
          'a[href*="/apps/app-"]'
        ];
        
        for (const sel of selectors) {
          const elements = document.querySelectorAll(sel);
          elements.forEach(el => {
            try {
              const img = el.querySelector('img')?.src || '';
              const title = el.querySelector('[class*="title"], h3, h4')?.textContent?.trim() || '';
              const author = el.querySelector('[class*="author"], [class*="name"]')?.textContent?.trim() || '';
              
              const key = (title || author).toLowerCase();
              if ((title || author) && !seen.has(key)) {
                seen.add(key);
                items.push({
                  id: el.href?.match(/app-([a-zA-Z0-9]+)/)?.[1] || '',
                  name: author || title,
                  project: title || author,
                  img: img
                });
              }
            } catch(e) {}
          });
        }
        
        return items.slice(0, 30);
      });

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
    } finally {
      if (browser) await browser.close();
    }
  }
};

const puppeteer = require('puppeteer');