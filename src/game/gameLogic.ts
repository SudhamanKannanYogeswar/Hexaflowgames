import { getNeighborKeys, getTopColor, getTopRunLength, parseHexKey } from './hexMath';
import {
  BOMB_COLOR,
  CLEAR_THRESHOLD,
  WILD_COLOR,
  type BombBlastEvent,
  type DominoClearEvent,
  type HexCellData,
  type MergeTransferStep,
  type WildTransformEvent,
} from './types';

export interface CascadePlan {
  transfers: MergeTransferStep[];
  clears: DominoClearEvent[];
  wildTransforms: WildTransformEvent[];
  bombBlasts: BombBlastEvent[];
  finalCombo: number;
  totalClearedTiles: number;
  clearedByColor: Record<number, number>;
  totalScoreGain: number;
  totalDurationMs: number;
  finalCells: Map<string, HexCellData>;
}

function cloneCells(cells: Map<string, HexCellData>): Map<string, HexCellData> {
  const copy = new Map<string, HexCellData>();
  cells.forEach((cell, key) => {
    copy.set(key, {
      key: cell.key,
      q: cell.q,
      r: cell.r,
      stack: [...cell.stack],
      iceHp: cell.iceHp,
    });
  });
  return copy;
}

function addColorCount(map: Record<number, number>, color: number, count: number): void {
  if (color < 0) return;
  map[color] = (map[color] ?? 0) + count;
}

/**
 * Plans the complete deterministic auto-merge, Rainbow Wildcard adoption,
 * Bomb detonation, and 10+ domino-flip cascade starting after placement.
 */
