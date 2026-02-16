#!/usr/bin/env node

/**
 * Mermaid-Sonar CLI
 *
 * Command-line interface for analyzing Mermaid diagram complexity
 */

import { program } from 'commander';
import { analyzeDiagramFileWithRules } from './index';
import { readFileSync } from 'fs';
import { writeFile } from 'fs/promises';
import chalk from 'chalk';
import type { OutputFormat } from './reporters/types';
import { createReporter, generateSummary } from './reporters';
import { findFiles } from './cli/files';
import { determineExitCode, ExitCode } from './cli/exit-codes';
import { loadConfigSync } from './config';
import {
  mergeConfigWithViewportOptions,
  analyzeFiles,
  extractSuccessfulResults,
  extractErrors,
  buildAnalysisOutput,
} from './cli/runner';

// Read package.json for version
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));

/**
 * CLI options interface
 */
interface CLIOptions {
  format: OutputFormat;
  output?: string;
  config?: string;
  quiet: boolean;
  verbose: boolean;
  recursive: boolean;
  strict: boolean;
  maxWarnings?: number;
  noRules: boolean;
  viewportProfile?: string;
  maxWidth?: number;
  maxHeight?: number;
}

/**
 * Logs file analysis errors to console
 */
function logFileErrors(
  errors: Array<{ filePath: string; error: Error }>,
  quiet: boolean
): void {
  if (quiet) return;
  for (const { filePath, error } of errors) {
    console.error(chalk.red(`Error analyzing ${filePath}: ${error.message}`));
  }
}

/**
 * Writes analysis output to file or stdout
 */
async function writeOutput(
  output: string,
  outputPath: string | undefined,
  quiet: boolean
): Promise<void> {
  if (outputPath) {
    await writeFile(outputPath, output, 'utf-8');
    if (!quiet) {
      console.log(chalk.green(`Report written to ${outputPath}`));
    }
  } else {
    console.log(output);
  }
}

/**
 * Main CLI function
 *
 * Orchestrates the analysis workflow using extracted pure functions.
 * All business logic is delegated to testable functions in ./cli/runner.ts
 */
async function runCLI(files: string[], options: CLIOptions): Promise<number> {
  const startTime = Date.now();

  try {
    // Find all matching files
    const filePaths = await findFiles(files, {
      recursive: options.recursive,
      extensions: ['.md'],
    });

    if (filePaths.length === 0) {
      if (!options.quiet) {
        console.error(chalk.red('Error: No markdown files found'));
      }
      return ExitCode.EXECUTION_FAILURE;
    }

    if (options.verbose && !options.quiet) {
      console.log(chalk.dim(`Analyzing ${filePaths.length} file(s)...\n`));
    }

    // Load and merge configuration with CLI options
    const baseConfig = options.config ? loadConfigSync(options.config) : loadConfigSync();
    const config = mergeConfigWithViewportOptions(baseConfig, {
      viewportProfile: options.viewportProfile,
      maxWidth: options.maxWidth,
      maxHeight: options.maxHeight,
    });

    // Analyze all files using extracted function
    const fileResults = await analyzeFiles(
      filePaths,
      config,
      { noRules: options.noRules },
      analyzeDiagramFileWithRules
    );

    // Log any file-level errors
    logFileErrors(extractErrors(fileResults), options.quiet);

    // Extract successful results
    const allResults = extractSuccessfulResults(fileResults);

    if (allResults.length === 0) {
      if (!options.quiet) {
        console.log('No Mermaid diagrams found.');
      }
      return ExitCode.SUCCESS;
    }

    // Build analysis output using extracted function
    const { results, summary } = buildAnalysisOutput(fileResults, startTime, generateSummary);

    // Format output
    const reporter = createReporter(options.format, packageJson.version);
    const output = reporter.format(results, summary);

    // Write output (I/O at the edge)
    await writeOutput(output, options.output, options.quiet);

    // Determine exit code
    return determineExitCode(summary, {
      strict: options.strict,
      maxWarnings: options.maxWarnings,
    });
  } catch (error) {
    if (!options.quiet) {
      console.error(
        chalk.red(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      );
    }
    return ExitCode.EXECUTION_FAILURE;
  }
}

/**
 * Main CLI program
 */
program
  .name('mermaid-sonar')
  .description('Detect hidden complexity in Mermaid diagrams')
  .version(packageJson.version)
  .argument('<files...>', 'Files, directories, or glob patterns to analyze')
  .option(
    '-f, --format <format>',
    'Output format (console, json, markdown, github, junit)',
    'console'
  )
  .option('-o, --output <file>', 'Write output to file instead of stdout')
  .option('-c, --config <path>', 'Path to configuration file')
  .option('-q, --quiet', 'Suppress non-error output', false)
  .option('-v, --verbose', 'Show detailed analysis information', false)
  .option('-r, --recursive', 'Recursively scan directories', false)
  .option('-s, --strict', 'Treat warnings as errors', false)
  .option('--max-warnings <number>', 'Maximum warnings before failing', (val) => parseInt(val, 10))
  .option('--no-rules', 'Disable rule validation (only show metrics)', false)
  .option(
    '--viewport-profile <name>',
    'Viewport profile (default, mkdocs, docusaurus, github, mobile)'
  )
  .option(
    '--max-width <pixels>',
    'Maximum diagram width in pixels (diagrams exceeding this will ERROR)',
    (val) => parseInt(val, 10)
  )
  .option(
    '--max-height <pixels>',
    'Maximum diagram height in pixels (diagrams exceeding this will ERROR)',
    (val) => parseInt(val, 10)
  )
  .action(async (files: string[], options: CLIOptions) => {
    // Validate format
    const validFormats: OutputFormat[] = ['console', 'json', 'markdown', 'github', 'junit'];
    if (!validFormats.includes(options.format)) {
      console.error(
        chalk.red(
          `Error: Invalid format "${options.format}". Valid formats: ${validFormats.join(', ')}`
        )
      );
      process.exit(ExitCode.EXECUTION_FAILURE);
    }

    const exitCode = await runCLI(files, options);
    process.exit(exitCode);
  });

program.parse();
