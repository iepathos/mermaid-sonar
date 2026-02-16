/**
 * CLI runner module - extracted pure functions and orchestration logic
 *
 * This module separates business logic from I/O concerns, making the CLI
 * testable at the unit level.
 */

import type { AnalysisResult } from '../analyzers/types';
import type { OutputFormat, Summary } from '../reporters/types';
import type { Config } from '../config/types';
import type { CliViewportOptions } from '../config/viewport-resolver';

/**
 * CLI options for running analysis
 */
export interface RunnerOptions {
  format: OutputFormat;
  output?: string;
  quiet: boolean;
  verbose: boolean;
  recursive: boolean;
  strict: boolean;
  maxWarnings?: number;
  noRules: boolean;
}

/**
 * Result from analyzing a single file
 */
export interface FileAnalysisResult {
  filePath: string;
  results: AnalysisResult[];
  error?: Error;
}

/**
 * Aggregated analysis output ready for reporting
 */
export interface AnalysisOutput {
  results: AnalysisResult[];
  summary: Summary;
  duration: number;
}

/**
 * Dependencies for running the CLI (enables testing via injection)
 */
export interface RunnerDependencies {
  analyzeDiagramFile: (filePath: string, config: Config) => Promise<AnalysisResult[]>;
  loadConfig: (path?: string) => Config;
  findFiles: (patterns: string[], options: { recursive: boolean; extensions: string[] }) => Promise<string[]>;
  generateSummary: (results: AnalysisResult[], duration: number) => Summary;
  createReporter: (format: OutputFormat, version: string) => { format: (results: AnalysisResult[], summary: Summary) => string };
  writeOutput: (path: string, content: string) => Promise<void>;
  log: (message: string) => void;
  logError: (message: string) => void;
  version: string;
}

/**
 * Merges base config with CLI viewport options
 *
 * Pure function that creates a new config with CLI overrides applied
 *
 * @param config - Base configuration
 * @param cliViewport - CLI viewport options to apply
 * @returns New config with viewport overrides merged
 */
export function mergeConfigWithViewportOptions(
  config: Config,
  cliViewport: CliViewportOptions | undefined
): Config {
  if (!cliViewport?.viewportProfile && !cliViewport?.maxWidth && !cliViewport?.maxHeight) {
    return config;
  }

  return {
    ...config,
    viewport: {
      ...config.viewport,
      ...(cliViewport.viewportProfile && { profile: cliViewport.viewportProfile }),
      ...(cliViewport.maxWidth && { maxWidth: cliViewport.maxWidth }),
      ...(cliViewport.maxHeight && { maxHeight: cliViewport.maxHeight }),
    },
  };
}

/**
 * Analyzes a single file and returns structured result
 *
 * @param filePath - Path to the file to analyze
 * @param config - Analysis configuration
 * @param noRules - If true, strips issues from results
 * @param analyzeFn - Analysis function (injected for testing)
 * @returns Analysis result with file path and potential error
 */
export async function analyzeFile(
  filePath: string,
  config: Config,
  noRules: boolean,
  analyzeFn: (path: string, cfg: Config) => Promise<AnalysisResult[]>
): Promise<FileAnalysisResult> {
  try {
    const results = await analyzeFn(filePath, config);
    const processedResults = noRules
      ? results.map((r) => ({ ...r, issues: [] }))
      : results;
    return { filePath, results: processedResults };
  } catch (error) {
    return {
      filePath,
      results: [],
      error: error instanceof Error ? error : new Error('Unknown error'),
    };
  }
}

/**
 * Analyzes multiple files and aggregates results
 *
 * @param filePaths - Array of file paths to analyze
 * @param config - Analysis configuration
 * @param options - Runner options
 * @param analyzeFn - Analysis function (injected for testing)
 * @returns Array of file analysis results
 */
export async function analyzeFiles(
  filePaths: string[],
  config: Config,
  options: Pick<RunnerOptions, 'noRules'>,
  analyzeFn: (path: string, cfg: Config) => Promise<AnalysisResult[]>
): Promise<FileAnalysisResult[]> {
  const results: FileAnalysisResult[] = [];

  for (const filePath of filePaths) {
    const result = await analyzeFile(filePath, config, options.noRules, analyzeFn);
    results.push(result);
  }

  return results;
}

/**
 * Extracts successful results from file analysis results
 *
 * @param fileResults - Array of file analysis results
 * @returns Flattened array of successful analysis results
 */
export function extractSuccessfulResults(fileResults: FileAnalysisResult[]): AnalysisResult[] {
  return fileResults.flatMap((fr) => fr.results);
}

/**
 * Extracts errors from file analysis results
 *
 * @param fileResults - Array of file analysis results
 * @returns Array of file paths with their errors
 */
export function extractErrors(fileResults: FileAnalysisResult[]): Array<{ filePath: string; error: Error }> {
  return fileResults
    .filter((fr): fr is FileAnalysisResult & { error: Error } => fr.error !== undefined)
    .map((fr) => ({ filePath: fr.filePath, error: fr.error }));
}

/**
 * Builds analysis output from file results
 *
 * @param fileResults - Array of file analysis results
 * @param startTime - Analysis start time in ms
 * @param generateSummaryFn - Function to generate summary
 * @returns Analysis output with results, summary, and duration
 */
export function buildAnalysisOutput(
  fileResults: FileAnalysisResult[],
  startTime: number,
  generateSummaryFn: (results: AnalysisResult[], duration: number) => Summary
): AnalysisOutput {
  const results = extractSuccessfulResults(fileResults);
  const duration = Date.now() - startTime;
  const summary = generateSummaryFn(results, duration);

  return { results, summary, duration };
}
