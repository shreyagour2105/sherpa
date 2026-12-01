import { getRequiredInputCount } from './gates';
import type {
  CircuitConfig,
  CircuitGateNode,
  CircuitValidationResult,
  CircuitWire,
  ValidationIssue,
} from './types';

type NodeKind = 'input' | 'gate' | 'output';

interface IndexedCircuit {
  nodeKinds: Map<string, NodeKind>;
  gatesById: Map<string, CircuitGateNode>;
  connectedPinsByNode: Map<string, Set<number>>;
  gateAdjacency: Map<string, string[]>;
}

/**
 * Registers all node IDs and flags any duplicate IDs across inputs, gates, and outputs.
 */
function indexNodes(
  circuit: CircuitConfig,
  issues: ValidationIssue[],
): Pick<IndexedCircuit, 'nodeKinds' | 'gatesById'> {
  const nodeKinds = new Map<string, NodeKind>();
  const gatesById = new Map<string, CircuitGateNode>();

  const registerNode = (id: string, kind: NodeKind): boolean => {
    if (nodeKinds.has(id)) {
      issues.push({
        code: 'DUPLICATE_NODE_ID',
        nodeId: id,
        message: `Duplicate node ID "${id}". Every input, gate, and output must have a unique ID.`,
      });
      return false;
    }
    nodeKinds.set(id, kind);
    return true;
  };

  for (const input of circuit.inputs) {
    registerNode(input.id, 'input');
  }
  for (const gate of circuit.gates) {
    if (registerNode(gate.id, 'gate')) {
      gatesById.set(gate.id, gate);
    }
  }
  for (const output of circuit.outputs) {
    registerNode(output.id, 'output');
  }

  return { nodeKinds, gatesById };
}

/**
 * Returns the allowed input pin count for a target node (gate or output).
 */
function getTargetPinCount(
  targetId: string,
  targetKind: NodeKind,
  gatesById: Map<string, CircuitGateNode>,
): number {
  if (targetKind === 'output') {
    return 1;
  }
  const gate = gatesById.get(targetId);
  return gate ? getRequiredInputCount(gate.type) : 0;
}

/**
 * Validates every wire's ID, source/target nodes, target pin index, and pin conflicts.
 */
function validateWires(
  wires: readonly CircuitWire[],
  nodeKinds: Map<string, NodeKind>,
  gatesById: Map<string, CircuitGateNode>,
  issues: ValidationIssue[],
): Pick<IndexedCircuit, 'connectedPinsByNode' | 'gateAdjacency'> {
  const seenWireIds = new Set<string>();
  const connectedPinsByNode = new Map<string, Set<number>>();
  const gateAdjacency = new Map<string, string[]>();

  for (const wire of wires) {
    if (seenWireIds.has(wire.id)) {
      issues.push({
        code: 'DUPLICATE_WIRE_ID',
        wireId: wire.id,
        message: `Duplicate wire ID "${wire.id}".`,
      });
    } else {
      seenWireIds.add(wire.id);
    }

    if (wire.fromNodeId === wire.toNodeId) {
      issues.push({
        code: 'SELF_CONNECTION',
        wireId: wire.id,
        nodeId: wire.fromNodeId,
        message: `Wire "${wire.id}" cannot connect node "${wire.fromNodeId}" to itself.`,
      });
      continue;
    }

    const sourceKind = nodeKinds.get(wire.fromNodeId);
    let hasValidSource = true;
    if (!sourceKind) {
      hasValidSource = false;
      issues.push({
        code: 'MISSING_SOURCE_NODE',
        wireId: wire.id,
        nodeId: wire.fromNodeId,
        message: `Wire "${wire.id}" references missing source node "${wire.fromNodeId}".`,
      });
    } else if (sourceKind === 'output') {
      hasValidSource = false;
      issues.push({
        code: 'INVALID_SOURCE_NODE',
        wireId: wire.id,
        nodeId: wire.fromNodeId,
        message: `Wire "${wire.id}" cannot start from output node "${wire.fromNodeId}".`,
      });
    }

    const targetKind = nodeKinds.get(wire.toNodeId);
    if (!targetKind) {
      issues.push({
        code: 'MISSING_TARGET_NODE',
        wireId: wire.id,
        nodeId: wire.toNodeId,
        message: `Wire "${wire.id}" references missing target node "${wire.toNodeId}".`,
      });
      continue;
    }

    if (targetKind === 'input') {
      issues.push({
        code: 'INVALID_TARGET_NODE',
        wireId: wire.id,
        nodeId: wire.toNodeId,
        message: `Wire "${wire.id}" cannot connect into input switch "${wire.toNodeId}".`,
      });
      continue;
    }

    const maxPins = getTargetPinCount(wire.toNodeId, targetKind, gatesById);
    const isValidPin =
      Number.isInteger(wire.toPinIndex) &&
      wire.toPinIndex >= 0 &&
      wire.toPinIndex < maxPins;

    if (!isValidPin) {
      issues.push({
        code: 'INVALID_PIN_INDEX',
        wireId: wire.id,
        nodeId: wire.toNodeId,
        pinIndex: wire.toPinIndex,
        message: `Wire "${wire.id}" targets invalid pin ${wire.toPinIndex} on "${wire.toNodeId}".`,
      });
      continue;
    }

    if (!hasValidSource) {
      continue;
    }

    const connectedPins = connectedPinsByNode.get(wire.toNodeId) ?? new Set<number>();
    if (connectedPins.has(wire.toPinIndex)) {
      issues.push({
        code: 'PIN_ALREADY_CONNECTED',
        wireId: wire.id,
        nodeId: wire.toNodeId,
        pinIndex: wire.toPinIndex,
        message: `Input pin ${wire.toPinIndex} on "${wire.toNodeId}" already has a wire connected.`,
      });
    } else {
      connectedPins.add(wire.toPinIndex);
      connectedPinsByNode.set(wire.toNodeId, connectedPins);
    }

    if (sourceKind === 'gate' && targetKind === 'gate') {
      const neighbors = gateAdjacency.get(wire.fromNodeId) ?? [];
      neighbors.push(wire.toNodeId);
      gateAdjacency.set(wire.fromNodeId, neighbors);
    }
  }

  return { connectedPinsByNode, gateAdjacency };
}

