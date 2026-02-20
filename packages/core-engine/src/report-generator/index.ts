/**
 * Universal DB Switcher - Report Generator
 * Generates migration reports with statistics and details
 */

import type { MigrationResult } from '../migration/migration-engine.js';

export interface MigrationReport {
  version: string;
  timestamp: string;
  success: boolean;
  summary: ReportSummary;
  details: ReportDetails;
  errors: string[];
}

export interface ReportSummary {
  tablesProcessed: number;
  rowsMigrated: number;
  durationMs?: number;
}

export interface ReportDetails {
  tables: TableReport[];
}

export interface TableReport {
  name: string;
  rowsMigrated: number;
  status: 'success' | 'partial' | 'failed';
  error?: string;
}

/**
 * Generate a migration report from MigrationResult
 */
export function generateReport(
  result: MigrationResult,
  options: { durationMs?: number } = {}
): MigrationReport {
  const tables: TableReport[] = result.tablesProcessed.map((name) => ({
    name,
    rowsMigrated: 0,
    status: 'success' as const,
  }));

  return {
    version: '1.1',
    timestamp: new Date().toISOString(),
    success: result.success,
    summary: {
      tablesProcessed: result.tablesProcessed.length,
      rowsMigrated: result.rowsMigrated,
      durationMs: options.durationMs,
    },
    details: { tables },
    errors: result.errors,
  };
}

/**
 * Format report as human-readable string
 */
export function formatReport(report: MigrationReport): string {
  const lines: string[] = [
    '=== Migration Report ===',
    `Version: ${report.version}`,
    `Timestamp: ${report.timestamp}`,
    `Status: ${report.success ? 'SUCCESS' : 'FAILED'}`,
    '',
    'Summary:',
    `  Tables processed: ${report.summary.tablesProcessed}`,
    `  Rows migrated: ${report.summary.rowsMigrated}`,
    ...(report.summary.durationMs !== undefined
      ? [`  Duration: ${report.summary.durationMs}ms`]
      : []),
  ];

  if (report.errors.length > 0) {
    lines.push('', 'Errors:');
    report.errors.forEach((e) => lines.push(`  - ${e}`));
  }

  return lines.join('\n');
}

/**
 * Format report as JSON
 */
export function formatReportJson(report: MigrationReport): string {
  return JSON.stringify(report, null, 2);
}
