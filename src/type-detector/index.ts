/**
 * Universal DB Switcher - Schema Type Detector
 * Scans documents to detect all possible fields and their types
 */

import { flatten } from '../transformers/flatten.js';
import { handleArray } from '../transformers/arrayHandler.js';

export interface TypeDetectorOptions {
  /** Number of documents to scan (default: 100) */
  sampleSize?: number;
  /** Separator for nested keys (default: '_') */
  separator?: string;
}

const DEFAULT_OPTIONS: Required<TypeDetectorOptions> = {
  sampleSize: 100,
  separator: '_',
};

export type MongoType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'date'
  | 'array'
  | 'object'
  | 'null';

/**
 * Get MongoDB/JSDoc type from a value
 */
function getValueType(value: unknown): MongoType {
  if (value === null) return 'null';
  if (value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (value instanceof Date) return 'date';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'integer' : 'number';
  }
  if (typeof value === 'string') return 'string';
  if (typeof value === 'object') return 'object';
  return 'null';
}

/**
 * Merge types when the same field has different types across documents
 * Returns the most permissive SQL-compatible type
 */
function mergeTypes(types: Set<MongoType>): MongoType {
  if (types.has('array') || types.has('object')) return 'object';
  if (types.has('number') && types.has('integer')) return 'number';
  if (types.has('number')) return 'number';
  if (types.has('integer')) return 'integer';
  if (types.has('date')) return 'date';
  if (types.has('boolean')) return 'boolean';
  if (types.has('string') || types.has('null')) return 'string';
  return 'string';
}

/**
 * Flatten a document and extract types for each leaf path
 */
function extractFlatTypes(
  doc: Record<string, unknown>,
  separator: string,
  prefix = ''
): Map<string, MongoType> {
  const types = new Map<string, MongoType>();

  for (const [key, value] of Object.entries(doc)) {
    if (key === '_id') continue;
    const flatKey = prefix ? `${prefix}${separator}${sanitizeKey(key)}` : sanitizeKey(key);

    if (value === null || value === undefined) {
      types.set(flatKey, 'null');
      continue;
    }

    if (Array.isArray(value)) {
      types.set(flatKey, 'array');
      continue;
    }

    if (value instanceof Date) {
      types.set(flatKey, 'date');
      continue;
    }

    if (typeof value === 'object' && value !== null) {
      const nested = value as Record<string, unknown>;
      const nestedTypes = extractFlatTypes(nested, separator, flatKey);
      nestedTypes.forEach((t, k) => types.set(k, t));
      continue;
    }

    types.set(flatKey, getValueType(value));
  }

  return types;
}

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_]/g, '_');
}

/**
 * Detect schema from a sample of documents
 * Scans up to sampleSize documents to find all possible fields and their types
 */
export function detectSchema(
  documents: Record<string, unknown>[],
  options: TypeDetectorOptions = {}
): Record<string, MongoType> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const sample = documents.slice(0, opts.sampleSize);
  const fieldTypes = new Map<string, Set<MongoType>>();

  for (const doc of sample) {
    const types = extractFlatTypes(doc as Record<string, unknown>, opts.separator);
    types.forEach((type, field) => {
      if (!fieldTypes.has(field)) {
        fieldTypes.set(field, new Set());
      }
      fieldTypes.get(field)!.add(type);
    });
  }

  const result: Record<string, MongoType> = {};
  fieldTypes.forEach((types, field) => {
    result[field] = mergeTypes(types);
  });

  return result;
}

/**
 * Convert detected schema to CollectionSchema format (flat field names)
 */
export function detectedSchemaToCollectionSchema(
  collectionName: string,
  detected: Record<string, MongoType>
): { name: string; fields: Record<string, string> } {
  return {
    name: collectionName,
    fields: { ...detected },
  };
}
