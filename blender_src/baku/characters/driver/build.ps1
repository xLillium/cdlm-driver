# Windows PowerShell or pwsh. Only the two RIVE driver assets are rebuilt.
param(
    [string] $Blender = 'blender.exe',
    [string] $Baku = "$env:LOCALAPPDATA\baku\current\bin\ba.exe",
    [switch] $SkipStudio
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path.Replace('\','/')
$oldRuntime = $env:BAKU_RUNTIME_DIR
$env:BAKU_RUNTIME_DIR = Join-Path $env:TEMP 'ba-cdlm-driver'
$sessionName = 'cdlm-baku-driver'

function Invoke-DriverBlender([string] $ScriptName) {
    & $Blender --background --factory-startup --python-exit-code 1 --python (Join-Path $PSScriptRoot $ScriptName)
    if ($LASTEXITCODE -ne 0) { throw "Blender failed on $ScriptName" }
}

function Invoke-DriverBaku([string] $ScriptName, [hashtable] $Parameters) {
    $Parameters.root = $root
    $json = ConvertTo-Json -InputObject $Parameters -Compress
    if ($PSVersionTable.PSVersion.Major -lt 7 -or !$PSNativeCommandArgumentPassing -or $PSNativeCommandArgumentPassing -eq 'Legacy') {
        $json = $json.Replace('"','\"')
    }
    $reply = & $Baku --session $sessionName script (Join-Path $PSScriptRoot $ScriptName) --root $root --params $json
    if ($LASTEXITCODE -ne 0) { throw "Baku failed on $ScriptName $reply" }
    ($reply | ConvertFrom-Json).result | Format-Table | Out-Host
}

Push-Location -LiteralPath $root
try {
    Invoke-DriverBlender 'patterns.py'
    foreach ($key in @('driver','walker')) {
        Invoke-DriverBaku 'sculpt.js' @{ key = $key }
    }
    Invoke-DriverBlender 'finish.py'
    Invoke-DriverBlender 'seams.py'
    & node --test (Join-Path $PSScriptRoot 'verify.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Driver contract failure' }
    if (!$SkipStudio) {
        foreach ($shot in @('walker','driver','gloves','helmet')) {
            Invoke-DriverBaku 'studio.js' @{ shot = $shot; preview = $false }
        }
    }
}
finally {
    & $Baku --session $sessionName session.shutdown
    $env:BAKU_RUNTIME_DIR = $oldRuntime
    Pop-Location
}
