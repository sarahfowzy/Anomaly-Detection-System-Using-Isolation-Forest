# IsoForest Lab — Interactive Anomaly Detection System

An interactive full-stack anomaly detection workbench built with **React**, **Plotly.js**, **TypeScript**, and **Isolation Forest** (plus a production **Flask + scikit-learn** backend in `backend/app.py` for Python cloud deployments).

## Features

- **Real-Time Parameter Tuning**: Adjust `contamination` (0.01–0.45 or `auto`), `n_estimators` (10–300 trees), `max_samples`, and `random_state` with instant plot updates and no page refresh.
- **Interactive Plotly.js Visualizations**:
  - **2D Scatter Plot** with optional live **Decision Boundary Contours**
  - **3D Scatter Plot** when three or more numeric features exist
  - **Score Distribution Histogram** displaying the `0.0` decision threshold
- **CSV Upload & Built-In Benchmarks**: Upload any CSV with numeric columns or test immediately with four realistic datasets (*Credit Card Transactions*, *Server & Network Telemetry*, *CNC Bearing Vibration*, *Bimodal Clusters & Outliers*).
- **Inspection Table & Export**: Sort, search, click rows to highlight points on the plot, and export scored observations (`anomaly_label`, `decision_score`, `mean_path_length`) as CSV.

---

## Local Setup

### Option A: Node.js + Vite Full-Stack Development (Port 3000)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Option B: Flask + scikit-learn Backend + Built Frontend

1. Build the front-end assets:
   ```bash
   npm install
   npm run build
   ```
2. Create a Python virtual environment and install dependencies:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r backend/requirements.txt
   ```
3. Start the Flask API server:
   ```bash
   PORT=5000 python backend/app.py
   ```
   Open `http://localhost:5000`.

---

## API Reference

- `GET /api/health` — Service health status.
- `GET /api/datasets` — Lists built-in benchmark dataset metadata.
- `GET /api/datasets/<id>/csv` — Downloads a benchmark dataset as CSV.
- `POST /api/detect` — Accepts `multipart/form-data` (`file`) or `application/json` (`datasetId` or `csvText`, `contamination`, `nEstimators`, `maxSamples`, `randomState`, `features`, `xColumn`, `yColumn`, `zColumn`, `includeContour`) and returns scored points, anomaly labels (`-1` / `1`), and optional 2D contour grid.

---

## Cloud Deployment (Docker / Google Cloud Run / Render)

### Google Cloud Run

```bash
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/isoforest-lab
gcloud run deploy isoforest-lab \
  --image gcr.io/YOUR_PROJECT_ID/isoforest-lab \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

### Local Docker Test

```bash
docker build -t isoforest-lab .
docker run -p 8080:8080 isoforest-lab
```
