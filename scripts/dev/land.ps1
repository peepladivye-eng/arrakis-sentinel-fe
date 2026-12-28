<#
.SYNOPSIS
    Lands a lane branch into main from the primary project folder.
.DESCRIPTION
    Asserts the current directory is the primary project folder on a clean `main`
    branch, merges the specified local branch, and runs `npm install` and
    `npm run check`. On merge conflicts it stops without aborting, resetting, or
    pushing, and prints git status, conflicted files, and conflict hunks.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Branch,

    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-Step {
    param([string]$Message)
    Write-Host "[land] $Message"
}

function Fail {
    param([string]$Message)
    Write-Error "[land] ERROR: $Message" -ErrorAction Continue
    exit 1
}

if ($DryRun) {
    Write-Step "DRY RUN - no commands will be executed."
    Write-Host "  assert: current directory is the primary project folder (git-dir == git-common-dir)"
    Write-Host "  assert: git branch --show-current == 'main'"
    Write-Host "  assert: git status --porcelain is empty"
    Write-Host "  assert: local branch 'refs/heads/$Branch' exists"
    Write-Host "  run:    git merge $Branch"
    Write-Host "  on conflict: git status; git diff --name-only --diff-filter=U; git diff (stop; never abort/reset/push)"
    Write-Host "  on clean merge:"
    Write-Host "    npm install"
    Write-Host "    npm run check"
    Write-Host "    git log --oneline -4"
    exit 0
}

# Ensure we are inside a git work tree.
$null = git rev-parse --is-inside-work-tree 2>$null
if ($LASTEXITCODE -ne 0) {
    Fail "Current directory is not inside a git repository."
}

# Assert this is the primary project folder (not a linked lane worktree).
$gitDirRaw = (git rev-parse --git-dir).Trim()
$commonDirRaw = (git rev-parse --git-common-dir).Trim()
if ([System.IO.Path]::IsPathRooted($gitDirRaw)) {
    $gitDir = [System.IO.Path]::GetFullPath($gitDirRaw)
} else {
    $gitDir = [System.IO.Path]::GetFullPath((Join-Path (Get-Location).Path $gitDirRaw))
}
if ([System.IO.Path]::IsPathRooted($commonDirRaw)) {
    $commonDir = [System.IO.Path]::GetFullPath($commonDirRaw)
} else {
    $commonDir = [System.IO.Path]::GetFullPath((Join-Path (Get-Location).Path $commonDirRaw))
}
if ($gitDir.TrimEnd('\', '/') -ne $commonDir.TrimEnd('\', '/')) {
    Fail "Must be run from the primary project folder, not a linked worktree (git-dir: $gitDir, common-dir: $commonDir)."
}

# Assert current branch is main.
$currentBranch = (git branch --show-current).Trim()
if ($currentBranch -ne 'main') {
    Fail "Current branch must be 'main' (found '$currentBranch')."
}

# Assert working tree is clean.
$dirty = git status --porcelain
if ($LASTEXITCODE -ne 0) {
    Fail "Failed to inspect git status."
}
if (-not [string]::IsNullOrWhiteSpace(($dirty -join "`n"))) {
    Write-Host "Working tree is not clean:"
    git status
    Fail "Commit or stash changes on 'main' before landing '$Branch'."
}

# Verify the target local branch exists.
$null = git rev-parse --verify --quiet "refs/heads/$Branch"
if ($LASTEXITCODE -ne 0) {
    Fail "Local branch '$Branch' does not exist."
}

Write-Step "Merging '$Branch' into 'main'..."
git merge $Branch
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Step "Merge conflict or failure while merging '$Branch'. Stopping (never aborting, resetting, or pushing)."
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

Write-Step "Landing complete. Recent history:"
git log --oneline -4
