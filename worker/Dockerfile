FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY bt03_worker/ ./bt03_worker/

EXPOSE 9200

CMD ["python", "-m", "bt03_worker.worker_main"]

