import express from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { BUILTIN_DATASETS, datasetToCsv } from './server/datasets.ts';
import { fitPredictIsolationForest } from './server/isolationForest.ts';
import type { ContourGrid, DetectionPoint, DetectionResponse } from './src/types/anomaly.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function parseCsvRows(csvText: string): {
  columns: string[];
  rows: Record<string, string | number>[];
} {
  const trimmed = csvText.trim();
  if (!trimmed) {
    throw new Error('Uploaded CSV file is empty.');
  }

  const records = parse(trimmed, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  if (!records || records.length === 0) {
    throw new Error('CSV must include a header row and at least 5 data rows.');
  }

  const columns = Object.keys(records[0]).filter((c) => c.trim().length > 0);
  const parsedRows = records.map((rec) => {
    const out: Record<string, string | number> = {};
    for (const col of columns) {
      const raw = rec[col] ?? '';
      const num = Number(raw);
      out[col] = raw !== '' && Number.isFinite(num) ? num : raw;
    }
    return out;
  });

  return { columns, rows: parsedRows };
}

function detectNumericColumns(
  columns: string[],
  rows: Record<string, string | number>[]
): string[] {
  return columns.filter((col) => {
    let validCount = 0;
    for (const row of rows) {
      if (typeof row[col] === 'number' && Number.isFinite(row[col])) {
        validCount++;
      }
    }
    return validCount >= Math.max(5, Math.floor(rows.length * 0.7));
  });
}

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', engine: 'isolation-forest' });
});

app.get('/api/datasets', (_req, res) => {
  const summaries = Object.values(BUILTIN_DATASETS).map((d) => d.summary);
  res.json({ datasets: summaries });
});

app.get('/api/datasets/:id/csv', (req, res) => {
  const dataset = BUILTIN_DATASETS[req.params.id];
  if (!dataset) {
    res.status(404).json({ error: 'Dataset not found' });
    return;
  }
  const csv = datasetToCsv(dataset);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${dataset.summary.id}.csv"`);
  res.send(csv);
});

