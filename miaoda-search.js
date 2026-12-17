/* =========================================================
   秒哒广场搜索 - 纯前端实现
   通过fetch获取HTML并解析
   ========================================================= */

let miaodaData = [];
let miaodaSelected = new Set();

async function searchMiaoda(keyword) {
  if (!keyword || !keyword.trim()) {
    return { success: false, error: '请输入搜索关键字', results: [] };
  }

  try {
    const response = await fetch(`https://www.miaoda.cn/?keyword=${encodeURIComponent(keyword)}`, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const results = parseMiaodaHTML(html);
    
    return { 
      success: true, 
      keyword,
      count: results.length,
      results 
    };
  } catch (error) {
    console.error('[miaoda] 搜索失败:', error);
    return { 
      success: false, 
      error: error.message || '搜索失败，请稍后重试', 
      results: [] 
    };
  }
}

function parseMiaodaHTML(html) {
  const results = [];
  const seen = new Set();

  const appLinksRegex = /<a[^>]+href="(\/apps\/app-[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let match;
  
  while ((match = appLinksRegex.exec(html)) !== null) {
    const href = match[1];
    const linkContent = match[2];
    const appId = href.match(/app-([a-zA-Z0-9]+)/)?.[1] || '';
    
    const nameMatch = linkContent.match(/<[^>]*>([^<]+)</);
    const name = nameMatch ? nameMatch[1].trim() : '';
    
    if (name && name.length > 0 && name.length < 50) {
      const key = appId + '-' + name;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: `app-${appId}`,
          name: name,
          project: name,
          img: ''
        });
      }
    }
  }

  const imgRegex = /<img[^>]+src="([^"]+)"[^>]*>/g;
  const imgPositions = [];
  while ((match = imgRegex.exec(html)) !== null) {
    const src = match[1];
    if (src.includes('miaoda.cn') || src.includes('bos') || src.includes('cloud')) {
      imgPositions.push({ src, index: match.index });
    }
  }

  const appIdList = [];
  const appIdRegex = /app-([a-zA-Z0-9]{8,})/g;
  while ((match = appIdRegex.exec(html)) !== null) {
    if (!appIdList.includes(match[1])) {
      appIdList.push(match[1]);
    }
  }

  for (let i = 0; i < Math.min(appIdList.length, results.length); i++) {
    if (results[i].img === '' && i < imgPositions.length) {
      results[i].img = imgPositions[i].src;
    }
  }

  return results.slice(0, 50);
}

async function handleMiaodaSearch() {
  const keyword = el.miaodaKeyword.value.trim();
  if (!keyword) {
    showToast("请输入搜索关键字");
    el.miaodaKeyword.focus();
    return;
  }

  el.miaodaStatus.textContent = `正在搜索「${keyword}」...`;
  el.miaodaSearchBtn.disabled = true;

  const result = await searchMiaoda(keyword);

  el.miaodaSearchBtn.disabled = false;

  if (!result.success) {
    el.miaodaStatus.textContent = `搜索失败：${result.error}`;
    return;
  }

  if (result.results.length === 0) {
    el.miaodaStatus.textContent = `未找到与「${keyword}」相关的作品，请尝试其他关键字。`;
    return;
  }

  miaodaData = result.results;
  miaodaSelected = new Set();
  renderMiaodaList();
  el.miaodaStatus.textContent = `已找到 ${miaodaData.length} 个作品，请勾选要导入的。点击作品可查看详情。`;
}

function renderMiaodaList() {
  if (miaodaData.length === 0) {
    el.miaodaList.innerHTML = '<div class="miaoda-empty">暂无作品</div>';
    return;
  }

  el.miaodaList.innerHTML = miaodaData.map((item, index) => {
    const selected = miaodaSelected.has(index);
    return `
      <div class="miaoda-item${selected ? ' is-selected' : ''}" data-index="${index}">
        <div class="miaoda-thumb">
          ${item.img ? `<img src="${escapeHtml(item.img)}" alt="" onerror="this.parentElement.innerHTML='＋'">` : '<span>＋</span>'}
        </div>
        <div class="miaoda-info">
          <div class="miaoda-name">${escapeHtml(item.name)}</div>
          <div class="miaoda-project">${escapeHtml(item.project)}</div>
        </div>
        <div class="miaoda-check">✓</div>
      </div>
    `;
  }).join('');

  el.miaodaList.querySelectorAll('.miaoda-item').forEach((item) => {
    item.addEventListener('click', () => {
      const index = parseInt(item.dataset.index, 10);
      if (miaodaSelected.has(index)) {
        miaodaSelected.delete(index);
        item.classList.remove('is-selected');
      } else {
        miaodaSelected.add(index);
        item.classList.add('is-selected');
      }
    });
  });
}

function confirmMiaodaImport() {
  if (miaodaSelected.size === 0) {
    showToast('请先勾选要导入的作品');
    return;
  }

  const newEntries = [];
  miaodaSelected.forEach((index) => {
    const item = miaodaData[index];
    if (item) {
      newEntries.push({
        id: uid(),
        name: item.name || item.id || '未知名',
        project: item.project || '未知名',
        img: item.img || null,
        demo: false,
      });
    }
  });

  state.entries = [...state.entries, ...newEntries];
  renderRoster();
  updateDeck();
  scheduleSave();

  el.miaodaPanel.hidden = true;
  el.miaodaList.innerHTML = '';
  miaodaData = [];
  miaodaSelected = new Set();

  showToast(`已导入 ${newEntries.length} 个作品`);
}