import type { DatasetSummary } from '../src/types/anomaly';

export interface BuiltinDataset {
  summary: DatasetSummary;
  rows: Record<string, number | string>[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number, mean = 0, std = 1): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

function round(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function buildCreditFraudDataset(): BuiltinDataset {
  const rng = mulberry32(101);
  const rows: Record<string, number | string>[] = [];

  // 310 normal cardholder transactions
  for (let i = 0; i < 310; i++) {
    const amount = Math.max(4, gaussian(rng, 68, 34));
    const velocity = Math.max(1, Math.round(gaussian(rng, 2.4, 1.1)));
    const distance = Math.max(0.2, Math.abs(gaussian(rng, 8.5, 6.2)));
    const riskIndex = round(Math.min(0.45, Math.max(0.02, gaussian(rng, 0.16, 0.06))), 3);
    rows.push({
      transaction_id: `TX-${1000 + i}`,
      amount_usd: round(amount, 2),
      tx_frequency_1h: velocity,
      merchant_distance_km: round(distance, 2),
      device_risk_index: riskIndex,
    });
  }

  // 20 anomalous transactions (card-testing bursts & stolen high-ticket foreign purchases)
  for (let i = 0; i < 20; i++) {
    const isBurst = i % 2 === 0;
    const amount = isBurst ? round(gaussian(rng, 420, 95), 2) : round(gaussian(rng, 690, 110), 2);
    const velocity = isBurst ? Math.round(gaussian(rng, 14, 2.5)) : Math.round(gaussian(rng, 9, 2));
    const distance = isBurst ? round(gaussian(rng, 85, 22), 2) : round(gaussian(rng, 130, 28), 2);
    const riskIndex = round(Math.min(0.99, Math.max(0.62, gaussian(rng, 0.82, 0.08))), 3);
    rows.push({
      transaction_id: `TX-${1310 + i}`,
      amount_usd: Math.max(180, amount),
      tx_frequency_1h: Math.max(6, velocity),
      merchant_distance_km: Math.max(35, distance),
      device_risk_index: riskIndex,
    });
  }

  return {
    summary: {
      id: 'credit-fraud',
      name: 'Credit Card Transactions',
      domain: 'Fraud Detection',
      description:
        '330 payment events capturing spend amount, hourly velocity, geolocation jump distance, and device risk score with card-testing & high-value anomalies.',
      rowCount: rows.length,
      numericColumns: ['amount_usd', 'tx_frequency_1h', 'merchant_distance_km', 'device_risk_index'],
      allColumns: ['transaction_id', 'amount_usd', 'tx_frequency_1h', 'merchant_distance_km', 'device_risk_index'],
      defaultX: 'amount_usd',
      defaultY: 'merchant_distance_km',
      defaultZ: 'tx_frequency_1h',
    },
    rows,
  };
}

function buildServerTelemetryDataset(): BuiltinDataset {
  const rng = mulberry32(202);
  const rows: Record<string, number | string>[] = [];

  for (let i = 0; i < 325; i++) {
    const cpu = Math.min(82, Math.max(8, gaussian(rng, 38, 12)));
    const latency = Math.max(12, 18 + cpu * 0.85 + gaussian(rng, 0, 9));
    const memory = Math.min(78, Math.max(22, 28 + cpu * 0.55 + gaussian(rng, 0, 7)));
    const packetErrors = Math.max(0, round(Math.abs(gaussian(rng, 0.12, 0.08)), 3));
    rows.push({
      node_sample: `SRV-${2000 + i}`,
      cpu_utilization_pct: round(cpu, 2),
      response_latency_ms: round(latency, 1),
      memory_pressure_pct: round(memory, 2),
      packet_error_pct: packetErrors,
    });
  }

  for (let i = 0; i < 22; i++) {
    const mode = i % 3;
    const cpu = mode === 0 ? gaussian(rng, 94, 3.5) : mode === 1 ? gaussian(rng, 21, 5) : gaussian(rng, 88, 5);
    const latency = mode === 0 ? gaussian(rng, 310, 45) : mode === 1 ? gaussian(rng, 270, 40) : gaussian(rng, 195, 30);
    const memory = mode === 2 ? gaussian(rng, 95, 2.5) : gaussian(rng, 82, 6);
    const packetErrors = round(Math.max(0.8, gaussian(rng, 2.6, 0.7)), 3);
    rows.push({
      node_sample: `SRV-${2325 + i}`,
      cpu_utilization_pct: round(Math.min(99.5, Math.max(5, cpu)), 2),
      response_latency_ms: round(Math.max(120, latency), 1),
      memory_pressure_pct: round(Math.min(99.2, Math.max(40, memory)), 2),
      packet_error_pct: packetErrors,
    });
  }

  return {
    summary: {
      id: 'server-telemetry',
      name: 'Server & Network Telemetry',
      domain: 'Network Security',
      description:
        '347 cluster node intervals tracking CPU load, API response latency, memory pressure, and packet drops with DDoS and memory-saturation faults.',
      rowCount: rows.length,
      numericColumns: ['cpu_utilization_pct', 'response_latency_ms', 'memory_pressure_pct', 'packet_error_pct'],
      allColumns: ['node_sample', 'cpu_utilization_pct', 'response_latency_ms', 'memory_pressure_pct', 'packet_error_pct'],
      defaultX: 'cpu_utilization_pct',
      defaultY: 'response_latency_ms',
      defaultZ: 'memory_pressure_pct',
    },
    rows,
  };
}

function buildBearingVibrationDataset(): BuiltinDataset {
  const rng = mulberry32(303);
  const rows: Record<string, number | string>[] = [];

  for (let i = 0; i < 290; i++) {
    const rpm = gaussian(rng, 2400, 140);
    const vibration = Math.max(0.4, 1.1 + (rpm - 2000) * 0.0012 + gaussian(rng, 0, 0.28));
    const temp = 44 + (rpm - 2000) * 0.012 + gaussian(rng, 0, 2.4);
    const acoustic = 61 + vibration * 3.1 + gaussian(rng, 0, 1.8);
    rows.push({
      cycle_id: `CNC-${3000 + i}`,
      spindle_rpm: round(rpm, 0),
      vibration_mm_s: round(vibration, 3),
      bearing_temp_c: round(temp, 2),
      acoustic_db: round(acoustic, 2),
    });
  }

  for (let i = 0; i < 18; i++) {
    const rpm = i % 2 === 0 ? gaussian(rng, 2920, 110) : gaussian(rng, 1780, 95);
    const vibration = gaussian(rng, 4.4, 0.75);
    const temp = gaussian(rng, 76, 5.5);
    const acoustic = gaussian(rng, 84, 3.8);
    rows.push({
      cycle_id: `CNC-${3290 + i}`,
      spindle_rpm: round(rpm, 0),
      vibration_mm_s: round(Math.max(2.6, vibration), 3),
      bearing_temp_c: round(temp, 2),
      acoustic_db: round(acoustic, 2),
    });
  }

  return {
    summary: {
      id: 'bearing-vibration',
      name: 'CNC Bearing Vibration',
      domain: 'Quality Control',
      description:
        '308 machining inspection cycles measuring spindle speed, RMS vibration, bearing temperature, and acoustic emissions with tool-wear fractures.',
      rowCount: rows.length,
      numericColumns: ['spindle_rpm', 'vibration_mm_s', 'bearing_temp_c', 'acoustic_db'],
      allColumns: ['cycle_id', 'spindle_rpm', 'vibration_mm_s', 'bearing_temp_c', 'acoustic_db'],
      defaultX: 'spindle_rpm',
      defaultY: 'vibration_mm_s',
      defaultZ: 'bearing_temp_c',
    },
    rows,
  };
}

function buildSyntheticClustersDataset(): BuiltinDataset {
  const rng = mulberry32(404);
  const rows: Record<string, number | string>[] = [];

  // Cluster A centered at (-3, -2, 1)
  for (let i = 0; i < 150; i++) {
    rows.push({
      point_id: `P-${i + 1}`,
      feature_x: round(gaussian(rng, -3.0, 0.85), 3),
      feature_y: round(gaussian(rng, -2.0, 0.85), 3),
      feature_z: round(gaussian(rng, 1.0, 0.7), 3),
    });
  }

  // Cluster B centered at (3.2, 2.8, -1.2)
  for (let i = 0; i < 150; i++) {
    rows.push({
      point_id: `P-${151 + i}`,
      feature_x: round(gaussian(rng, 3.2, 0.9), 3),
      feature_y: round(gaussian(rng, 2.8, 0.85), 3),
      feature_z: round(gaussian(rng, -1.2, 0.75), 3),
    });
  }

  // 24 dispersed geometric outliers
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 + rng() * 0.25;
    const radius = 6.2 + rng() * 2.8;
    rows.push({
      point_id: `P-${301 + i}`,
      feature_x: round(Math.cos(angle) * radius, 3),
      feature_y: round(Math.sin(angle) * radius, 3),
      feature_z: round((rng() - 0.5) * 9, 3),
    });
  }

  return {
    summary: {
      id: 'synthetic-clusters',
      name: 'Bimodal Clusters & Outliers',
      domain: 'Geometric Benchmark',
      description:
        '324 observations across two dense Gaussian lobes surrounded by radial outliers—ideal for inspecting non-linear isolation contours.',
      rowCount: rows.length,
      numericColumns: ['feature_x', 'feature_y', 'feature_z'],
      allColumns: ['point_id', 'feature_x', 'feature_y', 'feature_z'],
      defaultX: 'feature_x',
      defaultY: 'feature_y',
      defaultZ: 'feature_z',
    },
    rows,
  };
}

export const BUILTIN_DATASETS: Record<string, BuiltinDataset> = {
  'credit-fraud': buildCreditFraudDataset(),
  'server-telemetry': buildServerTelemetryDataset(),
  'bearing-vibration': buildBearingVibrationDataset(),
  'synthetic-clusters': buildSyntheticClustersDataset(),
};

export function datasetToCsv(dataset: BuiltinDataset): string {
  const cols = dataset.summary.allColumns;
  const header = cols.join(',');
  const lines = dataset.rows.map((row) =>
    cols
      .map((col) => {
        const val = String(row[col] ?? '');
        return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
      })
      .join(',')
  );
  return [header, ...lines].join('\n');
}
