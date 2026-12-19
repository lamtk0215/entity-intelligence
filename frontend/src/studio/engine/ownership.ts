import type { StudioEntity, StudioRelationship } from '../types';

export interface OwnershipPath {
  nodeIds: string[];
  edgeIds: string[];
  pathPct: number;
}

export interface OwnershipWarning {
  code:
    | 'CIRCULAR_OWNERSHIP'
    | 'OVER_100_DIRECT'
    | 'MISSING_PERCENTAGE'
    | 'SELF_OWNERSHIP'
    | 'CROSS_SHAREHOLDING';
  message: string;
  entityIds: string[];
  edgeIds?: string[];
}

export interface OwnershipResult {
  fromEntityId: string;
  toEntityId: string;
  directOwnershipPct: number;
  directVotingPct: number;
  effectiveEconomicPct: number;
  paths: OwnershipPath[];
  warnings: OwnershipWarning[];
}

export interface EntityOwnershipSummary {
  entityId: string;
  totalDirectIncomingPct: number;
  nonControllingInterestPct: number;
  warnings: OwnershipWarning[];
}

export interface GraphOwnershipAnalysis {
  results: OwnershipResult[];
  entitySummaries: Record<string, EntityOwnershipSummary>;
  cycles: string[][];
  warnings: OwnershipWarning[];
}

const roundPct = (value: number): number => Math.round(value * 10000) / 10000;

