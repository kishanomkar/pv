param(
  [string]$Python = ""
)

$ErrorActionPreference = "Stop"
$servicePath = Split-Path -Parent $MyInvocation.MyCommand.Path
$modelPath = Join-Path $servicePath "hand_landmarker.task"

if ([string]::IsNullOrWhiteSpace($Python)) {
  $venvPython = Join-Path $servicePath ".venv\Scripts\python.exe"
  if (Test-Path $venvPython) {
    $Python = $venvPython
  } else {
    $pythonCommand = Get-Command python -ErrorAction Stop
    $Python = $pythonCommand.Source
  }
}

$requirementsPath = Join-Path $servicePath "build-requirements.txt"
if (-not (Test-Path $requirementsPath)) {
  throw "Build requirements not found: $requirementsPath"
}

Push-Location $servicePath
try {
  & $Python -m PyInstaller `
    --noconfirm `
    --clean `
    --onefile `
    --name gesturelink-cv `
    --distpath (Join-Path $servicePath "dist") `
    --workpath (Join-Path $servicePath "build\pyinstaller") `
    --specpath (Join-Path $servicePath "build") `
    --add-data "$modelPath;." `
    --collect-all mediapipe `
    --collect-all cv2 `
    camera.py

  if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller exited with code $LASTEXITCODE."
  }
} finally {
  Pop-Location
}

$agentPath = Join-Path $servicePath "dist\gesturelink-cv.exe"
if (-not (Test-Path $agentPath)) {
  throw "PyInstaller completed without producing $agentPath"
}

& $agentPath --check-bundle
if ($LASTEXITCODE -ne 0) {
  throw "The built camera agent failed its bundle smoke check."
}

Write-Host "Built local camera agent: $agentPath"
