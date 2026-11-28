@echo off
echo ==============================================
echo   Starting SaralForm Backend (FastAPI)
echo ==============================================
cd backend
if not exist venv (
    echo Creating Python virtual environment...
    py -m venv venv 2>nul || python -m venv venv
)
call venv\Scripts\activate
venv\Scripts\python.exe -m pip install -r requirements.txt
venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
pause
