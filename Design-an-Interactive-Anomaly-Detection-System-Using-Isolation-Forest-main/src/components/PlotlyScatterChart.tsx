import { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';
import type { DetectionPoint, DetectionResponse } from '../types/anomaly';

export type ChartViewMode = '2d' | '3d' | 'histogram';

interface PlotlyScatterChartProps {
  result: DetectionResponse;
  viewMode: ChartViewMode;
  showContour: boolean;
  selectedIndex: number | null;
  onSelectPoint: (point: DetectionPoint | null) => void;
}

export function PlotlyScatterChart({
  result,
  viewMode,
  showContour,
  selectedIndex,
  onSelectPoint,
}: PlotlyScatterChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectPoint);
  onSelectRef.current = onSelectPoint;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const normalPoints = result.points.filter((p) => !p.isAnomaly);
    const anomalyPoints = result.points.filter((p) => p.isAnomaly);
    const selectedPoint =
      selectedIndex !== null ? result.points.find((p) => p.index === selectedIndex) ?? null : null;

    const buildHoverText = (pt: DetectionPoint) => {
      const featureLines = result.featuresUsed
        .slice(0, 5)
        .map((col) => `${col}: <b>${pt.values[col]}</b>`)
        .join('<br>');
      return [
        `<b>Row #${pt.index}</b> · ${pt.isAnomaly ? 'Anomaly (-1)' : 'Normal (1)'}`,
        `Decision Score: <b>${pt.anomalyScore.toFixed(4)}</b>`,
        `Avg Path Length: <b>${pt.meanPathLength.toFixed(2)}</b>`,
        featureLines,
      ].join('<br>');
    };

    const traces: Plotly.Data[] = [];
    let layout: Partial<Plotly.Layout>;

    const baseFont = {
      family: '"DM Sans", system-ui, sans-serif',
      color: '#0F172A',
      size: 12,
    };

    if (viewMode === 'histogram') {
      traces.push({
        type: 'histogram',
        name: 'Normal (1)',
        x: normalPoints.map((p) => p.anomalyScore),
        marker: {
          color: 'rgba(37, 99, 235, 0.72)',
          line: { color: '#1D4ED8', width: 1 },
        },
        nbinsx: 28,
        hovertemplate: 'Score: %{x:.3f}<br>Normal Count: %{y}<extra></extra>',
      } as Plotly.Data);

      traces.push({
        type: 'histogram',
        name: 'Anomaly (-1)',
        x: anomalyPoints.map((p) => p.anomalyScore),
        marker: {
          color: 'rgba(225, 29, 72, 0.82)',
          line: { color: '#BE123C', width: 1 },
        },
        nbinsx: 28,
        hovertemplate: 'Score: %{x:.3f}<br>Anomaly Count: %{y}<extra></extra>',
      } as Plotly.Data);

      layout = {
        font: baseFont,
        barmode: 'overlay',
        paper_bgcolor: '#FFFFFF',
        plot_bgcolor: '#F8FAFC',
        margin: { l: 58, r: 24, t: 24, b: 54 },
        xaxis: {
          title: { text: 'Isolation Forest Decision Score (Negative = Anomaly)', standoff: 10 },
          gridcolor: '#E2E8F0',
          zerolinecolor: '#94A3B8',
          tickfont: { family: '"IBM Plex Mono", monospace', size: 11 },
        },
        yaxis: {
          title: { text: 'Observation Count', standoff: 8 },
          gridcolor: '#E2E8F0',
          tickfont: { family: '"IBM Plex Mono", monospace', size: 11 },
        },
        shapes: [
          {
            type: 'line',
            x0: 0,
            x1: 0,
            y0: 0,
            y1: 1,
            yref: 'paper',
            line: { color: '#E11D48', width: 2, dash: 'dash' },
          },
        ],
        annotations: [
          {
            x: 0,
            y: 0.96,
            yref: 'paper',
            xanchor: 'left',
            xshift: 6,
            text: 'Threshold (0.0)',
            showarrow: false,
            font: { family: '"IBM Plex Mono", monospace', size: 11, color: '#BE123C' },
            bgcolor: 'rgba(255,255,255,0.88)',
          },
        ],
        legend: {
          orientation: 'h',
          y: 1.08,
          x: 0,
          bgcolor: 'rgba(255,255,255,0)',
        },
      };
    } else if (viewMode === '3d' && result.zColumn) {
      const zCol = result.zColumn;

      traces.push({
        type: 'scatter3d',
        mode: 'markers',
        name: `Normal (${normalPoints.length})`,
        x: normalPoints.map((p) => Number(p.values[result.xColumn])),
        y: normalPoints.map((p) => Number(p.values[result.yColumn])),
        z: normalPoints.map((p) => Number(p.values[zCol])),
        customdata: normalPoints.map((p) => p.index),
        text: normalPoints.map(buildHoverText),
        hovertemplate: '%{text}<extra></extra>',
        marker: {
          size: 4.5,
          symbol: 'circle',
          color: '#2563EB',
          opacity: 0.68,
          line: { color: '#FFFFFF', width: 0.5 },
        },
      } as Plotly.Data);

      traces.push({
        type: 'scatter3d',
        mode: 'markers',
        name: `Anomaly (${anomalyPoints.length})`,
        x: anomalyPoints.map((p) => Number(p.values[result.xColumn])),
        y: anomalyPoints.map((p) => Number(p.values[result.yColumn])),
        z: anomalyPoints.map((p) => Number(p.values[zCol])),
        customdata: anomalyPoints.map((p) => p.index),
        text: anomalyPoints.map(buildHoverText),
        hovertemplate: '%{text}<extra></extra>',
        marker: {
          size: 7.5,
          symbol: 'diamond',
          color: '#E11D48',
          opacity: 0.95,
          line: { color: '#FFFFFF', width: 1 },
        },
      } as Plotly.Data);

      if (selectedPoint) {
        traces.push({
          type: 'scatter3d',
          mode: 'markers',
          name: `Selected (#${selectedPoint.index})`,
          x: [Number(selectedPoint.values[result.xColumn])],
          y: [Number(selectedPoint.values[result.yColumn])],
          z: [Number(selectedPoint.values[zCol])],
          customdata: [selectedPoint.index],
          text: [buildHoverText(selectedPoint)],
          hovertemplate: '%{text}<extra></extra>',
          marker: {
            size: 11,
            symbol: 'circle-open',
            color: '#0F172A',
            line: { color: '#0F172A', width: 2 },
          },
        } as Plotly.Data);
      }

      layout = {
        font: baseFont,
        paper_bgcolor: '#FFFFFF',
        margin: { l: 0, r: 0, t: 16, b: 0 },
        scene: {
          bgcolor: '#F8FAFC',
          xaxis: { title: { text: result.xColumn }, gridcolor: '#E2E8F0' },
          yaxis: { title: { text: result.yColumn }, gridcolor: '#E2E8F0' },
          zaxis: { title: { text: zCol }, gridcolor: '#E2E8F0' },
        },
        legend: {
          orientation: 'h',
          y: 1.02,
          x: 0.02,
          bgcolor: 'rgba(255,255,255,0.85)',
        },
      };
    } else {
      // 2D Scatter + Optional Decision Boundary Contour
      if (showContour && result.contour) {
        traces.push({
          type: 'contour',
          name: 'Decision Boundary',
          x: result.contour.x,
          y: result.contour.y,
          z: result.contour.z,
          colorscale: [
            [0.0, 'rgba(225, 29, 72, 0.22)'],
            [0.45, 'rgba(251, 113, 133, 0.12)'],
            [0.5, 'rgba(248, 250, 252, 0.04)'],
            [0.75, 'rgba(147, 197, 253, 0.12)'],
            [1.0, 'rgba(37, 99, 235, 0.18)'],
          ],
          zmid: 0,
          showscale: false,
          contours: {
            coloring: 'heatmap',
            showlines: true,
            start: -0.25,
            end: 0.25,
            size: 0.05,
          },
          line: {
            color: 'rgba(100, 116, 139, 0.35)',
            width: 1,
          },
          hoverinfo: 'skip',
        } as Plotly.Data);
      }

      traces.push({
        type: 'scattergl',
        mode: 'markers',
        name: `Normal (${normalPoints.length})`,
        x: normalPoints.map((p) => Number(p.values[result.xColumn])),
        y: normalPoints.map((p) => Number(p.values[result.yColumn])),
        customdata: normalPoints.map((p) => p.index),
        text: normalPoints.map(buildHoverText),
        hovertemplate: '%{text}<extra></extra>',
        marker: {
          size: 8,
          symbol: 'circle',
          color: 'rgba(37, 99, 235, 0.72)',
          line: { color: '#FFFFFF', width: 1 },
        },
      } as Plotly.Data);

      traces.push({
        type: 'scattergl',
        mode: 'markers',
        name: `Anomaly (${anomalyPoints.length})`,
        x: anomalyPoints.map((p) => Number(p.values[result.xColumn])),
        y: anomalyPoints.map((p) => Number(p.values[result.yColumn])),
        customdata: anomalyPoints.map((p) => p.index),
        text: anomalyPoints.map(buildHoverText),
        hovertemplate: '%{text}<extra></extra>',
        marker: {
          size: 11,
          symbol: 'diamond',
          color: '#E11D48',
          line: { color: '#FFFFFF', width: 1.25 },
        },
      } as Plotly.Data);

      if (selectedPoint) {
        traces.push({
          type: 'scatter',
          mode: 'markers',
          name: `Selected (#${selectedPoint.index})`,
          x: [Number(selectedPoint.values[result.xColumn])],
          y: [Number(selectedPoint.values[result.yColumn])],
          customdata: [selectedPoint.index],
          text: [buildHoverText(selectedPoint)],
          hovertemplate: '%{text}<extra></extra>',
          marker: {
            size: 18,
            symbol: 'circle-open',
            color: '#0F172A',
            line: { color: '#0F172A', width: 2.5 },
          },
        } as Plotly.Data);
      }

      layout = {
        font: baseFont,
        paper_bgcolor: '#FFFFFF',
        plot_bgcolor: '#F8FAFC',
        margin: { l: 64, r: 24, t: 28, b: 56 },
        hovermode: 'closest',
        xaxis: {
          title: { text: result.xColumn, standoff: 10 },
          gridcolor: '#E2E8F0',
          zerolinecolor: '#CBD5E1',
          tickfont: { family: '"IBM Plex Mono", monospace', size: 11 },
        },
        yaxis: {
          title: { text: result.yColumn, standoff: 10 },
          gridcolor: '#E2E8F0',
          zerolinecolor: '#CBD5E1',
          tickfont: { family: '"IBM Plex Mono", monospace', size: 11 },
        },
        legend: {
          orientation: 'h',
          y: 1.07,
          x: 0,
          bgcolor: 'rgba(255,255,255,0)',
        },
      };
    }

    const config: Partial<Plotly.Config> = {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['sendChartToCloud', 'autoScale2d'],
      toImageButtonOptions: {
        format: 'png',
        filename: `${result.datasetId}_isolation_forest`,
        height: 700,
        width: 1100,
        scale: 2,
      },
    };

    Plotly.react(el, traces, layout, config);

    const handleClick = (data: { points?: Array<{ customdata?: unknown }> }) => {
      const clickedIdx = data.points?.[0]?.customdata;
      if (typeof clickedIdx === 'number') {
        const match = result.points.find((p) => p.index === clickedIdx) ?? null;
        onSelectRef.current(match);
      }
    };

    const plotlyEl = el as unknown as {
      on?: (event: string, cb: (d: { points?: Array<{ customdata?: unknown }> }) => void) => void;
      removeAllListeners?: (event: string) => void;
    };
    plotlyEl.removeAllListeners?.('plotly_click');
    plotlyEl.on?.('plotly_click', handleClick);
  }, [result, viewMode, showContour, selectedIndex]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      Plotly.Plots.resize(el);
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      Plotly.purge(el);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full h-[460px] lg:h-[520px] cursor-crosshair"
      aria-label="Interactive Plotly Isolation Forest visualization"
    />
  );
}
