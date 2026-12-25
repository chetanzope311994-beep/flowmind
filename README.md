# FlowMind — AI Workflow Automation SaaS

A production-ready multi-agent AI workflow automation platform. Build intelligent pipelines, process documents, and automate complex tasks with a clean SaaS interface.

## Architecture

```
flowmind/
├── backend/           FastAPI + Celery + PostgreSQL + Redis
│   ├── app/
│   │   ├── agents/    Multi-agent system (planner, executor, tool)
│   │   ├── api/       REST endpoints (auth, workflows, documents, agents, webhooks)
│   │   ├── core/      Config, security, JWT, deps
│   │   ├── db/        SQLAlchemy models + session
│   │   ├── schemas/   Pydantic schemas
│   │   ├── services/  LLM abstraction, document processor
│   │   └── tasks/     Celery async tasks
│   └── tests/
├── frontend/          Next.js 14 + TypeScript + Tailwind
│   └── src/
│       ├── app/       Route pages (dashboard, auth, workflows, documents, agents)
│       ├── components/UI components, layout
│       └── lib/       API client, Zustand store, utils
├── scripts/           DB init helpers
├── docker-compose.yml Full stack orchestration
└── .env.example       All required env vars
```

## Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Zustand, React Query |
| Backend | FastAPI, Python 3.11, SQLAlchemy 2 (async) |
| AI | Groq (free plan, default) / Anthropic Claude / OpenAI — pluggable via `DEFAULT_LLM_PROVIDER` |
| Queue | Celery + Redis |
| Database | PostgreSQL 15 |
| Auth | JWT (access + refresh tokens), bcrypt |
| DevOps | Docker, docker-compose |

---

## Local Setup (Windows / Mac / Linux)

### Prerequisites

- Docker Desktop ≥ 4.x  
- Node.js ≥ 20 (for frontend dev)  
- Python ≥ 3.11 (for backend dev)  
- A free [Groq API key](https://console.groq.com/keys) (or an Anthropic / OpenAI key)

### 1 — Clone & configure

```bash
git clone https://github.com/chetanzope311994-beep/flowmind.git
cd flowmind
cp .env.example .env
```

Edit `.env` and fill in:
- `GROQ_API_KEY` (to use Anthropic or OpenAI instead, set that key plus `DEFAULT_LLM_PROVIDER` and `DEFAULT_MODEL`)  
- `SECRET_KEY` (generate with `openssl rand -hex 32`)  
- Leave the rest as defaults for local development

### 2 — Start with Docker (recommended)

```bash
docker compose up --build
```

Services:
- Frontend → http://localhost:3000  
- Backend API → http://localhost:8000  
- API docs → http://localhost:8000/docs  
- Flower (Celery monitor) → http://localhost:5555  

First run creates all tables automatically.

To create an admin user:
```bash
docker compose exec backend python scripts/init_db.py \
  --admin-email admin@example.com \
  --admin-password yourpassword
```

### 3 — Local dev without Docker

**Backend:**
```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# Mac/Linux
source venv/bin/activate

pip install -r requirements.txt

# Start PostgreSQL and Redis (e.g. via docker or local install), then:
python scripts/init_db.py
uvicorn app.main:app --reload --port 8000

# In a second terminal (Celery worker):
celery -A app.tasks.celery_app worker --loglevel=info
```

**Frontend:**
```bash
cd frontend
npm install --legacy-peer-deps
cp ../.env.example .env.local
# Set NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

---

## Running Tests

```bash
cd backend
pytest tests/ -v
```

---

## Docker Commands Reference

```bash
# Start all services
docker compose up -d

# View logs
docker compose logs -f backend
docker compose logs -f celery_worker

# Stop everything
docker compose down

# Rebuild after code changes
docker compose up --build

# Reset database (WARNING: destroys data)
docker compose down -v
docker compose up --build
```

---

## GitHub Push Guide

```bash
# Initialize repo
git init
git add .
git commit -m "feat: initial FlowMind SaaS implementation"

# Create repo on GitHub, then:
git remote add origin https://github.com/chetanzope311994-beep/flowmind.git
git branch -M main
git push -u origin main
```

`.gitignore` should include:
```
.env
__pycache__/
*.pyc
.next/
node_modules/
uploads/
*.egg-info/
dist/
```

---

## Deployment

### Frontend → Vercel

1. Push to GitHub  
2. Import repo at vercel.com  
3. Set environment variables:
   ```
   NEXT_PUBLIC_API_URL=https://your-backend.railway.app
   NEXT_PUBLIC_APP_NAME=FlowMind
   ```
4. Deploy

### Backend → Railway

1. Connect GitHub repo at railway.app  
2. Add services: PostgreSQL, Redis (from Railway marketplace)  
3. Set environment variables (copy from `.env.example`)  
4. Set build command: `pip install -r requirements.txt`  
5. Set start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`  
6. Add Celery worker as separate service with command:  
   `celery -A app.tasks.celery_app worker --loglevel=info`

### Backend → Render

1. New Web Service → connect GitHub  
2. Build: `pip install -r requirements.txt`  
3. Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`  
4. Add PostgreSQL and Redis as managed services  
5. Set all env vars from `.env.example`  

---

## API Overview

| Endpoint | Description |
|----------|-------------|
| `POST /api/v1/auth/register` | Create account |
| `POST /api/v1/auth/login` | Login, get JWT pair |
| `POST /api/v1/auth/refresh` | Refresh access token |
| `GET  /api/v1/workflows/` | List workflows |
| `POST /api/v1/workflows/` | Create workflow |
| `POST /api/v1/workflows/{id}/run` | Trigger async run |
| `GET  /api/v1/workflows/{id}/runs` | Run history |
| `POST /api/v1/documents/upload` | Upload document |
| `GET  /api/v1/documents/` | List documents |
| `POST /api/v1/agents/run` | Run multi-agent pipeline |
| `POST /api/v1/agents/plan` | Preview agent plan |
| `GET  /api/v1/agents/tools` | List available tools |
| `POST /api/v1/webhooks/` | Create webhook endpoint |
| `POST /api/v1/webhooks/receive/{id}` | Inbound webhook trigger |
| `GET  /api/v1/users/me/usage` | Usage stats |

Full interactive docs at `/docs` (development mode).

---

## Agent System

The multi-agent pipeline has three roles:

**PlannerAgent** — takes a natural language goal and outputs a JSON step plan  
**ToolAgent** — executes individual tool calls (HTTP requests, summarization, classification, JSON extraction)  
**ExecutorAgent** — orchestrates the plan, collects results, synthesizes a final answer

Workflow definitions are stored as JSON:
```json
{
  "goal": "Fetch and summarize today's AI news",
  "steps": [],
  "variables": {
    "topic": "artificial intelligence"
  }
}
```

---

## License

MIT
