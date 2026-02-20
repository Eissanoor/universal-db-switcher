/**
 * Universal DB Switcher - Nested Object Flattening
 * Converts nested MongoDB objects into flat SQL-compatible columns
 * Example: profile.age → profile_age
 */

export interface FlattenOptions {
  /** Separator for nested keys (default: '_') */
  separator?: string;
  /** Maximum depth to flatten (default: 10) */
  maxDepth?: number;
  /** Prefix for root-level keys (default: none) */
  prefix?: string;
}

const DEFAULT_OPTIONS: Required<FlattenOptions> = {
  separator: '_',
  maxDepth: 10,
  prefix: '',
};

/**
 * Flatten a nested object into a flat structure suitable for SQL columns
 * @param obj - The object to flatten
 * @param options - Flattening options
 * @returns Flattened object with dot-notation keys converted to separator (e.g., profile_age)
 */
export function flatten(
  obj: Record<string, unknown>,
  options: FlattenOptions = {}
): Record<string, unknown> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const result: Record<string, unknown> = {};
  flattenRecursive(obj, result, opts.prefix, opts.separator, opts.maxDepth, 0);
  return result;
}

function flattenRecursive(
  source: unknown,
  target: Record<string, unknown>,
  prefix: string,
  separator: string,
  maxDepth: number,
  depth: number
): void {
  if (depth >= maxDepth) {
    target[prefix] = source;
    return;
  }

  if (source === null || source === undefined) {
    target[prefix] = source;
    return;
  }

  if (Array.isArray(source)) {
    target[prefix] = source;
    return;
  }

  if (source instanceof Date) {
    target[prefix] = source;
    return;
  }

  if (typeof source === 'object' && source !== null && !Array.isArray(source)) {
    const obj = source as Record<string, unknown>;
    for (const [key, value] of Object.entries(obj)) {
      const newKey = prefix ? `${prefix}${separator}${sanitizeKey(key)}` : sanitizeKey(key);
      flattenRecursive(value, target, newKey, separator, maxDepth, depth + 1);
    }
    return;
  }

  target[prefix] = source;
}

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_]/g, '_');
}

/**
 * Flatten an array of documents
 */
export function flattenDocuments(
  documents: Record<string, unknown>[],
  options: FlattenOptions = {}
): Record<string, unknown>[] {
  return documents.map((doc) => flatten(doc, options));
}
