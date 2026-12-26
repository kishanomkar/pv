$ErrorActionPreference = "Stop"

$projectRoot = $PSScriptRoot
$backendPath = Join-Path $projectRoot "backend"
$frontendPath = Join-Path $projectRoot "frontend"
$cvPath = Join-Path $projectRoot "cv-service"

function Test-Listener {
  param([int]$Port)

  $listeners = Get-NetTCPConnection `
    -LocalPort $Port `
    -State Listen `
    -ErrorAction SilentlyContinue

  return [bool]$listeners
}

function Wait-HttpEndpoint {
  param(
    [string]$Url,
    [int]$TimeoutSeconds = 60
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $response = Invoke-WebRequest `
        -Uri $Url `
        -TimeoutSec 3 `
        -UseBasicParsing
      if ($response.StatusCode -eq 200) {
        return $response
      }
    } catch {
      Start-Sleep -Seconds 1
    }
  }

  throw "Timed out waiting for $Url"
}

function Start-ProjectTerminal {
  param(
    [string]$WorkingDirectory,
    [string]$Command
  )

  Start-Process `
    -FilePath "powershell.exe" `
    -WorkingDirectory $WorkingDirectory `
    -ArgumentList @("-NoExit", "-Command", $Command) | Out-Null
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js is required. Install Node.js, then run this script again."
}

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  throw "Python is required. Install Python and the cv-service dependencies."
}

if (-not (Test-Path (Join-Path $backendPath "node_modules"))) {
  throw "Backend dependencies are missing. Run 'npm install' in backend first."
}

if (-not (Test-Path (Join-Path $frontendPath "node_modules"))) {
  throw "Frontend dependencies are missing. Run 'npm install' in frontend first."
}

$backendHealthy = $false
try {
  $backendResponse = Invoke-RestMethod `
    -Uri "http://127.0.0.1:5000/" `
    -TimeoutSec 3
  $backendHealthy = $backendResponse.message -eq "GestureLink backend is running"
} catch {
  $backendHealthy = $false
}

if (-not $backendHealthy) {
  if (Test-Listener -Port 5000) {
    throw "Port 5000 is occupied by a different service."
  }

  Start-ProjectTerminal `
    -WorkingDirectory $backendPath `
    -Command "npm start"
  Write-Host "Waiting for backend..."
  Wait-HttpEndpoint -Url "http://127.0.0.1:5000/" | Out-Null
} else {
  Write-Host "Backend is already running."
}

$frontendHealthy = $false
try {
  $frontendResponse = Invoke-WebRequest `
    -Uri "http://localhost:5173/" `
    -TimeoutSec 3 `
    -UseBasicParsing
  $frontendHealthy = $frontendResponse.StatusCode -eq 200
} catch {
  $frontendHealthy = $false
}

if (-not $frontendHealthy) {
  if (Test-Listener -Port 5173) {
    throw "Port 5173 is occupied by a different service."
  }

  Start-ProjectTerminal `
    -WorkingDirectory $frontendPath `
    -Command "npm run dev -- --host 127.0.0.1"
  Write-Host "Waiting for frontend..."
  Wait-HttpEndpoint -Url "http://localhost:5173/" | Out-Null
} else {
  Write-Host "Frontend is already running."
}

$gestureServiceHealthy = $false
try {
  $gestureHealth = Invoke-RestMethod `
    -Uri "http://127.0.0.1:8001/health" `
    -TimeoutSec 3
  $gestureServiceHealthy = $true
} catch {
  $gestureServiceHealthy = $false
}

if (-not $gestureServiceHealthy) {
  if (Test-Listener -Port 8001) {
    throw "Port 8001 is occupied by a service that is not GestureLink."
  }

  Start-ProjectTerminal `
    -WorkingDirectory $cvPath `
    -Command "python camera.py"
  Write-Host "Waiting for local camera agent..."
  $healthResponse = Wait-HttpEndpoint `
    -Url "http://127.0.0.1:8001/health" `
    -TimeoutSeconds 90
  $gestureHealth = $healthResponse.Content | ConvertFrom-Json
} else {
  Write-Host "Local camera agent is already running."
}

if ($gestureHealth.status -eq "error") {
  Write-Warning "Camera agent reports: $($gestureHealth.error)"
} else {
  Write-Host "Camera agent is ready. It opens the webcam when a workspace is entered."
}

Start-Process "http://localhost:5173"
Write-Host "GestureLink opened at http://localhost:5173"
