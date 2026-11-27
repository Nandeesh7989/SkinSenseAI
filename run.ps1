$env:PATH = "C:\Users\nande\AppData\Local\Programs\nodejs;$env:PATH"
Set-Location $PSScriptRoot
Write-Host "SkinSense AI Platform" -ForegroundColor Cyan
Write-Host "Starting on http://localhost:3000..." -ForegroundColor Green
npm run dev
