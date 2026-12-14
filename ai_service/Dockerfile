FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements.txt
# Bundle the default encoder so the first analyst request works offline.
ENV EMBEDDING_MODEL=/opt/all-MiniLM-L6-v2-1110a24
RUN python -c "import os; from huggingface_hub import snapshot_download; snapshot_download('sentence-transformers/all-MiniLM-L6-v2', revision='1110a243fdf4706b3f48f1d95db1a4f5529b4d41', local_dir=os.environ['EMBEDDING_MODEL'], allow_patterns=['*.json', 'vocab.txt', 'model.safetensors'])"
COPY . .
RUN useradd --create-home app && mkdir -p /home/app/.cache/huggingface && chown -R app:app /home/app/.cache
USER app
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
