function normalize(value) {
  return String(value ?? '').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
}

export function filterPeople(data, options = {}) {
  const { jurisdictionId = 'all', query = '', role = 'all' } = options;
  const normalizedQuery = normalize(query);

  return data.people.filter((person) => {
    if (jurisdictionId !== 'all' && person.jurisdiction !== jurisdictionId) return false;
    if (role !== 'all' && !normalize(person.role).includes(normalize(role))) return false;
    if (!normalizedQuery) return true;

    const jurisdiction = data.jurisdictions.find((item) => item.id === person.jurisdiction);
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
