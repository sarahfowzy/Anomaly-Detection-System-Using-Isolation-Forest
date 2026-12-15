export interface DatasetSummary {
  id: string;
  name: string;
  domain: string;
  description: string;
  rowCount: number;
  numericColumns: string[];
  allColumns: string[];
  defaultX: string;
  defaultY: string;
  defaultZ?: string;
}

export interface DetectionPoint {
  index: number;
  values: Record<string, number | string>;
  anomalyScore: number; // scikit-learn decision_function (< 0 => anomaly, >= 0 => normal)
  rawScore: number; // -2^(-E(h(x))/c(n)) in [-1, 0)
  normalizedRisk: number; // 2^(-E(h(x))/c(n)) in (0, 1]
  meanPathLength: number;
  label: 1 | -1;
  isAnomaly: boolean;
}

export interface ContourGrid {
  x: number[];
  y: number[];
  z: number[][];
}

export interface DetectionResponse {
  datasetId: string;
  datasetName: string;
  rowCount: number;
  droppedRows: number;
  anomalyCount: number;
  normalCount: number;
  contaminationUsed: number | 'auto';
  effectiveContamination: number;
  nEstimators: number;
  maxSamplesUsed: number;
  randomState: number;
  thresholdScore: number;
  meanScore: number;
  minScore: number;
  maxScore: number;
  executionMs: number;
  numericColumns: string[];
  allColumns: string[];
  featuresUsed: string[];
  xColumn: string;
  yColumn: string;
  zColumn?: string;
  points: DetectionPoint[];
  contour?: ContourGrid;
}

export interface DetectionRequestConfig {
  datasetId?: string;
  csvText?: string;
  datasetName?: string;
  contamination: number | 'auto';
  nEstimators: number;
  maxSamples: number | 'auto';
  randomState: number;
  features?: string[];
  xColumn?: string;
  yColumn?: string;
  zColumn?: string;
  includeContour?: boolean;
}