app.post('/api/detect', upload.single('file'), (req, res) => {
  const startedAt = performance.now();
  try {
    const body = req.body ?? {};
    let datasetId = String(body.datasetId || 'uploaded-csv');
    let datasetName = String(body.datasetName || 'Uploaded Dataset');
    let allColumns: string[] = [];
    let rawRows: Record<string, number | string>[] = [];
    let defaultX: string | undefined;
    let defaultY: string | undefined;
    let defaultZ: string | undefined;

    if (req.file) {
      const csvText = req.file.buffer.toString('utf-8');
      const parsed = parseCsvRows(csvText);
      allColumns = parsed.columns;
      rawRows = parsed.rows;
      datasetId = 'uploaded-csv';
      datasetName = req.file.originalname.replace(/\.csv$/i, '') || 'Uploaded CSV';
    } else if (typeof body.csvText === 'string' && body.csvText.trim().length > 0) {
      const parsed = parseCsvRows(body.csvText);
      allColumns = parsed.columns;
      rawRows = parsed.rows;
      datasetId = body.datasetId || 'uploaded-csv';
      datasetName = body.datasetName || 'Uploaded CSV';
    } else {
      const requestedId = String(body.datasetId || 'credit-fraud');
      const builtin = BUILTIN_DATASETS[requestedId];
      if (!builtin) {
        res.status(400).json({ error: `Unknown datasetId "${requestedId}".` });
        return;
      }
      datasetId = builtin.summary.id;
      datasetName = builtin.summary.name;
      allColumns = builtin.summary.allColumns;
      rawRows = builtin.rows;
      defaultX = builtin.summary.defaultX;
      defaultY = builtin.summary.defaultY;
      defaultZ = builtin.summary.defaultZ;
    }

    const numericColumns = detectNumericColumns(allColumns, rawRows);
    if (numericColumns.length < 2) {
      res.status(400).json({
        error:
          'At least 2 numeric columns are required to run Isolation Forest and plot 2D scatter coordinates.',
      });
      return;
    }

    // Parse feature selection
    let requestedFeatures: string[] = [];
    if (Array.isArray(body.features)) {
      requestedFeatures = body.features.filter((f: unknown) => typeof f === 'string');
    } else if (typeof body.features === 'string' && body.features.trim().length > 0) {
      try {
        const parsedFeatures = JSON.parse(body.features);
        if (Array.isArray(parsedFeatures)) {
          requestedFeatures = parsedFeatures;
        }
      } catch {
        requestedFeatures = body.features.split(',').map((s: string) => s.trim());
      }
    }

    let featuresUsed = requestedFeatures.filter((f) => numericColumns.includes(f));
    if (featuresUsed.length === 0) {
      featuresUsed = [...numericColumns];
    }

    const xColumn =
      typeof body.xColumn === 'string' && numericColumns.includes(body.xColumn)
        ? body.xColumn
        : defaultX && numericColumns.includes(defaultX)
          ? defaultX
          : numericColumns[0];

    const yColumn =
      typeof body.yColumn === 'string' && numericColumns.includes(body.yColumn)
        ? body.yColumn
        : defaultY && numericColumns.includes(defaultY)
          ? defaultY
          : numericColumns[1] ?? numericColumns[0];

    const zColumn =
      typeof body.zColumn === 'string' && numericColumns.includes(body.zColumn)
        ? body.zColumn
        : defaultZ && numericColumns.includes(defaultZ)
          ? defaultZ
          : numericColumns[2];

    // Ensure xColumn & yColumn are included if user accidentally unchecked both
    const modelColumns = Array.from(new Set(featuresUsed));
    const requiredColsForFiltering = Array.from(new Set([...modelColumns, xColumn, yColumn]));

    const validRows: { originalIndex: number; row: Record<string, number | string> }[] = [];
    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const hasAllNumeric = requiredColsForFiltering.every(
        (col) => typeof row[col] === 'number' && Number.isFinite(row[col])
      );
      if (hasAllNumeric) {
        validRows.push({ originalIndex: i + 1, row });
      }
    }

    const droppedRows = rawRows.length - validRows.length;
    if (validRows.length < 5) {
      res.status(400).json({
        error: `Only ${validRows.length} valid numeric rows remain after filtering missing values. At least 5 valid rows are needed.`,
      });
      return;
    }

    const matrix = validRows.map(({ row }) =>
      modelColumns.map((col) => Number(row[col]))
    );

    // Hyperparameters
    const rawContamination = body.contamination;
    const contamination: number | 'auto' =
      rawContamination === 'auto' || rawContamination === undefined || rawContamination === ''
        ? 'auto'
        : Math.max(0.005, Math.min(0.49, Number(rawContamination)));

    const nEstimators = Math.max(
      10,
      Math.min(500, Math.round(Number(body.nEstimators ?? body.n_estimators ?? 100) || 100))
    );

    const rawMaxSamples = body.maxSamples ?? body.max_samples;
    const maxSamples: number | 'auto' =
      rawMaxSamples === 'auto' || rawMaxSamples === undefined || rawMaxSamples === ''
        ? 'auto'
        : Math.max(16, Math.min(validRows.length, Math.round(Number(rawMaxSamples) || 256)));

    const randomState = Number.isFinite(Number(body.randomState ?? body.random_state))
      ? Math.round(Number(body.randomState ?? body.random_state))
      : 42;

    const result = fitPredictIsolationForest(matrix, {
      contamination,
      nEstimators,
      maxSamples,
      randomState,
    });

    const points: DetectionPoint[] = validRows.map(({ originalIndex, row }, i) => ({
      index: originalIndex,
      values: row,
      anomalyScore: Number(result.decisionScores[i].toFixed(5)),
      rawScore: Number(result.rawScores[i].toFixed(5)),
      normalizedRisk: Number(result.normalizedRisks[i].toFixed(5)),
      meanPathLength: Number(result.meanPathLengths[i].toFixed(3)),
      label: result.labels[i],
      isAnomaly: result.labels[i] === -1,
    }));

    const anomalyCount = points.filter((p) => p.isAnomaly).length;
    const normalCount = points.length - anomalyCount;
    const scores = points.map((p) => p.anomalyScore);
    const meanScore = scores.reduce((a, b) => a + b, 0) / scores.length;
    const minScore = Math.min(...scores);
    const maxScore = Math.max(...scores);

    // Optional 2D decision boundary contour over (xColumn, yColumn)
    let contour: ContourGrid | undefined;
    const includeContour = body.includeContour === true || body.includeContour === 'true';
    if (includeContour && xColumn !== yColumn) {
      const xVals = validRows.map((v) => Number(v.row[xColumn]));
      const yVals = validRows.map((v) => Number(v.row[yColumn]));
      const xMin = Math.min(...xVals);
      const xMax = Math.max(...xVals);
      const yMin = Math.min(...yVals);
      const yMax = Math.max(...yVals);
      const dx = xMax - xMin || 1;
      const dy = yMax - yMin || 1;
      const padX = dx * 0.08;
      const padY = dy * 0.08;

      const gridSize = 34;
      const gridX: number[] = [];
      const gridY: number[] = [];
      for (let g = 0; g < gridSize; g++) {
        gridX.push(xMin - padX + (g / (gridSize - 1)) * (dx + 2 * padX));
        gridY.push(yMin - padY + (g / (gridSize - 1)) * (dy + 2 * padY));
      }

      // Base vector filled with medians for features other than xColumn and yColumn
      const baseVector = modelColumns.map((col) =>
        median(validRows.map((v) => Number(v.row[col])))
      );
      const xIdx = modelColumns.indexOf(xColumn);
      const yIdx = modelColumns.indexOf(yColumn);

      const gridZ: number[][] = [];
      for (let yi = 0; yi < gridSize; yi++) {
        const rowZ: number[] = [];
        for (let xi = 0; xi < gridSize; xi++) {
          const probe = [...baseVector];
          if (xIdx >= 0) probe[xIdx] = gridX[xi];
          if (yIdx >= 0) probe[yIdx] = gridY[yi];
          const scored = result.scorePoint(probe);
          rowZ.push(Number(scored.decisionScore.toFixed(4)));
        }
        gridZ.push(rowZ);
      }
      contour = { x: gridX, y: gridY, z: gridZ };
    }

    const response: DetectionResponse = {
      datasetId,
      datasetName,
      rowCount: points.length,
      droppedRows,
      anomalyCount,
      normalCount,
      contaminationUsed: contamination,
      effectiveContamination: Number((anomalyCount / points.length).toFixed(4)),
      nEstimators,
      maxSamplesUsed: result.maxSamplesUsed,
      randomState,
      thresholdScore: Number(result.offset.toFixed(5)),
      meanScore: Number(meanScore.toFixed(5)),
      minScore: Number(minScore.toFixed(5)),
      maxScore: Number(maxScore.toFixed(5)),
      executionMs: Number((performance.now() - startedAt).toFixed(2)),
      numericColumns,
      allColumns,
      featuresUsed: modelColumns,
      xColumn,
      yColumn,
      zColumn,
      points,
      contour,
    };

    res.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process anomaly detection.';
    res.status(400).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const fallbackDistPath = path.resolve(__dirname);
    const staticDir = fs.existsSync(path.join(distPath, 'index.html'))
      ? distPath
      : fallbackDistPath;
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IsoForest Lab server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
