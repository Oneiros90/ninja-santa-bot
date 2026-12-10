import type { Participant } from "./types.js";

export interface Assignment {
  giver: Participant;
  receiver: Participant;
}

/**
 * Generates a cryptographically secure random integer in [0, maxExclusive)
 * using rejection sampling to avoid modulo bias.
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`maxExclusive must be a positive integer, got ${maxExclusive}`);
  }
  if (maxExclusive === 1) {
    return 0;
  }

  const maxUint32 = 0x100000000;
  const limit = maxUint32 - (maxUint32 % maxExclusive);
  const buffer = new Uint32Array(1);

  while (true) {
    crypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

/**
 * Generates Secret Santa assignments forming a single Hamiltonian cycle of length N.
 * Because all N participants are linked in one cycle (p[0] -> p[1] -> ... -> p[N-1] -> p[0]),
 * with N >= 3 it is mathematically impossible to have:
 * - self-assignments (cycle of length 1)
 * - mutual gifts (2-cycles: A <-> B)
 * - 3-person or smaller internal cliques (any cycle of length < N)
 *
 * Shuffling via unbiased Fisher-Yates selects uniformly across all (N - 1)! valid single cycles.
 */
export function generateAssignments(participants: readonly Participant[]): Assignment[] {
  const uniqueById = new Map<number, Participant>();
  for (const p of participants) {
    if (!uniqueById.has(p.id)) {
      uniqueById.set(p.id, p);
    }
  }

  const pool = Array.from(uniqueById.values());
  const n = pool.length;

  if (n < 3) {
    throw new Error(
      `At least 3 unique participants are required to avoid mutual pairs and cliques (got ${n}).`
    );
  }

  // Fisher-Yates shuffle
  for (let i = n - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const assignments: Assignment[] = [];
  for (let i = 0; i < n; i++) {
    assignments.push({
      giver: pool[i],
      receiver: pool[(i + 1) % n],
    });
  }

  return assignments;
}

/**
 * Verifies that assignments form a single Hamiltonian cycle covering every participant
 * with zero self-assignments, zero 2-cycles, and zero sub-cycles / cliques.
 */
export function isSingleCycleWithoutCliques(assignments: readonly Assignment[]): boolean {
  const n = assignments.length;
  if (n < 3) return false;

  const giverToReceiver = new Map<number, number>();
  const receivers = new Set<number>();

  for (const { giver, receiver } of assignments) {
    if (giver.id === receiver.id) return false;
    if (giverToReceiver.has(giver.id)) return false;
    if (receivers.has(receiver.id)) return false;
    giverToReceiver.set(giver.id, receiver.id);
    receivers.add(receiver.id);
  }

  if (giverToReceiver.size !== n || receivers.size !== n) return false;

  const startId = assignments[0].giver.id;
  let currentId: number | undefined = startId;
  const visited = new Set<number>();

  for (let step = 0; step < n; step++) {
    if (currentId === undefined || visited.has(currentId)) {
      return false;
    }
    visited.add(currentId);
    currentId = giverToReceiver.get(currentId);
  }

  return currentId === startId && visited.size === n;
}
