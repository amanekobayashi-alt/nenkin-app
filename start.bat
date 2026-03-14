@echo off
echo ========================================
echo  社会保険加入者数検索アプリ 起動中...
echo ========================================
echo.

echo [1/2] FastAPI バックエンド起動 (port 8000)...
start "NenkinAPI" cmd /c "cd /d %~dp0api && python -m uvicorn main:app --reload --port 8000"

timeout /t 3 /nobreak > nul

echo [2/2] React フロントエンド起動 (port 5173)...
start "NenkinFrontend" cmd /c "cd /d %~dp0frontend && npm run dev"

timeout /t 3 /nobreak > nul

echo.
echo ========================================
echo  起動完了！
echo  フロントエンド: http://localhost:5173
echo  API:           http://localhost:8000
echo ========================================
echo.
echo このウィンドウは閉じてOKです。
pause
