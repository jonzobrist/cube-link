$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force -Path build | Out-Null
$exe = "build\Cube-Link-STT-Windows.exe"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /optimize+ /target:winexe /platform:anycpu /reference:System.Management.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/out:$exe" Receiver.cs
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
$test = Start-Process -FilePath $exe -ArgumentList "--test" -Wait -PassThru
if ($test.ExitCode -ne 0) { throw "Receiver tests failed" }
