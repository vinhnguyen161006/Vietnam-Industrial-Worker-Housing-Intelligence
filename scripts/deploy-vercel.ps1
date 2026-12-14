[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ApiUrl,
    [string]$GoogleClientId,
    [string]$ProjectName = "viwhi",
    [switch]$Prod,
    [switch]$SkipChecks
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root "frontend"

if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) {
    throw "Vercel CLI not found. Run: npm install -g vercel"
}

$ApiUrl = $ApiUrl.TrimEnd("/")
if ($ApiUrl -notmatch "^https://") {
    throw "ApiUrl must start with https://. A Vercel page is served over HTTPS and the browser blocks an HTTP API."
}
if ($ApiUrl -notmatch "/api/v1$") {
    $ApiUrl = "$ApiUrl/api/v1"
}

Push-Location $frontend
try {
    if (-not (Test-Path "node_modules")) {
        npm ci
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
    }

    if (-not $SkipChecks) {
        $env:VITE_API_BASE_URL = $ApiUrl
        $env:VITE_GOOGLE_CLIENT_ID = $GoogleClientId
        npx tsc -b
        if ($LASTEXITCODE -ne 0) { throw "Type check failed" }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "Build failed" }
    }

    if (-not (Test-Path ".vercel/project.json")) {
        vercel link --yes --project $ProjectName
        if ($LASTEXITCODE -ne 0) { throw "vercel link failed. Run: vercel login" }
    }

    $deployArgs = @("deploy", "--yes", "--build-env", "VITE_API_BASE_URL=$ApiUrl")
    if ($GoogleClientId) { $deployArgs += @("--build-env", "VITE_GOOGLE_CLIENT_ID=$GoogleClientId") }
    if ($Prod) { $deployArgs += "--prod" }

    Write-Host "Deploying to Vercel ($(if ($Prod) { 'production' } else { 'preview' })), API: $ApiUrl"
    vercel @deployArgs
    if ($LASTEXITCODE -ne 0) { throw "vercel deploy failed" }
}
finally {
    Pop-Location
}
