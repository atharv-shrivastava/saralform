@echo off
echo ==============================================
echo   Starting SaralForm Backend (FastAPI)
echo ==============================================
cd backend
if not exist venv (
    echo Creating Python virtual environment...
    python -m venv venv
)
call venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pause
