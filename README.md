# SaralForm
> **AI-Powered Smart Application & Document Assistant**
> "Your Documents. Your Applications. Simplified."

SaralForm is a modern, secure full-stack web application designed to eliminate repetitive personal data entry, streamline document management, and assist users in accurately completing complex application forms using intelligent OCR and generative AI.

---

## 🏗️ Architecture Overview

```
                      ┌──────────────────────────────────────────────┐
                      │             SaralForm Frontend               │
                      │   React 18 + TypeScript + Vite + Tailwind    │
                      └──────────────────────┬───────────────────────┘
                                             │ REST API (JWT Auth)
                                             ▼
                      ┌──────────────────────────────────────────────┐
                      │             FastAPI Backend                  │
                      │  Pydantic Schemas • SQLAlchemy Core/ORM      │
                      └──────┬───────────────┬────────────────┬──────┘
                             │               │                │
            ┌────────────────┴─────┐  ┌──────┴─────────┐  ┌───┴────────────────┐
            │ Document Vault &     │  │ AI Service     │  │ Storage & DB       │
            │ OCR Processing       │  │ Semantic Match │  │                    │
            │ • PyMuPDF / PIL      │  │ • Gemini / GPT │  │ • PostgreSQL       │
            │ • Tesseract/Paddle   │  │ • Verification │  │ • Secure User File │
            │ • Quality Assurance  │  │ • Chatbot      │  │   Isolation Vault  │
            └──────────────────────┘  └────────────────┘  └────────────────────┘
```

---

## 👥 Five-Member Team Structure & Module Responsibilities

| Role | Domain | Core Responsibilities |
|---|---|---|
| **Member 1** | **Frontend & UI/UX** | Modern SaaS dashboard, responsive components, accessible color palette, document upload drag-and-drop, interactive form mapping UI, skeleton loaders. |
| **Member 2** | **Backend & API Development** | FastAPI routing, JWT authentication, user authorization boundaries, application workflows, CRUD APIs for documents, facts, and applications. |
| **Member 3** | **OCR & Document Processing** | Multi-engine OCR pipeline (Tesseract/PaddleOCR), PDF page splitting (PyMuPDF), image preprocessing (OpenCV/PIL), confidence calculation. |
| **Member 4** | **AI Integration & Smart Automation**| Semantic field mapping, missing information detection, conflict resolution between documents, AI chatbot assistant, prompt engineering. |
| **Member 5** | **Database, Security, Testing & DevOps**| PostgreSQL schema design, Alembic migrations, file validation, rate limiting, Docker Compose configuration, end-to-end testing, deployment pipelines. |

---

## 📁 Project Directory Structure

```
saralform/
├── docker-compose.yml          # PostgreSQL database container definition
├── .gitignore                  # Git ignore rules for node_modules, python cache, uploads
├── .env.example                # Unified environment template
├── README.md                   # Complete system documentation
│
├── backend/                    # Python FastAPI Backend
│   ├── .env.example            # Backend specific environment variables
│   ├── requirements.txt        # Python backend dependencies
│   ├── uploads/                # Isolated document storage (gitignored)
│   └── app/
│       ├── __init__.py
│       ├── main.py             # FastAPI entrypoint, CORS & healthcheck
│       ├── core/               # Configuration & security (JWT, hashing)
│       │   ├── config.py
│       │   └── security.py
│       ├── database/           # DB session, base models & engine
│       │   ├── session.py
│       │   └── base.py
│       ├── models/             # SQLAlchemy ORM models (Users, Documents, Facts, etc.)
│       ├── schemas/            # Pydantic v2 schemas for request/response validation
│       ├── services/           # OCR, AI Gemini/OpenAI, and Field Mapping services
│       └── api/                # API route handlers & dependency injection
│           ├── deps.py
│           └── routes/
│
└── frontend/                   # React + TypeScript + Vite + Tailwind Frontend
    ├── .env.example            # Frontend environment variables
    ├── package.json            # NPM dependencies & scripts
    ├── tsconfig.json           # TypeScript configuration
    ├── vite.config.ts          # Vite build config with path aliases
    ├── tailwind.config.js      # Custom theme & SaaS color palette
    ├── index.html              # App entry point
    └── src/
        ├── App.tsx             # Root router & layout
        ├── main.tsx            # React DOM bootstrap
        ├── index.css           # Tailwind base styles
        ├── lib/
        │   ├── api.ts          # Axios client with JWT interceptor
        │   └── utils.ts        # UI helper functions
        ├── types/              # Full TypeScript type definitions
        ├── components/         # Reusable UI & layout components
        ├── context/            # AuthContext & global state
        └── pages/              # Landing, Auth, Dashboard, Vault, Assistant
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v18+ (tested on Node v20/v26)
- **Python**: 3.10+
- **Docker** or local **PostgreSQL** (SQLite fallback supported for instant zero-config testing)

### 1. Database Setup
Using Docker Compose:
```bash
docker-compose up -d
```
Or use the built-in SQLite development configuration in `backend/app/core/config.py`.

### 2. Backend Setup
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
Interactive Swagger API documentation will be available at: `http://localhost:8000/api/v1/docs`

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend development server will run at: `http://localhost:5173`

---

## 🔒 Security Principles
1. **Never auto-submit**: User retains final review and explicit approval over every extracted value and form submission.
2. **User Data Isolation**: Every document and extracted fact is strictly bound to `user_id`.
3. **Protected Storage**: Uploaded documents are stored outside the public web root and served exclusively through authenticated endpoints.
