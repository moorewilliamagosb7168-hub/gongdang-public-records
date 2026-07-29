export const evidenceStates = Object.freeze({
  verified: {
    label: '已核验',
    tone: 'verified',
    note: '该字段由列明的官方页面直接支持。',
  },
  'not-published': {
    label: '官方未发布',
    tone: 'warning',
    note: '本次核验未在对应官方页面发现可发布内容，本站不作推断。',
  },
  conflict: {
    label: '来源冲突',
    tone: 'danger',
    note: '官方来源之间存在不一致，本站保留冲突状态等待复核。',
  },
  'source-unavailable': {
    label: '来源暂不可用',
    tone: 'muted',
    note: '来源当前无法访问，既有公开值不自动改写。',
  },
  'stale-review-required': {
    label: '需要重新核验',
    tone: 'muted',
    note: '该字段已超过当前核验边界，需要重新访问官方来源。',
  },
});

export function getEvidenceState(status) {
  return evidenceStates[status] ?? evidenceStates['stale-review-required'];
}

export function evidenceFacts(evidence = {}) {
  return [
    {
      label: '官方页面标题',
      value: evidence.evidenceTitle || '未记录页面标题',
      kind: 'text',
    },
    {
      label: '最终 URL',
      value: evidence.evidenceUrl || null,
      kind: 'url',
    },
    {
      label: '网页获取时间',
      value: evidence.retrievedAt || '未记录',
      kind: 'text',
    },
    {
      label: '官网标示更新时间',
      value: evidence.publisherUpdatedAt || '官网未标示',
      kind: 'text',
    },
    {
      label: '内容哈希',
      value: evidence.contentHash || '仅保留在线引用，尚无公开内容哈希',
      kind: 'text',
    },
  ];
}
