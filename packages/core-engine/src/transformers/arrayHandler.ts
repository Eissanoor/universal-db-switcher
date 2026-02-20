/**
 * Universal DB Switcher - Array Handler
 * Converts arrays to JSON strings for SQL storage
 * Uses JSON type if supported, otherwise TEXT
 */

export interface ArrayHandlerOptions {
  /** Use JSON.stringify for arrays (default: true) */
  stringify?: boolean;
}

const DEFAULT_OPTIONS: ArrayHandlerOptions = {
  stringify: true,
};

/**
 * Transform a value: arrays become JSON strings, nested objects become JSON strings
 */
export function handleArray(
  value: unknown,
  options: ArrayHandlerOptions = {}
): unknown {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (Array.isArray(value)) {
    return opts.stringify ? JSON.stringify(value) : value;
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    return opts.stringify ? JSON.stringify(value) : value;
  }

  return value;
}

/**
 * Transform all array/object values in a flat record to JSON strings
 * Used after flattening - handles any remaining arrays (e.g., from array of primitives)
 */
export function handleArraysInDocument(
  doc: Record<string, unknown>,
  options: ArrayHandlerOptions = {}
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    result[key] = handleArray(value, options);
  }
  return result;
}

/**
 * Transform an array of documents - converts all array/object values to JSON strings
 */
export function handleArraysInDocuments(
  documents: Record<string, unknown>[],
  options: ArrayHandlerOptions = {}
): Record<string, unknown>[] {
  return documents.map((doc) => handleArraysInDocument(doc, options));
}
