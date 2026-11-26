# Runs the Supabase CLI inside Docker (Windows blocks the native supabase.exe on this PC).
# Usage:  .\scripts\supabase.ps1 start | stop | status | db reset | migration new <name> ...
#
# The project is mounted at the same path Docker Desktop uses for C:\apps\SqColor, so the
# containers the CLI starts can mount supabase/ files correctly.
$ErrorActionPreference = 'Continue'
$image = 'twirly-supabase-cli:3.4.0'
$project = (Resolve-Path "$PSScriptRoot\..").Path
$drive = $project.Substring(0, 1).ToLower()
$inner = "/run/desktop/mnt/host/$drive" + ($project.Substring(2) -replace '\\', '/')

docker image inspect $image *> $null
if ($LASTEXITCODE -ne 0) {
  docker build -t $image -f "$PSScriptRoot\supabase-cli.Dockerfile" $PSScriptRoot
}

docker run --rm `
  --network host `
  -v //var/run/docker.sock:/var/run/docker.sock `
  -v "${project}:${inner}" `
  -w $inner `
  $image @args
exit $LASTEXITCODE
