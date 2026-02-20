/**
 * Universal DB Switcher - Data Transformation Pipeline
 */

import { flatten, flattenDocuments } from './flatten.js';
import {
  handleArraysInDocuments,
  handleArraysInDocument,
  type ArrayHandlerOptions,
} from './arrayHandler.js';
import type { FlattenOptions } from './flatten.js';

export { flatten, flattenDocuments } from './flatten.js';
export type { FlattenOptions } from './flatten.js';
export {
  handleArray,
  handleArraysInDocument,
  handleArraysInDocuments,
} from './arrayHandler.js';
export type { ArrayHandlerOptions } from './arrayHandler.js';

export interface TransformPipelineOptions {
  flatten?: FlattenOptions;
  arrayHandler?: ArrayHandlerOptions;
}

/**
 * Full data transformation pipeline: flatten nested objects → convert arrays to JSON
 */
export function transformDocuments(
  documents: Record<string, unknown>[],
  options: TransformPipelineOptions = {}
): Record<string, unknown>[] {
  const flattened = flattenDocuments(documents, options.flatten);
  return handleArraysInDocuments(flattened, options.arrayHandler);
}

/**
 * Transform a single document through the pipeline
 */
export function transformDocument(
  doc: Record<string, unknown>,
  options: TransformPipelineOptions = {}
): Record<string, unknown> {
  const flattened = flatten(doc, options.flatten);
  return handleArraysInDocument(flattened, options.arrayHandler);
}