export function planCascade(
  currentCells: Map<string, HexCellData>,
  placedKey: string
): CascadePlan {
  const cells = cloneCells(currentCells);
  const transfers: MergeTransferStep[] = [];
  const clears: DominoClearEvent[] = [];
  const wildTransforms: WildTransformEvent[] = [];
  const bombBlasts: BombBlastEvent[] = [];
  const clearedByColor: Record<number, number> = {};

  let cursorMs = 95;
  let combo = 0;
  let totalClearedTiles = 0;
  let totalScoreGain = 0;
  let waveIndex = 0;

  const dirty = new Set<string>([placedKey]);
  const MAX_ITERATIONS = 52;
  let iterations = 0;

  while (iterations++ < MAX_ITERATIONS) {
    // 0a. Check Bomb detonation on placed / dirty cells
    const bombCellKey = Array.from(dirty).find((key) => {
      const c = cells.get(key);
      return c && c.iceHp === 0 && getTopColor(c.stack) === BOMB_COLOR;
    });
    if (bombCellKey) {
      const bCell = cells.get(bombCellKey)!;
      const neighbors = getNeighborKeys(bCell.q, bCell.r)
        .map((nk) => cells.get(nk))
        .filter((n): n is HexCellData => Boolean(n));

      const occupiedNeighbors = neighbors
        .filter((n) => n.iceHp === 0 && n.stack.length > 0)
        .sort((a, b) => b.stack.length - a.stack.length)
        .slice(0, 2);

      const blastedKeys: Array<{ key: string; tiles: number[] }> = [];
      // Remove bomb tile(s) on center
      const centerTiles = [...bCell.stack];
      blastedKeys.push({ key: bCell.key, tiles: centerTiles });
      bCell.stack = [];

      let blastCount = 0;
      for (const ct of centerTiles) {
        if (ct >= 0) {
          addColorCount(clearedByColor, ct, 1);
          blastCount += 1;
        }
      }

      for (const target of occupiedNeighbors) {
        const tiles = [...target.stack];
        blastedKeys.push({ key: target.key, tiles });
        target.stack = [];
        for (const t of tiles) {
          if (t >= 0) {
            addColorCount(clearedByColor, t, 1);
            blastCount += 1;
          }
        }
        dirty.add(target.key);
      }

      const unlockedIceKeys: string[] = [];
      for (const n of neighbors) {
        if (n.iceHp > 0) {
          n.iceHp -= 1;
          unlockedIceKeys.push(n.key);
          dirty.add(n.key);
        }
      }

      combo += 1;
      const countedTiles = Math.max(1, blastCount);
      totalClearedTiles += blastCount;
      const scoreGain = countedTiles * 22 * combo;
      totalScoreGain += scoreGain;

      bombBlasts.push({
        centerKey: bombCellKey,
        blastedKeys,
        unlockedIceKeys,
        delayMs: cursorMs,
        scoreGain,
        combo,
      });

      cursorMs += 420;
      dirty.delete(bombCellKey);
      continue;
    }

    // 0b. Check Rainbow Wildcard adoption on any dirty cell (or neighbor of placed cell)
    let wildAdopted = false;
    const wildKeys = Array.from(dirty).filter((k) => {
      const c = cells.get(k);
      return c && c.iceHp === 0 && getTopColor(c.stack) === WILD_COLOR;
    });
    // Also check direct neighbors of placed cell in case an idle wild waits nearby!
    const placedCell = cells.get(placedKey);
    if (placedCell) {
      for (const nk of getNeighborKeys(placedCell.q, placedCell.r)) {
        const nc = cells.get(nk);
        if (nc && nc.iceHp === 0 && getTopColor(nc.stack) === WILD_COLOR && !wildKeys.includes(nk)) {
          wildKeys.push(nk);
        }
      }
    }

    for (const wk of wildKeys) {
      const wCell = cells.get(wk)!;
      // Pick the best adjacent standard color (longest top run summed across neighbors)
      const neighborScores = new Map<number, number>();
      for (const nk of getNeighborKeys(wCell.q, wCell.r)) {
        const n = cells.get(nk);
        if (!n || n.iceHp > 0 || n.stack.length === 0) continue;
        const nc = getTopColor(n.stack)!;
        if (nc < 0) continue;
        neighborScores.set(nc, (neighborScores.get(nc) ?? 0) + getTopRunLength(n.stack));
      }
      if (neighborScores.size === 0) continue;

      let bestColor = -1;
      let bestScore = -1;
      neighborScores.forEach((sc, col) => {
        if (sc > bestScore) {
          bestScore = sc;
          bestColor = col;
        }
      });
      if (bestColor < 0) continue;

      const wildRun = getTopRunLength(wCell.stack);
      for (let i = wCell.stack.length - wildRun; i < wCell.stack.length; i++) {
        wCell.stack[i] = bestColor;
      }

      wildTransforms.push({
        cellKey: wk,
        toColor: bestColor,
        count: wildRun,
        delayMs: cursorMs,
      });

      cursorMs += 180;
      dirty.add(wk);
      wildAdopted = true;
      break;
    }
    if (wildAdopted) continue;

    // 1. Check any 10+ domino clear first on dirty cells
    let clearedThisStep = false;
    const clearCandidates = Array.from(dirty).filter((key) => {
      const c = cells.get(key);
      if (!c || c.iceHp > 0) return false;
      const top = getTopColor(c.stack);
      return top !== null && top >= 0 && getTopRunLength(c.stack) >= CLEAR_THRESHOLD;
    });

    if (clearCandidates.length > 0) {
      for (const key of clearCandidates) {
        const cell = cells.get(key)!;
        const topColor = getTopColor(cell.stack)!;
        const runLen = getTopRunLength(cell.stack);
        cell.stack.splice(cell.stack.length - runLen, runLen);

        combo += 1;
        totalClearedTiles += runLen;
        addColorCount(clearedByColor, topColor, runLen);
        const scoreGain = runLen * 15 * combo;
        totalScoreGain += scoreGain;

        const unlockedIceKeys: string[] = [];
        for (const nk of getNeighborKeys(cell.q, cell.r)) {
          const n = cells.get(nk);
          if (n && n.iceHp > 0) {
            n.iceHp -= 1;
            unlockedIceKeys.push(nk);
            dirty.add(nk);
          } else if (n && n.stack.length > 0) {
            dirty.add(nk);
          }
        }

        clears.push({
          cellKey: key,
          color: topColor,
          count: runLen,
          remainingCount: cell.stack.length,
          unlockedIceKeys,
          combo,
          delayMs: cursorMs,
          scoreGain,
        });

        cursorMs += Math.min(480, runLen * 42 + 120);
        dirty.add(key);
        clearedThisStep = true;
      }
      if (clearedThisStep) continue;
    }

    // 2. Find best adjacent matching standard color pair
    let bestTargetKey: string | null = null;
    let bestDonors: string[] = [];
    let bestScore = -1;

    for (const key of Array.from(dirty)) {
      const cell = cells.get(key);
      if (!cell || cell.iceHp > 0 || cell.stack.length === 0) continue;
      const color = getTopColor(cell.stack)!;
      if (color < 0) continue;

      const matchingNeighbors: string[] = [];
      for (const nk of getNeighborKeys(cell.q, cell.r)) {
        const n = cells.get(nk);
        if (n && n.iceHp === 0 && n.stack.length > 0 && getTopColor(n.stack) === color) {
          matchingNeighbors.push(nk);
        }
      }
      if (matchingNeighbors.length === 0) continue;

      const myRun = getTopRunLength(cell.stack);
      const isPure = myRun === cell.stack.length;
      const placedBonus = key === placedKey ? 3 : 0;
      const neighborRunSum = matchingNeighbors.reduce(
        (acc, nk) => acc + getTopRunLength(cells.get(nk)!.stack),
        0
      );
      const wouldClearBonus = myRun + neighborRunSum >= CLEAR_THRESHOLD ? 100 : 0;
      const candidateScore =
        wouldClearBonus +
        myRun * 4 +
        (isPure ? 5 : 0) +
        matchingNeighbors.length * 6 +
        placedBonus;

      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        bestTargetKey = key;
        bestDonors = matchingNeighbors;
      }
    }

    if (!bestTargetKey || bestDonors.length === 0) break;

    bestDonors.sort(
      (a, b) => getTopRunLength(cells.get(a)!.stack) - getTopRunLength(cells.get(b)!.stack)
    );

    const targetCell = cells.get(bestTargetKey)!;
    const matchColor = getTopColor(targetCell.stack)!;
    waveIndex += 1;

    let stepOffset = 0;
    for (const donorKey of bestDonors) {
      const donorCell = cells.get(donorKey)!;
      while (donorCell.stack.length > 0 && getTopColor(donorCell.stack) === matchColor) {
        const fromIdx = donorCell.stack.length - 1;
        donorCell.stack.pop();
        const toIdx = targetCell.stack.length;
        targetCell.stack.push(matchColor);

        transfers.push({
          fromKey: donorKey,
          toKey: bestTargetKey,
          color: matchColor,
          tileIndexFrom: fromIdx,
          tileIndexTo: toIdx,
          delayMs: cursorMs + stepOffset * 60,
          waveIndex,
        });
        stepOffset += 1;
      }
      dirty.add(donorKey);
      const donorPos = parseHexKey(donorKey);
      for (const nk of getNeighborKeys(donorPos.q, donorPos.r)) {
        const n = cells.get(nk);
        if (n && n.iceHp === 0 && n.stack.length > 0) dirty.add(nk);
      }
    }

    if (stepOffset > 0) {
      cursorMs += stepOffset * 60 + 210;
      totalScoreGain += stepOffset * 4;
      dirty.add(bestTargetKey);
    } else {
      break;
    }
  }

  return {
    transfers,
    clears,
    wildTransforms,
    bombBlasts,
    finalCombo: combo,
    totalClearedTiles,
    clearedByColor,
    totalScoreGain,
    totalDurationMs: cursorMs,
    finalCells: cells,
  };
}

export function hasEmptyCell(cells: Map<string, HexCellData>): boolean {
  for (const cell of cells.values()) {
    if (cell.iceHp === 0 && cell.stack.length === 0) return true;
  }
  return false;
}

export function countIceCells(cells: Map<string, HexCellData>): number {
  let count = 0;
  cells.forEach((cell) => {
    if (cell.iceHp > 0) count += 1;
  });
  return count;
}
