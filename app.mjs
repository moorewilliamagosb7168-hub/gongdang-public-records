import {
  filterPeople,
  getFeaturedPerson,
  getJurisdictionCounts,
  getJurisdictionPath,
} from './logic.mjs';

const archiveContent = document.querySelector('#archive-content');
const jurisdictionNav = document.querySelector('#jurisdiction-nav');
const dialog = document.querySelector('#dossier-dialog');
const dialogContent = document.querySelector('#dialog-content');
const dialogClose = document.querySelector('#dialog-close');

let archiveData = null;
let query = '';
let role = 'all';
let lastDialogTrigger = null;
let suppressDialogCloseRoute = false;

const viewLabels = {
  leaders: '现任领导',
  organizations: '机构目录',
  method: '核验说明',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '#';
  } catch {
    return '#';
  }
}

function routeFromHash() {
  const params = new URLSearchParams(location.hash.replace(/^#/, ''));
  const knownRegions = new Set(['all', ...(archiveData?.jurisdictions.map((item) => item.id) ?? [])]);
  const region = knownRegions.has(params.get('region')) ? params.get('region') : 'state';
  const view = Object.hasOwn(viewLabels, params.get('view')) ? params.get('view') : 'leaders';
  const person = archiveData?.people.some((item) => item.id === params.get('person')) ? params.get('person') : null;
  return { region, view, person };
}

function updateRoute(changes, replace = false) {
  const route = routeFromHash();
  const next = { ...route, ...changes };
  const params = new URLSearchParams();
  params.set('region', next.region);
  params.set('view', next.view);
  if (next.person) params.set('person', next.person);
  const hash = `#${params.toString()}`;
  if (replace) history.replaceState(null, '', hash);
  else history.pushState(null, '', hash);
  renderRoute();
}

function regionContext(regionId) {
  if (regionId === 'all') {
    return {
      id: 'all',
      name: '首批总目',
      fullName: '国家与山东首批公开履历总目',
      level: '跨地域索引',
      archiveNo: 'GD-CATALOG-2026-001',
      sourceNote: '汇总本批次五个地域节点，逐条记录仍以各自官方人物页为准。',
      transportNote: '来源包含 HTTPS 与官网实际发布的 HTTP 页面。',
    };
  }
  return archiveData.jurisdictions.find((item) => item.id === regionId);
}

function renderDirectory(activeRegion) {
  const counts = getJurisdictionCounts(archiveData);
  const total = archiveData.people.length;
  const state = archiveData.jurisdictions.find((item) => item.id === 'state');
  const shandong = archiveData.jurisdictions.find((item) => item.id === 'shandong');
  const cities = archiveData.jurisdictions.filter((item) => item.parent === 'shandong');

  const button = (item, index, count) => `
    <button class="jurisdiction-button" type="button" data-region="${escapeHtml(item.id)}" aria-current="${activeRegion === item.id ? 'page' : 'false'}">
      <span class="index">${String(index).padStart(2, '0')}</span>
      <span class="label"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.level)}</small></span>
      <span class="count">${count} 人</span>
    </button>`;

  jurisdictionNav.innerHTML = [
    button({ id: 'all', name: '首批总目', level: '跨地域索引' }, 0, total),
    button(state, 1, counts.state),
    button(shandong, 2, counts.shandong),
    `<div class="city-group" aria-label="山东省地级市">${cities.map((item, offset) => button(item, offset + 3, counts[item.id])).join('')}</div>`,
  ].join('');

  jurisdictionNav.querySelectorAll('[data-region]').forEach((control) => {
    control.addEventListener('click', () => {
      query = '';
      role = 'all';
      updateRoute({ region: control.dataset.region, view: 'leaders', person: null });
      document.querySelector('#archive-content')?.scrollIntoView({ block: 'start' });
    });
  });
}

function breadcrumbs(regionId) {
  const path = regionId === 'all'
    ? [{ id: 'all', name: '首批总目' }]
    : getJurisdictionPath(archiveData, regionId);
  return path.map((item, index) => `
    ${index ? '<i aria-hidden="true">›</i>' : ''}
    <button type="button" data-crumb-region="${escapeHtml(item.id)}">${escapeHtml(item.name)}</button>
  `).join('');
}

function issueHeader(region, peopleCount) {
  return `
    <div class="breadcrumbs" aria-label="地域路径">${breadcrumbs(region.id)}</div>
    <header class="issue-mast">
      <div class="issue-topline">
        <p class="issue-kicker">PUBLIC SERVICE RECORD · ${escapeHtml(region.level.toUpperCase())}</p>
        <span class="archive-number">档号 ${escapeHtml(region.archiveNo)}</span>
      </div>
      <h1>${escapeHtml(region.name)}公开履历公报</h1>
      <p class="issue-subtitle">${escapeHtml(region.fullName)}现任领导与机构来源索引</p>
      <div class="issue-meta">
        <div><span>本卷人物</span><strong>${peopleCount} 位现任目录记录</strong></div>
        <div><span>核验状态</span><strong>官网目录与人物页已核对</strong></div>
        <div><span>访问日期</span><strong>${escapeHtml(archiveData.meta.retrievedAt)}</strong></div>
      </div>
    </header>`;
}

function toolbar(regionId, view) {
  const people = filterPeople(archiveData, { jurisdictionId: regionId, query, role });
  return `
    <div class="archive-toolbar">
      <div class="search-field">
        <label for="record-search">在${regionId === 'all' ? '首批总目' : escapeHtml(regionContext(regionId).name)}中检索</label>
        <input id="record-search" type="search" value="${escapeHtml(query)}" placeholder="姓名、职务或分工关键词" autocomplete="off" />
        <button class="search-submit" type="button" aria-label="执行检索">检</button>
      </div>
      <select id="role-filter" class="role-filter" aria-label="按职务筛选">
        <option value="all" ${role === 'all' ? 'selected' : ''}>全部职务</option>
        <option value="副总理" ${role === '副总理' ? 'selected' : ''}>副总理</option>
        <option value="国务委员" ${role === '国务委员' ? 'selected' : ''}>国务委员</option>
        <option value="副省长" ${role === '副省长' ? 'selected' : ''}>副省长</option>
        <option value="副市长" ${role === '副市长' ? 'selected' : ''}>副市长</option>
        <option value="秘书长" ${role === '秘书长' ? 'selected' : ''}>秘书长</option>
      </select>
      <div class="result-count" aria-live="polite"><strong>${people.length}</strong><span>条匹配记录</span></div>
    </div>
    <div class="view-tabs" role="tablist" aria-label="公报内容">
      ${Object.entries(viewLabels).map(([id, label]) => `<button class="view-tab" type="button" role="tab" data-view="${id}" aria-selected="${view === id}">${label}</button>`).join('')}
    </div>`;
}

function personRow(person, index) {
  return `
    <button class="person-row" type="button" data-person-id="${escapeHtml(person.id)}">
      <span class="person-index">${String(index + 1).padStart(2, '0')}</span>
      <img class="person-thumb" src="${escapeHtml(person.photoLocal)}" alt="" width="58" height="74" loading="lazy" />
      <span class="person-name">${escapeHtml(person.name)}</span>
      <span class="person-role">${escapeHtml(person.role)}</span>
      <span class="person-current">${escapeHtml(person.current)}</span>
      <span class="person-arrow" aria-hidden="true">›</span>
    </button>`;
}

function sourceBulletin(region) {
  if (region.id === 'all') {
    return `
      <section class="source-bulletin" aria-labelledby="source-title">
        <header><h2 id="source-title">本批次来源边界</h2><span>ONLINE SOURCES · 5 JURISDICTIONS</span></header>
        <p class="source-risk">每条人物记录保留独立官方人物页。请进入具体地域查看领导目录与机构目录原链接。</p>
      </section>`;
  }
  return `
    <section class="source-bulletin" aria-labelledby="source-title">
      <header><h2 id="source-title">本卷来源公示</h2><span>ONLINE SOURCE REGISTER</span></header>
      <div class="source-line">
        <strong>领导目录</strong>
        <p>${escapeHtml(region.leaderSourceTitle)}<br />${escapeHtml(region.leaderSource)}</p>
        <a href="${safeUrl(region.leaderSource)}" target="_blank" rel="noopener noreferrer">打开官网 ↗</a>
      </div>
      <div class="source-line">
        <strong>机构目录</strong>
        <p>${escapeHtml(region.organizationSource)}</p>
        <a href="${safeUrl(region.organizationSource)}" target="_blank" rel="noopener noreferrer">打开官网 ↗</a>
      </div>
      <p class="source-risk">${escapeHtml(region.sourceNote)} ${escapeHtml(region.transportNote)}</p>
    </section>`;
}

function leadersView(region) {
  const jurisdictionId = region.id;
  const people = filterPeople(archiveData, { jurisdictionId, query, role });
  const shouldFeature = jurisdictionId !== 'all' && !query && role === 'all';
  const featured = shouldFeature ? getFeaturedPerson(people) : null;
  const roster = featured ? people.filter((item) => item.id !== featured.id) : people;

  const featuredMarkup = featured ? `
    <article class="featured-record">
      <div class="featured-photo"><img src="${escapeHtml(featured.photoLocal)}" alt="${escapeHtml(featured.name)}姓名档案占位图" width="400" height="500" /></div>
      <div class="featured-copy">
        <p class="record-overline">本卷主责 · VERIFIED CURRENT DIRECTORY</p>
        <h3>${escapeHtml(featured.name)}</h3>
        <p class="featured-role">${escapeHtml(featured.role)}</p>
        <p class="current-text">${escapeHtml(featured.current)}</p>
        <div class="record-flags"><span class="record-flag verified">现任目录已核对</span><span class="record-flag">官方人物页</span><span class="record-flag">照片待权利复核</span></div>
        <button class="open-record" type="button" data-person-id="${escapeHtml(featured.id)}">打开人物公档</button>
      </div>
    </article>` : '';

  const results = people.length ? `
    ${featuredMarkup}
    <div class="roster" aria-label="人物目录">
      ${roster.map(personRow).join('')}
    </div>` : `
    <section class="empty-state">
      <p>NO MATCHING RECORD</p>
      <h2>本卷没有符合条件的记录</h2>
      <button type="button" data-action="clear-search">清除检索条件</button>
    </section>`;

  return `
    <section aria-labelledby="leaders-title">
      <div class="section-heading">
        <div><p>CURRENT OFFICEHOLDERS</p><h2 id="leaders-title">现任领导目录</h2></div>
        <p>人物顺序依照对应政府官网领导目录；点击姓名可查看本次核对的现职、分工和在线来源。</p>
      </div>
      ${results}
    </section>
    ${sourceBulletin(region)}`;
}

function organizationsView(region) {
  if (region.id === 'all') {
    return `
      <section aria-labelledby="org-title">
        <div class="section-heading"><div><p>ORGANIZATION REGISTER</p><h2 id="org-title">五个地域机构入口</h2></div><p>以下仅列本批次使用的官方机构目录入口。</p></div>
        <div class="all-jurisdictions">
          ${archiveData.jurisdictions.map((item) => `
            <div class="jurisdiction-source-row">
              <h3>${escapeHtml(item.name)}</h3>
              <p>${escapeHtml(item.fullName)} · ${item.departments.length} 个代表性机构条目</p>
              <button type="button" data-region-view="${escapeHtml(item.id)}">查看本卷</button>
            </div>`).join('')}
        </div>
      </section>`;
  }
  return `
    <section aria-labelledby="org-title">
      <div class="section-heading">
        <div><p>ORGANIZATION REGISTER</p><h2 id="org-title">政府机构目录</h2></div>
        <p>当前展示代表性条目，不将其表述为完整机构清单；完整设置以官方目录为准。</p>
      </div>
      <div class="organization-grid">
        ${region.departments.map((name, index) => `<div class="organization-item"><span>${String(index + 1).padStart(2, '0')}</span><strong>${escapeHtml(name)}</strong></div>`).join('')}
      </div>
      <p class="organization-note">完整目录：<a href="${safeUrl(region.organizationSource)}" target="_blank" rel="noopener noreferrer">${escapeHtml(region.organizationSource)} ↗</a></p>
    </section>
    ${sourceBulletin(region)}`;
}

function methodView(region) {
  return `
    <section class="method-sheet" aria-labelledby="method-title">
      <div class="section-heading"><div><p>VERIFICATION METHOD</p><h2 id="method-title">核验与发布说明</h2></div></div>
      <p class="method-lead">本批次只发布政府官网当前领导目录能够确认的姓名、现职、公开分工与来源链接。官网没有公开的分工保持“未确认”，不从新闻或百科补齐。</p>
      <div class="method-section"><span class="number">01 / SOURCE</span><div><h3>来源优先级</h3><p>先读取领导总目录，再进入每位人物官方页面核对“现任”句与分工。搜索引擎只用于发现链接，不作为事实证据。</p></div></div>
      <div class="method-section"><span class="number">02 / CURRENT</span><div><h3>现任状态</h3><p>“已核对”表示访问日期时官网目录和人物页一致。它不是永久任职证明；后续更新需要重新抓取并比较。</p></div></div>
      <div class="method-section"><span class="number">03 / MISSING</span><div><h3>缺失不补造</h3><p>济南续明以及烟台张明康、谢鹏飞、刘海彬的公开分工在本次核验中无法确认，因此人物公档明确显示缺失状态。</p></div></div>
      <div class="method-section"><span class="number">04 / MEDIA</span><div><h3>照片与权利</h3><p>43 张照片均下载自官方人物页并记录原图 URL、尺寸与 SHA-256。<span class="warning">来源可追溯不等于已取得再利用许可，正式公开发布前仍需完成权利审查。</span></p></div></div>
      <div class="method-section"><span class="number">05 / IDENTITY</span><div><h3>项目独立性</h3><p>“公档”是独立信息整理项目，不使用国徽、政府标识或仿官方印章，也不提供政务服务。</p></div></div>
      ${region.id === 'all' ? '' : `<p class="organization-note">当前卷说明：${escapeHtml(region.sourceNote)} ${escapeHtml(region.transportNote)}</p>`}
    </section>`;
}

function renderRoute() {
  if (!archiveData) return;
  const route = routeFromHash();
  const region = regionContext(route.region);
  const peopleCount = filterPeople(archiveData, { jurisdictionId: route.region }).length;

  renderDirectory(route.region);
  archiveContent.innerHTML = `
    ${issueHeader(region, peopleCount)}
    ${toolbar(route.region, route.view)}
    <div id="view-content">
      ${route.view === 'leaders' ? leadersView(region) : route.view === 'organizations' ? organizationsView(region) : methodView(region)}
    </div>`;
  document.title = `${region.name}公开履历公报｜公档`;
  bindContentEvents(route);

  if (route.person) openDossier(route.person, false);
  else if (dialog.open) {
    suppressDialogCloseRoute = true;
    dialog.close();
  }
}

function bindContentEvents(route) {
  archiveContent.querySelectorAll('[data-crumb-region]').forEach((button) => {
    button.addEventListener('click', () => updateRoute({ region: button.dataset.crumbRegion, view: 'leaders', person: null }));
  });
  archiveContent.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => updateRoute({ view: button.dataset.view, person: null }));
  });
  archiveContent.querySelectorAll('[data-person-id]').forEach((button) => {
    button.addEventListener('click', () => {
      lastDialogTrigger = button;
      updateRoute({ person: button.dataset.personId });
    });
  });
  archiveContent.querySelectorAll('[data-region-view]').forEach((button) => {
    button.addEventListener('click', () => updateRoute({ region: button.dataset.regionView, view: 'organizations', person: null }));
  });

  const search = archiveContent.querySelector('#record-search');
  const roleSelect = archiveContent.querySelector('#role-filter');
  const applySearch = () => {
    query = search?.value.trim() ?? '';
    renderRoute();
    archiveContent.querySelector('#record-search')?.focus();
  };
  search?.addEventListener('input', () => {
    query = search.value.trim();
    renderRoute();
    const replacement = archiveContent.querySelector('#record-search');
    replacement?.focus();
    replacement?.setSelectionRange(query.length, query.length);
  });
  search?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const matches = filterPeople(archiveData, { jurisdictionId: route.region, query: search.value.trim(), role });
    if (matches.length === 1) {
      lastDialogTrigger = search;
      updateRoute({ person: matches[0].id });
    } else applySearch();
  });
  archiveContent.querySelector('.search-submit')?.addEventListener('click', applySearch);
  roleSelect?.addEventListener('change', () => {
    role = roleSelect.value;
    renderRoute();
  });
  archiveContent.querySelector('[data-action="clear-search"]')?.addEventListener('click', () => {
    query = '';
    role = 'all';
    renderRoute();
    archiveContent.querySelector('#record-search')?.focus();
  });
}

