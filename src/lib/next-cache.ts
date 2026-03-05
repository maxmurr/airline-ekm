type CacheLifeProfile =
  | "seconds"
  | "minutes"
  | "hours"
  | "days"
  | "weeks"
  | "max";

const isNextCacheEnabled = !!process.env.__NEXT_USE_CACHE;

export const cacheLife: (profile: CacheLifeProfile) => void = isNextCacheEnabled
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-member-access
    require("next/cache").cacheLife
  : () => {};

export const cacheTag: (...tags: string[]) => void = isNextCacheEnabled
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-member-access
    require("next/cache").cacheTag
  : () => {};
