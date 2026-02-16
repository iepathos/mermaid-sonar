/**
 * CLI Runner unit tests
 *
 * Tests the pure functions extracted from runCLI
 */

import { describe, it, expect } from '@jest/globals';
import {
  mergeConfigWithViewportOptions,
  analyzeFile,
  analyzeFiles,
  extractSuccessfulResults,
  extractErrors,
  buildAnalysisOutput,
} from '../../src/cli/runner';
import type { Config } from '../../src/config/types';
import type { AnalysisResult } from '../../src/analyzers/types';
import type { Diagram } from '../../src/extractors/types';
import type { FileAnalysisResult } from '../../src/cli/runner';

const createMockConfig = (overrides: Partial<Config> = {}): Config => ({
  rules: {
    'syntax-validation': { enabled: true, severity: 'error' },
    'max-edges': { enabled: true, severity: 'warning' },
    'max-nodes-high-density': { enabled: true, severity: 'warning' },
    'max-nodes-low-density': { enabled: true, severity: 'warning' },
    'cyclomatic-complexity': { enabled: true, severity: 'warning' },
    'layout-hint': { enabled: true, severity: 'info' },
    'horizontal-chain-too-long': { enabled: true, severity: 'warning' },
    'horizontal-width-readability': { enabled: true, severity: 'warning' },
    'vertical-height-readability': { enabled: true, severity: 'warning' },
    'class-diagram-width': { enabled: true, severity: 'warning' },
    'sequence-diagram-width': { enabled: true, severity: 'warning' },
    'sequence-diagram-height': { enabled: true, severity: 'warning' },
    'long-labels': { enabled: true, severity: 'info' },
    'reserved-words': { enabled: true, severity: 'warning' },
    'disconnected-components': { enabled: true, severity: 'info' },
  },
  ...overrides,
});

const createMockDiagram = (overrides: Partial<Diagram> = {}): Diagram => ({
  content: 'graph TD\n  A --> B',
  startLine: 1,
  filePath: 'test.md',
  type: 'flowchart',
  ...overrides,
});

const createMockAnalysisResult = (overrides: Partial<AnalysisResult> = {}): AnalysisResult => ({
  diagram: createMockDiagram(),
  metrics: {
    nodeCount: 2,
    edgeCount: 1,
    graphDensity: 0.5,
    maxBranchWidth: 1,
    averageDegree: 1,
  },
  issues: [],
  ...overrides,
});

describe('mergeConfigWithViewportOptions', () => {
  it('should return original config when no viewport options provided', () => {
    const config = createMockConfig();
    const result = mergeConfigWithViewportOptions(config, undefined);
    expect(result).toBe(config);
  });

  it('should return original config when viewport options are empty', () => {
    const config = createMockConfig();
    const result = mergeConfigWithViewportOptions(config, {});
    expect(result).toBe(config);
  });

  it('should merge viewport profile', () => {
    const config = createMockConfig();
    const result = mergeConfigWithViewportOptions(config, { viewportProfile: 'github' });

    expect(result).not.toBe(config);
    expect(result.viewport?.profile).toBe('github');
    expect(result.rules).toBe(config.rules);
  });

  it('should merge maxWidth', () => {
    const config = createMockConfig();
    const result = mergeConfigWithViewportOptions(config, { maxWidth: 800 });

    expect(result.viewport?.maxWidth).toBe(800);
  });

  it('should merge maxHeight', () => {
    const config = createMockConfig();
    const result = mergeConfigWithViewportOptions(config, { maxHeight: 600 });

    expect(result.viewport?.maxHeight).toBe(600);
  });

  it('should merge all viewport options together', () => {
    const config = createMockConfig();
    const result = mergeConfigWithViewportOptions(config, {
      viewportProfile: 'mobile',
      maxWidth: 320,
      maxHeight: 480,
    });

    expect(result.viewport?.profile).toBe('mobile');
    expect(result.viewport?.maxWidth).toBe(320);
    expect(result.viewport?.maxHeight).toBe(480);
  });

  it('should preserve existing viewport config', () => {
    const config = createMockConfig({
      viewport: {
        profile: 'default',
        maxWidth: 1000,
      },
    });

    const result = mergeConfigWithViewportOptions(config, { maxHeight: 500 });

    expect(result.viewport?.profile).toBe('default');
    expect(result.viewport?.maxWidth).toBe(1000);
    expect(result.viewport?.maxHeight).toBe(500);
  });
});

