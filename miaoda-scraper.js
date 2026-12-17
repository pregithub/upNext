const puppeteer = require('puppeteer');

async function searchMiaoda(keyword) {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    const searchUrl = `https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`;
    await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    
    await page.waitForSelector('.work-item, .card, .item', { timeout: 15000 }).catch(() => {});
    
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const results = await page.evaluate(() => {
      const items = [];
      
      const selectors = [
        '.work-item',
        '.project-item', 
        '.card',
        '.item',
        '[class*="work"]',
        '[class*="project"]',
        '.app-card',
        '.square-item'
      ];
      
      let elements = [];
      for (const sel of selectors) {
        const found = document.querySelectorAll(sel);
        if (found.length > 0) {
          elements = Array.from(found);
          break;
        }
      }
      
      if (elements.length === 0) {
        const allDivs = document.querySelectorAll('div[class*="card"], div[class*="item"], a[href*="/app/"]');
        elements = Array.from(allDivs).slice(0, 50);
      }
      
      elements.forEach((el, index) => {
        try {
          let img = '';
          const imgEl = el.querySelector('img');
          if (imgEl) {
            img = imgEl.src || imgEl.dataset?.src || '';
          }
          
          let title = '';
          const titleEl = el.querySelector('h3, h4, .title, [class*="title"], [class*="name"]');
          if (titleEl) {
            title = titleEl.textContent?.trim() || '';
          }
          
          let author = '';
          const authorSelectors = ['.author', '.creator', '.user', '[class*="author"]', '[class*="user"]', '[class*="creator"]'];
          for (const sel of authorSelectors) {
            const authorEl = el.querySelector(sel);
            if (authorEl) {
              author = authorEl.textContent?.trim() || '';
              break;
            }
          }
          
          let id = el.dataset?.id || el.dataset?.appId || el.dataset?.workId || `work_${index}`;
          
          let link = '';
          const linkEl = el.querySelector('a');
          if (linkEl) {
            link = linkEl.href || '';
          }
          
          if (img || title) {
            items.push({
              id,
              name: author || id,
              project: title || '未知名',
              img,
              link
            });
          }
        } catch (e) {}
      });
      
      return items;
    });
    
    const uniqueResults = [];
    const seen = new Set();
    for (const item of results) {
      const key = item.name + '-' + item.project;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueResults.push(item);
      }
    }
    
    return uniqueResults.slice(0, 50);
    
  } catch (error) {
    console.error('Search error:', error.message);
    return [];
  } finally {
    await browser.close();
  }
}

module.exports = { searchMiaoda };

if (require.main === module) {
  const keyword = process.argv[2] || 'AI创客家崇州';
  searchMiaoda(keyword).then(results => {
    console.log(JSON.stringify(results, null, 2));
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}