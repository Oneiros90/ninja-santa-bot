import { describe, expect, it } from "vitest";
import {
  generateAssignments,
  isSingleCycleWithoutCliques,
} from "../src/draw.js";
import type { Participant } from "../src/types.js";

function makeParticipants(count: number): Participant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: 1000 + i,
    firstName: `User${i + 1}`,
    username: `user${i + 1}`,
  }));
}

describe("generateAssignments", () => {
  it("throws when fewer than 3 unique participants are provided", () => {
    expect(() => generateAssignments([])).toThrow();
    expect(() => generateAssignments(makeParticipants(1))).toThrow();
    expect(() => generateAssignments(makeParticipants(2))).toThrow();

    // Duplicate IDs collapsing to 2 unique people should also throw
    const dupes = [...makeParticipants(2), makeParticipants(2)[0]];
    expect(() => generateAssignments(dupes)).toThrow();
  });

  it("always produces a single Hamiltonian cycle with zero cliques across sizes and runs", () => {
    const sizes = [3, 4, 5, 6, 10, 25];

    for (const size of sizes) {
      const participants = makeParticipants(size);
      const runs = size <= 6 ? 150 : 60;

      for (let r = 0; r < runs; r++) {
        const assignments = generateAssignments(participants);

        expect(assignments).toHaveLength(size);
        expect(isSingleCycleWithoutCliques(assignments)).toBe(true);

        // Explicitly ensure no 2-person mutual gifting and no 3-person sub-cycles when size > 3
        const map = new Map<number, number>(
          assignments.map((a) => [a.giver.id, a.receiver.id])
        );

        for (const [giver, receiver] of map) {
          expect(receiver).not.toBe(giver); // no self-gift
          expect(map.get(receiver)).not.toBe(giver); // no 2-cycle A <-> B
          if (size > 3) {
            const third = map.get(receiver)!;
            expect(map.get(third)).not.toBe(giver); // no 3-cycle A -> B -> C -> A
          }
        }
      }
    }
  });

  it("produces randomized distinct cycles across draws", () => {
    const participants = makeParticipants(5);
    const signatures = new Set<string>();

    for (let i = 0; i < 40; i++) {
      const assignments = generateAssignments(participants);
      const map = new Map(assignments.map((a) => [a.giver.id, a.receiver.id]));
      const sig = participants.map((p) => `${p.id}->${map.get(p.id)}`).join(",");
      signatures.add(sig);
    }

    expect(signatures.size).toBeGreaterThan(5);
  });
});
