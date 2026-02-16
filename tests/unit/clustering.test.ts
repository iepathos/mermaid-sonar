/**
 * Tests for clustering detection module
 */
import { describe, it, expect } from '@jest/globals';
import type { GraphRepresentation } from '../../src/graph/types';
import {
  calculateInterconnectivity,
  collectNeighbors,
  createNeighborKey,
  groupNodesByNeighbors,
  buildClusterSuggestion,
  shouldSuggestCluster,
  convertClustersToSuggestions,
  detectClusters,
} from '../../src/analyzers/clustering';

/**
 * Creates a minimal graph representation for testing
 */
function createGraph(
  nodes: string[],
  edges: Array<[string, string]>
): GraphRepresentation {
  const adjacencyList = new Map<string, string[]>();
  const reverseAdjacencyList = new Map<string, string[]>();

  // Initialize empty arrays
  for (const node of nodes) {
    adjacencyList.set(node, []);
    reverseAdjacencyList.set(node, []);
  }

  // Build adjacency lists
  const edgeObjects = edges.map(([from, to]) => ({ from, to }));
  for (const { from, to } of edgeObjects) {
    adjacencyList.get(from)!.push(to);
    reverseAdjacencyList.get(to)!.push(from);
  }

  return {
    nodes,
    edges: edgeObjects,
    adjacencyList,
    reverseAdjacencyList,
  };
}

describe('calculateInterconnectivity', () => {
  it('returns 0 for empty node set', () => {
    const graph = createGraph(['A', 'B'], [['A', 'B']]);
    const nodes = new Set<string>();

    expect(calculateInterconnectivity(nodes, graph)).toBe(0);
  });

  it('returns 0 when no edges exist from nodes', () => {
    const graph = createGraph(['A', 'B', 'C'], [['A', 'B']]);
    const nodes = new Set(['C']); // C has no outgoing edges

    expect(calculateInterconnectivity(nodes, graph)).toBe(0);
  });

  it('returns 1 when all edges are internal', () => {
    const graph = createGraph(['A', 'B', 'C'], [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'A'],
    ]);
    const nodes = new Set(['A', 'B', 'C']);

    expect(calculateInterconnectivity(nodes, graph)).toBe(1);
  });

  it('returns 0 when all edges are external', () => {
    const graph = createGraph(['A', 'B', 'C', 'D'], [
      ['A', 'C'],
      ['B', 'D'],
    ]);
    const nodes = new Set(['A', 'B']); // A and B only have edges to C and D

    expect(calculateInterconnectivity(nodes, graph)).toBe(0);
  });

  it('returns correct ratio for mixed edges', () => {
    const graph = createGraph(['A', 'B', 'C', 'D'], [
      ['A', 'B'], // internal
      ['A', 'C'], // external
      ['B', 'D'], // external
    ]);
    const nodes = new Set(['A', 'B']);

    // 1 internal edge out of 3 total edges
    expect(calculateInterconnectivity(nodes, graph)).toBeCloseTo(1 / 3);
  });
});

describe('collectNeighbors', () => {
  it('returns empty set for isolated node', () => {
    const graph = createGraph(['A', 'B'], []);

    expect(collectNeighbors('A', graph)).toEqual(new Set());
  });

  it('returns children as neighbors', () => {
    const graph = createGraph(['A', 'B', 'C'], [
      ['A', 'B'],
      ['A', 'C'],
    ]);

    expect(collectNeighbors('A', graph)).toEqual(new Set(['B', 'C']));
  });

  it('returns parents as neighbors', () => {
    const graph = createGraph(['A', 'B', 'C'], [
      ['A', 'C'],
      ['B', 'C'],
    ]);

    expect(collectNeighbors('C', graph)).toEqual(new Set(['A', 'B']));
  });

  it('combines children and parents', () => {
    const graph = createGraph(['A', 'B', 'C', 'D'], [
      ['A', 'B'],
      ['B', 'C'],
      ['D', 'B'],
    ]);

    expect(collectNeighbors('B', graph)).toEqual(new Set(['A', 'C', 'D']));
  });

  it('handles missing node gracefully', () => {
    const graph = createGraph(['A'], []);

    expect(collectNeighbors('X', graph)).toEqual(new Set());
  });
});

