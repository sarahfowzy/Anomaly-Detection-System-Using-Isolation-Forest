import { useMemo, useState } from 'react';
import { ArrowDownUp, Download, Search } from 'lucide-react';
import type { DetectionPoint, DetectionResponse } from '../types/anomaly';

interface AnomalyTableProps {
  result: DetectionResponse;
  selectedIndex: number | null;
  onSelectPoint: (point: DetectionPoint) => void;
}

type FilterMode = 'all' | 'anomalies' | 'normal';
type SortKey = 'index' | 'anomalyScore' | 'meanPathLength';

export function AnomalyTable({
  result,
  selectedIndex,
  onSelectPoint,
}: AnomalyTableProps) {
  const [filterMode, setFilterMode] = useState<FilterMode>('anomalies');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('anomalyScore');
  const [sortAsc, setSortAsc] = useState(true);

  const visibleColumns = result.allColumns.slice(0, 6);

  const filteredPoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = result.points.filter((pt) => {
      if (filterMode === 'anomalies' && !pt.isAnomaly) return false;
      if (filterMode === 'normal' && pt.isAnomaly) return false;
      if (!q) return true;
      if (String(pt.index).includes(q)) return true;
      return Object.values(pt.values).some((v) => String(v).toLowerCase().includes(q));
    });

    filtered.sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });

    return filtered;
  }, [result.points, filterMode, searchQuery, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'anomalyScore' || key === 'index');
    }
  };

  const handleExportLabeledCsv = () => {
    const headers = [...result.allColumns, 'anomaly_label', 'anomaly_status', 'decision_score', 'mean_path_length'];
    const rows = result.points.map((pt) => [
      ...result.allColumns.map((c) => {
        const val = String(pt.values[c] ?? '');
        return val.includes(',') ? `"${val.replace(/"/g, '""')}"` : val;
      }),
      pt.label,
      pt.isAnomaly ? 'Anomaly' : 'Normal',
      pt.anomalyScore.toFixed(5),
      pt.meanPathLength.toFixed(3),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${result.datasetId}_scored.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
          {(
            [
              { id: 'anomalies', label: `Anomalies (${result.anomalyCount})` },
              { id: 'normal', label: `Normal (${result.normalCount})` },
              { id: 'all', label: `All (${result.rowCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filterMode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter rows..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 w-44"
            />
          </div>
          <button
            type="button"
            onClick={handleExportLabeledCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto max-h-[380px]">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
            <tr className="text-[11px] font-medium text-slate-500">
              <th className="py-2.5 px-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('index')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                >
                  Row
                  <ArrowDownUp className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 whitespace-nowrap">Classification</th>
              <th className="py-2.5 px-3 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('anomalyScore')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                >
                  Decision Score
                  <ArrowDownUp className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('meanPathLength')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                >
                  Path Length
                  <ArrowDownUp className="w-3 h-3" />
                </button>
              </th>
              {visibleColumns.map((col) => (
                <th key={col} className="py-2.5 px-3 whitespace-nowrap text-right font-mono">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filteredPoints.length === 0 ? (
              <tr>
                <td
                  colSpan={4 + visibleColumns.length}
                  className="py-10 text-center text-slate-500"
                >
                  No observations match the active filter.
                </td>
              </tr>
            ) : (
              filteredPoints.slice(0, 150).map((pt) => {
                const isSelected = pt.index === selectedIndex;
                return (
                  <tr
                    key={pt.index}
                    onClick={() => onSelectPoint(pt)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/80'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      #{pt.index}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          pt.isAnomaly ? 'text-rose-700' : 'text-slate-700'
                        }`}
                      >
                        {pt.isAnomaly ? '▲ Anomaly (-1)' : '● Normal (1)'}
                      </span>
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap font-medium ${
                        pt.anomalyScore < 0 ? 'text-rose-700' : 'text-slate-800'
                      }`}
                    >
                      {pt.anomalyScore.toFixed(4)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {pt.meanPathLength.toFixed(2)}
                    </td>
                    {visibleColumns.map((col) => {
                      const val = pt.values[col];
                      const isNumeric = typeof val === 'number';
                      return (
                        <td
                          key={col}
                          className={`py-2 px-3 whitespace-nowrap ${
                            isNumeric
                              ? 'text-right font-mono tabular-nums text-slate-800'
                              : 'text-right text-slate-600'
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredPoints.length > 150 && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
          Showing top 150 of {filteredPoints.length} filtered rows. Export CSV for the full scored dataset.
        </div>
      )}
    </div>
  );
}
