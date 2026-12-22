export const urlQueryKeys = {
  all: ['urls'] as const,
  recent: () => [...urlQueryKeys.all, 'recent'] as const,
  list: (params: object) => [...urlQueryKeys.all, 'list', params] as const,
  summary: () => [...urlQueryKeys.all, 'summary'] as const,
  detail: (id: string) => [...urlQueryKeys.all, 'detail', id] as const,
  analytics: (id: string, days: number) => [...urlQueryKeys.all, 'analytics', id, days] as const,
};

export const authQueryKeys = {
  currentUser: ['auth', 'current-user'] as const,
  claimNotice: ['auth', 'claim-notice'] as const,
  sessions: ['auth', 'sessions'] as const,
};
