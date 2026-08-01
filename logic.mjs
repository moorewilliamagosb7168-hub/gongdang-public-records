function normalize(value) {
  return String(value ?? '').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
}

export function filterPeople(data, options = {}) {
  const {
    jurisdictionId = 'all',
    query = '',
    role = 'all',
    level = 'all',
    organizationSystem = 'all',
    evidenceStatus = 'all',
    workStatus = 'all',
    verifiedAfter = '',
  } = options;
  const normalizedQuery = normalize(query);

  return data.people.filter((person) => {
    if (jurisdictionId !== 'all' && person.jurisdiction !== jurisdictionId) return false;
    const jurisdiction = data.jurisdictions.find((item) => item.id === person.jurisdiction);
    if (level !== 'all' && jurisdiction?.level !== level) return false;
    if (organizationSystem !== 'all' && person.organizationSystem !== organizationSystem) return false;
    if (
      role !== 'all'
      && !(person.roleCategories ?? []).some((item) => normalize(item) === normalize(role))
      && !normalize(person.role).includes(normalize(role))
    ) return false;
    if (evidenceStatus !== 'all' && !Object.values(person.fieldStatuses ?? {}).includes(evidenceStatus)) return false;
    if (workStatus === 'published' && !person.work) return false;
    if (workStatus === 'not-published' && person.fieldStatuses?.work !== 'not-published') return false;
    if (
      workStatus === 'pending'
      && !Object.values(person.fieldStatuses ?? {}).some((status) => (
        status === 'conflict'
        || status === 'source-unavailable'
        || status === 'stale-review-required'
      ))
    ) return false;
    if (verifiedAfter && (!person.verifiedAt || person.verifiedAt.slice(0, 10) < verifiedAfter)) return false;
    if (!normalizedQuery) return true;

    const haystack = [
      person.name,
      person.role,
      person.current,
      person.work,
      jurisdiction?.name,
      jurisdiction?.fullName,
    ].map(normalize).join('|');
    return haystack.includes(normalizedQuery);
  });
}

export function getFeaturedPerson(people) {
  return people.find((person) => /^(总理|省长|市长|市委副书记、市长)$/.test(person.role)) ?? people[0] ?? null;
}

export function getJurisdictionPath(data, jurisdictionId) {
  const byId = new Map(data.jurisdictions.map((item) => [item.id, item]));
  const path = [];
  let current = byId.get(jurisdictionId);
  const visited = new Set();

  while (current && !visited.has(current.id)) {
    path.unshift(current);
    visited.add(current.id);
    current = current.parent ? byId.get(current.parent) : null;
  }
  return path;
}

export function getJurisdictionCounts(data) {
  return data.people.reduce((counts, person) => {
    counts[person.jurisdiction] = (counts[person.jurisdiction] ?? 0) + 1;
    return counts;
  }, {});
}

export function getRecentNews(data, options = {}) {
  const { jurisdictionId = 'all', limit = Infinity } = options;
  const jurisdictions = new Map(data.jurisdictions.map((item) => [item.id, item]));
  const items = data.people
    .filter((person) => jurisdictionId === 'all' || person.jurisdiction === jurisdictionId)
    .flatMap((person) => (person.recentNews ?? []).map((item) => ({
      ...item,
      person,
      jurisdiction: jurisdictions.get(person.jurisdiction),
    })))
    .sort((a, b) => (
      String(b.date ?? '').localeCompare(String(a.date ?? ''))
      || String(a.person.name).localeCompare(String(b.person.name), 'zh-CN')
    ));

  const seenUrls = new Set();
  return items.filter((item) => {
    if (!item.url || seenUrls.has(item.url)) return false;
    seenUrls.add(item.url);
    return true;
  }).slice(0, limit);
}