/**
 * Ensures every gate has all required input pins connected and every output is connected.
 */
function checkRequiredConnections(
  circuit: CircuitConfig,
  connectedPinsByNode: Map<string, Set<number>>,
  issues: ValidationIssue[],
): void {
  if (circuit.outputs.length === 0) {
    issues.push({
      code: 'NO_OUTPUTS_DEFINED',
      message: 'Circuit must include at least one output indicator.',
    });
  }

  for (const gate of circuit.gates) {
    const requiredPins = getRequiredInputCount(gate.type);
    const connectedPins = connectedPinsByNode.get(gate.id);

    for (let pinIndex = 0; pinIndex < requiredPins; pinIndex += 1) {
      if (!connectedPins?.has(pinIndex)) {
        issues.push({
          code: 'UNCONNECTED_GATE_INPUT',
          nodeId: gate.id,
          pinIndex,
          message: `Gate "${gate.label ?? gate.id}" (${gate.type}) is missing a wire on input pin ${pinIndex}.`,
        });
      }
    }
  }

  for (const output of circuit.outputs) {
    const connectedPins = connectedPinsByNode.get(output.id);
    if (!connectedPins?.has(0)) {
      issues.push({
        code: 'UNCONNECTED_OUTPUT',
        nodeId: output.id,
        pinIndex: 0,
        message: `Output "${output.label}" is not connected to any signal.`,
      });
    }
  }
}

/**
 * Checks the gate graph for feedback loops (cycles), which are not allowed
 * in combinational logic circuits.
 */
function detectCycles(
  gates: readonly CircuitGateNode[],
  gateAdjacency: Map<string, string[]>,
  issues: ValidationIssue[],
): void {
  const visitState = new Map<string, 'visiting' | 'visited'>();

  const hasCycleFrom = (gateId: string): boolean => {
    const state = visitState.get(gateId);
    if (state === 'visiting') {
      return true;
    }
    if (state === 'visited') {
      return false;
    }

    visitState.set(gateId, 'visiting');
    const neighbors = gateAdjacency.get(gateId) ?? [];
    for (const nextId of neighbors) {
      if (hasCycleFrom(nextId)) {
        return true;
      }
    }
    visitState.set(gateId, 'visited');
    return false;
  };

  for (const gate of gates) {
    if (hasCycleFrom(gate.id)) {
      issues.push({
        code: 'CYCLE_DETECTED',
        nodeId: gate.id,
        message: `Feedback loop detected involving gate "${gate.label ?? gate.id}".`,
      });
      break;
    }
  }
}

/**
 * Validates that a circuit configuration is structurally sound and that all
 * required gate inputs and output indicators are connected.
 */
export function validateCircuit(circuit: CircuitConfig): CircuitValidationResult {
  const issues: ValidationIssue[] = [];
  const { nodeKinds, gatesById } = indexNodes(circuit, issues);
  const { connectedPinsByNode, gateAdjacency } = validateWires(
    circuit.wires,
    nodeKinds,
    gatesById,
    issues,
  );

  checkRequiredConnections(circuit, connectedPinsByNode, issues);
  detectCycles(circuit.gates, gateAdjacency, issues);

  return {
    isValid: issues.length === 0,
    issues,
  };
}
