/**
 * Clustering detection for subgraph suggestions
 *
 * Identifies tightly connected groups of nodes that could benefit
 * from being organized into subgraphs.
 */

import type { GraphRepresentation, ClusterSuggestion } from '../graph/types';
import { findComponents } from '../graph/algorithms';

/** Minimum nodes required for clustering analysis */
const MIN_GRAPH_SIZE = 15;
/** Minimum nodes in a component to consider for clustering */
const MIN_COMPONENT_SIZE = 5;
/** Minimum nodes in a cluster to suggest */
const MIN_CLUSTER_SIZE = 5;
/** Minimum interconnectivity to suggest a cluster */
const MIN_INTERCONNECTIVITY = 0.3;

/**
 * Calculates interconnectivity score for a set of nodes
 *
 * @param nodes - Node IDs to analyze
 * @param graph - Graph representation
 * @returns Interconnectivity ratio (0.0-1.0)
 */
export function calculateInterconnectivity(
  nodes: Set<string>,
  graph: GraphRepresentation
): number {
  let internalEdges = 0;
  let totalEdges = 0;

  for (const node of nodes) {
    const children = graph.adjacencyList.get(node) || [];

    for (const child of children) {
      totalEdges++;
      if (nodes.has(child)) {
        internalEdges++;
      }
    }
  }

  return totalEdges > 0 ? internalEdges / totalEdges : 0;
}

/**
 * Collects all neighbors (children and parents) for a node
 *
 * @param node - Node ID
 * @param graph - Graph representation
 * @returns Set of neighbor node IDs
 */
export function collectNeighbors(node: string, graph: GraphRepresentation): Set<string> {
  const neighbors = new Set<string>();
  const children = graph.adjacencyList.get(node) || [];
  const parents = graph.reverseAdjacencyList.get(node) || [];

  for (const child of children) neighbors.add(child);
  for (const parent of parents) neighbors.add(parent);

  return neighbors;
}

/**
 * Creates a canonical key from a set of neighbors for grouping
 *
 * @param neighbors - Set of neighbor node IDs
 * @returns Sorted, comma-separated string of neighbor IDs
 */
export function createNeighborKey(neighbors: Set<string>): string {
  return Array.from(neighbors).sort().join(',');
}

/**
 * Groups nodes by their neighbor signature
 *
 * Nodes with the same set of neighbors are grouped together.
 *
 * @param component - Array of node IDs in a component
 * @param graph - Graph representation
 * @returns Map from neighbor key to set of nodes sharing that neighbor pattern
 */
export function groupNodesByNeighbors(
  component: string[],
  graph: GraphRepresentation
): Map<string, Set<string>> {
  const clusters = new Map<string, Set<string>>();

  for (const node of component) {
    const neighbors = collectNeighbors(node, graph);
    const neighborKey = createNeighborKey(neighbors);

    if (!clusters.has(neighborKey)) {
      clusters.set(neighborKey, new Set());
    }
    clusters.get(neighborKey)!.add(node);
  }

  return clusters;
}

/**
 * Builds a ClusterSuggestion from a set of nodes
 *
 * @param nodes - Array of node IDs in the cluster
 * @param index - Cluster index for naming
 * @returns ClusterSuggestion object
 */
export function buildClusterSuggestion(nodes: string[], index: number): ClusterSuggestion {
  const name = `Cluster${index}`;
  const nodeList = nodes.slice(0, 3).join('\n    ');
  const ellipsis = nodes.length > 3 ? '\n    ...' : '';

  return {
    nodes,
    name,
    example: `subgraph ${name}\n    ${nodeList}${ellipsis}\nend`,
  };
}

/**
 * Determines if a cluster should be suggested based on size and interconnectivity
 *
 * @param cluster - Set of node IDs in the cluster
 * @param graph - Graph representation
 * @returns True if cluster meets suggestion criteria
 */
export function shouldSuggestCluster(cluster: Set<string>, graph: GraphRepresentation): boolean {
  if (cluster.size < MIN_CLUSTER_SIZE) {
    return false;
  }
  const interconnectivity = calculateInterconnectivity(cluster, graph);
  return interconnectivity > MIN_INTERCONNECTIVITY;
}

/**
 * Converts valid clusters from a component into suggestions
 *
 * @param clusters - Map of neighbor key to node sets
 * @param graph - Graph representation
 * @param startIndex - Starting index for cluster naming
 * @returns Array of cluster suggestions
 */
export function convertClustersToSuggestions(
  clusters: Map<string, Set<string>>,
  graph: GraphRepresentation,
  startIndex: number
): ClusterSuggestion[] {
  const suggestions: ClusterSuggestion[] = [];
  let clusterIndex = startIndex;

  for (const cluster of clusters.values()) {
    if (shouldSuggestCluster(cluster, graph)) {
      suggestions.push(buildClusterSuggestion(Array.from(cluster), clusterIndex));
      clusterIndex++;
    }
  }

  return suggestions;
}

/**
 * Detects clusters using simple community detection
 *
 * Groups nodes that share many common neighbors and have
 * high interconnectivity within the group. Uses extracted
 * pure helpers for testability.
 *
 * @param graph - Graph representation
 * @returns Array of cluster suggestions
 */
// debtmap:ignore[testing] - I/O shell; pure helpers tested separately
export function detectClusters(graph: GraphRepresentation): ClusterSuggestion[] {
  // Only suggest clusters for larger diagrams
  if (graph.nodes.length < MIN_GRAPH_SIZE) {
    return [];
  }

  const components = findComponents(graph);
  const suggestions: ClusterSuggestion[] = [];

  // For each component, look for dense subgraphs
  for (const component of components) {
    if (component.length < MIN_COMPONENT_SIZE) continue;

    const clusters = groupNodesByNeighbors(component, graph);
    const componentSuggestions = convertClustersToSuggestions(
      clusters,
      graph,
      suggestions.length + 1
    );
    suggestions.push(...componentSuggestions);
  }

  return suggestions;
}
