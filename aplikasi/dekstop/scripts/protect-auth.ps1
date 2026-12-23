param([Parameter(Mandatory=$true)][string]$OutputFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$envFile = Join-Path $root '.env'
# Only public client configuration may leave the Node process.
$config = node "--env-file=$envFile" "$PSScriptRoot\public-config.mjs"
if ($LASTEXITCODE -ne 0 -or !$config) { throw 'Konfigurasi publik tidak valid.' }
$bytes = [Text.Encoding]::UTF8.GetBytes($config)
$sealed = [Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
[IO.File]::WriteAllBytes($OutputFile,$sealed)
($config | ConvertFrom-Json).api
