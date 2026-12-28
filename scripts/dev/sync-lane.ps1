<#
.SYNOPSIS
    Merges local `main` into the current lane worktree.
.DESCRIPTION
    Performs a local-only `git merge main` (no fetch). On any conflict it stops
    without aborting, resetting, or pushing, and prints git status, conflicted
    files, and conflict hunks. Otherwise runs `npm install` and `npm run check`.
#>
[CmdletBinding()]
param(
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-Step {
    param([string]$Message)
    Write-Host "[sync-lane] $Message"
}

function Fail {
    param([string]$Message)
    Write-Error "[sync-lane] ERROR: $Message" -ErrorAction Continue
    exit 1
}

if ($DryRun) {
    Write-Step "DRY RUN - no commands will be executed."
    Write-Host "  assert: inside a git work tree"
    Write-Host "  assert: local branch 'refs/heads/main' exists (no fetch)"
    Write-Host "  run:    git merge main"
    Write-Host "  on conflict: git status; git diff --name-only --diff-filter=U; git diff (stop; never abort/reset/push)"
    Write-Host "  on clean merge:"
    Write-Host "    npm install"
    Write-Host "    npm run check"
    exit 0
}

$null = git rev-parse --is-inside-work-tree 2>$null
if ($LASTEXITCODE -ne 0) {
    Fail "Current directory is not inside a git work tree."
}

$null = git rev-parse --verify --quiet "refs/heads/main"
if ($LASTEXITCODE -ne 0) {
    Fail "Local branch 'main' does not exist."
}

Write-Step "Merging local 'main' into current worktree (no fetch)..."
git merge main
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Step "Merge conflict or failure while merging 'main'. Stopping (never aborting, resetting, or pushing)."
    Write-Host ""
    Write-Host "=== git status ==="
    git status
    Write-Host ""
    Write-Host "=== conflicted files ==="
    git diff --name-only --diff-filter=U
    Write-Host ""
    Write-Host "=== conflict hunks ==="
    git diff
    exit 1
}

Write-Step "Running npm install..."
npm install
if ($LASTEXITCODE -ne 0) {
    Fail "npm install failed with exit code $LASTEXITCODE."
}

Write-Step "Running npm run check..."
npm run check
if ($LASTEXITCODE -ne 0) {
    Fail "npm run check failed with exit code $LASTEXITCODE."
}

Write-Step "Sync complete."
