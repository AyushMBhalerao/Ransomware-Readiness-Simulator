"""Synthetic baseline: demonstration only; calibrate against authorized real telemetry."""
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from scipy.stats import beta
from sklearn.ensemble import IsolationForest

FEATURES = ['create_rate', 'modify_rate', 'delete_rate', 'rename_rate', 'unique_files', 'mean_interval']

def train(path):
    rng = np.random.default_rng(42)
    frame = pd.DataFrame({
        'create_rate': rng.gamma(2, .3, 2000), 'modify_rate': rng.gamma(2, .6, 2000),
        'delete_rate': rng.gamma(1, .1, 2000), 'rename_rate': rng.gamma(1, .05, 2000),
        'unique_files': rng.poisson(15, 2000), 'mean_interval': rng.uniform(.1, 3, 2000)})
    model = IsolationForest(n_estimators=150, contamination=.02, random_state=42).fit(frame)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, path)
    return model

def features(events, window_seconds):
    times = sorted(e['timestamp'] for e in events)
    values = {f'{kind.lower()}_rate': sum(e['event_type'] == kind for e in events) / window_seconds
              for kind in ['CREATE', 'MODIFY', 'DELETE', 'RENAME']}
    values['unique_files'] = len({e['file_path'] for e in events})
    values['mean_interval'] = float(np.mean(np.diff(times))) if len(times) > 1 else window_seconds
    return pd.DataFrame([values], columns=FEATURES)

def detect(model, events, window_seconds):
    frame = features(events, window_seconds)
    rule = any(e['file_path'].lower().endswith(('.locked', '.encrypted', '.crypt')) for e in events)
    anomaly = bool(model.predict(frame)[0] == -1)
    return {'anomaly': anomaly, 'rule_triggered': rule, 'flagged': rule or anomaly,
            'decision_score': float(model.decision_function(frame)[0]),
            'features': frame.iloc[0].to_dict(), 'model_basis': 'synthetic-demo-v1',
            'explanation': 'Rule and Isolation Forest signals are indicators, not proof of ransomware.'}

def simulate(p):
    rng = np.random.default_rng(p.seed)
    # Beta posterior models restore success from user-supplied drill evidence.
    a, b = 1 + p.successful_drills, 1 + p.failed_drills
    recovery_probability = rng.beta(a, b, p.iterations)
    restored = rng.random(p.iterations) < recovery_probability
    hours = rng.lognormal(np.log(p.baseline_hours), .55, p.iterations) * (1 - .6 * p.control_strength)
    hours = np.where(restored, hours, hours * 3)
    loss = rng.uniform(0, p.rpo_hours, p.iterations) * np.where(restored, 1, 3)
    counts, edges = np.histogram(hours, bins=12)
    return {'rto_exceedance_probability': float(np.mean(hours > p.rto_hours)),
            'recovery_probability': float(beta.mean(a, b)),
            'recovery_probability_interval': beta.ppf([.05, .95], a, b).tolist(),
            'downtime_hours': dict(zip(['p05', 'p50', 'p95'], np.quantile(hours, [.05, .5, .95]).tolist())),
            'data_loss_hours': dict(zip(['p05', 'p50', 'p95'], np.quantile(loss, [.05, .5, .95]).tolist())),
            'expected_financial_impact': float(np.mean(hours) * p.hourly_cost),
            'histogram': {'counts': counts.tolist(), 'edges_hours': edges.tolist()},
            'assumptions': 'Illustrative lognormal downtime; failed restore triples downtime/data loss; Beta(1,1) prior updated by drills. Not an attack forecast.'}
