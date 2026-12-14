import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient
from sklearn.feature_extraction.text import TfidfVectorizer

import rag
from main import app


@pytest.fixture
def vector_store(monkeypatch):
    docs = rag.chunks(json.loads(rag.CORPUS.read_text()))
    vectorizer = TfidfVectorizer().fit([d['title'] + ' ' + d['text'] for d in docs])

    class Encoder:
        def encode(self, text):
            if isinstance(text, str):
                return vectorizer.transform([text]).toarray()[0]
            return vectorizer.transform(text).toarray()

    client = QdrantClient(':memory:')
    monkeypatch.setattr(rag, 'resources', lambda: (Encoder(), client))
    monkeypatch.delenv('OPENAI_API_KEY', raising=False)
    monkeypatch.delenv('LOCAL_LLM_URL', raising=False)
    yield client
    client.close()


QUESTION = 'How should we protect offline or immutable copies of critical data for backup and recovery?'


def test_first_question_builds_index_and_filters_unrelated_evidence(vector_store, monkeypatch):
    monkeypatch.setenv('AI_SERVICE_KEY', 'rag-test')
    with TestClient(app) as api:
        def ask(q):
            return api.post('/analyst', json={'question': q}, headers={'X-Service-Key': 'rag-test'})
        assert api.post('/analyst', json={'question': QUESTION}).status_code == 401
        assert ask('    ').status_code == 422
        result = ask(QUESTION).json()
        assert result['mode'] == 'retrieval_only'
        assert 'CISA' in result['sources'][0]['title'] and '[1]' in result['answer']
        assert ask('carrot cake recipe').json()['mode'] == 'insufficient_evidence'
        collection, size = rag.guidance_index()
        assert size == rag.index() == vector_store.count(collection).count
        vector_store.delete(collection, [0], wait=True)
        assert 'CISA' in ask(QUESTION).json()['sources'][0]['title']


def test_local_generation_uses_retrieved_evidence_and_assessment(vector_store, monkeypatch):
    requests = []

    class Provider(BaseHTTPRequestHandler):
        def do_POST(self):
            requests.append((self.path, json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
            body = json.dumps({'id': 'test', 'object': 'chat.completion', 'created': 1,
                               'model': 'readiness-analyst', 'choices': [{'index': 0, 'finish_reason': 'stop',
                               'message': {'role': 'assistant', 'content': json.dumps({'claims': [{'statement': 'Test restoration from offline backups.', 'source': 1}]})}}]}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with HTTPServer(('127.0.0.1', 0), Provider) as server:
        monkeypatch.setenv('LOCAL_LLM_URL', f'http://127.0.0.1:{server.server_port}/v1')
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            context = {'id': 9, 'domain_scores': '[{"name":"Backups","score":42,"controls":["private detail"]}]'}
            result = rag.answer(QUESTION, context)
        finally:
            server.shutdown()
            thread.join()
    assert result['mode'] == 'rag' and result['sources'][0]['citation'] == 1
    path, body = requests[0]
    assert path == '/v1/chat/completions'
    prompt = body['messages'][-1]['content']
    assert QUESTION in prompt and result['sources'][0]['text'] in prompt
    assert 'Backups' in prompt and '42' in prompt and 'private detail' not in prompt


@pytest.mark.parametrize('reply', ['No citation.', 'Invented citation [9].'])
def test_invalid_model_citations_show_excerpts(vector_store, monkeypatch, reply):
    monkeypatch.setenv('LOCAL_LLM_URL', 'http://local.test/v1')
    monkeypatch.setattr(rag, 'generate', lambda *args: reply)
    result = rag.answer(QUESTION, {})
    assert result['mode'] == 'retrieval_only' and result['notice']
    assert result['sources'][0]['text'] in result['answer']


def test_provider_outage_preserves_ranked_sources(vector_store, monkeypatch):
    from httpx import Request
    from openai import APIConnectionError

    def unavailable(*args):
        raise APIConnectionError(request=Request('POST', 'http://local.test/v1/chat/completions'))

    monkeypatch.setenv('LOCAL_LLM_URL', 'http://local.test/v1')
    monkeypatch.setattr(rag, 'generate', unavailable)
    result = rag.answer(QUESTION, {})
    assert result['mode'] == 'retrieval_only' and 'unavailable' in result['notice']
    assert result['sources'][0]['text'] in result['answer']


def test_busy_model_returns_current_questions_evidence(vector_store, monkeypatch):
    monkeypatch.setenv('LOCAL_LLM_URL', 'http://local.test/v1')
    with rag.GENERATION_SLOT:
        answer = rag.answer(QUESTION, {})
    assert answer['mode'] == 'retrieval_only'
    assert 'another question' in answer['notice']
    assert answer['sources'][0]['text'] in answer['answer']
