/**
 * Centralized cache manager
 * Manages info cache, media ID cache, and CSS cache
 */

/**
 * Generic cache manager class
 */
class CacheManager<T = any> {
  private cache: Map<string, T> = new Map();

  get(key: string): T | undefined {
    return this.cache.get(key);
  }

  set(key: string, value: T): void {
    this.cache.set(key, value);
  }

  has(key: string): boolean {
    return this.cache.has(key);
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  entries(): Array<[string, T]> {
    return Array.from(this.cache.entries());
  }
}

/**
 * Global info cache for API responses and data
 * Stores media info, user info, story details, etc.
 */
export const infoCache = new CacheManager<Record<string, any>>();

/**
 * Media ID cache for URL -> ID mapping
 * Maps media URLs to their Instagram IDs
 */
export const mediaIdCache = new CacheManager<string>();

/**
 * CSS cache for injected stylesheets
 * Prevents re-injecting the same CSS multiple times
 */
export const cssCache = new CacheManager<boolean>();

/**
 * Clear all caches
 */
export function clearAllCaches(): void {
  infoCache.clear();
  mediaIdCache.clear();
  cssCache.clear();
}

/**
 * Get cache statistics (for debugging)
 */
export function getCacheStats(): { info: number; mediaId: number; css: number } {
  return {
    info: infoCache.size(),
    mediaId: mediaIdCache.size(),
    css: cssCache.size()
  };
}
