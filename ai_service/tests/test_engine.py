import os
os.environ['AI_SERVICE_KEY'] = 'test-only-key'
from fastapi.testclient import TestClient
from main import app
from engine import train, detect

HEADERS = {'X-Service-Key': 'test-only-key'}

def test_hybrid_and_features(tmp_path):
    model = train(tmp_path / 'model.joblib')
    events = [{'event_type': 'MODIFY', 'file_path': f'{i}.locked', 'timestamp': i / 100} for i in range(100)]
    result = detect(model, events, 10)
    assert result['flagged'] and result['rule_triggered'] and result['anomaly']
    assert result['features']['modify_rate'] == 10
    assert result['features']['unique_files'] == 100

def test_auth_validation_and_reproducibility():
    with TestClient(app) as client:
        assert client.post('/simulate', json={}).status_code == 401
        assert client.post('/simulate', json={'iterations': 1000000}, headers=HEADERS).status_code == 422
        a = client.post('/simulate', json={'seed': 7}, headers=HEADERS).json()
        b = client.post('/simulate', json={'seed': 7}, headers=HEADERS).json()
        assert a == b
        assert a['downtime_hours']['p05'] <= a['downtime_hours']['p50'] <= a['downtime_hours']['p95']
        assert 0 <= a['rto_exceedance_probability'] <= 1
        assert sum(a['histogram']['counts']) == 10000

def test_control_sensitivity_and_bayesian_update():
    with TestClient(app) as client:
        weak = client.post('/simulate', json={'control_strength': 0}, headers=HEADERS).json()
        strong = client.post('/simulate', json={'control_strength': 1, 'successful_drills': 20}, headers=HEADERS).json()
        assert strong['expected_financial_impact'] < weak['expected_financial_impact']
        assert strong['recovery_probability'] > weak['recovery_probability']
        assert client.post('/detect', json={'events': []}, headers=HEADERS).status_code == 422
