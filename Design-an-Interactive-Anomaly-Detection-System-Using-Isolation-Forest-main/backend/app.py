"""
Flask + scikit-learn Isolation Forest API service.
Implements the identical /api/detect and /api/datasets contract used by the
React + Plotly.js front-end so the app can be deployed directly with Gunicorn/Docker.
"""

from __future__ import annotations

import io
import json
import os
import time
from typing import Any

import numpy as np
import pandas as pd
from flask import Flask, Response, jsonify, request, send_from_directory
from flask_cors import CORS
from sklearn.ensemble import IsolationForest

DIST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "dist"))

app = Flask(__name__, static_folder=DIST_DIR, static_url_path="")
CORS(app)


def _generate_builtin_datasets() -> dict[str, dict[str, Any]]:
    rng_fraud = np.random.default_rng(101)
    n_norm = 310
    n_anom = 20
    fraud_norm = pd.DataFrame(
        {
            "transaction_id": [f"TX-{1000 + i}" for i in range(n_norm)],
            "amount_usd": np.round(np.maximum(4, rng_fraud.normal(68, 34, n_norm)), 2),
            "tx_frequency_1h": np.maximum(1, np.round(rng_fraud.normal(2.4, 1.1, n_norm))).astype(int),
            "merchant_distance_km": np.round(np.maximum(0.2, np.abs(rng_fraud.normal(8.5, 6.2, n_norm))), 2),
            "device_risk_index": np.round(np.clip(rng_fraud.normal(0.16, 0.06, n_norm), 0.02, 0.45), 3),
        }
    )
    fraud_anom = pd.DataFrame(
        {
            "transaction_id": [f"TX-{1310 + i}" for i in range(n_anom)],
            "amount_usd": np.round(np.maximum(180, rng_fraud.normal(540, 130, n_anom)), 2),
            "tx_frequency_1h": np.maximum(6, np.round(rng_fraud.normal(12, 2.5, n_anom))).astype(int),
            "merchant_distance_km": np.round(np.maximum(35, rng_fraud.normal(105, 28, n_anom)), 2),
            "device_risk_index": np.round(np.clip(rng_fraud.normal(0.82, 0.08, n_anom), 0.62, 0.99), 3),
        }
    )
    credit_df = pd.concat([fraud_norm, fraud_anom], ignore_index=True)

    rng_srv = np.random.default_rng(202)
    cpu_n = np.clip(rng_srv.normal(38, 12, 325), 8, 82)
    srv_norm = pd.DataFrame(
        {
            "node_sample": [f"SRV-{2000 + i}" for i in range(325)],
            "cpu_utilization_pct": np.round(cpu_n, 2),
            "response_latency_ms": np.round(np.maximum(12, 18 + cpu_n * 0.85 + rng_srv.normal(0, 9, 325)), 1),
            "memory_pressure_pct": np.round(np.clip(28 + cpu_n * 0.55 + rng_srv.normal(0, 7, 325), 22, 78), 2),
            "packet_error_pct": np.round(np.abs(rng_srv.normal(0.12, 0.08, 325)), 3),
        }
    )
    srv_anom = pd.DataFrame(
        {
            "node_sample": [f"SRV-{2325 + i}" for i in range(22)],
            "cpu_utilization_pct": np.round(np.clip(rng_srv.normal(90, 8, 22), 15, 99.5), 2),
            "response_latency_ms": np.round(np.maximum(120, rng_srv.normal(260, 45, 22)), 1),
            "memory_pressure_pct": np.round(np.clip(rng_srv.normal(89, 6, 22), 40, 99.2), 2),
            "packet_error_pct": np.round(np.maximum(0.8, rng_srv.normal(2.6, 0.7, 22)), 3),
        }
    )
    server_df = pd.concat([srv_norm, srv_anom], ignore_index=True)

    rng_cnc = np.random.default_rng(303)
    rpm_n = rng_cnc.normal(2400, 140, 290)
    vib_n = np.maximum(0.4, 1.1 + (rpm_n - 2000) * 0.0012 + rng_cnc.normal(0, 0.28, 290))
    cnc_norm = pd.DataFrame(
        {
            "cycle_id": [f"CNC-{3000 + i}" for i in range(290)],
            "spindle_rpm": np.round(rpm_n, 0),
            "vibration_mm_s": np.round(vib_n, 3),
            "bearing_temp_c": np.round(44 + (rpm_n - 2000) * 0.012 + rng_cnc.normal(0, 2.4, 290), 2),
            "acoustic_db": np.round(61 + vib_n * 3.1 + rng_cnc.normal(0, 1.8, 290), 2),
        }
    )
    cnc_anom = pd.DataFrame(
        {
            "cycle_id": [f"CNC-{3290 + i}" for i in range(18)],
            "spindle_rpm": np.round(rng_cnc.choice([1780, 2920], 18) + rng_cnc.normal(0, 95, 18), 0),
            "vibration_mm_s": np.round(np.maximum(2.6, rng_cnc.normal(4.4, 0.75, 18)), 3),
            "bearing_temp_c": np.round(rng_cnc.normal(76, 5.5, 18), 2),
            "acoustic_db": np.round(rng_cnc.normal(84, 3.8, 18), 2),
        }
    )
    cnc_df = pd.concat([cnc_norm, cnc_anom], ignore_index=True)

    rng_syn = np.random.default_rng(404)
    c1 = pd.DataFrame(
        {
            "point_id": [f"P-{i + 1}" for i in range(150)],
            "feature_x": np.round(rng_syn.normal(-3.0, 0.85, 150), 3),
            "feature_y": np.round(rng_syn.normal(-2.0, 0.85, 150), 3),
            "feature_z": np.round(rng_syn.normal(1.0, 0.7, 150), 3),
        }
    )
    c2 = pd.DataFrame(
        {
            "point_id": [f"P-{151 + i}" for i in range(150)],
            "feature_x": np.round(rng_syn.normal(3.2, 0.9, 150), 3),
            "feature_y": np.round(rng_syn.normal(2.8, 0.85, 150), 3),
            "feature_z": np.round(rng_syn.normal(-1.2, 0.75, 150), 3),
        }
    )
    angles = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    radii = 6.2 + rng_syn.uniform(0, 2.8, 24)
    c_out = pd.DataFrame(
        {
            "point_id": [f"P-{301 + i}" for i in range(24)],
            "feature_x": np.round(np.cos(angles) * radii, 3),
            "feature_y": np.round(np.sin(angles) * radii, 3),
            "feature_z": np.round(rng_syn.uniform(-4.5, 4.5, 24), 3),
        }
    )
    syn_df = pd.concat([c1, c2, c_out], ignore_index=True)

    return {
        "credit-fraud": {
            "summary": {
                "id": "credit-fraud",
                "name": "Credit Card Transactions",
                "domain": "Fraud Detection",
                "description": "330 payment events with card-testing & high-value anomalies.",
                "rowCount": len(credit_df),
                "numericColumns": ["amount_usd", "tx_frequency_1h", "merchant_distance_km", "device_risk_index"],
                "allColumns": list(credit_df.columns),
                "defaultX": "amount_usd",
                "defaultY": "merchant_distance_km",
                "defaultZ": "tx_frequency_1h",
            },
            "df": credit_df,
        },
        "server-telemetry": {
            "summary": {
                "id": "server-telemetry",
                "name": "Server & Network Telemetry",
                "domain": "Network Security",
                "description": "347 cluster node intervals with DDoS and memory-saturation faults.",
                "rowCount": len(server_df),
                "numericColumns": ["cpu_utilization_pct", "response_latency_ms", "memory_pressure_pct", "packet_error_pct"],
                "allColumns": list(server_df.columns),
                "defaultX": "cpu_utilization_pct",
                "defaultY": "response_latency_ms",
                "defaultZ": "memory_pressure_pct",
            },
            "df": server_df,
        },
        "bearing-vibration": {
            "summary": {
                "id": "bearing-vibration",
                "name": "CNC Bearing Vibration",
                "domain": "Quality Control",
                "description": "308 machining cycles measuring spindle speed, vibration, and temperature.",
                "rowCount": len(cnc_df),
                "numericColumns": ["spindle_rpm", "vibration_mm_s", "bearing_temp_c", "acoustic_db"],
                "allColumns": list(cnc_df.columns),
                "defaultX": "spindle_rpm",
                "defaultY": "vibration_mm_s",
                "defaultZ": "bearing_temp_c",
            },
            "df": cnc_df,
        },
        "synthetic-clusters": {
            "summary": {
                "id": "synthetic-clusters",
                "name": "Bimodal Clusters & Outliers",
                "domain": "Geometric Benchmark",
                "description": "324 observations across two Gaussian lobes surrounded by radial outliers.",
                "rowCount": len(syn_df),
                "numericColumns": ["feature_x", "feature_y", "feature_z"],
                "allColumns": list(syn_df.columns),
                "defaultX": "feature_x",
                "defaultY": "feature_y",
                "defaultZ": "feature_z",
            },
            "df": syn_df,
        },
    }


