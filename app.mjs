import {
  filterPeople,
  getFeaturedPerson,
  getJurisdictionCounts,
  getJurisdictionPath,
  getRecentNews,
} from './logic.mjs';
import {
  evidenceFacts,
  getEvidenceState,
} from './evidence-ui.mjs';

const archiveContent = document.querySelector('#archive-content');
const jurisdictionNav = document.querySelector('#jurisdiction-nav');
const dialog = document.querySelector('#dossier-dialog');
const dialogContent = document.querySelector('#dialog-content');
const dialogClose = document.querySelector('#dialog-close');

let archiveData = null;
let query = '';
let role = 'all';
let level = 'all';
let organizationSystem = 'all';
let evidenceStatus = 'all';
let workStatus = 'all';
let verifiedAfter = '';
let lastDialogTrigger = null;
let suppressDialogCloseRoute = false;

const viewLabels = {
  leaders: '现任领导',
  organizations: '机构目录',
  news: '近期新闻',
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

function formatIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  return match ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日` : String(value ?? '');
}

function routeFromHash() {
  const params = new URLSearchParams(location.hash.replace(/^#/, ''));
  const knownRegions = new Set(['all', ...(archiveData?.jurisdictions.map((item) => item.id) ?? [])]);
  const region = knownRegions.has(params.get('region')) ? params.get('region') : 'qingdao';
  const view = Object.hasOwn(viewLabels, params.get('view')) ? params.get('view') : 'leaders';
  const person = archiveData?.people.some((item) => item.id === params.get('person')) ? params.get('person') : null;
  const knownRoles = new Set(['all', ...(archiveData?.people.flatMap((item) => item.roleCategories ?? []) ?? [])]);
  const knownLevels = new Set(['all', ...(archiveData?.jurisdictions.map((item) => item.level) ?? [])]);
  const knownSystems = new Set(['all', 'government']);
  const knownStatuses = new Set(['all', 'verified', 'not-published', 'conflict', 'source-unavailable', 'stale-review-required']);
  const knownWorkStatuses = new Set(['all', 'published', 'not-published', 'pending']);
  const routeRole = knownRoles.has(params.get('role')) ? params.get('role') : 'all';
  const routeLevel = knownLevels.has(params.get('level')) ? params.get('level') : 'all';
  const system = knownSystems.has(params.get('system')) ? params.get('system') : 'all';
  const status = knownStatuses.has(params.get('status')) ? params.get('status') : 'all';
  const work = knownWorkStatuses.has(params.get('work')) ? params.get('work') : 'all';
  const after = /^\d{4}-\d{2}-\d{2}$/.test(params.get('after') ?? '') ? params.get('after') : '';
  return {
    region,
    view,
    person,
    query: params.get('q') ?? '',
    role: routeRole,
    level: routeLevel,
    organizationSystem: system,
    evidenceStatus: status,
    workStatus: work,
    verifiedAfter: after,
  };
}

function updateRoute(changes, replace = false) {
  const route = routeFromHash();
  const next = { ...route, ...changes };
  const params = new URLSearchParams();
  params.set('region', next.region);
  params.set('view', next.view);
  if (next.person) params.set('person', next.person);
  if (next.query) params.set('q', next.query);
  if (next.role !== 'all') params.set('role', next.role);
  if (next.level !== 'all') params.set('level', next.level);
  if (next.organizationSystem !== 'all') params.set('system', next.organizationSystem);
  if (next.evidenceStatus !== 'all') params.set('status', next.evidenceStatus);
  if (next.workStatus !== 'all') params.set('work', next.workStatus);
  if (next.verifiedAfter) params.set('after', next.verifiedAfter);
  const hash = `#${params.toString()}`;
  if (replace) history.replaceState(null, '', hash);
  else history.pushState(null, '', hash);
  renderRoute();
}

