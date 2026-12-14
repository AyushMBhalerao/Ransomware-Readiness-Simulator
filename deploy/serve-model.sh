#!/bin/sh
set -eu
name=qwen2.5-1.5b-instruct-q4_k_m.gguf
file=/models/$name
url="https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/$name"
if [ ! -s "$file" ]; then
  curl --fail --location --retry 5 --retry-all-errors --speed-limit 1024 --speed-time 90 --continue-at - --output "$file.part" "$url"
  if ! echo "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e  $file.part" | sha256sum -c -; then
    rm -f "$file.part"
    exit 1
  fi
  mv "$file.part" "$file"
fi
exec /app/llama-server --model "$file" --alias readiness-analyst --host 0.0.0.0 --port 8080 --ctx-size 4096 --parallel 1 --threads 2 --n-gpu-layers 0
