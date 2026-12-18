# Actualiza el overlay desde GitHub sin tocar tus ajustes personales.
# - config.js (valores por defecto) SI se actualiza.
# - config.local.js (tus ajustes) NUNCA se pisa.
# - Se conservan assets\piper (Piper, runtime, voces, muestras), el avatar,
#   las caras y los sonidos personalizados, y la carpeta de backups.
# Uso: doble click a actualizar.bat. Para probar sin internet:
#   powershell -File actualizar.ps1 -SourceDir C:\ruta\a\overlay-nuevo

param(
    [string]$SourceDir = ''
)

$ErrorActionPreference = 'Stop'

$Repo = 'Kukax/kirisushi-overlay'
$Branch = 'main'
$Root = (Get-Item -LiteralPath $PSScriptRoot).FullName
$ZipUrl = "https://github.com/$Repo/archive/refs/heads/$Branch.zip"

try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}

Write-Host 'Buscando la ultima version del overlay en GitHub...'

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("overlay-update-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null

function Test-EmptyLocal([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { return $true }
    try {
        $text = [IO.File]::ReadAllText($path)
        return ($text -match '@sin-ajustes')
    } catch {
        return $false
    }
}

function ConvertTo-LocalConfig([string]$text) {
    # Si ya viene envuelto en Object.assign no se toca.
    if ($text -match 'Object\.assign') { return $text }
    # Toma solo el primer objeto de config.js (ignora lineas posteriores
    # como window.OVERLAY_DEFAULTS) y lo mete en config.local.js.
    $m = [regex]::Match($text, '(?s)window\.OVERLAY_CONFIG\s*=\s*(\{.*\})\s*;')
    if (-not $m.Success) { return $text }
    $body = $m.Groups[1].Value
    return "/* Migrado de config.js al actualizar. */`r`n" +
           "Object.assign((window.OVERLAY_CONFIG = window.OVERLAY_CONFIG || {}), $body);`r`n"
}

function Write-Utf8NoBom([string]$path, [string]$text) {
    [IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))
}

try {
    if ($SourceDir) {
        $resolved = (Resolve-Path -LiteralPath $SourceDir).Path
        # Get-Item expande nombres cortos 8.3 para que coincida con FullName.
        $src = (Get-Item -LiteralPath $resolved).FullName.TrimEnd('\', '/')
        if (-not (Test-Path -LiteralPath (Join-Path $src 'config.js'))) {
            throw "La carpeta de origen no tiene config.js: $src"
        }
    } else {
        $zip = Join-Path $tmp 'overlay.zip'
        try {
            Invoke-WebRequest -Uri $ZipUrl -OutFile $zip -UseBasicParsing
        } catch {
            if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) { throw }
            & curl.exe -L -s -S -o $zip $ZipUrl
            if ($LASTEXITCODE -ne 0) { throw }
        }

        $extract = Join-Path $tmp 'src'
        Expand-Archive -LiteralPath $zip -DestinationPath $extract -Force
        $firstDir = Get-ChildItem -LiteralPath $extract -Directory | Select-Object -First 1
        if (-not $firstDir) { throw 'El zip no tiene la carpeta del repo.' }
        $src = $firstDir.FullName.TrimEnd('\', '/')
    }

    $localCfg = Join-Path $Root 'config.local.js'
    $defaultsCfg = Join-Path $Root 'config.js'
    $newDefaults = Join-Path $src 'config.js'

    # Migracion: si nunca uso config.local.js y su config.js tiene ajustes
    # (distinto a los defaults nuevos), lo copiamos a config.local.js y
    # dejamos backup de los dos archivos antes de tocar nada.
    $migrated = $false
    if ((Test-EmptyLocal $localCfg) -and (Test-Path -LiteralPath $defaultsCfg) -and (Test-Path -LiteralPath $newDefaults)) {
        $cur = ([IO.File]::ReadAllText($defaultsCfg) -replace "`r`n", "`n").Trim()
        $inc = ([IO.File]::ReadAllText($newDefaults) -replace "`r`n", "`n").Trim()
        if ($cur -ne $inc) {
            $backupDir = Join-Path $Root ("assets\backup\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
            New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
            Copy-Item -LiteralPath $defaultsCfg -Destination (Join-Path $backupDir 'config.js') -Force
            if (Test-Path -LiteralPath $localCfg) {
                Copy-Item -LiteralPath $localCfg -Destination (Join-Path $backupDir 'config.local.js') -Force
            }
            Write-Utf8NoBom $localCfg (ConvertTo-LocalConfig ([IO.File]::ReadAllText($defaultsCfg)))
            $migrated = $true
        }
    }

    # Archivos/carpetas que nunca se pisan:
    #   config.local.js  -> tus ajustes
    #   assets/piper     -> Piper, runtime, voces y muestras
    #   assets/backup    -> backups de actualizaciones
    $skipFiles = @('config.local.js')
    $skipPrefixes = @('assets/piper/', 'assets/backup/', 'backup/')
    # Personalizacion manual: si el archivo ya existe, se conserva el de ella.
    $keepFiles = @('assets/avatar.png')
    $keepPrefixes = @('assets/faces/', 'assets/sounds/')

    $copied = 0
    foreach ($file in (Get-ChildItem -LiteralPath $src -Recurse -File)) {
        $rel = $file.FullName.Substring($src.Length + 1).Replace('\', '/')
        if ($skipFiles -contains $rel) { continue }

        $skip = $false
        foreach ($p in $skipPrefixes) {
            if ($rel.StartsWith($p) -or ($rel + '/') -eq $p) { $skip = $true; break }
        }
        if ($skip) { continue }

        $dest = Join-Path $Root ($rel.Replace('/', '\'))
        if (Test-Path -LiteralPath $dest) {
            if ($keepFiles -contains $rel) { continue }
            $keep = $false
            foreach ($k in $keepPrefixes) {
                if ($rel.StartsWith($k)) { $keep = $true; break }
            }
            if ($keep) { continue }
        }

        $dir = Split-Path -Parent $dest
        if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        Copy-Item -LiteralPath $file.FullName -Destination $dest -Force
        $copied++
    }

    if (-not (Test-Path -LiteralPath $localCfg)) {
        $stub = "/* Tus ajustes personales del overlay. Este archivo no se reemplaza al actualizar. */`r`n" +
                "/* @sin-ajustes */`r`n" +
                "Object.assign((window.OVERLAY_CONFIG = window.OVERLAY_CONFIG || {}), {});`r`n"
        Write-Utf8NoBom $localCfg $stub
    }

    $sha = ''
    if (-not $SourceDir) {
        try {
            $commit = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/commits/$Branch" -Headers @{ 'User-Agent' = 'overlay-updater' } -TimeoutSec 10
            $sha = [string]$commit.sha
        } catch {}
    }

    Write-Host ''
    Write-Host "Overlay actualizado ($copied archivos)."
    if ($sha) { Write-Host ("Version: " + $sha.Substring(0, [Math]::Min(7, $sha.Length))) }
    if ($migrated) { Write-Host 'Tus ajustes anteriores pasaron a config.local.js (backup en assets\backup).' }
    Write-Host 'Se conservaron: config.local.js, avatar/caras/sonidos personalizados y assets\piper (Piper y voces).'
    Write-Host 'En OBS: apaga y prende el ojo de la fuente del overlay para ver los cambios.'
} catch {
    Write-Host ''
    Write-Host ("No se pudo actualizar: " + $_.Exception.Message)
    Write-Host 'Revisa la conexion a internet y volve a ejecutar actualizar.bat.'
    exit 1
} finally {
    if (Test-Path -LiteralPath $tmp) {
        Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
}