function openDossier(personId, updateHash = true) {
  const person = archiveData.people.find((item) => item.id === personId);
  if (!person) return;
  const jurisdiction = archiveData.jurisdictions.find((item) => item.id === person.jurisdiction);
  dialogContent.innerHTML = `
    <article class="dossier-grid">
      <div class="dossier-photo">
        <img src="${escapeHtml(person.photoLocal)}" alt="${escapeHtml(person.name)}姓名档案占位图" width="400" height="500" />
        <p class="photo-credit">公开版本暂不展示官网人物照片；原图来源与哈希已在本地完成核验，待复用权利审查后再决定是否发布。</p>
      </div>
      <div class="dossier-copy">
        <p class="record-overline">PERSON DOSSIER · ${escapeHtml(jurisdiction.archiveNo)}</p>
        <h2 id="dossier-title">${escapeHtml(person.name)}</h2>
        <p class="role">${escapeHtml(jurisdiction.name)} · ${escapeHtml(person.role)}</p>
        <section class="dossier-block"><h3>官网当前现职</h3><p>${escapeHtml(person.current)}</p></section>
        <section class="dossier-block"><h3>公开工作分工</h3>${person.work ? `<p>${escapeHtml(person.work)}</p>` : '<p class="missing-field">本次核验无法从官网当前人物页确认独立分工文字，因此不补写。</p>'}</section>
        <div class="evidence-box">
          <div class="state"><span class="legend-mark verified" aria-hidden="true"></span>在线来源已核对</div>
          <p>页面标题：${escapeHtml(person.sourceTitle)}</p>
          <p>${escapeHtml(person.sourcePage)}</p>
          <a href="${safeUrl(person.sourcePage)}" target="_blank" rel="noopener noreferrer">打开政府官网原页 ↗</a>
        </div>
        <p class="rights-note">照片来源可追溯，但正式公开发布前仍需完成图片复用权利审查。本页不是政府任免证明。</p>
      </div>
    </article>`;

  if (!dialog.open) dialog.showModal();
  dialogClose.focus();
  if (updateHash) updateRoute({ person: person.id });
}

function closeDossier() {
  if (dialog.open) dialog.close();
}

dialogClose.addEventListener('click', closeDossier);
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) closeDossier();
});
dialog.addEventListener('close', () => {
  if (suppressDialogCloseRoute) {
    suppressDialogCloseRoute = false;
    return;
  }
  const route = routeFromHash();
  if (route.person) updateRoute({ person: null }, true);
  lastDialogTrigger?.focus?.();
});

window.addEventListener('popstate', renderRoute);
window.addEventListener('hashchange', renderRoute);

async function init() {
  try {
    const response = await fetch('./data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    archiveData = await response.json();
    if (!location.hash) history.replaceState(null, '', '#region=state&view=leaders');
    renderRoute();
  } catch (error) {
    console.error('公档数据读取失败', error);
    archiveContent.replaceChildren(document.querySelector('#error-template').content.cloneNode(true));
    archiveContent.querySelector('[data-action="reload"]')?.addEventListener('click', () => location.reload());
  }
}

init();
