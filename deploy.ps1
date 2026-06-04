# Deployment Script for SHD-CCP
# Prerequisites: gcloud, terraform, docker installed and authenticated
#
# Usage:
#   ./deploy.ps1 -ProjectId my-gcp-project
#   ./deploy.ps1            # falls back to $env:GOOGLE_CLOUD_PROJECT, then `gcloud config`

param(
  [string]$ProjectId = $(if ($env:GOOGLE_CLOUD_PROJECT) { $env:GOOGLE_CLOUD_PROJECT } else { (gcloud config get-value project 2>$null) }),
  [string]$Region = "us-central1",
  [string]$RepoName = "shd-ccp-v2",
  [string]$ImageName = "gui-v2"
)

if (-not $ProjectId) {
  Write-Error "No project id. Pass -ProjectId, set GOOGLE_CLOUD_PROJECT, or run 'gcloud config set project <id>'."
  exit 1
}

$Image = "$Region-docker.pkg.dev/$ProjectId/$RepoName/$ImageName:latest"
Write-Host "Deploying SHD-CCP to project '$ProjectId' (image: $Image)" -ForegroundColor Cyan

# 1. Authenticate Docker with Artifact Registry
Write-Host "Authenticating Docker..." -ForegroundColor Cyan
gcloud auth configure-docker "$Region-docker.pkg.dev"

# 2. Build and Push the Image
Write-Host "Building Docker image..." -ForegroundColor Cyan
docker build -t $Image .

Write-Host "Pushing Docker image..." -ForegroundColor Cyan
docker push $Image

# 3. Terraform Init and Apply (wires the pushed image in one pass)
Write-Host "Initializing Terraform..." -ForegroundColor Cyan
terraform init

Write-Host "Applying Infrastructure..." -ForegroundColor Cyan
terraform apply -var="project_id=$ProjectId" -var="container_image=$Image" -auto-approve

Write-Host "Deployment complete!" -ForegroundColor Green