BUILTIN_DATASETS = _generate_builtin_datasets()


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "engine": "scikit-learn-isolation-forest"})


@app.route("/api/datasets", methods=["GET"])
def list_datasets():
    return jsonify({"datasets": [entry["summary"] for entry in BUILTIN_DATASETS.values()]})


@app.route("/api/datasets/<dataset_id>/csv", methods=["GET"])
def download_dataset_csv(dataset_id: str):
    entry = BUILTIN_DATASETS.get(dataset_id)
    if not entry:
        return jsonify({"error": "Dataset not found"}), 404
    csv_buf = entry["df"].to_csv(index=False)
    return Response(
        csv_buf,
        mimetype="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{dataset_id}.csv"'},
    )


@app.route("/api/detect", methods=["POST"])
def detect_anomalies():
    started = time.perf_counter()
    try:
        if request.content_type and "multipart/form-data" in request.content_type:
            payload = request.form.to_dict()
            uploaded_file = request.files.get("file")
        else:
            payload = request.get_json(silent=True) or {}
            uploaded_file = None

        dataset_id = str(payload.get("datasetId") or "uploaded-csv")
        dataset_name = str(payload.get("datasetName") or "Uploaded Dataset")
        default_x = default_y = default_z = None

        if uploaded_file is not None:
            raw_bytes = uploaded_file.read().decode("utf-8")
            df = pd.read_csv(io.StringIO(raw_bytes))
            dataset_id = "uploaded-csv"
            dataset_name = os.path.splitext(uploaded_file.filename or "Uploaded CSV")[0]
        elif isinstance(payload.get("csvText"), str) and payload["csvText"].strip():
            df = pd.read_csv(io.StringIO(payload["csvText"]))
        else:
            requested_id = str(payload.get("datasetId") or "credit-fraud")
            entry = BUILTIN_DATASETS.get(requested_id)
            if not entry:
                return jsonify({"error": f'Unknown datasetId "{requested_id}".'}), 400
            df = entry["df"].copy()
            dataset_id = entry["summary"]["id"]
            dataset_name = entry["summary"]["name"]
            default_x = entry["summary"]["defaultX"]
            default_y = entry["summary"]["defaultY"]
            default_z = entry["summary"].get("defaultZ")

        all_columns = [str(c) for c in df.columns]
        numeric_columns = [
            col for col in all_columns if pd.api.types.is_numeric_dtype(df[col])
        ]

        if len(numeric_columns) < 2:
            return jsonify({"error": "At least 2 numeric columns are required."}), 400

        raw_features = payload.get("features")
        if isinstance(raw_features, str) and raw_features.strip():
            try:
                raw_features = json.loads(raw_features)
            except json.JSONDecodeError:
                raw_features = [s.strip() for s in raw_features.split(",")]

        features_used = (
            [f for f in raw_features if f in numeric_columns]
            if isinstance(raw_features, list)
            else []
        )
        if not features_used:
            features_used = list(numeric_columns)

        x_col = payload.get("xColumn") if payload.get("xColumn") in numeric_columns else (default_x or numeric_columns[0])
        y_col = payload.get("yColumn") if payload.get("yColumn") in numeric_columns else (default_y or numeric_columns[1])
        z_col = payload.get("zColumn") if payload.get("zColumn") in numeric_columns else default_z

        required_cols = list(dict.fromkeys([*features_used, x_col, y_col]))
        clean_df = df.dropna(subset=required_cols).copy()
        dropped_rows = len(df) - len(clean_df)

        if len(clean_df) < 5:
            return jsonify({"error": "At least 5 valid numeric rows are required."}), 400

        raw_contam = payload.get("contamination", 0.06)
        contamination: str | float = (
            "auto"
            if raw_contam in ("auto", "", None)
            else float(np.clip(float(raw_contam), 0.005, 0.49))
        )

        n_estimators = int(np.clip(int(payload.get("nEstimators", 100)), 10, 500))
        raw_max_samples = payload.get("maxSamples", "auto")
        max_samples: str | int = (
            "auto"
            if raw_max_samples in ("auto", "", None)
            else int(np.clip(int(raw_max_samples), 16, len(clean_df)))
        )
        random_state = int(payload.get("randomState", 42))

        model = IsolationForest(
            n_estimators=n_estimators,
            max_samples=max_samples,
            contamination=contamination,
            random_state=random_state,
        )
        X_train = clean_df[features_used].to_numpy(dtype=float)
        labels = model.fit_predict(X_train)
        decision_scores = model.decision_function(X_train)
        raw_scores = model.score_samples(X_train)

        # Estimate tree path lengths from normalized score
        c_psi = 2.0 * (np.log(model.max_samples_ - 1) + 0.5772156649) - (2.0 * (model.max_samples_ - 1) / model.max_samples_)
        mean_paths = -c_psi * np.log2(np.clip(-raw_scores, 1e-9, 1.0))

        points = []
        for idx, (_, row) in enumerate(clean_df.iterrows()):
            lbl = int(labels[idx])
            points.append(
                {
                    "index": idx + 1,
                    "values": {k: (round(float(row[k]), 5) if isinstance(row[k], (int, float, np.number)) else str(row[k])) for k in all_columns},
                    "anomalyScore": round(float(decision_scores[idx]), 5),
                    "rawScore": round(float(raw_scores[idx]), 5),
                    "normalizedRisk": round(float(-raw_scores[idx]), 5),
                    "meanPathLength": round(float(mean_paths[idx]), 3),
                    "label": lbl,
                    "isAnomaly": lbl == -1,
                }
            )

        contour = None
        include_contour = payload.get("includeContour") in (True, "true", "True")
        if include_contour and x_col != y_col:
            xv = clean_df[x_col].to_numpy(dtype=float)
            yv = clean_df[y_col].to_numpy(dtype=float)
            dx = (xv.max() - xv.min()) or 1.0
            dy = (yv.max() - yv.min()) or 1.0
            gx = np.linspace(xv.min() - 0.08 * dx, xv.max() + 0.08 * dx, 34)
            gy = np.linspace(yv.min() - 0.08 * dy, yv.max() + 0.08 * dy, 34)
            medians = np.median(X_train, axis=0)
            xi = features_used.index(x_col) if x_col in features_used else -1
            yi = features_used.index(y_col) if y_col in features_used else -1

            grid_points = np.tile(medians, (len(gx) * len(gy), 1))
            xx, yy = np.meshgrid(gx, gy)
            if xi >= 0:
                grid_points[:, xi] = xx.ravel()
            if yi >= 0:
                grid_points[:, yi] = yy.ravel()
            zz = model.decision_function(grid_points).reshape(len(gy), len(gx))
            contour = {
                "x": np.round(gx, 4).tolist(),
                "y": np.round(gy, 4).tolist(),
                "z": np.round(zz, 4).tolist(),
            }

        anomaly_count = int(np.sum(labels == -1))
        normal_count = len(points) - anomaly_count

        return jsonify(
            {
                "datasetId": dataset_id,
                "datasetName": dataset_name,
                "rowCount": len(points),
                "droppedRows": dropped_rows,
                "anomalyCount": anomaly_count,
                "normalCount": normal_count,
                "contaminationUsed": contamination,
                "effectiveContamination": round(anomaly_count / len(points), 4),
                "nEstimators": n_estimators,
                "maxSamplesUsed": int(model.max_samples_),
                "randomState": random_state,
                "thresholdScore": round(float(model.offset_), 5),
                "meanScore": round(float(np.mean(decision_scores)), 5),
                "minScore": round(float(np.min(decision_scores)), 5),
                "maxScore": round(float(np.max(decision_scores)), 5),
                "executionMs": round((time.perf_counter() - started) * 1000, 2),
                "numericColumns": numeric_columns,
                "allColumns": all_columns,
                "featuresUsed": features_used,
                "xColumn": x_col,
                "yColumn": y_col,
                "zColumn": z_col,
                "points": points,
                "contour": contour,
            }
        )
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 400


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path: str):
    target = os.path.join(DIST_DIR, path)
    if path and os.path.exists(target) and os.path.isfile(target):
        return send_from_directory(DIST_DIR, path)
    index_path = os.path.join(DIST_DIR, "index.html")
    if os.path.exists(index_path):
        return send_from_directory(DIST_DIR, "index.html")
    return jsonify({"message": "Build the front-end with `npm run build` to serve static assets."})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
