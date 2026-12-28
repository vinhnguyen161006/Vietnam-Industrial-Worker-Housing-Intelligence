[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$DatabaseUrl,
    [Parameter(Mandatory = $true)]
    [string]$CorsOrigins,
    [string]$GoogleClientId,
    [string]$JwtSecret,
    [string]$ProjectName = "viwhi-api",
    [switch]$LoadData,
    [switch]$Prod
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$stage = Join-Path $env:TEMP "viwhi-api-stage"

if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) {
    throw "Vercel CLI not found. Run: npm install -g vercel"
}

$plainUrl = $DatabaseUrl -replace "^postgres(ql)?(\+psycopg)?://", "postgresql://"
$sqlalchemyUrl = $plainUrl -replace "^postgresql://", "postgresql+psycopg://"

if ($LoadData) {
    $directUrl = $plainUrl -replace "-pooler", ""
    docker exec viwhi-db pg_dump -U viwhi -d viwhi -Fc --no-owner --no-privileges -f /tmp/viwhi.dump
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed. Is the viwhi-db container running?" }
    docker exec viwhi-db pg_restore --no-owner --no-privileges --clean --if-exists -d $directUrl /tmp/viwhi.dump
    Write-Host "pg_restore exit code: $LASTEXITCODE (warnings about extensions or spatial_ref_sys are normal)"
}

New-Item -ItemType Directory -Force $stage | Out-Null
Get-ChildItem $stage -Force | Where-Object { $_.Name -ne ".vercel" } | Remove-Item -Recurse -Force

Copy-Item (Join-Path $backend "app") (Join-Path $stage "app") -Recurse
Get-ChildItem (Join-Path $stage "app") -Recurse -Directory -Filter "__pycache__" | Remove-Item -Recurse -Force
Remove-Item (Join-Path $stage "app/etl") -Recurse -Force


Copy-Item (Join-Path $backend "requirements.txt") (Join-Path $stage "requirements.txt")

$vercelJson = '{"regions":["sin1"]}'
[System.IO.File]::WriteAllText((Join-Path $stage "vercel.json"), $vercelJson)

Push-Location $stage
try {
    if (-not (Test-Path ".vercel/project.json")) {
        vercel link --yes --project $ProjectName
        if ($LASTEXITCODE -ne 0) { throw "vercel link failed. Run: vercel login" }
    }

    $sqlalchemyUrl | vercel env add DATABASE_URL production --force
    $CorsOrigins | vercel env add CORS_ORIGINS production --force
    $sqlalchemyUrl | vercel env add DATABASE_URL preview --force
    $CorsOrigins | vercel env add CORS_ORIGINS preview --force
    if ($GoogleClientId) {
        $GoogleClientId | vercel env add GOOGLE_CLIENT_ID production --force
        $GoogleClientId | vercel env add GOOGLE_CLIENT_ID preview --force
    }
    if ($JwtSecret) {
        $JwtSecret | vercel env add JWT_SECRET production --force
        $JwtSecret | vercel env add JWT_SECRET preview --force
    }

    $deployArgs = @("deploy", "--yes")
    if ($Prod) { $deployArgs += "--prod" }
    vercel @deployArgs
    if ($LASTEXITCODE -ne 0) { throw "vercel deploy failed" }
}
finally {
    Pop-Location
}
