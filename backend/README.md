# EZapply Backend

Modular monolithic FastAPI backend for EZapply.

## Local Setup

1. Create and activate the virtual environment:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
2. Copy `.env.example` to `.env` and set `SECRET_KEY`, `DATABASE_URL`, `DATABASE_URL_SYNC`, and optionally `OPENAI_API_KEY`.
3. Run database migrations:
   ```powershell
   alembic upgrade head
   ```
4. Start the API server:
   ```powershell
   uvicorn app.main:app --reload --port 8000
   ```
5. View OpenAPI documentation at `http://localhost:8000/docs` or read [API_CONTRACTS.md](docs/API_CONTRACTS.md).

## Running Tests

```powershell
.\.venv\Scripts\pytest.exe -v
```

## Docker Compose (PostgreSQL + pgvector + API)

```powershell
docker compose up --build
```

## Production Guidance

- Set a cryptographically random `SECRET_KEY` (64+ characters) via secret manager; never commit `.env`.
- Restrict `CORS_ORIGINS` to your production frontend origin(s).
- Terminate TLS at a reverse proxy (e.g. Nginx/Caddy/ALB) and mount persistent storage for `UPLOAD_DIR`.
- `OPENAI_API_KEY` is optional; when unset, deterministic parsers and templates run without external AI calls.