describe('analyzeFile', () => {
  it('should return results on successful analysis', async () => {
    const mockResults = [createMockAnalysisResult()];
    const mockAnalyzeFn = async () => mockResults;

    const result = await analyzeFile('test.md', createMockConfig(), false, mockAnalyzeFn);

    expect(result.filePath).toBe('test.md');
    expect(result.results).toEqual(mockResults);
    expect(result.error).toBeUndefined();
  });

  it('should strip issues when noRules is true', async () => {
    const mockResults = [
      createMockAnalysisResult({
        issues: [
          {
            rule: 'max-edges',
            severity: 'warning',
            message: 'Too many edges',
            filePath: 'test.md',
            line: 1,
          },
        ],
      }),
    ];
    const mockAnalyzeFn = async () => mockResults;

    const result = await analyzeFile('test.md', createMockConfig(), true, mockAnalyzeFn);

    expect(result.results[0].issues).toEqual([]);
  });

  it('should capture errors', async () => {
    const mockAnalyzeFn = async () => {
      throw new Error('Parse error');
    };

    const result = await analyzeFile('test.md', createMockConfig(), false, mockAnalyzeFn);

    expect(result.filePath).toBe('test.md');
    expect(result.results).toEqual([]);
    expect(result.error).toBeDefined();
    expect(result.error?.message).toBe('Parse error');
  });

  it('should handle non-Error throws', async () => {
    const mockAnalyzeFn = async () => {
      throw 'string error';
    };

    const result = await analyzeFile('test.md', createMockConfig(), false, mockAnalyzeFn);

    expect(result.error).toBeDefined();
    expect(result.error?.message).toBe('Unknown error');
  });
});

describe('analyzeFiles', () => {
  it('should analyze multiple files', async () => {
    const mockResults = [createMockAnalysisResult()];
    const mockAnalyzeFn = async () => mockResults;

    const results = await analyzeFiles(
      ['file1.md', 'file2.md'],
      createMockConfig(),
      { noRules: false },
      mockAnalyzeFn
    );

    expect(results).toHaveLength(2);
    expect(results[0].filePath).toBe('file1.md');
    expect(results[1].filePath).toBe('file2.md');
  });

  it('should continue on errors', async () => {
    let callCount = 0;
    const mockAnalyzeFn = async () => {
      callCount++;
      if (callCount === 1) {
        throw new Error('First file failed');
      }
      return [createMockAnalysisResult()];
    };

    const results = await analyzeFiles(
      ['file1.md', 'file2.md'],
      createMockConfig(),
      { noRules: false },
      mockAnalyzeFn
    );

    expect(results).toHaveLength(2);
    expect(results[0].error).toBeDefined();
    expect(results[1].error).toBeUndefined();
    expect(results[1].results).toHaveLength(1);
  });
});

describe('extractSuccessfulResults', () => {
  it('should flatten successful results', () => {
    const fileResults: FileAnalysisResult[] = [
      {
        filePath: 'file1.md',
        results: [createMockAnalysisResult({ diagram: createMockDiagram({ filePath: 'file1.md' }) })],
      },
      {
        filePath: 'file2.md',
        results: [
          createMockAnalysisResult({
            diagram: createMockDiagram({ filePath: 'file2.md', type: 'flowchart' }),
          }),
          createMockAnalysisResult({
            diagram: createMockDiagram({ filePath: 'file2.md', type: 'sequence' }),
          }),
        ],
      },
    ];

    const results = extractSuccessfulResults(fileResults);

    expect(results).toHaveLength(3);
    expect(results[0].diagram.filePath).toBe('file1.md');
    expect(results[1].diagram.filePath).toBe('file2.md');
    expect(results[2].diagram.filePath).toBe('file2.md');
  });

  it('should exclude results from files with errors', () => {
    const fileResults: FileAnalysisResult[] = [
      { filePath: 'good.md', results: [createMockAnalysisResult()] },
      { filePath: 'bad.md', results: [], error: new Error('Failed') },
    ];

    const results = extractSuccessfulResults(fileResults);

    expect(results).toHaveLength(1);
  });
});

describe('extractErrors', () => {
  it('should extract files with errors', () => {
    const fileResults: FileAnalysisResult[] = [
      { filePath: 'good.md', results: [createMockAnalysisResult()] },
      { filePath: 'bad1.md', results: [], error: new Error('Error 1') },
      { filePath: 'bad2.md', results: [], error: new Error('Error 2') },
    ];

    const errors = extractErrors(fileResults);

    expect(errors).toHaveLength(2);
    expect(errors[0].filePath).toBe('bad1.md');
    expect(errors[0].error.message).toBe('Error 1');
    expect(errors[1].filePath).toBe('bad2.md');
  });

  it('should return empty array when no errors', () => {
    const fileResults: FileAnalysisResult[] = [
      { filePath: 'good.md', results: [createMockAnalysisResult()] },
    ];

    const errors = extractErrors(fileResults);

    expect(errors).toHaveLength(0);
  });
});

describe('buildAnalysisOutput', () => {
  it('should build output with summary', () => {
    const fileResults: FileAnalysisResult[] = [
      { filePath: 'test.md', results: [createMockAnalysisResult()] },
    ];

    const mockGenerateSummary = (results: AnalysisResult[], duration: number) => ({
      filesAnalyzed: 1,
      diagramsAnalyzed: results.length,
      totalIssues: 0,
      errorCount: 0,
      warningCount: 0,
      infoCount: 0,
      duration,
    });

    const startTime = Date.now() - 100;
    const output = buildAnalysisOutput(fileResults, startTime, mockGenerateSummary);

    expect(output.results).toHaveLength(1);
    expect(output.summary.diagramsAnalyzed).toBe(1);
    expect(output.duration).toBeGreaterThanOrEqual(100);
  });
});
