# Invoke from the repository root in PowerShell with Blender 5.3 and Baku.
param(
    [string]$Baku = "$env:LOCALAPPDATA\baku\current\bin\ba.exe",
    [string]$Blender = 'blender',
    [switch]$NoStudio
)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path "$PSScriptRoot/../../../..").Path
$Tmp = Join-Path $Root 'qa/tmp/baku-chars/residents'
$Session = 'cdlm-baku-residents-p2'
$previousRuntime = $env:BAKU_RUNTIME_DIR
$env:BAKU_RUNTIME_DIR = Join-Path $env:TEMP 'ba-rsp2'
$Utf8 = [Text.UTF8Encoding]::new($false)
$Options = @('--background','--factory-startup','--threads','5','--python-exit-code','1','--python')
function Assert-ResidentStep {
    if ($LASTEXITCODE -ne 0) { throw "Resident build failed with status $LASTEXITCODE" }
}
Push-Location -LiteralPath $Root
try {
    New-Item -Path $Tmp -Force -ItemType Directory | Out-Null
    [IO.File]::WriteAllText("$Tmp/selection.txt", 'abcdef', $Utf8)
    & $Blender @Options "$PSScriptRoot/build.py" -- prepare abcdef
    Assert-ResidentStep
    & $Baku --session $Session script "$PSScriptRoot/sculpt.js" --root $Tmp
    Assert-ResidentStep
    & $Blender @Options "$PSScriptRoot/build.py" -- final abcdef
    Assert-ResidentStep
    & $Blender @Options "$PSScriptRoot/check_editable.py"
    Assert-ResidentStep
    node "$PSScriptRoot/audit.mjs"
    Assert-ResidentStep
    node --test qa/vehicle/walker.test.js tests/terrace.test.js
    Assert-ResidentStep
    if (!$NoStudio) {
        node "$PSScriptRoot/poses.mjs"
        Assert-ResidentStep
        & $Blender @Options "$PSScriptRoot/studio.py" -- final
        Assert-ResidentStep
        [IO.File]::WriteAllText("$Tmp/shots.txt", 'front back portraits details motion', $Utf8)
        & $Baku --session $Session script "$PSScriptRoot/render.js" --root $Tmp
        Assert-ResidentStep
    }
}
finally {
    & $Baku --session $Session session.shutdown
    $env:BAKU_RUNTIME_DIR = $previousRuntime
    Pop-Location
}
