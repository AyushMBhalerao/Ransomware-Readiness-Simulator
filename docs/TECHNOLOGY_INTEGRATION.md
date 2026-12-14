# Endpoint and intelligence integration

The [local setup guide](../README.md) covers deployment, models, hardware and the assistant.

The optional Python agent watches a directory selected by its operator. It sends event metadata to the gateway under the authenticated account. Set ENDPOINT_TOKEN to a current session token without saving it in the repository.

```sh
python -m venv agent/.venv
agent/.venv/bin/pip install -r agent/requirements.txt
agent/.venv/bin/python agent/endpoint.py --directory /path/to/test-folder --endpoint-id lab-a --server http://localhost:8080 --consent
```

The agent buffers events in memory. Queue overflow or process termination can lose events. The worker persists analyzed batches in MySQL. The intelligence page can refresh the latest 100 results after a WebSocket disconnect.

| Gateway route | Operation |
| --- | --- |
| POST /api/intelligence/telemetry | Submit account-scoped event metadata for asynchronous analysis. |
| GET /api/intelligence/telemetry | Read the signed-in user's latest analyzed batches. |
| POST /api/intelligence/simulate | Estimate recovery outcomes from assumptions and drill results. |
| GET /api/intelligence/analyst/status | Check availability of the configured local model. |
| POST /api/intelligence/analyst | Ask a question with optional assessment_id and previous_question. |
| GET /api/intelligence/threats | Fetch cached CISA catalogue entries associated with ransomware. |

Gateway requests use a bearer token. Internal FastAPI operations require X-Service-Key. An organization belongs to its creator. Its assessment data and dependent reports inherit that ownership.
