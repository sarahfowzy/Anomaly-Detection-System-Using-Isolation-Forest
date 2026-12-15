/**
 * Isolation Forest implementation following Liu, Ting, and Zhou (2008)
 * and scikit-learn's IsolationForest scoring & contamination conventions.
 */

const EULER_MASCHERONI = 0.5772156649015329;

/** Deterministic Mulberry32 PRNG */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Average path length of unsuccessful search in a BST of n elements */
export function averagePathLength(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  const harmonic = Math.log(n - 1) + EULER_MASCHERONI;
  return 2 * harmonic - (2 * (n - 1)) / n;
}

type IsolationNode =
  | {
      type: 'leaf';
      size: number;
    }
  | {
      type: 'internal';
      splitFeature: number;
      splitValue: number;
      left: IsolationNode;
      right: IsolationNode;
    };

function buildIsolationTree(
  data: number[][],
  indices: number[],
  currentHeight: number,
  heightLimit: number,
  nFeatures: number,
  rng: () => number
): IsolationNode {
  if (currentHeight >= heightLimit || indices.length <= 1) {
    return { type: 'leaf', size: indices.length };
  }

  // Identify features with non-zero variance in this slice
  const candidateFeatures: { feature: number; min: number; max: number }[] = [];
  for (let f = 0; f < nFeatures; f++) {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < indices.length; i++) {
      const val = data[indices[i]][f];
      if (val < min) min = val;
      if (val > max) max = val;
    }
    if (max > min) {
      candidateFeatures.push({ feature: f, min, max });
    }
  }

  if (candidateFeatures.length === 0) {
    return { type: 'leaf', size: indices.length };
  }

  const chosen = candidateFeatures[Math.floor(rng() * candidateFeatures.length)];
  const splitValue = chosen.min + rng() * (chosen.max - chosen.min);

  const leftIndices: number[] = [];
  const rightIndices: number[] = [];

  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    if (data[idx][chosen.feature] < splitValue) {
      leftIndices.push(idx);
    } else {
      rightIndices.push(idx);
    }
  }

  // Guard against floating-point edge case where all points land on one side
  if (leftIndices.length === 0 || rightIndices.length === 0) {
    return { type: 'leaf', size: indices.length };
  }

  return {
    type: 'internal',
    splitFeature: chosen.feature,
    splitValue,
    left: buildIsolationTree(data, leftIndices, currentHeight + 1, heightLimit, nFeatures, rng),
    right: buildIsolationTree(data, rightIndices, currentHeight + 1, heightLimit, nFeatures, rng),
  };
}

function traversePathLength(point: number[], node: IsolationNode, currentHeight: number): number {
  let cursor = node;
  let depth = currentHeight;
  while (cursor.type === 'internal') {
    cursor = point[cursor.splitFeature] < cursor.splitValue ? cursor.left : cursor.right;
    depth += 1;
  }
  return depth + averagePathLength(cursor.size);
}

function sampleWithoutReplacement(total: number, sampleSize: number, rng: () => number): number[] {
  const pool = new Array<number>(total);
  for (let i = 0; i < total; i++) pool[i] = i;

  const k = Math.min(total, sampleSize);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (total - i));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, k);
}

/** Linear-interpolated percentile matching numpy.percentile */
function percentile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (q / 100) * (sorted.length - 1);
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  if (lower === upper) return sorted[lower];
  const weight = pos - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export interface IsolationForestOptions {
  nEstimators?: number;
  maxSamples?: number | 'auto';
  contamination?: number | 'auto';
  randomState?: number;
}

export interface IsolationForestResult {
  labels: (1 | -1)[];
  decisionScores: number[];
  rawScores: number[];
  normalizedRisks: number[];
  meanPathLengths: number[];
  offset: number;
  maxSamplesUsed: number;
  scorePoint: (point: number[]) => { decisionScore: number; normalizedRisk: number };
}

export function fitPredictIsolationForest(
  matrix: number[][],
  options: IsolationForestOptions = {}
): IsolationForestResult {
  const nRows = matrix.length;
  if (nRows === 0) {
    throw new Error('Dataset contains no numeric rows.');
  }
  const nFeatures = matrix[0].length;
  if (nFeatures === 0) {
    throw new Error('At least one numeric feature is required.');
  }

  const nEstimators = Math.max(10, Math.min(500, Math.round(options.nEstimators ?? 100)));
  const randomState = Number.isFinite(options.randomState) ? Math.round(options.randomState!) : 42;
  const rng = createRng(randomState);

  const requestedSamples =
    options.maxSamples === 'auto' || options.maxSamples === undefined
      ? Math.min(256, nRows)
      : Math.max(8, Math.min(nRows, Math.round(options.maxSamples)));

  const heightLimit = Math.max(1, Math.ceil(Math.log2(requestedSamples)));
  const cPsi = averagePathLength(requestedSamples);

  const trees: IsolationNode[] = [];
  for (let t = 0; t < nEstimators; t++) {
    const subsampleIndices = sampleWithoutReplacement(nRows, requestedSamples, rng);
    const tree = buildIsolationTree(matrix, subsampleIndices, 0, heightLimit, nFeatures, rng);
    trees.push(tree);
  }

  const meanPathLengths = new Array<number>(nRows);
  const rawScores = new Array<number>(nRows);
  const normalizedRisks = new Array<number>(nRows);

  for (let i = 0; i < nRows; i++) {
    const row = matrix[i];
    let totalDepth = 0;
    for (let t = 0; t < nEstimators; t++) {
      totalDepth += traversePathLength(row, trees[t], 0);
    }
    const meanDepth = totalDepth / nEstimators;
    meanPathLengths[i] = meanDepth;

    const normScore = cPsi > 0 ? Math.pow(2, -meanDepth / cPsi) : 0.5;
    normalizedRisks[i] = normScore;
    rawScores[i] = -normScore;
  }

  // Determine offset matching scikit-learn's IsolationForest
  let offset = -0.5;
  if (options.contamination !== 'auto' && options.contamination !== undefined) {
    const clamped = Math.max(0.001, Math.min(0.499, options.contamination));
    offset = percentile(rawScores, clamped * 100);
  }

  const decisionScores = rawScores.map((s) => s - offset);
  const labels = decisionScores.map((d): 1 | -1 => (d < 0 ? -1 : 1));

  const scorePoint = (point: number[]) => {
    let totalDepth = 0;
    for (let t = 0; t < nEstimators; t++) {
      totalDepth += traversePathLength(point, trees[t], 0);
    }
    const meanDepth = totalDepth / nEstimators;
    const normScore = cPsi > 0 ? Math.pow(2, -meanDepth / cPsi) : 0.5;
    const raw = -normScore;
    return {
      decisionScore: raw - offset,
      normalizedRisk: normScore,
    };
  };

  return {
    labels,
    decisionScores,
    rawScores,
    normalizedRisks,
    meanPathLengths,
    offset,
    maxSamplesUsed: requestedSamples,
    scorePoint,
  };
}