export function analyzeOwnership(
  entities: StudioEntity[],
  relationships: StudioRelationship[],
  asOfDate?: string
): GraphOwnershipAnalysis {
  const warnings: OwnershipWarning[] = [];
  const entityIds = new Set(entities.map((e) => e.id));

  // Filter to valid ownership edges (optionally active on asOfDate)
  const ownershipEdges = relationships.filter((r) => {
    if (r.type !== 'Ownership') return false;
    if (!entityIds.has(r.sourceEntityId) || !entityIds.has(r.targetEntityId)) return false;
    if (asOfDate) {
      if (r.effectiveStartDate && r.effectiveStartDate > asOfDate) return false;
      if (r.effectiveEndDate && r.effectiveEndDate < asOfDate) return false;
    }
    return true;
  });

  // Check missing percentages & self ownership
  for (const edge of ownershipEdges) {
    if (edge.sourceEntityId === edge.targetEntityId) {
      warnings.push({
        code: 'SELF_OWNERSHIP',
        message: `Entity ${edge.sourceEntityId} has a self-ownership edge.`,
        entityIds: [edge.sourceEntityId],
        edgeIds: [edge.id],
      });
    }
    if (edge.ownershipPct === undefined || Number.isNaN(edge.ownershipPct)) {
      warnings.push({
        code: 'MISSING_PERCENTAGE',
        message: `Ownership edge ${edge.sourceEntityId} -> ${edge.targetEntityId} is missing an ownership percentage.`,
        entityIds: [edge.sourceEntityId, edge.targetEntityId],
        edgeIds: [edge.id],
      });
    }
  }

  // Build adjacency list: source -> outgoing edges
  const outgoing = new Map<string, StudioRelationship[]>();
  const incoming = new Map<string, StudioRelationship[]>();
  for (const id of entityIds) {
    outgoing.set(id, []);
    incoming.set(id, []);
  }
  for (const edge of ownershipEdges) {
    outgoing.get(edge.sourceEntityId)?.push(edge);
    incoming.get(edge.targetEntityId)?.push(edge);
  }

  // Detect cycles via DFS with recursion stack
  const cycles: string[][] = [];
  const cycleKeys = new Set<string>();
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const stack: string[] = [];

  const dfsCycle = (nodeId: string) => {
    visited.add(nodeId);
    inStack.add(nodeId);
    stack.push(nodeId);

    for (const edge of outgoing.get(nodeId) ?? []) {
      const next = edge.targetEntityId;
      if (!visited.has(next)) {
        dfsCycle(next);
      } else if (inStack.has(next)) {
        const idx = stack.indexOf(next);
        const cycleNodes = [...stack.slice(idx), next];
        const key = cycleNodes.join('->');
        if (!cycleKeys.has(key)) {
          cycleKeys.add(key);
          cycles.push(cycleNodes);
          warnings.push({
            code: cycleNodes.length === 3 ? 'CROSS_SHAREHOLDING' : 'CIRCULAR_OWNERSHIP',
            message: `Circular ownership detected: ${cycleNodes.join(' -> ')}. Requires specialist review.`,
            entityIds: cycleNodes,
            edgeIds: [edge.id],
          });
        }
      }
    }

    stack.pop();
    inStack.delete(nodeId);
  };

  for (const id of entityIds) {
    if (!visited.has(id)) {
      dfsCycle(id);
    }
  }

  // Direct incoming ownership & NCI summaries
  const entitySummaries: Record<string, EntityOwnershipSummary> = {};
  for (const entity of entities) {
    const inEdges = incoming.get(entity.id) ?? [];
    const totalDirect = roundPct(
      inEdges.reduce((sum, e) => sum + (e.ownershipPct ?? 0), 0)
    );
    const entityWarnings: OwnershipWarning[] = [];
    if (totalDirect > 100.0001) {
      const w: OwnershipWarning = {
        code: 'OVER_100_DIRECT',
        message: `${entity.legalName} has ${totalDirect}% total direct incoming ownership (>100%).`,
        entityIds: [entity.id],
        edgeIds: inEdges.map((e) => e.id),
      };
      entityWarnings.push(w);
      warnings.push(w);
    }
    entitySummaries[entity.id] = {
      entityId: entity.id,
      totalDirectIncomingPct: totalDirect,
      nonControllingInterestPct: roundPct(Math.max(0, 100 - totalDirect)),
      warnings: entityWarnings,
    };
  }

  // Enumerate all simple paths between every ancestor and reachable descendant
  const results: OwnershipResult[] = [];
  const MAX_DEPTH = 12;

  for (const startId of entityIds) {
    const pathsByTarget = new Map<string, OwnershipPath[]>();

    const dfsPaths = (
      currentId: string,
      pathNodes: string[],
      pathEdges: string[],
      accFactor: number
    ) => {
      if (pathEdges.length >= MAX_DEPTH) return;
      for (const edge of outgoing.get(currentId) ?? []) {
        const nextId = edge.targetEntityId;
        if (pathNodes.includes(nextId)) continue; // keep simple paths only
        const pct = edge.ownershipPct ?? 0;
        const nextFactor = accFactor * (pct / 100);
        const nextNodes = [...pathNodes, nextId];
        const nextEdges = [...pathEdges, edge.id];

        const existing = pathsByTarget.get(nextId) ?? [];
        existing.push({
          nodeIds: nextNodes,
          edgeIds: nextEdges,
          pathPct: roundPct(nextFactor * 100),
        });
        pathsByTarget.set(nextId, existing);

        dfsPaths(nextId, nextNodes, nextEdges, nextFactor);
      }
    };

    dfsPaths(startId, [startId], [], 1);

    for (const [targetId, paths] of pathsByTarget.entries()) {
      const directEdges = (outgoing.get(startId) ?? []).filter(
        (e) => e.targetEntityId === targetId
      );
      const directOwnershipPct = roundPct(
        directEdges.reduce((sum, e) => sum + (e.ownershipPct ?? 0), 0)
      );
      const directVotingPct = roundPct(
        directEdges.reduce((sum, e) => sum + (e.votingPct ?? e.ownershipPct ?? 0), 0)
      );
      const effectiveEconomicPct = roundPct(
        paths.reduce((sum, p) => sum + p.pathPct, 0)
      );

      results.push({
        fromEntityId: startId,
        toEntityId: targetId,
        directOwnershipPct,
        directVotingPct,
        effectiveEconomicPct,
        paths,
        warnings: [],
      });
    }
  }

  return { results, entitySummaries, cycles, warnings };
}