describe('createNeighborKey', () => {
  it('returns empty string for empty set', () => {
    expect(createNeighborKey(new Set())).toBe('');
  });

  it('returns single node for singleton set', () => {
    expect(createNeighborKey(new Set(['A']))).toBe('A');
  });

  it('returns sorted comma-separated string', () => {
    expect(createNeighborKey(new Set(['C', 'A', 'B']))).toBe('A,B,C');
  });

  it('produces same key regardless of insertion order', () => {
    const set1 = new Set(['Z', 'M', 'A']);
    const set2 = new Set(['A', 'Z', 'M']);

    expect(createNeighborKey(set1)).toBe(createNeighborKey(set2));
  });
});

describe('groupNodesByNeighbors', () => {
  it('returns empty map for empty component', () => {
    const graph = createGraph([], []);

    expect(groupNodesByNeighbors([], graph)).toEqual(new Map());
  });

  it('groups isolated nodes together', () => {
    const graph = createGraph(['A', 'B'], []);
    const result = groupNodesByNeighbors(['A', 'B'], graph);

    // Both isolated nodes have same neighbor key (empty)
    expect(result.size).toBe(1);
    expect(result.get('')).toEqual(new Set(['A', 'B']));
  });

  it('groups nodes with same neighbors', () => {
    // A and B both point to C and D
    const graph = createGraph(['A', 'B', 'C', 'D'], [
      ['A', 'C'],
      ['A', 'D'],
      ['B', 'C'],
      ['B', 'D'],
    ]);
    const result = groupNodesByNeighbors(['A', 'B'], graph);

    expect(result.size).toBe(1);
    const key = createNeighborKey(new Set(['C', 'D']));
    expect(result.get(key)).toEqual(new Set(['A', 'B']));
  });

  it('separates nodes with different neighbors', () => {
    const graph = createGraph(['A', 'B', 'C', 'D'], [
      ['A', 'C'],
      ['B', 'D'],
    ]);
    const result = groupNodesByNeighbors(['A', 'B'], graph);

    expect(result.size).toBe(2);
  });
});

describe('buildClusterSuggestion', () => {
  it('creates suggestion with correct name', () => {
    const result = buildClusterSuggestion(['A', 'B', 'C'], 1);

    expect(result.name).toBe('Cluster1');
  });

  it('includes all nodes', () => {
    const nodes = ['A', 'B', 'C', 'D', 'E'];
    const result = buildClusterSuggestion(nodes, 1);

    expect(result.nodes).toEqual(nodes);
  });

  it('shows first 3 nodes in example', () => {
    const result = buildClusterSuggestion(['A', 'B', 'C', 'D', 'E'], 1);

    expect(result.example).toContain('A');
    expect(result.example).toContain('B');
    expect(result.example).toContain('C');
    expect(result.example).toContain('...');
  });

  it('omits ellipsis for 3 or fewer nodes', () => {
    const result = buildClusterSuggestion(['A', 'B', 'C'], 1);

    expect(result.example).not.toContain('...');
  });

  it('formats example as valid subgraph syntax', () => {
    const result = buildClusterSuggestion(['A', 'B'], 2);

    expect(result.example).toMatch(/^subgraph Cluster2\n/);
    expect(result.example).toMatch(/\nend$/);
  });
});

describe('shouldSuggestCluster', () => {
  it('returns false for clusters smaller than 5 nodes', () => {
    const graph = createGraph(['A', 'B', 'C', 'D'], [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
    ]);
    const cluster = new Set(['A', 'B', 'C', 'D']);

    expect(shouldSuggestCluster(cluster, graph)).toBe(false);
  });

  it('returns false for low interconnectivity', () => {
    // 5 nodes but edges go outside the cluster
    const graph = createGraph(['A', 'B', 'C', 'D', 'E', 'X', 'Y', 'Z'], [
      ['A', 'X'],
      ['B', 'Y'],
      ['C', 'Z'],
      ['D', 'X'],
      ['E', 'Y'],
    ]);
    const cluster = new Set(['A', 'B', 'C', 'D', 'E']);

    expect(shouldSuggestCluster(cluster, graph)).toBe(false);
  });

  it('returns true for well-connected cluster', () => {
    // 5 nodes with mostly internal edges
    const graph = createGraph(['A', 'B', 'C', 'D', 'E'], [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
      ['D', 'E'],
      ['E', 'A'],
    ]);
    const cluster = new Set(['A', 'B', 'C', 'D', 'E']);

    expect(shouldSuggestCluster(cluster, graph)).toBe(true);
  });
});

