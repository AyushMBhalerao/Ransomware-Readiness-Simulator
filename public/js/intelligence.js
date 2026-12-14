function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function showRecovery(output, data) {
  const hours = value => value.toFixed(1) + ' h';
  const metrics = [
    ['Chance of exceeding target', (100 * data.rto_exceedance_probability).toFixed(1) + '%'],
    ['Median downtime', hours(data.downtime_hours.p50)],
    ['95th percentile downtime', hours(data.downtime_hours.p95)],
    ['Median data loss', hours(data.data_loss_hours.p50)],
    ['Expected downtime cost', Math.round(data.expected_financial_impact).toLocaleString()]
  ];
  const list = document.createElement('dl');
  list.className = 'metric-list';
  for (const [label, value] of metrics) {
    const group = document.createElement('div');
    group.append(element('dt', label), element('dd', value));
    list.append(group);
  }
  output.replaceChildren(element('h3', 'Simulated recovery outcomes'), list);
  const details = document.createElement('details');
  details.append(element('summary', 'Model assumptions and results'), element('p', data.assumptions),
    element('pre', JSON.stringify(data, null, 2)));
  output.append(details);
}

function bindForm(id, endpoint, render) {
  const form = document.getElementById(id);
  const output = document.getElementById(id + 'Output');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    output.textContent = 'Processing…';
    const payload = {};
    for (const [key, value] of new FormData(form)) {
      if (value !== '') payload[key] = key === 'question' ? value : Number(value);
    }
    try {
      const response = await apiClient.request('/intelligence/' + endpoint, { method: 'POST', body: JSON.stringify(payload) });
      render(output, response.data);
    } catch (error) { output.textContent = error.message; }
    finally { button.disabled = false; }
  });
}

async function refreshTelemetry() {
  const output = document.getElementById('telemetryOutput');
  try {
    const { data } = await apiClient.request('/intelligence/telemetry');
    output.replaceChildren();
    if (!data.length) output.textContent = 'No batches yet. Analyze a sample or connect an endpoint agent.';
    for (const batch of data) {
      const result = typeof batch.result === 'string' ? JSON.parse(batch.result) : batch.result;
      const row = document.createElement('div');
      row.className = 'signal-row';
      const signals = [result.rule_triggered && 'extension rule', result.anomaly && 'Isolation Forest anomaly'].filter(Boolean);
      row.append(element('strong', batch.endpoint_id + (result.flagged ? ' · Flagged' : ' · Within baseline')),
        element('small', new Date(batch.created_at).toLocaleString() + ' · ' + result.features.unique_files + ' distinct files' +
          (signals.length ? ' · ' + signals.join(', ') : '')));
      output.append(row);
    }
  } catch (error) { output.textContent = error.message; }
}

function bindTelemetry() {
  const status = document.getElementById('liveStatus');
  const sampleStatus = document.getElementById('sampleStatus');
  document.getElementById('refresh').addEventListener('click', refreshTelemetry);
  document.getElementById('sample').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    const now = Date.now() / 1000;
    const events = Array.from({ length: 32 }, (_, i) => ({
      event_type: 'RENAME', file_path: 'sample-' + i + '.locked', timestamp: now - 10 + i / 4
    }));
    try {
      const { data } = await apiClient.request('/intelligence/telemetry', {
        method: 'POST', body: JSON.stringify({ endpoint_id: 'synthetic-demo', window_seconds: 10, events })
      });
      sampleStatus.textContent = 'Sample submitted. Batch ID ' + data.id + '.';
    } catch (error) { sampleStatus.textContent = error.message; }
    finally { button.disabled = false; }
  });
  if (typeof io === 'function') {
    const socket = io({ auth: { token: apiClient.getToken() } });
    socket.on('connect', () => { status.textContent = 'Listening for new results'; refreshTelemetry(); });
    socket.on('telemetry:result', batch => {
      if (batch.endpoint_id === 'synthetic-demo') sampleStatus.textContent = 'Sample analysis complete.';
      refreshTelemetry();
    });
    socket.on('disconnect', () => { status.textContent = 'Live updates disconnected. Refresh to check results.'; });
    socket.on('connect_error', () => { status.textContent = 'Live updates unavailable. Refresh to check results.'; });
  } else { status.textContent = 'Refresh to check results.'; }
  refreshTelemetry();
}

function bindThreats() {
  document.getElementById('threats').addEventListener('click', async event => {
    const button = event.currentTarget;
    const output = document.getElementById('threatOutput');
    button.disabled = true;
    output.textContent = 'Loading catalog…';
    try {
      const { data } = await apiClient.request('/intelligence/threats');
      output.replaceChildren(element('h3', data.source), element('p', 'Catalog version ' + data.catalog_version));
      const list = document.createElement('ol');
      for (const entry of data.vulnerabilities) list.append(element('li', entry.cveID + ' · ' + entry.vulnerabilityName));
      output.append(list);
    } catch (error) { output.textContent = error.message; }
    finally { button.disabled = false; }
  });
}

if (apiClient.isAuthenticated()) {
  bindForm('risk', 'simulate', showRecovery);
  const tabs = [...document.querySelectorAll('.panel-links a')];
  function selectPanel() {
    const tab = tabs.find(link => link.hash === location.hash) || tabs[0];
    for (const link of tabs) {
      const selected = link === tab;
      document.querySelector(link.hash).hidden = !selected;
      if (selected) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('hashchange', selectPanel);
  selectPanel();
  bindAnalyst();
  bindTelemetry();
  bindThreats();
} else {
  window.location.replace('/?next=intelligence' + window.location.hash);
}
