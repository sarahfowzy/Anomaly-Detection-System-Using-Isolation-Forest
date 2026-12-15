export function GuideAndDeploySection() {
  return (
    <div className="mt-10 pt-8 border-t border-slate-200 space-y-10">
      {/* Algorithm Guide */}
      <section id="algorithm-guide" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-2">
            01. Random Partitioning Intuition
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Isolation Forest builds an ensemble of binary decision trees by randomly picking a feature and a split threshold between its minimum and maximum values. Sparse outliers sit far from dense clusters and require fewer splits to isolate, resulting in noticeably shorter average path lengths.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-2">
            02. Tuning Contamination &amp; Trees
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Increasing <span className="font-mono text-slate-800">contamination</span> lowers the proportion of points accepted as nominal and expands the flagged anomaly set. Raising <span className="font-mono text-slate-800">n_estimators</span> smooths variance across random splits and yields tighter, more repeatable decision contours.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-2">
            03. Preparing CSV Uploads
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Upload any comma-separated <span className="font-mono text-slate-800">.csv</span> file with a header row and at least two numeric columns. Non-numeric ID or timestamp columns are preserved in the inspection table and tooltips while numeric features train the model.
          </p>
        </div>
      </section>

      {/* Flask & Cloud Deployment Summary */}
      <section id="deployment" className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Flask &amp; Cloud Deployment Architecture
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Includes a production scikit-learn Flask service (<span className="font-mono text-xs text-slate-800">backend/app.py</span>), Docker configuration, and deployment steps in <span className="font-mono text-xs text-slate-800">README.md</span>.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
            POST /api/detect · GET /api/datasets
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 text-sm">
          <div>
            <h3 className="font-semibold text-slate-900 mb-2">Flask + scikit-learn Backend</h3>
            <p className="text-slate-600 leading-relaxed mb-3">
              The repository bundles <span className="font-mono text-xs text-slate-800">backend/app.py</span> implementing <span className="font-mono text-xs text-slate-800">sklearn.ensemble.IsolationForest</span> with identical JSON response contracts for <span className="font-mono text-xs text-slate-800">/api/detect</span> and <span className="font-mono text-xs text-slate-800">/api/datasets</span>.
            </p>
            <pre className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs font-mono text-slate-800 overflow-x-auto">
{`pip install -r backend/requirements.txt
python backend/app.py`}
            </pre>
          </div>

          <div>
            <h3 className="font-semibold text-slate-900 mb-2">Container &amp; Cloud Run Deploy</h3>
            <p className="text-slate-600 leading-relaxed mb-3">
              Build the front-end bundle and run either the unified container or standalone Gunicorn + Flask microservice on Cloud Run, Render, or Heroku.
            </p>
            <pre className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs font-mono text-slate-800 overflow-x-auto">
{`docker build -t isoforest-lab .
docker run -p 8080:8080 isoforest-lab`}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
