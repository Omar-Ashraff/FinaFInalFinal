# Rebuilds market-sandbox.nlogo (from model-code.txt + model-widgets.txt) and
# bakes it into market-sandbox.html (offline NetLogo Web standalone + model).
# Run from this directory:  powershell -ExecutionPolicy Bypass -File build-model.ps1
# Requires: ref-shapes.txt / ref-linkshapes.txt (extracted once from a NetLogo
# models-library file) and nlw-standalone.html (downloaded from netlogoweb.org).

$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

$code    = Get-Content (Join-Path $dir 'model-code.txt')    -Raw -Encoding UTF8
$widgets = Get-Content (Join-Path $dir 'model-widgets.txt') -Raw -Encoding UTF8
$shapes  = Get-Content (Join-Path $dir 'ref-shapes.txt')     -Raw -Encoding UTF8
$links   = Get-Content (Join-Path $dir 'ref-linkshapes.txt') -Raw -Encoding UTF8

$info = @'
## MARKESTATE Market Sandbox

Illustrative agent-based model of inventory clearance. Buyer leads spawn per
marketing channel (count proportional to channel budget / CPL), carry a segment
interest, and try to reserve unsold units in their segment zone. Mismatched or
slow leads expire as wasted spend.

This model explores trade-offs. It is NOT a forecast. All data (channels,
budgets, segments, unit counts, priority weights) is injected from a real
MARKESTATE pipeline run; conversion assumptions are editable sliders.
'@

$sep = "@#$#@#$#@"
$nl  = "`n"
$nlogo = ($code.TrimEnd() + $nl + $sep + $nl +
          $widgets.TrimEnd() + $nl + $sep + $nl +
          $info.TrimEnd() + $nl + $sep + $nl +
          $shapes.TrimEnd() + $nl + $sep + $nl +
          "NetLogo 6.0.4" + $nl + $sep + $nl +
          $nl + $sep + $nl +
          $nl + $sep + $nl +
          $nl + $sep + $nl +
          $nl + $sep + $nl +
          $links.TrimEnd() + $nl + $sep + $nl +
          "0" + $nl + $sep + $nl)

[System.IO.File]::WriteAllText((Join-Path $dir 'market-sandbox.nlogo'), $nlogo)
Write-Host "market-sandbox.nlogo written ($($nlogo.Length) chars)"

# Bake into the standalone HTML
$shell = Get-Content (Join-Path $dir 'nlw-standalone.html') -Raw -Encoding UTF8
$marker = '<script type="text/nlogo" id="nlogo-code" data-filename="model.nlogox"></script>'
if (-not $shell.Contains($marker)) { throw "Injection marker not found in nlw-standalone.html" }
$safe = $nlogo -replace '</script', '<\/script'
$inject = '<script type="text/nlogo" id="nlogo-code" data-filename="market-sandbox.nlogo">' + $safe + '</script>'
$out = $shell.Replace($marker, $inject)
[System.IO.File]::WriteAllText((Join-Path $dir 'market-sandbox.html'), $out)
Write-Host "market-sandbox.html written ($($out.Length) chars)"
