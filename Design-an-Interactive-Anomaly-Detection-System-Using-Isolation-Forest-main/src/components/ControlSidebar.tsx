import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type { DatasetSummary } from '../types/anomaly';

interface ControlSidebarProps {
  datasets: DatasetSummary[];
  activeDatasetId: string;
  uploadedFileName: string | null;
  numericColumns: string[];
  featuresUsed: string[];
  xColumn: string;
  yColumn: string;
  zColumn: string;
  contamination: number | 'auto';
  nEstimators: number;
  maxSamples: number | 'auto';
  randomState: number;
  showContour: boolean;
  isLoading: boolean;
  onSelectDataset: (id: string) => void;
  onUploadFile: (file: File) => void;
  onChangeContamination: (val: number | 'auto') => void;
  onChangeEstimators: (val: number) => void;
  onChangeMaxSamples: (val: number | 'auto') => void;
  onChangeRandomState: (val: number) => void;
  onChangeAxes: (axis: 'x' | 'y' | 'z', col: string) => void;
  onToggleFeature: (col: string) => void;
  onToggleContour: (val: boolean) => void;
  onResetDefaults: () => void;
}

export function ControlSidebar({
  datasets,
  activeDatasetId,
  uploadedFileName,
  numericColumns,
  featuresUsed,
  xColumn,
  yColumn,
  zColumn,
  contamination,
  nEstimators,
  maxSamples,
  randomState,
  showContour,
  isLoading,
  onSelectDataset,
  onUploadFile,
  onChangeContamination,
  onChangeEstimators,
  onChangeMaxSamples,
  onChangeRandomState,
  onChangeAxes,
  onToggleFeature,
  onToggleContour,
  onResetDefaults,
}: ControlSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  return (
    <aside className="w-full lg:w-[340px] shrink-0 space-y-5">
      {/* CSV Upload Dropzone */}
      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Dataset Input</h2>
          {uploadedFileName && (
            <span className="text-xs font-mono text-blue-600 truncate max-w-[160px]" title={uploadedFileName}>
              {uploadedFileName}
            </span>
          )}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`border border-dashed rounded-md p-4 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.target.value = '';
            }}
          />
          <Upload className="w-4 h-4 text-slate-500 mx-auto mb-1.5" />
          <p className="text-xs font-medium text-slate-800">
            Drop a CSV file or click to browse
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Requires header row &amp; at least 2 numeric columns
          </p>
        </div>

        {/* Example Datasets */}
        <div className="mt-4 pt-4 border-t border-slate-100" id="datasets">
          <p className="text-xs font-medium text-slate-500 mb-2.5">Example Datasets</p>
          <div className="space-y-1.5">
            {datasets.map((ds) => {
              const active = activeDatasetId === ds.id && !uploadedFileName;
              return (
                <div
                  key={ds.id}
                  className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDataset(ds.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {ds.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {ds.domain} · <span className="font-mono tabular-nums">{ds.rowCount}</span> rows
                    </div>
                  </button>
                  <a
                    href={`/api/datasets/${ds.id}/csv`}
                    download={`${ds.id}.csv`}
                    title={`Download ${ds.name} CSV`}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded transition-colors shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Isolation Forest Hyperparameters */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Model Parameters</h2>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        {/* Contamination */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="contamination-slider" className="text-xs font-medium text-slate-700">
              Contamination
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeContamination(contamination === 'auto' ? 0.06 : 'auto')
                }
                className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  contamination === 'auto'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
                }`}
              >
                Auto
              </button>
              <span className="text-xs font-mono tabular-nums font-medium text-slate-900 w-12 text-right">
                {contamination === 'auto' ? '0.50*' : `${(contamination * 100).toFixed(1)}%`}
              </span>
            </div>
          </div>
          <input
            id="contamination-slider"
            type="range"
            min={0.01}
            max={0.45}
            step={0.01}
            value={contamination === 'auto' ? 0.06 : contamination}
            onChange={(e) => onChangeContamination(Number(e.target.value))}
            className="w-full precision-slider"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Expected proportion of outliers (or Auto 0.5 score offset).
          </p>
        </div>

        {/* Number of Estimators */}
        <div className="pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="estimators-slider" className="text-xs font-medium text-slate-700">
              Number of Estimators
            </label>
            <span className="text-xs font-mono tabular-nums font-medium text-slate-900">
              {nEstimators} trees
            </span>
          </div>
          <input
            id="estimators-slider"
            type="range"
            min={10}
            max={300}
            step={10}
            value={nEstimators}
            onChange={(e) => onChangeEstimators(Number(e.target.value))}
            className="w-full precision-slider"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            More isolation trees stabilize path-length variance.
          </p>
        </div>

        {/* Max Samples */}
        <div className="pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-700">Max Samples per Tree</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {maxSamples === 'auto' ? 'min(256, n)' : maxSamples}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-md">
            {(['auto', 64, 128, 512] as const).map((opt) => {
              const isSelected = maxSamples === opt;
              return (
                <button
                  key={String(opt)}
                  type="button"
                  onClick={() => onChangeMaxSamples(opt)}
                  className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt === 'auto' ? 'Auto' : opt === 512 ? 'All' : opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* Random Seed & Decision Contour */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex-1">
            <label htmlFor="random-seed" className="block text-xs font-medium text-slate-700 mb-1">
              Random Seed
            </label>
            <input
              id="random-seed"
              type="number"
              min={0}
              max={99999}
              value={randomState}
              onChange={(e) => onChangeRandomState(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex-1">
            <span className="block text-xs font-medium text-slate-700 mb-1">
              2D Contour
            </span>
            <button
              type="button"
              onClick={() => onToggleContour(!showContour)}
              className={`w-full px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                showContour
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
              }`}
            >
              {showContour ? 'Visible' : 'Hidden'}
            </button>
          </div>
        </div>
      </section>

      {/* Axes & Feature Selection */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Axes &amp; Features</h2>
          {isLoading && (
            <span className="text-[11px] font-mono text-blue-600">Updating...</span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          <div>
            <label htmlFor="x-axis-select" className="block text-[11px] font-medium text-slate-500 mb-1">
              X-Axis Variable
            </label>
            <select
              id="x-axis-select"
              value={xColumn}
              onChange={(e) => onChangeAxes('x', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-500"
            >
              {numericColumns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="y-axis-select" className="block text-[11px] font-medium text-slate-500 mb-1">
              Y-Axis Variable
            </label>
            <select
              id="y-axis-select"
              value={yColumn}
              onChange={(e) => onChangeAxes('y', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-500"
            >
              {numericColumns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          {numericColumns.length >= 3 && (
            <div>
              <label htmlFor="z-axis-select" className="block text-[11px] font-medium text-slate-500 mb-1">
                Z-Axis Variable (3D View)
              </label>
              <select
                id="z-axis-select"
                value={zColumn}
                onChange={(e) => onChangeAxes('z', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-500"
              >
                {numericColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100">
          <p className="text-[11px] font-medium text-slate-500 mb-2">
            Training Features ({featuresUsed.length}/{numericColumns.length})
          </p>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {numericColumns.map((col) => {
              const checked = featuresUsed.includes(col);
              return (
                <label
                  key={col}
                  className="flex items-center gap-2 text-xs font-mono text-slate-700 cursor-pointer py-0.5"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={checked && featuresUsed.length === 1}
                    onChange={() => onToggleFeature(col)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="truncate">{col}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>
    </aside>
  );
}
