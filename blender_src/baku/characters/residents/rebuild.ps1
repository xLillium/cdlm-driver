# Redirected to pure-Blender resident generator (blender_src/vehicle_people.py -- --master).
# The legacy Baku sculpt route was retired in Wave 5C-2 so it cannot overwrite the rebuilt residents.
param(
    [string]$Blender = 'C:/Users/OG/tools/blender/blender.exe'
)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path "$PSScriptRoot/../../../..").Path
$Options = @('--background','--factory-startup','--threads','5','--python-exit-code','1','--python')
function Assert-ResidentStep {
    if ($LASTEXITCODE -ne 0) { throw "Resident build failed with status $LASTEXITCODE" }
}
Push-Location -LiteralPath $Root
try {
    & $Blender @Options "blender_src/vehicle_people.py" -- --master
    Assert-ResidentStep
    & $Blender @Options "$PSScriptRoot/check_editable.py"
    Assert-ResidentStep
    node "$PSScriptRoot/audit.mjs"
    Assert-ResidentStep
    node --test --test-concurrency=4 qa/vehicle/walker.test.js tests/terrace.test.js tests/photoreal-pedestrians.test.js
    Assert-ResidentStep
}
finally {
    Pop-Location
}