function currentFilterOptions(jurisdictionId) {
  return {
    jurisdictionId,
    query,
    role,
    level,
    organizationSystem,
    evidenceStatus,
    workStatus,
    verifiedAfter,
  };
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
      level = 'all';
      organizationSystem = 'all';
      evidenceStatus = 'all';
      workStatus = 'all';
      verifiedAfter = '';
      updateRoute({
        region: control.dataset.region,
        view: 'leaders',
        person: null,
        query: '',
        role: 'all',
        level: 'all',
        organizationSystem: 'all',
        evidenceStatus: 'all',
        workStatus: 'all',
        verifiedAfter: '',
      });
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
  const tabs = `<div class="view-tabs" role="tablist" aria-label="公报内容">
    ${Object.entries(viewLabels).map(([id, label]) => `<button id="view-tab-${id}" class="view-tab" type="button" role="tab" data-view="${id}" aria-controls="view-content" aria-selected="${view === id}" tabindex="${view === id ? '0' : '-1'}">${label}</button>`).join('')}
  </div>`;
  if (view !== 'leaders') return tabs;

  const people = filterPeople(archiveData, currentFilterOptions(regionId));
  const roleOrder = ['总理', '副总理', '国务委员', '省长', '副省长', '市长', '副市长', '秘书长'];
  const roleOptions = [...new Set(archiveData.people.flatMap((item) => item.roleCategories ?? []))]
    .sort((a, b) => roleOrder.indexOf(a) - roleOrder.indexOf(b));
  const levelOrder = ['国家级', '省级', '地级市', '县级', '乡镇/街道'];
  const levelOptions = [...new Set(archiveData.jurisdictions.map((item) => item.level))]
    .sort((a, b) => levelOrder.indexOf(a) - levelOrder.indexOf(b));
  const filterChips = [
    query ? ['query', `关键词：${query}`] : null,
    role !== 'all' ? ['role', `职务：${role}`] : null,
    level !== 'all' ? ['level', `层级：${level}`] : null,
    organizationSystem !== 'all' ? ['organizationSystem', '系统：政府'] : null,
    evidenceStatus !== 'all' ? ['evidenceStatus', `状态：${getEvidenceState(evidenceStatus).label}`] : null,
    workStatus !== 'all' ? ['workStatus', `分工：${({ published: '已公开', 'not-published': '未发布', pending: '待复核' })[workStatus]}`] : null,
    verifiedAfter ? ['verifiedAfter', `核验不早于：${verifiedAfter}`] : null,
  ].filter(Boolean);

  return `
    <div class="archive-toolbar">
      <div class="search-field">
        <label for="record-search">在${regionId === 'all' ? '首批总目' : escapeHtml(regionContext(regionId).name)}中检索</label>
        <input id="record-search" type="search" value="${escapeHtml(query)}" placeholder="姓名、职务或分工关键词" autocomplete="off" />
        <button class="search-submit" type="button" aria-label="执行检索">检</button>
      </div>
      <div class="filter-grid">
        <label class="filter-field"><span>职务类别</span><select id="role-filter" class="role-filter">
          <option value="all" ${role === 'all' ? 'selected' : ''}>全部职务</option>
          ${roleOptions.map((item) => `<option value="${escapeHtml(item)}" ${role === item ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('')}
        </select></label>
        <label class="filter-field"><span>行政层级</span><select id="level-filter" class="role-filter">
          <option value="all" ${level === 'all' ? 'selected' : ''}>全部层级</option>
          ${levelOptions.map((item) => `<option value="${escapeHtml(item)}" ${level === item ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('')}
        </select></label>
        <label class="filter-field"><span>组织系统</span><select id="organization-system-filter" class="role-filter">
          <option value="all" ${organizationSystem === 'all' ? 'selected' : ''}>全部系统</option>
          <option value="government" ${organizationSystem === 'government' ? 'selected' : ''}>政府系统</option>
        </select></label>
        <label class="filter-field"><span>字段状态</span><select id="evidence-status-filter" class="role-filter">
          <option value="all" ${evidenceStatus === 'all' ? 'selected' : ''}>全部状态</option>
          <option value="verified" ${evidenceStatus === 'verified' ? 'selected' : ''}>已核验</option>
          <option value="not-published" ${evidenceStatus === 'not-published' ? 'selected' : ''}>官方未发布</option>
          <option value="conflict" ${evidenceStatus === 'conflict' ? 'selected' : ''}>来源冲突</option>
          <option value="source-unavailable" ${evidenceStatus === 'source-unavailable' ? 'selected' : ''}>来源暂不可用</option>
          <option value="stale-review-required" ${evidenceStatus === 'stale-review-required' ? 'selected' : ''}>需要重新核验</option>
        </select></label>
        <label class="filter-field"><span>工作分工</span><select id="work-status-filter" class="role-filter">
          <option value="all" ${workStatus === 'all' ? 'selected' : ''}>全部分工状态</option>
          <option value="published" ${workStatus === 'published' ? 'selected' : ''}>只看已公开分工</option>
          <option value="not-published" ${workStatus === 'not-published' ? 'selected' : ''}>只看官方未发布</option>
          <option value="pending" ${workStatus === 'pending' ? 'selected' : ''}>只看待复核证据</option>
        </select></label>
        <label class="filter-field date-filter"><span>核验日期不早于</span><input id="verified-after-filter" type="date" value="${escapeHtml(verifiedAfter)}" /></label>
      </div>
      <div class="result-count" aria-live="polite"><strong>${people.length}</strong><span>条匹配记录</span></div>
    </div>
    ${filterChips.length ? `<div class="active-filters" aria-label="已选检索条件"><span>已选条件</span>${filterChips.map(([key, label]) => `<button type="button" data-clear-filter="${key}">${escapeHtml(label)} <b aria-hidden="true">×</b></button>`).join('')}<button class="clear-all-filters" type="button" data-action="clear-search">全部清除</button></div>` : ''}
    ${tabs}`;
}

function personRow(person, index) {
  return `
    <button class="person-row" type="button" data-person-id="${escapeHtml(person.id)}">
      <span class="person-index">${String(index + 1).padStart(2, '0')}</span>
      <img class="person-thumb" src="${escapeHtml(person.photo)}" alt="" width="58" height="74" loading="lazy" />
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
  const people = filterPeople(archiveData, currentFilterOptions(jurisdictionId));
  const shouldFeature = (
    jurisdictionId !== 'all'
    && !query
    && role === 'all'
    && level === 'all'
    && organizationSystem === 'all'
    && evidenceStatus === 'all'
    && workStatus === 'all'
    && !verifiedAfter
  );
  const featured = shouldFeature ? getFeaturedPerson(people) : null;
  const roster = featured ? people.filter((item) => item.id !== featured.id) : people;

  const featuredMarkup = featured ? `
    <article class="featured-record">
      <div class="featured-photo"><img src="${escapeHtml(featured.photo)}" alt="${escapeHtml(featured.photoAlt ?? `${featured.name}姓名档案图`)}" width="400" height="500" /></div>
      <div class="featured-copy">
        <p class="record-overline">本卷主责 · VERIFIED CURRENT DIRECTORY</p>
        <h3>${escapeHtml(featured.name)}</h3>
        <p class="featured-role">${escapeHtml(featured.role)}</p>
        <p class="current-text">${escapeHtml(featured.current)}</p>
        <div class="record-flags"><span class="record-flag verified">现任目录已核对</span><span class="record-flag">官方人物页</span><span class="record-flag">${featured.photoKind === 'official-source' ? '官网来源照片' : '自制姓名档案图'}</span></div>
        <div class="record-actions"><button class="open-record" type="button" data-person-id="${escapeHtml(featured.id)}">快速查看</button><a class="permanent-link" href="./${escapeHtml(featured.permanentUrl)}">人物永久页</a></div>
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
              <div class="record-actions"><button type="button" data-region-view="${escapeHtml(item.id)}">查看本卷</button><a class="permanent-link" href="./${escapeHtml(item.permanentUrl)}">地域永久页</a></div>
            </div>`).join('')}
        </div>
      </section>`;
  }
  const organizations = (archiveData.organizations ?? []).filter((item) => item.jurisdictionId === region.id && item.type !== 'government');
  return `
    <section aria-labelledby="org-title">
      <div class="section-heading">
        <div><p>ORGANIZATION REGISTER</p><h2 id="org-title">政府机构目录</h2></div>
        <p>当前展示代表性条目，不将其表述为完整机构清单；完整设置以官方目录为准。</p>
      </div>
      <div class="organization-grid">
        ${organizations.map((item, index) => `<a class="organization-item" href="./${escapeHtml(item.permanentUrl)}"><span>${String(index + 1).padStart(2, '0')}</span><strong>${escapeHtml(item.name)}</strong></a>`).join('')}
      </div>
      <p class="organization-note">完整目录：<a href="${safeUrl(region.organizationSource)}" target="_blank" rel="noopener noreferrer">${escapeHtml(region.organizationSource)} ↗</a></p>
    </section>
    ${sourceBulletin(region)}`;
}

function recentNewsView(region) {
  const items = getRecentNews(archiveData, { jurisdictionId: region.id, limit: 24 });
  const scopeLabel = region.id === 'all' ? '首批收录地域' : region.name;
  const content = items.length ? `<ol class="recent-news-list">
    ${items.map((item) => `<li>
      <div class="recent-news-meta"><time datetime="${escapeHtml(item.date)}">${escapeHtml(formatIsoDate(item.date))}</time><span>${escapeHtml(item.source ?? '政府官网')}</span></div>
      <div class="recent-news-copy">
        <p class="news-person"><a href="./${escapeHtml(item.person.permanentUrl)}">${escapeHtml(item.person.name)}</a><span>· ${escapeHtml(item.jurisdiction?.name ?? '')}</span></p>
        <h3><a href="${safeUrl(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}<span aria-hidden="true">↗</span></a></h3>
        ${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ''}
      </div>
    </li>`).join('')}
  </ol>` : `<section class="empty-state">
    <p>NO PUBLISHED NEWS IN THIS SAMPLE</p>
    <h2>本卷暂未收录近期官方报道</h2>
    <p>这表示当前样板尚未补录，不表示相关人物没有公开活动或报道。</p>
  </section>`;
  return `
    <section class="news-view" aria-labelledby="news-title">
      <div class="section-heading">
        <div><p>LATEST OFFICIAL COVERAGE</p><h2 id="news-title">近期官方报道</h2></div>
        <p>汇集${escapeHtml(scopeLabel)}已收录人物的政府官网报道，按页面标示日期倒序排列。</p>
      </div>
      ${content}
    </section>
    ${sourceBulletin(region)}`;
}

function methodView(region) {
  const officialPhotoCount = archiveData.people.filter((person) => person.photoKind === 'official-source').length;
  const nameCardCount = archiveData.people.length - officialPhotoCount;
  return `
    <section class="method-sheet" aria-labelledby="method-title">
      <div class="section-heading"><div><p>VERIFICATION METHOD</p><h2 id="method-title">核验与发布说明</h2></div></div>
      <p class="method-lead">本批次只发布政府官网当前领导目录能够确认的姓名、现职、公开分工与来源链接。官网没有公开的字段明确标记“官方未发布”，不从新闻或百科补齐。</p>
      <div class="method-section"><span class="number">01 / SOURCE</span><div><h3>来源优先级</h3><p>先读取领导总目录，再进入每位人物官方页面核对“现任”句与分工。搜索引擎只用于发现链接，不作为事实证据。</p></div></div>
      <div class="method-section"><span class="number">02 / CURRENT</span><div><h3>现任状态</h3><p>“已核对”表示访问日期时官网目录和人物页一致。它不是永久任职证明；后续更新需要重新抓取并比较。</p></div></div>
      <div class="method-section"><span class="number">03 / MISSING</span><div><h3>缺失不补造</h3><p>人物页没有分工或独立显示职务时，字段值保持为空并标记“官方未发布”；来源打不开时则标记“来源暂不可用”，两者不混用。</p></div></div>
      <div class="method-section"><span class="number">04 / MEDIA</span><div><h3>媒体与权利</h3><p>当前现任目录中，${officialPhotoCount} 位青岛样板人物采用列明来源的政府人物页照片，并标注“复用权利待复核”；其余 ${nameCardCount} 位使用本站自制姓名档案图。本站不使用 AI 生成真人肖像。</p></div></div>
      <div class="method-section"><span class="number">05 / IDENTITY</span><div><h3>项目独立性</h3><p>“公档”是独立信息整理项目，不使用国徽、政府标识或仿官方印章，也不提供政务服务。</p></div></div>
      ${region.id === 'all' ? '' : `<p class="organization-note">当前卷说明：${escapeHtml(region.sourceNote)} ${escapeHtml(region.transportNote)}</p>`}
    </section>`;
}

function renderRoute() {
  if (!archiveData) return;
  const route = routeFromHash();
  query = route.query;
  role = route.role;
  level = route.level;
  organizationSystem = route.organizationSystem;
  evidenceStatus = route.evidenceStatus;
  workStatus = route.workStatus;
  verifiedAfter = route.verifiedAfter;
  const region = regionContext(route.region);
  const peopleCount = filterPeople(archiveData, { jurisdictionId: route.region }).length;

  renderDirectory(route.region);
  archiveContent.innerHTML = `
    ${issueHeader(region, peopleCount)}
    ${toolbar(route.region, route.view)}
    <div id="view-content" role="tabpanel" aria-labelledby="view-tab-${escapeHtml(route.view)}" tabindex="0">
      ${route.view === 'leaders' ? leadersView(region) : route.view === 'organizations' ? organizationsView(region) : route.view === 'news' ? recentNewsView(region) : methodView(region)}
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
    button.addEventListener('keydown', (event) => {
      const tabs = [...archiveContent.querySelectorAll('[data-view]')];
      const currentIndex = tabs.indexOf(button);
      let nextIndex = null;
      if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      const nextView = tabs[nextIndex].dataset.view;
      updateRoute({ view: nextView, person: null });
      requestAnimationFrame(() => archiveContent.querySelector(`[data-view="${nextView}"]`)?.focus());
    });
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
  const levelSelect = archiveContent.querySelector('#level-filter');
  const systemSelect = archiveContent.querySelector('#organization-system-filter');
  const statusSelect = archiveContent.querySelector('#evidence-status-filter');
  const workStatusSelect = archiveContent.querySelector('#work-status-filter');
  const afterInput = archiveContent.querySelector('#verified-after-filter');
  const applySearch = (replace = true) => {
    const nextQuery = search?.value.trim() ?? '';
    updateRoute({ query: nextQuery, person: null }, replace);
    const replacement = archiveContent.querySelector('#record-search');
    replacement?.focus();
    replacement?.setSelectionRange(nextQuery.length, nextQuery.length);
  };
  let searchCompositionActive = false;
  search?.addEventListener('compositionstart', () => { searchCompositionActive = true; });
  search?.addEventListener('compositionend', () => {
    searchCompositionActive = false;
    applySearch(true);
  });
  search?.addEventListener('input', (event) => {
    if (!searchCompositionActive && !event.isComposing) applySearch(true);
  });
  search?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const nextQuery = search.value.trim();
    const matches = filterPeople(archiveData, {
      jurisdictionId: route.region,
      query: nextQuery,
      role,
      level,
      organizationSystem,
      evidenceStatus,
      workStatus,
      verifiedAfter,
    });
    if (matches.length === 1) {
      lastDialogTrigger = search;
      updateRoute({ query: nextQuery, person: matches[0].id });
    } else applySearch(false);
  });
  archiveContent.querySelector('.search-submit')?.addEventListener('click', () => applySearch(false));
  roleSelect?.addEventListener('change', () => updateRoute({ role: roleSelect.value, person: null }));
  levelSelect?.addEventListener('change', () => updateRoute({ level: levelSelect.value, person: null }));
  systemSelect?.addEventListener('change', () => updateRoute({ organizationSystem: systemSelect.value, person: null }));
  statusSelect?.addEventListener('change', () => updateRoute({ evidenceStatus: statusSelect.value, person: null }));
  workStatusSelect?.addEventListener('change', () => updateRoute({ workStatus: workStatusSelect.value, person: null }));
  afterInput?.addEventListener('change', () => updateRoute({ verifiedAfter: afterInput.value, person: null }));
  archiveContent.querySelector('[data-action="clear-search"]')?.addEventListener('click', () => {
    updateRoute({
      query: '',
      role: 'all',
      level: 'all',
      organizationSystem: 'all',
      evidenceStatus: 'all',
      workStatus: 'all',
      verifiedAfter: '',
      person: null,
    }, true);
    archiveContent.querySelector('#record-search')?.focus();
  });
  archiveContent.querySelectorAll('[data-clear-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      const defaults = {
        query: '',
        role: 'all',
        level: 'all',
        organizationSystem: 'all',
        evidenceStatus: 'all',
        workStatus: 'all',
        verifiedAfter: '',
      };
      updateRoute({ [button.dataset.clearFilter]: defaults[button.dataset.clearFilter], person: null }, true);
    });
  });
}

function fieldEvidenceBlock(person, key, label, value) {
  const evidence = person.fieldEvidence?.[key];
  const status = evidence?.status ?? 'stale-review-required';
  const state = getEvidenceState(status);
  const displayValue = value || (status === 'not-published' ? '官方页面未发布该字段' : '当前没有可发布内容');
  const facts = evidenceFacts(evidence);
  return `<section class="dossier-block field-evidence">
    <div class="field-heading"><h3>${escapeHtml(label)}</h3><span class="status-pill status-${escapeHtml(status)}">${escapeHtml(state.label)}</span></div>
    <p>${escapeHtml(displayValue)}</p>
    <details class="evidence-drawer">
      <summary>查看字段证据</summary>
      <p class="evidence-status-note">${escapeHtml(state.note)}</p>
      <dl>
        ${facts.map((fact) => `<div><dt>${escapeHtml(fact.label)}</dt><dd>${fact.kind === 'url' && fact.value ? `<a href="${safeUrl(fact.value)}" target="_blank" rel="noopener noreferrer">打开官方来源 ↗</a>` : escapeHtml(fact.value ?? '未记录')}</dd></div>`).join('')}
      </dl>
      ${evidence?.note ? `<p class="evidence-note">${escapeHtml(evidence.note)}</p>` : ''}
    </details>
  </section>`;
}

function profileSupplementBlock(person) {
  const supplement = person.profileSupplement;
  if (!supplement) return '';
  const basic = supplement.basic;
  const retirement = supplement.retirementProjection;
  const cadre = supplement.cadreLevelAnalysis;
  return `
    <section class="dossier-supplement" aria-label="人物简历与分析">
      <section class="dossier-block">
        <div class="field-heading"><h3>基本信息与年龄</h3><span class="status-pill status-verified">公开事实</span></div>
        <dl class="profile-facts">
          <div><dt>出生年月</dt><dd>${escapeHtml(basic.birthMonth)}</dd></div>
          <div><dt>具体年龄</dt><dd><strong>${escapeHtml(basic.ageYears)}周岁</strong><small>截至 ${escapeHtml(basic.ageAsOf)}</small></dd></div>
          <div><dt>籍贯</dt><dd>${escapeHtml(basic.birthplace)}</dd></div>
          <div><dt>学历学位</dt><dd>${escapeHtml(basic.education)}</dd></div>
          <div><dt>入党时间</dt><dd>${escapeHtml(basic.joinedParty)}</dd></div>
          <div><dt>参加工作</dt><dd>${escapeHtml(basic.careerStart)}</dd></div>
        </dl>
        <p class="profile-boundary">${escapeHtml(basic.agePrecisionNote)}</p>
      </section>
      <section class="dossier-block">
        <div class="field-heading"><h3>完整履历与年龄—干部层级</h3><div class="status-group"><span class="status-pill status-verified">公开事实</span><span class="status-pill status-stale-review-required">岗位推定</span></div></div>
        <p class="resume-summary">${escapeHtml(supplement.resume.summary)}</p>
        <div class="benchmark-note">
          <div class="benchmark-heading"><strong>${escapeHtml(cadre.fastestBenchmark.label)}</strong><span class="status-pill status-stale-review-required">参考测算</span></div>
          <p>${escapeHtml(cadre.fastestBenchmark.basis)}</p>
          <small>${escapeHtml(cadre.fastestBenchmark.referenceAges)}</small>
        </div>
        <details class="resume-drawer" open>
          <summary>查看完整履历、层级变化及年龄差距</summary>
          <ol class="career-timeline combined-career-timeline">
            ${supplement.resume.entries.map((entry) => `<li>
              <div class="career-meta"><time>${escapeHtml(entry.period)}</time><strong>${escapeHtml(entry.ageAtStart)}</strong></div>
              <div class="career-detail">
                <strong class="career-position">${escapeHtml(entry.position)}</strong>
                ${entry.note ? `<small>${escapeHtml(entry.note)}</small>` : ''}
                <dl class="career-level-analysis">
                  <div><dt>干部层级</dt><dd>${escapeHtml(entry.cadreLevel)}</dd></div>
                  <div><dt>层级变化</dt><dd>${escapeHtml(entry.levelChange)}</dd></div>
                  <div><dt>与理论最短任职年限参考比较</dt><dd>${escapeHtml(entry.fastestComparison)}</dd></div>
                </dl>
              </div>
            </li>`).join('')}
          </ol>
        </details>
        <p class="analysis-warning">${escapeHtml(cadre.fastestBenchmark.notice)}</p>
        <p class="profile-boundary">年龄按各段履历起始月份计算；干部层级为依据公开岗位作出的对应判断。</p>
        <p class="profile-boundary">履历依据公开简历和官方任免信息整理。</p>
      </section>
      <section class="dossier-block">
        <div class="field-heading"><h3>履历结构与年龄分析</h3><span class="status-pill status-stale-review-required">岗位推定</span></div>
        <div class="career-phase-grid">
          ${supplement.resume.phaseAnalysis.map((phase) => `<article>
            <header><span>${escapeHtml(phase.period)}</span><strong>${escapeHtml(phase.ageRange)}</strong></header>
            <h4>${escapeHtml(phase.title)}</h4>
            <dl>
              <div><dt>阶段历时</dt><dd>${escapeHtml(phase.duration)}</dd></div>
              <div><dt>履历路径</dt><dd>${escapeHtml(phase.path)}</dd></div>
              <div><dt>层级路径</dt><dd>${escapeHtml(phase.levelPath)}</dd></div>
            </dl>
            <p>${escapeHtml(phase.ageAnalysis)}</p>
          </article>`).join('')}
        </div>
        <ul class="analysis-points phase-summary">
          ${supplement.resume.phaseSummary.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}
        </ul>
      </section>
      <section class="dossier-block">
        <div class="field-heading"><h3>退休时间情景测算</h3><span class="status-pill status-stale-review-required">参考测算</span></div>
        <div class="projection-grid">
          <article>
            <span>${escapeHtml(retirement.legalScenario.label)}</span>
            <strong>${escapeHtml(retirement.legalScenario.countdown)}</strong>
            <p>${escapeHtml(retirement.legalScenario.targetMonth)} · ${escapeHtml(retirement.legalScenario.targetAge)}</p>
            <small>${escapeHtml(retirement.legalScenario.basis)}</small>
          </article>
          <article>
            <span>${escapeHtml(retirement.leadershipExitScenario.label)}</span>
            <strong>${escapeHtml(retirement.leadershipExitScenario.countdown)}</strong>
            <p>${escapeHtml(retirement.leadershipExitScenario.targetMonth)} · ${escapeHtml(retirement.leadershipExitScenario.targetAge)}</p>
            <small>${escapeHtml(retirement.leadershipExitScenario.basis)}</small>
          </article>
        </div>
        <p class="analysis-warning">${escapeHtml(retirement.notice)}</p>
        <p class="profile-boundary">政策依据：${escapeHtml(retirement.policyTitle)}</p>
      </section>
      <section class="dossier-block">
        <div class="field-heading"><h3>层级结论与提拔年龄分析</h3><span class="status-pill status-stale-review-required">岗位推定</span></div>
        <div class="analysis-heading"><strong>${escapeHtml(cadre.headline)}</strong><span>${escapeHtml(cadre.status)}</span></div>
        <p>${escapeHtml(cadre.summary)}</p>
        <ul class="analysis-points">${cadre.points.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}</ul>
        <div class="promotion-age-analysis">
          <h4>按干部提拔年龄限制分析</h4>
          <p>${escapeHtml(cadre.promotionAgeAnalysis.conclusion)}</p>
          <ol>${cadre.promotionAgeAnalysis.rules.map((rule) => `<li>${escapeHtml(rule)}</li>`).join('')}</ol>
        </div>
      </section>
    </section>`;
}

function openDossier(personId, updateHash = true) {
  const person = archiveData.people.find((item) => item.id === personId);
  if (!person) return;
  const jurisdiction = archiveData.jurisdictions.find((item) => item.id === person.jurisdiction);
  dialogContent.innerHTML = `
    <article class="dossier-grid">
      <div class="dossier-photo">
        <img src="${escapeHtml(person.photo)}" alt="${escapeHtml(person.photoAlt ?? `${person.name}姓名档案图`)}" width="400" height="500" />
        <p class="photo-credit">${escapeHtml(person.photoCredit ?? '本站使用自制姓名档案图，不是人物肖像。')}<br />资料核验日期 ${escapeHtml(archiveData.meta.retrievedAt)}。</p>
      </div>
      <div class="dossier-copy">
        <p class="record-overline">PERSON DOSSIER · ${escapeHtml(jurisdiction.archiveNo)}</p>
        <h2 id="dossier-title">${escapeHtml(person.name)}</h2>
        <p class="role">${escapeHtml(jurisdiction.name)} · ${escapeHtml(person.role)}</p>
        ${profileSupplementBlock(person)}
        ${fieldEvidenceBlock(person, 'directoryCategory', '官方目录类别', person.fieldValues?.directoryCategory)}
        ${fieldEvidenceBlock(person, 'displayedTitle', '人物页显示职务', person.fieldValues?.displayedTitle)}
        ${fieldEvidenceBlock(person, 'currentOfficeText', '官网当前现职原文', person.fieldValues?.currentOfficeText)}
        ${fieldEvidenceBlock(person, 'work', '公开工作分工', person.fieldValues?.work)}
        <div class="evidence-box">
          <div class="state"><span class="legend-mark verified" aria-hidden="true"></span>${person.sourceHealth === 'reachable' ? '在线来源可访问' : '来源访问状态需注意'}</div>
          <p>页面标题：${escapeHtml(person.sourceTitle)}</p>
          <p>核验时间：${escapeHtml(person.verifiedAt)}</p>
          <a href="${safeUrl(person.sourcePage)}" target="_blank" rel="noopener noreferrer">打开政府官网原页 ↗</a>
        </div>
        <div class="record-actions"><a class="permanent-link prominent" href="./${escapeHtml(person.permanentUrl)}">打开人物永久页</a></div>
        <p class="rights-note">${escapeHtml(person.mediaRightsNote)} 本页不是政府任免证明；退休时间和干部层级分析不属于官方任免结论。</p>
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
    if (!location.hash) history.replaceState(null, '', '#region=all&view=leaders');
    renderRoute();
  } catch (error) {
    console.error('公档数据读取失败', error);
    archiveContent.replaceChildren(document.querySelector('#error-template').content.cloneNode(true));
    archiveContent.querySelector('[data-action="reload"]')?.addEventListener('click', () => location.reload());
  }
}

init();
