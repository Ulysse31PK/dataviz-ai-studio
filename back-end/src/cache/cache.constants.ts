export const CACHE_TTL = {
  ROLE_ABILITIES: 300,
  USER: 300,
  USER_LIST: 120,
  ARTICLE: 300,
  ARTICLE_SLUG: 600,
  ARTICLE_PUBLIC_LIST: 300,
  ARTICLE_ADMIN_LIST: 120,
  COMMODITY_TICKER: 1800,
  COMMODITY_HISTORY: 300,
  PUBLICATION: 300,
  PUBLICATION_LIST: 120,
  PUBLICATION_TYPES: 3600,
} as const;

/**
 * Préfixe commun à toutes les clés de cache métier.
 * Permet de distinguer le cache applicatif des clés sécuritaires (jti:*, bull:*, throttle:*)
 * et de vider uniquement le cache via delByPattern sans toucher au reste.
 */
export const CACHE_NS = 'cache:';

export const CACHE_KEYS = {
  roleAbilities: (roleName: string) => `${CACHE_NS}rbac:role:${roleName}:abilities`,
  abilities: () => `${CACHE_NS}rbac:abilities`,
  user: (id: string) => `${CACHE_NS}users:${id}`,
  userList: (page: number, limit: number, sortBy?: string, sortOrder?: string) =>
    `${CACHE_NS}users:list:${page}:${limit}:${sortBy ?? 'createdAt'}:${sortOrder ?? 'desc'}`,
  article: (id: string) => `${CACHE_NS}articles:${id}`,
  articleSlug: (slug: string) => `${CACHE_NS}articles:slug:${slug}`,
  articlePublicList: (page: number, limit: number, sortBy?: string, sortOrder?: string) =>
    `${CACHE_NS}articles:public:${page}:${limit}:${sortBy ?? 'publishedAt'}:${sortOrder ?? 'desc'}`,
  articleAdminList: (page: number, limit: number, sortBy?: string, sortOrder?: string) =>
    `${CACHE_NS}articles:admin:${page}:${limit}:${sortBy ?? 'createdAt'}:${sortOrder ?? 'desc'}`,
  publication: (id: string) => `${CACHE_NS}publications:${id}`,
  publicationTypes: () => `${CACHE_NS}publications:types`,
  publicationList: (
    page: number,
    limit: number,
    typeId?: string,
    sortBy?: string,
    sortOrder?: string,
  ) =>
    `${CACHE_NS}publications:list:${page}:${limit}:${typeId ?? 'all'}:${sortBy ?? 'publishedAt'}:${sortOrder ?? 'desc'}`,
} as const;

export const CACHE_PATTERNS = {
  ALL: `${CACHE_NS}*`,
  ROLE_ABILITIES: `${CACHE_NS}rbac:role:*:abilities`,
  USER_LIST: `${CACHE_NS}users:list:*`,
  ARTICLE_PUBLIC_LIST: `${CACHE_NS}articles:public:*`,
  ARTICLE_ADMIN_LIST: `${CACHE_NS}articles:admin:*`,
  PUBLICATION_LIST: `${CACHE_NS}publications:list:*`,
} as const;
