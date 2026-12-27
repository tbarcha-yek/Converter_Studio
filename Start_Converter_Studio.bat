@echo off
setlocal
set "OPENBLAS_NUM_THREADS=1"
pushd "%~dp0" || exit /b 1
if not exist "converter_studio.py" goto incomplete
if not exist "pcm_models.py" goto incomplete
set "PYEXE=py -3"
%PYEXE% -c "import tkinter,sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1 && goto ready
set "PYEXE=python"
%PYEXE% -c "import tkinter,sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1 && goto ready
set "PYEXE=python3"
%PYEXE% -c "import tkinter,sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1 && goto ready
echo Install Python 3.10 or newer with Tcl/Tk and IDLE, then reopen this file.
goto failed
:incomplete
echo Extract the entire ZIP before starting Converter Studio.
goto failed
:ready
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe -c "import tkinter, numpy, scipy" >nul 2>&1
    if not errorlevel 1 goto local
)
%PYEXE% -c "import numpy, scipy" >nul 2>&1 && goto start
echo The analytical models need NumPy and SciPy.
choice /M "Install these now in a local .venv for Converter Studio"
if errorlevel 2 goto start
%PYEXE% -m venv .venv || goto failed
.venv\Scripts\python.exe -m pip install -r requirements.txt || goto failed
:local
set "PYEXE=.venv\Scripts\python.exe"
:start
%PYEXE% "converter_studio.py" %*
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo.
pause
popd
exit /b 1