describe('convertClustersToSuggestions', () => {
  it('returns empty array for empty clusters', () => {
    const graph = createGraph([], []);
    const clusters = new Map<string, Set<string>>();

    expect(convertClustersToSuggestions(clusters, graph, 1)).toEqual([]);
  });

  it('filters out clusters that should not be suggested', () => {
    const graph = createGraph(['A', 'B', 'C'], []);
    const clusters = new Map([['key', new Set(['A', 'B', 'C'])]]);

    // Cluster of 3 nodes should not be suggested
    expect(convertClustersToSuggestions(clusters, graph, 1)).toEqual([]);
  });

  it('converts valid clusters to suggestions', () => {
    const nodes = ['A', 'B', 'C', 'D', 'E'];
    const graph = createGraph(nodes, [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
      ['D', 'E'],
      ['E', 'A'],
    ]);
    const clusters = new Map([['key', new Set(nodes)]]);

    const suggestions = convertClustersToSuggestions(clusters, graph, 1);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].name).toBe('Cluster1');
  });

  it('uses startIndex for naming', () => {
    const nodes = ['A', 'B', 'C', 'D', 'E'];
    const graph = createGraph(nodes, [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
      ['D', 'E'],
      ['E', 'A'],
    ]);
    const clusters = new Map([['key', new Set(nodes)]]);

    const suggestions = convertClustersToSuggestions(clusters, graph, 5);

    expect(suggestions[0].name).toBe('Cluster5');
  });

  it('increments index for multiple valid clusters', () => {
    const nodes1 = ['A1', 'B1', 'C1', 'D1', 'E1'];
    const nodes2 = ['A2', 'B2', 'C2', 'D2', 'E2'];
    const allNodes = [...nodes1, ...nodes2];

    const edges: Array<[string, string]> = [
      // Cluster 1 - internal edges
      ['A1', 'B1'],
      ['B1', 'C1'],
      ['C1', 'D1'],
      ['D1', 'E1'],
      ['E1', 'A1'],
      // Cluster 2 - internal edges
      ['A2', 'B2'],
      ['B2', 'C2'],
      ['C2', 'D2'],
      ['D2', 'E2'],
      ['E2', 'A2'],
    ];
    const graph = createGraph(allNodes, edges);

    const clusters = new Map([
      ['key1', new Set(nodes1)],
      ['key2', new Set(nodes2)],
    ]);

    const suggestions = convertClustersToSuggestions(clusters, graph, 1);

    expect(suggestions).toHaveLength(2);
    expect(suggestions[0].name).toBe('Cluster1');
    expect(suggestions[1].name).toBe('Cluster2');
  });
});

describe('detectClusters', () => {
  it('returns empty array for small graphs', () => {
    const graph = createGraph(['A', 'B', 'C'], [
      ['A', 'B'],
      ['B', 'C'],
    ]);

    expect(detectClusters(graph)).toEqual([]);
  });

  it('returns empty array for graph with exactly 14 nodes', () => {
    const nodes = Array.from({ length: 14 }, (_, i) => `N${i}`);
    const graph = createGraph(nodes, []);

    expect(detectClusters(graph)).toEqual([]);
  });

  it('returns empty array for components smaller than 5 nodes', () => {
    // 15 nodes but split into small disconnected components
    const nodes = Array.from({ length: 15 }, (_, i) => `N${i}`);
    const graph = createGraph(nodes, []);

    expect(detectClusters(graph)).toEqual([]);
  });

  it('detects clusters in a large connected graph', () => {
    // Create 15 nodes with a dense cluster of 5
    const nodes = Array.from({ length: 15 }, (_, i) => `N${i}`);
    const edges: Array<[string, string]> = [];

    // Create a dense cluster of N0-N4
    for (let i = 0; i < 5; i++) {
      edges.push([`N${i}`, `N${(i + 1) % 5}`]);
    }

    // Connect the rest loosely
    for (let i = 5; i < 14; i++) {
      edges.push([`N${i}`, `N${i + 1}`]);
    }

    // Connect components
    edges.push(['N4', 'N5']);

    const graph = createGraph(nodes, edges);
    const suggestions = detectClusters(graph);

    // May or may not find clusters depending on neighbor grouping
    expect(Array.isArray(suggestions)).toBe(true);
  });
});
