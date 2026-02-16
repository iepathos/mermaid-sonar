/**
 * Mermaid-Sonar: Complexity analyzer and readability linter for Mermaid diagrams
 *
 * Provides tools for extracting Mermaid diagrams from markdown files,
 * analyzing their structural complexity, and validating against
 * research-backed readability heuristics.
 *
 * @example
 * ```typescript
 * import { analyzeDiagramFileWithRules, loadConfig } from 'mermaid-sonar';
 *
 * const config = await loadConfig();
 * const results = await analyzeDiagramFileWithRules('./docs/architecture.md', config);
 *
 * for (const result of results) {
 *   console.log(`Diagram at line ${result.diagram.startLine}:`);
 *   console.log(`  Nodes: ${result.metrics.nodeCount}`);
 *   console.log(`  Issues: ${result.issues?.length ?? 0}`);
 * }
 * ```
 *
 * @packageDocumentation
 */

/** Diagram extraction types */
export type { Diagram, DiagramType } from './extractors/types';

/** Analysis and metrics types */
export type { Metrics, AnalysisResult } from './analyzers/types';

/** Rule system types */
export type { Issue, Severity, Rule, RuleConfig } from './rules';

/** Configuration types */
export type { Config, PartialConfig } from './config';

/** Reporter types for output formatting */
export type { Reporter, OutputFormat, Summary, JSONOutput } from './reporters';

/** Extract Mermaid diagrams from markdown content or files */
export { extractDiagrams, extractDiagramsFromFile } from './extractors/markdown';

/** Analyze diagram structure and calculate complexity metrics */
export { analyzeStructure } from './analyzers/structure';

/** Configuration loading and defaults */
export { loadConfig, loadConfigSync, defaultConfig } from './config';

/** Rule execution and registry access */
export { runRules, getAllRules, getRule } from './rules';

/** Reporter factory and summary generation */
export { createReporter, generateSummary } from './reporters';

/** Built-in reporter implementations for various output formats */
export {
  ConsoleReporter,
  JSONReporter,
  MarkdownReporter,
  GitHubReporter,
  JUnitReporter,
} from './reporters';

// Main API
import { extractDiagramsFromFile } from './extractors/markdown';
import { analyzeStructure } from './analyzers/structure';
import { runRules } from './rules';
import { loadConfigSync } from './config';
import type { AnalysisResult } from './analyzers/types';
import type { Config } from './config';

/**
 * Analyzes all Mermaid diagrams in a markdown file (without rules)
 *
 * @param filePath - Path to markdown file
 * @returns Array of analysis results (one per diagram)
 */
export function analyzeDiagramFile(filePath: string): AnalysisResult[] {
  const diagrams = extractDiagramsFromFile(filePath);

  return diagrams.map((diagram) => ({
    diagram,
    metrics: analyzeStructure(diagram),
  }));
}

/**
 * Analyzes all Mermaid diagrams in a markdown file with rule validation
 *
 * @param filePath - Path to markdown file
 * @param config - Optional configuration (defaults loaded from file system)
 * @returns Promise of array of analysis results with issues
 */
export async function analyzeDiagramFileWithRules(
  filePath: string,
  config?: Config
): Promise<AnalysisResult[]> {
  const diagrams = extractDiagramsFromFile(filePath);
  const resolvedConfig = config ?? loadConfigSync();

  return Promise.all(
    diagrams.map(async (diagram) => {
      const metrics = analyzeStructure(diagram);
      const issues = await runRules(diagram, metrics, resolvedConfig);

      return {
        diagram,
        metrics,
        issues,
      };
    })
  );
}
