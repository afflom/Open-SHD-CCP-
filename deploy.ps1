# Deployment Script for SHD-CCP
# Prerequisites: gcloud, terraform, docker installed and authenticated

$PROJECT_ID = "YOUR_PROJECT_ID" # <--- UPDATE THIS
$REGION = "us-central1"
$REPO_NAME = "shd-ccp-v2"
$IMAGE_NAME = "gui-v2"

# 1. Authenticate Docker with Artifact Registry
Write-Host "Authenticating Docker..." -ForegroundColor Cyan
gcloud auth configure-docker $REGION-docker.pkg.dev

# 2. Build and Push the Image
Write-Host "Building Docker image..." -ForegroundColor Cyan
docker build -t $REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/$IMAGE_NAME:latest .

Write-Host "Pushing Docker image..." -ForegroundColor Cyan
docker push $REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/$IMAGE_NAME:latest

# 3. Terraform Init and Apply
Write-Host "Initializing Terraform..." -ForegroundColor Cyan
terraform init

Write-Host "Applying Infrastructure..." -ForegroundColor Cyan
# Passing project_id as a variable
terraform apply -var="project_id=$PROJECT_ID" -auto-approve

Write-Host "Deployment complete!" -ForegroundColor Green
