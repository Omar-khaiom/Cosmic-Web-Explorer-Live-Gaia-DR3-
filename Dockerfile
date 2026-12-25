FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN python -m pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend/app.py backend/config.py /app/backend/
COPY backend/routes/ /app/backend/routes/
COPY backend/services/ /app/backend/services/
COPY viewer/ /app/viewer/
COPY data/ /app/data/
COPY entrypoint.py /app/entrypoint.py

EXPOSE 3000 5000

CMD ["python", "/app/entrypoint.py"]
