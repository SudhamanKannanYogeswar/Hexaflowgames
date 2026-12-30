import type { SpinReward } from './types';

export interface SpinSlice {
  index: number;
  reward: SpinReward;
  color: string;
  weight: number;
}

export const SPIN_SLICES: readonly SpinSlice[] = [
  { index: 0, reward: { kind: 'coins', amount: 25, sliceIndex: 0 }, color: '#e2a83b', weight: 22 },
  { index: 1, reward: { kind: 'hammer', amount: 1, sliceIndex: 1 }, color: '#c95c3f', weight: 12 },
  { index: 2, reward: { kind: 'coins', amount: 50, sliceIndex: 2 }, color: '#3b828e', weight: 18 },
  { index: 3, reward: { kind: 'shuffle', amount: 1, sliceIndex: 3 }, color: '#5c8f62', weight: 14 },
  { index: 4, reward: { kind: 'coins', amount: 35, sliceIndex: 4 }, color: '#6b6ca8', weight: 16 },
  { index: 5, reward: { kind: 'undo', amount: 1, sliceIndex: 5 }, color: '#c46a87', weight: 10 },
  { index: 6, reward: { kind: 'coins', amount: 80, sliceIndex: 6 }, color: '#d98a2b', weight: 6 },
  { index: 7, reward: { kind: 'coins', amount: 150, sliceIndex: 7 }, color: '#2ea889', weight: 2 },
] as const;

export function rollSpinReward(): SpinReward {
  const totalWeight = SPIN_SLICES.reduce((acc, s) => acc + s.weight, 0);
  let r = Math.random() * totalWeight;
  for (const slice of SPIN_SLICES) {
    r -= slice.weight;
    if (r <= 0) {
      return { ...slice.reward };
    }
  }
  return { ...SPIN_SLICES[0].reward };
}
