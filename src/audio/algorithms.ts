// DX7-style 32-algorithm routing tables.
// Each algorithm defines:
//   carriers:    which operators (0..5 corresponding to OP1..OP6) sum into the voice output.
//   modulations: directed edges [modulator, carrier] — modulator's sample is added to carrier's
//                phase input on the same sample (one-sample delay implied by the chain's ordering).
//   feedback:    the operator index (0..5) that has a feedback path to itself. DX7 has exactly
//                one feedback path per algorithm. null = no feedback.
//
// Operator indices are 0-based here. UI labels them OP1..OP6 (index + 1).
// Routing is applied in operator order OP6 -> OP1 inside process() so that a modulator's fresh
// sample is available for its carrier. This matches DX7 convention where OP6 is at the top of
// the stack.

export interface Algorithm {
  id: number;
  carriers: ReadonlyArray<number>;
  modulations: ReadonlyArray<readonly [number, number]>;
  feedback: number | null;
}

// Helper to build an Algorithm. Operator indices below are 0-based (OP1 = 0 ... OP6 = 5).
function alg(
  id: number,
  carriers: number[],
  modulations: Array<[number, number]>,
  feedback: number | null,
): Algorithm {
  return { id, carriers, modulations, feedback };
}

// The 32 DX7 algorithms. Based on the standard diagrams in the DX7 manual.
// Encoded with OP1 at bottom. "a -> b" means OP(a+1) modulates OP(b+1).
export const ALGORITHMS: ReadonlyArray<Algorithm> = [
  // 1: [6->5->4->3->2->1*, 6fb] ; 1 carrier? No: algo 1 has two carriers (OP1, OP3)
  // Standard DX7 Alg 1: OP2->OP1, OP4->OP3, OP6->OP5, OP5->OP4 ... actually the canonical is:
  //   Carriers: 1, 3
  //   Stacks:   2->1, (4->3, 5->4, 6->5), feedback on 6
  alg(1, [0, 2], [[1, 0], [3, 2], [4, 3], [5, 4]], 5),
  // 2: same as 1 but feedback on OP2
  alg(2, [0, 2], [[1, 0], [3, 2], [4, 3], [5, 4]], 1),
  // 3: Carriers 1, 4. 2->1, 3->2; 5->4, 6->5. FB on 6.
  alg(3, [0, 3], [[1, 0], [2, 1], [4, 3], [5, 4]], 5),
  // 4: same routing as 3, FB on OP4 (DX7 alg 4 has feedback on OP4 from OP6->OP5->OP4 chain end)
  alg(4, [0, 3], [[1, 0], [2, 1], [4, 3], [5, 4]], 3),
  // 5: Carriers 1,3,5. 2->1, 4->3, 6->5. FB on 6.
  alg(5, [0, 2, 4], [[1, 0], [3, 2], [5, 4]], 5),
  // 6: same as 5, FB on OP5
  alg(6, [0, 2, 4], [[1, 0], [3, 2], [5, 4]], 4),
  // 7: Carriers 1,3. 2->1; 4->3, 5->3, 6->5. FB on 6.
  alg(7, [0, 2], [[1, 0], [3, 2], [4, 2], [5, 4]], 5),
  // 8: same as 7, FB on OP4
  alg(8, [0, 2], [[1, 0], [3, 2], [4, 2], [5, 4]], 3),
  // 9: same as 7, FB on OP2
  alg(9, [0, 2], [[1, 0], [3, 2], [4, 2], [5, 4]], 1),
  // 10: Carriers 1,4. 2->1, 3->1; 5->4, 6->4. FB on 3.
  alg(10, [0, 3], [[1, 0], [2, 0], [4, 3], [5, 3]], 2),
  // 11: same as 10, FB on 6.
  alg(11, [0, 3], [[1, 0], [2, 0], [4, 3], [5, 3]], 5),
  // 12: Carriers 1,3. 2->1; 4->3, 5->3, 6->3. FB on 2.
  alg(12, [0, 2], [[1, 0], [3, 2], [4, 2], [5, 2]], 1),
  // 13: same as 12, FB on 6.
  alg(13, [0, 2], [[1, 0], [3, 2], [4, 2], [5, 2]], 5),
  // 14: Carriers 1,3. 2->1; 4->3, 5->4, 6->4. FB on 6.
  alg(14, [0, 2], [[1, 0], [3, 2], [4, 3], [5, 3]], 5),
  // 15: same as 14, FB on 2.
  alg(15, [0, 2], [[1, 0], [3, 2], [4, 3], [5, 3]], 1),
  // 16: Carrier 1. 2->1, 3->1, 4->3, 5->1, 6->5. FB on 6.
  alg(16, [0], [[1, 0], [2, 0], [3, 2], [4, 0], [5, 4]], 5),
  // 17: same as 16, FB on 2.
  alg(17, [0], [[1, 0], [2, 0], [3, 2], [4, 0], [5, 4]], 1),
  // 18: Carrier 1. 2->1, 3->2, 4->1, 5->4, 6->4. FB on 3.
  alg(18, [0], [[1, 0], [2, 1], [3, 0], [4, 3], [5, 3]], 2),
  // 19: Carriers 1,4,5. 2->1, 3->2; 6->4, 6->5. FB on 6.
  alg(19, [0, 3, 4], [[1, 0], [2, 1], [5, 3], [5, 4]], 5),
  // 20: Carriers 1,2,4. 3->1, 3->2; 5->4, 6->4. FB on 3.
  alg(20, [0, 1, 3], [[2, 0], [2, 1], [4, 3], [5, 3]], 2),
  // 21: Carriers 1,2,4,5. 3->1, 3->2; 6->4, 6->5. FB on 3.
  alg(21, [0, 1, 3, 4], [[2, 0], [2, 1], [5, 3], [5, 4]], 2),
  // 22: Carriers 1,3,4,5. 2->1; 6->3, 6->4, 6->5. FB on 6.
  alg(22, [0, 2, 3, 4], [[1, 0], [5, 2], [5, 3], [5, 4]], 5),
  // 23: Carriers 1,2,4,5. 3->2; 6->4, 6->5. FB on 6.
  alg(23, [0, 1, 3, 4], [[2, 1], [5, 3], [5, 4]], 5),
  // 24: Carriers 1,2,3,4,5. 6->3, 6->4, 6->5. FB on 6.
  alg(24, [0, 1, 2, 3, 4], [[5, 2], [5, 3], [5, 4]], 5),
  // 25: Carriers 1,2,3,4,5. 6->4, 6->5. FB on 6.
  alg(25, [0, 1, 2, 3, 4], [[5, 3], [5, 4]], 5),
  // 26: Carriers 1,2,4. 3->2; 5->4, 6->5. FB on 6.
  alg(26, [0, 1, 3], [[2, 1], [4, 3], [5, 4]], 5),
  // 27: same as 26, FB on 3.
  alg(27, [0, 1, 3], [[2, 1], [4, 3], [5, 4]], 2),
  // 28: Carriers 1,3,6. 2->1; 4->3, 5->4. FB on 5.
  alg(28, [0, 2, 5], [[1, 0], [3, 2], [4, 3]], 4),
  // 29: Carriers 1,2,3,5. 4->3; 6->5. FB on 6.
  alg(29, [0, 1, 2, 4], [[3, 2], [5, 4]], 5),
  // 30: Carriers 1,2,3,6. 4->3, 5->4. FB on 5.
  alg(30, [0, 1, 2, 5], [[3, 2], [4, 3]], 4),
  // 31: Carriers 1,2,3,4,5. 6->5. FB on 6.
  alg(31, [0, 1, 2, 3, 4], [[5, 4]], 5),
  // 32: Carriers 1,2,3,4,5,6. No modulation. FB on 6.
  alg(32, [0, 1, 2, 3, 4, 5], [], 5),
];

export function getAlgorithm(id: number): Algorithm {
  const idx = Math.max(1, Math.min(32, Math.floor(id))) - 1;
  return ALGORITHMS[idx];
}

export const NUM_ALGORITHMS = ALGORITHMS.length;
