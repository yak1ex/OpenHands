
param(
    [switch]$Server
)

$GIT = 'c:\cygwin64\bin\git.exe'
$ORIG_PATH = $env:PATH
try {
    if (Test-Path $GIT) {
        $env:PATH = "c:\cygwin64\bin;$env:PATH"
    } else {
        $GIT = 'git'
    }

    $local_script = if ($Server) { 'start-server.local.ps1' } else { 'start-backend.local.ps1' }
    . (Join-Path $PSScriptRoot $local_script)
    $folders = @(
        $PSScriptRoot
        $env:OH_AGENT_SERVER_LOCAL_PATH
        $env:OH_AUTOMATION_LOCAL_PATH
    )

    foreach ($folder in $folders) {
        Push-Location $folder
        try {
            Write-Host "Fetching $folder"
            & $GIT fetch origin
            if ($LASTEXITCODE -ne 0) { throw "git fetch failed" }

            $branch = & $GIT branch -r --format='%(refname:short)' |
                Where-Object { $_ -match '^origin/local/(.+-)?v?\d+\.\d+\.\d+$' } |
                Sort-Object {
                    [version]([regex]::Match($_, '\d+\.\d+\.\d+$').Value)
                } -Descending |
                Select-Object -First 1

            if (-not $branch) {
                throw "No matching branch found in $folder"
            }

            $localBranch = $branch -replace '^origin/', ''

            Write-Host "Updating $folder ($localBranch)"
            & $GIT switch $localBranch 2>$null
            if ($LASTEXITCODE -ne 0) {
                & $GIT switch --track $branch
                if ($LASTEXITCODE -ne 0) { throw "git switch failed" }
            }

            & $GIT pull --ff-only
            if ($LASTEXITCODE -ne 0) { throw "git pull failed" }
        }
        finally {
            Pop-Location
        }
    }
}
finally {
    $env:PATH = $ORIG_PATH
}

$script = if ($Server) { 'start-server.ps1' } else { 'start-backend.ps1' }

Push-Location $PSScriptRoot
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }

    if ($Server -and $env:OH_AGENT_SERVER_LOCAL_PATH) {
        # Keep Settings UI's bundled ACP provider defaults in sync with the local SDK pin.
        $srcAcpProviders = Join-Path $env:OH_AGENT_SERVER_LOCAL_PATH 'clients\typescript\src\models\acp-providers.json'
        $dstAcpProviders = Join-Path $PSScriptRoot 'node_modules\@openhands\typescript-client\dist\models\acp-providers.json'
        if (-not (Test-Path $srcAcpProviders)) {
            throw "Missing local ACP providers JSON: $srcAcpProviders"
        }
        if (-not (Test-Path (Split-Path $dstAcpProviders -Parent))) {
            throw "Missing @openhands/typescript-client dist models dir: $(Split-Path $dstAcpProviders -Parent)"
        }
        Write-Host "Syncing local acp-providers.json for UI consistency"
        Copy-Item -LiteralPath $srcAcpProviders -Destination $dstAcpProviders -Force
    }

    & (Join-Path $PSScriptRoot $script)
}
finally {
    Pop-Location
}
