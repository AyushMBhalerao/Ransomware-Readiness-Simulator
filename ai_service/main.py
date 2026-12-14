import os
import logging
import secrets
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import FastAPI, Depends, Header, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from engine import train, detect, simulate

@asynccontextmanager
async def lifespan(app):
    import joblib
    path = os.getenv('MODEL_PATH', '/tmp/ransomware-ai/isolation.joblib')
    app.state.model = joblib.load(path) if os.path.exists(path) else train(path)
    yield

app = FastAPI(title='Ransomware Intelligence Service', lifespan=lifespan)

def authorize(x_service_key: str = Header(default='')):
    expected = os.getenv('AI_SERVICE_KEY', '')
    if not expected or not secrets.compare_digest(x_service_key, expected):
        raise HTTPException(401, 'Invalid service credentials')

class Event(BaseModel):
    event_type: Literal['CREATE', 'MODIFY', 'DELETE', 'RENAME']
    file_path: str = Field(min_length=1, max_length=255)
    timestamp: float = Field(ge=0, allow_inf_nan=False)

class Batch(BaseModel):
    events: list[Event] = Field(min_length=1, max_length=500)
    window_seconds: float = Field(default=10, ge=1, le=300, allow_inf_nan=False)

class Simulation(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    iterations: int = Field(default=10000, ge=100, le=100000)
    seed: int = Field(default=42, ge=0, le=4294967295)
    baseline_hours: float = Field(default=24, gt=0, le=8760)
    rto_hours: float = Field(default=24, gt=0, le=8760)
    rpo_hours: float = Field(default=12, ge=0, le=8760)
    hourly_cost: float = Field(default=1000, ge=0, le=1e9)
    control_strength: float = Field(default=.5, ge=0, le=1)
    successful_drills: int = Field(default=0, ge=0, le=100000)
    failed_drills: int = Field(default=0, ge=0, le=100000)

class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    question: str = Field(min_length=3, max_length=2000)
    context: dict = Field(default_factory=dict)
    previous_question: str | None = Field(default=None, max_length=500)

@app.get('/health')
def health():
    return {'status': 'ok', 'model_basis': 'synthetic-demo-v1'}

@app.post('/detect', dependencies=[Depends(authorize)])
def detection(batch: Batch):
    return detect(app.state.model, [e.model_dump() for e in batch.events], batch.window_seconds)

@app.post('/simulate', dependencies=[Depends(authorize)])
def simulation(p: Simulation):
    return simulate(p)

@app.post('/analyst', dependencies=[Depends(authorize)])
def analyst(q: Question):
    try:
        from rag import answer
        return answer(q.question, q.context, q.previous_question)
    except Exception as error:
        logging.getLogger(__name__).error('Analyst request failed (%s)', type(error).__name__)
        raise HTTPException(503, 'The analyst guidance index is unavailable') from error

@app.post('/index', dependencies=[Depends(authorize)])
def indexing():
    from rag import index
    return {'indexed': index()}

@app.get('/analyst/status', dependencies=[Depends(authorize)])
def analyst_status():
    import httpx
    base = os.getenv('LOCAL_LLM_URL', '').rstrip('/')
    if not base:
        return {'available': False}
    try:
        response = httpx.get(base + '/models', timeout=2)
        models = response.json().get('data', []) if response.is_success else []
        return {'available': any(m.get('id') == 'readiness-analyst' for m in models)}
    except (httpx.HTTPError, ValueError):
        return {'available': False}
