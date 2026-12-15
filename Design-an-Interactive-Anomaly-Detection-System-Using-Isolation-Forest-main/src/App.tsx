import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import {
  PlotlyScatterChart,
  type ChartViewMode,
} from './components/PlotlyScatterChart';
import { ControlSidebar } from './components/ControlSidebar';
import { AnomalyTable } from './components/AnomalyTable';
import { GuideAndDeploySection } from './components/GuideAndDeploySection';
import type {
  DatasetSummary,
  DetectionPoint,
  DetectionResponse,
} from './types/anomaly';

interface ModelState {
  datasetId: string;
  csvText: string | null;
  uploadedFileName: string | null;
  contamination: number | 'auto';
  nEstimators: number;
  maxSamples: number | 'auto';
  randomState: number;
  features?: string[];
  xColumn?: string;
  yColumn?: string;
  zColumn?: string;
  showContour: boolean;
}

const DEFAULT_MODEL_STATE: ModelState = {
  datasetId: 'credit-fraud',
  csvText: null,
  uploadedFileName: null,
  contamination: 0.06,
  nEstimators: 100,
  maxSamples: 'auto',
  randomState: 42,
  showContour: true,
};

export default function App() {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [modelState, setModelState] = useState<ModelState>(DEFAULT_MODEL_STATE);
  const [result, setResult] = useState<DetectionResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ChartViewMode>('2d');
  const [selectedPoint, setSelectedPoint] = useState<DetectionPoint | null>(null);
  const headerFileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Load example dataset catalog on mount
  useEffect(() => {
    fetch('/api/datasets')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.datasets)) {
          setDatasets(data.datasets);
        }
      })
      .catch(() => {
        setErrorMsg('Unable to load example dataset catalog.');
      });
  }, []);

  const runDetection = useCallback(async (state: ModelState) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const payload = {
        datasetId: state.csvText ? 'uploaded-csv' : state.datasetId,
        csvText: state.csvText ?? undefined,
        datasetName: state.uploadedFileName?.replace(/\.csv$/i, '') ?? undefined,
        contamination: state.contamination,
        nEstimators: state.nEstimators,
        maxSamples: state.maxSamples,
        randomState: state.randomState,
        features: state.features,
        xColumn: state.xColumn,
        yColumn: state.yColumn,
        zColumn: state.zColumn,
        includeContour: state.showContour,
      };

      const res = await fetch('/api/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Anomaly detection failed.');
      }

      setResult(data as DetectionResponse);
      setSelectedPoint((prev) => {
        if (!prev) return null;
        return (data as DetectionResponse).points.find((p) => p.index === prev.index) ?? null;
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected server error.');
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  // Debounced reactive model execution whenever controls change
  useEffect(() => {
    const timer = setTimeout(() => {
      runDetection(modelState);
    }, 90);
    return () => clearTimeout(timer);
  }, [modelState, runDetection]);

  const handleSelectDataset = (id: string) => {
    setSelectedPoint(null);
    setViewMode('2d');
    setModelState((prev) => ({
      ...prev,
      datasetId: id,
      csvText: null,
      uploadedFileName: null,
      features: undefined,
      xColumn: undefined,
      yColumn: undefined,
      zColumn: undefined,
    }));
  };

  const handleUploadFile = async (file: File) => {
    try {
      const text = await file.text();
      setSelectedPoint(null);
      setViewMode('2d');
      setModelState((prev) => ({
        ...prev,
        csvText: text,
        uploadedFileName: file.name,
        features: undefined,
        xColumn: undefined,
        yColumn: undefined,
        zColumn: undefined,
      }));
    } catch {
      setErrorMsg('Failed to read the selected CSV file.');
    }
  };

  const handleToggleFeature = (col: string) => {
    if (!result) return;
    const current = modelState.features ?? result.featuresUsed;
    const exists = current.includes(col);
    if (exists && current.length <= 1) return;
    const next = exists ? current.filter((f) => f !== col) : [...current, col];
    setModelState((prev) => ({ ...prev, features: next }));
  };

  const handleChangeAxes = (axis: 'x' | 'y' | 'z', col: string) => {
    if (!result) return;
    setModelState((prev) => ({
      ...prev,
      xColumn: axis === 'x' ? col : prev.xColumn ?? result.xColumn,
      yColumn: axis === 'y' ? col : prev.yColumn ?? result.yColumn,
      zColumn: axis === 'z' ? col : prev.zColumn ?? result.zColumn,
    }));
  };

  const handleResetDefaults = () => {
    setModelState((prev) => ({
      ...prev,
      contamination: 0.06,
      nEstimators: 100,
      maxSamples: 'auto',
      randomState: 42,
      showContour: true,
      features: undefined,
    }));
  };

  const anomalyPercent = result
    ? ((result.anomalyCount / result.rowCount) * 100).toFixed(1)
    : '0.0';
  const normalPercent = result
    ? ((result.normalCount / result.rowCount) * 100).toFixed(1)
    : '0.0';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#workbench"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            IsoForest Lab
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#workbench"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Workbench
            </a>
            <a
              href="#datasets"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Datasets
            </a>
            <a
              href="#algorithm-guide"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Algorithm Guide
            </a>
            <a
              href="#deployment"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Deployment
            </a>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <input
              ref={headerFileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => headerFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="workbench" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {/* Compact Workspace Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
              Isolation Forest Anomaly Workbench
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Upload any tabular CSV or load a benchmark dataset, tune random partitioning hyperparameters, and inspect outliers interactively in real time.
            </p>
          </div>
          {result && (
            <div className="text-xs text-slate-500 flex items-center gap-2 whitespace-nowrap shrink-0">
              <span className="font-medium text-slate-800">{result.datasetName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{result.rowCount} rows</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{result.featuresUsed.length} features</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{result.executionMs} ms</span>
            </div>
          )}
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="mb-5 bg-rose-50 border border-rose-200 rounded-md px-4 py-3 flex items-center justify-between gap-4 text-sm text-rose-800">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-600 hover:text-rose-900 p-1 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Asymmetric Split Console */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          <ControlSidebar
            datasets={datasets}
            activeDatasetId={modelState.datasetId}
            uploadedFileName={modelState.uploadedFileName}
            numericColumns={result?.numericColumns ?? []}
            featuresUsed={modelState.features ?? result?.featuresUsed ?? []}
            xColumn={modelState.xColumn ?? result?.xColumn ?? ''}
            yColumn={modelState.yColumn ?? result?.yColumn ?? ''}
            zColumn={modelState.zColumn ?? result?.zColumn ?? ''}
            contamination={modelState.contamination}
            nEstimators={modelState.nEstimators}
            maxSamples={modelState.maxSamples}
            randomState={modelState.randomState}
            showContour={modelState.showContour}
            isLoading={isLoading}
            onSelectDataset={handleSelectDataset}
            onUploadFile={handleUploadFile}
            onChangeContamination={(val) =>
              setModelState((prev) => ({ ...prev, contamination: val }))
            }
            onChangeEstimators={(val) =>
              setModelState((prev) => ({ ...prev, nEstimators: val }))
            }
            onChangeMaxSamples={(val) =>
              setModelState((prev) => ({ ...prev, maxSamples: val }))
            }
            onChangeRandomState={(val) =>
              setModelState((prev) => ({ ...prev, randomState: val }))
            }
            onChangeAxes={handleChangeAxes}
            onToggleFeature={handleToggleFeature}
            onToggleContour={(val) =>
              setModelState((prev) => ({ ...prev, showContour: val }))
            }
            onResetDefaults={handleResetDefaults}
          />

          {/* Main Stage */}
          <div className="flex-1 min-w-0 w-full space-y-5">
            {/* 4-Column Tabular KPI Strip */}
            <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-4">
                <div className="text-xs text-slate-500">Observations</div>
                <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                  {result ? result.rowCount : '—'}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                  {result && result.droppedRows > 0
                    ? `${result.droppedRows} non-numeric skipped`
                    : 'All rows valid'}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-slate-500">Detected Anomalies</div>
                <div className="text-2xl font-mono font-semibold tabular-nums text-rose-700 mt-1">
                  {result ? result.anomalyCount : '—'}
                </div>
                <div className="text-[11px] font-mono text-rose-600 mt-0.5 tabular-nums">
                  ▲ {anomalyPercent}% flagged (-1)
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-slate-500">Normal Inliers</div>
                <div className="text-2xl font-mono font-semibold tabular-nums text-blue-700 mt-1">
                  {result ? result.normalCount : '—'}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                  ● {normalPercent}% nominal (1)
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-slate-500">Score Offset / Min</div>
                <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                  {result ? result.thresholdScore.toFixed(3) : '—'}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                  Min decision: {result ? result.minScore.toFixed(3) : '—'}
                </div>
              </div>
            </div>

            {/* Primary Plotly Visualization Card */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => setViewMode('2d')}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        viewMode === '2d'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      2D Scatter
                    </button>
                    {result?.zColumn && (
                      <button
                        type="button"
                        onClick={() => setViewMode('3d')}
                        className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          viewMode === '3d'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        3D Scatter
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setViewMode('histogram')}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        viewMode === 'histogram'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Score Distribution
                    </button>
                  </div>
                </div>

                <div className="text-xs text-slate-500 flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" aria-hidden="true" />
                    Normal (Circle)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rotate-45 bg-rose-600 inline-block" aria-hidden="true" />
                    Anomaly (Diamond)
                  </span>
                </div>
              </div>

              {/* Selected Point Inspector Strip */}
              {selectedPoint && (
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-semibold text-slate-900">
                      Selected Row #{selectedPoint.index}
                    </span>
                    <span
                      className={`font-medium ${
                        selectedPoint.isAnomaly ? 'text-rose-700' : 'text-blue-700'
                      }`}
                    >
                      {selectedPoint.isAnomaly ? '▲ Anomaly (-1)' : '● Normal (1)'}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      Score: {selectedPoint.anomalyScore.toFixed(4)}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      Avg Path: {selectedPoint.meanPathLength.toFixed(2)}
                    </span>
                    {result?.featuresUsed.slice(0, 3).map((col) => (
                      <span key={col} className="font-mono tabular-nums text-slate-600">
                        {col}: {selectedPoint.values[col]}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPoint(null)}
                    className="text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="p-2">
                {result ? (
                  <PlotlyScatterChart
                    result={result}
                    viewMode={viewMode}
                    showContour={modelState.showContour}
                    selectedIndex={selectedPoint?.index ?? null}
                    onSelectPoint={setSelectedPoint}
                  />
                ) : (
                  <div className="h-[460px] lg:h-[520px] flex items-center justify-center text-sm text-slate-500">
                    Running Isolation Forest...
                  </div>
                )}
              </div>
            </section>

            {/* Inspection Data Table */}
            {result && (
              <AnomalyTable
                result={result}
                selectedIndex={selectedPoint?.index ?? null}
                onSelectPoint={setSelectedPoint}
              />
            )}
          </div>
        </div>

        {/* Guide & Deployment Documentation */}
        <GuideAndDeploySection />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>IsoForest Lab · Unsupervised Anomaly Detection Workbench</span>
          <span>Powered by Isolation Forest &amp; Plotly.js</span>
        </div>
      </footer>
    </div>
  );
}
