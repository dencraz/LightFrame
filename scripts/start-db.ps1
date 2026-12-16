$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$mysqlRoot = Join-Path $projectRoot 'mysql-local'
$mysqlData = Join-Path $mysqlRoot 'data'
$mysqlConfig = Join-Path $mysqlRoot 'my.ini'

function Find-Mysqld {
    $candidates = @(
        'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe',
        'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe'
    )
    $programFilesMySql = 'C:\Program Files\MySQL'
    if (Test-Path -LiteralPath $programFilesMySql) {
        $discovered = Get-ChildItem -LiteralPath $programFilesMySql -Directory -ErrorAction SilentlyContinue |
            Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName 'bin\mysqld.exe' }
        $candidates += $discovered
    }
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) {
            return $candidate
        }
    }
    $cmd = Get-Command mysqld -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { return $cmd.Source }
    return $null
}

$mysqld = Find-Mysqld
if (-not $mysqld) {
    throw 'MySQL Server (mysqld.exe) was not found. Install MySQL Server 8.x or add mysqld to PATH.'
}

$mysqlBaseDir = Split-Path -Parent (Split-Path -Parent $mysqld)
if (-not (Test-Path -LiteralPath $mysqlRoot)) {
    New-Item -ItemType Directory -Path $mysqlRoot -Force | Out-Null
}

# Dynamically rewrite my.ini with current project paths (no hardcoded drive/folder)
$baseDirIni = $mysqlBaseDir -replace '\\', '/'
$dataDirIni = $mysqlData -replace '\\', '/'
$iniContent = @"
[mysqld]
basedir=$baseDirIni
datadir=$dataDirIni
port=3306
bind-address=127.0.0.1
"@
Set-Content -LiteralPath $mysqlConfig -Value $iniContent -Encoding Ascii

# Detect our own instance by the port it listens on, not by the presence of
# any mysqld process. This allows another MySQL (for example a second project
# copy) to keep running on a different port at the same time.
$ownListener = $false
$portOwner = Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
if ($portOwner) {
    $ownerProc = Get-CimInstance Win32_Process -Filter "ProcessId = $($portOwner.OwningProcess)" -ErrorAction SilentlyContinue
    if ($ownerProc -and $ownerProc.CommandLine -and ($ownerProc.CommandLine -like "*$mysqlConfig*")) {
        $ownListener = $true
    } else {
        throw 'Port 3306 is occupied by another MySQL server. Stop MySQL/XAMPP, then retry npm run db:start.'
    }
}

if (-not $ownListener) {
    Write-Host "Starting local MySQL from $dataDirIni ..."
    Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=`"$mysqlConfig`"" -WindowStyle Hidden
} else {
    Write-Host 'Local MySQL is already running on port 3306.'
}

$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new()
        $tcp.Connect('127.0.0.1', 3306)
        $tcp.Dispose()
        $ready = $true
        break
    } catch {
        Start-Sleep -Seconds 1
    }
}

if (-not $ready) { throw 'MySQL did not respond on port 3306 within 30 seconds.' }

Push-Location $projectRoot
try {
    & node (Join-Path $PSScriptRoot 'init-db.cjs')
    if ($LASTEXITCODE -ne 0) { throw 'Database setup failed.' }
} finally {
    Pop-Location
}
