provider "google" {
  project = var.project_id
  region  = "us-central1"
}

variable "project_id" {
  description = "The GCP Project ID"
  type        = string
}

variable "container_image" {
  description = "Container image for the Cloud Run service. Defaults to GCP's hello image for the initial apply; pass the pushed SHD-CCP image (e.g. via deploy.ps1) on subsequent applies."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

# 1. Enable Necessary Google Cloud APIs
resource "google_project_service" "enabled_apis" {
  for_each = toset([
    "run.googleapis.com",
    "alloydb.googleapis.com",
    "secretmanager.googleapis.com",
    "storage.googleapis.com",
    "servicenetworking.googleapis.com",
    "artifactregistry.googleapis.com"
  ])
  service            = each.key
  disable_on_destroy = false
}

# 2. Network Configuration
resource "google_compute_network" "main_vpc" {
  name                    = "shd-ccp-network-v2"
  auto_create_subnetworks = false
  depends_on              = [google_project_service.enabled_apis]
}

resource "google_compute_subnetwork" "subnet" {
  name          = "shd-ccp-subnet-v2"
  ip_cidr_range = "10.0.0.0/24"
  region        = "us-central1"
  network       = google_compute_network.main_vpc.id
}

resource "google_compute_global_address" "private_ip_alloc" {
  name          = "alloydb-ip-range-v2"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 16
  network       = google_compute_network.main_vpc.id
}

resource "google_service_networking_connection" "vpc_connection" {
  network                 = google_compute_network.main_vpc.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_ip_alloc.name]
}

# 3. AlloyDB Cluster
resource "google_alloydb_cluster" "shd_cluster" {
  cluster_id = "shd-ccp-cluster-v2"
  location   = "us-central1"
  network_config {
    network = google_compute_network.main_vpc.id
  }
  initial_user {
    user     = "postgres"
    password = "CHANGE_ME_SECURELY" 
  }
  depends_on = [google_service_networking_connection.vpc_connection]
}

resource "google_alloydb_instance" "shd_instance" {
  cluster       = google_alloydb_cluster.shd_cluster.name
  instance_id   = "shd-ccp-instance-v2"
  instance_type = "PRIMARY"
  machine_config {
    cpu_count = 2
  }
}

# 4. Cloud Storage
resource "google_storage_bucket" "shd_bucket" {
  name          = "${var.project_id}-shd-storage-v2"
  location      = "us-central1"
  force_destroy = true
  
  lifecycle_rule {
    condition {
      age = 90
    }
    action {
      type          = "SetStorageClass"
      storage_class = "ARCHIVE"
    }
  }
}

# 5. Secret Manager
resource "google_secret_manager_secret" "encryption_key" {
  secret_id = "shd-ccp-encryption-key-v2"
  replication {
    auto {}
  }
}

# 6. IAM
resource "google_service_account" "run_sa" {
  account_id   = "shd-ccp-run-sa-v2"
  display_name = "Cloud Run Service Account for SHD-CCP V2"
}

resource "google_project_iam_member" "alloydb_client" {
  project = var.project_id
  role    = "roles/alloydb.client"
  member  = "serviceAccount:${google_service_account.run_sa.email}"
}

resource "google_storage_bucket_iam_member" "storage_admin" {
  bucket = google_storage_bucket.shd_bucket.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.run_sa.email}"
}

resource "google_secret_manager_secret_iam_member" "secret_accessor" {
  secret_id = google_secret_manager_secret.encryption_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.run_sa.email}"
}

# 7. Artifact Registry for Docker Images
resource "google_artifact_registry_repository" "shd_repo" {
  location      = "us-central1"
  repository_id = "shd-ccp-v2"
  description   = "SHD-CCP Docker repository"
  format        = "DOCKER"
}

# 8. Cloud Run
resource "google_cloud_run_v2_service" "shd_api" {
  name     = "shd-ccp-api-v2"
  location = "us-central1"
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.run_sa.email
    
    vpc_access {
      network_interfaces {
        network    = google_compute_network.main_vpc.name
        subnetwork = google_compute_subnetwork.subnet.name
      }
      egress = "PRIVATE_RANGES_ONLY"
    }

    containers {
      # Parametric: defaults to the hello image for the first apply, then the
      # pushed SHD-CCP image via -var="container_image=…" (see deploy.ps1).
      image = var.container_image

      ports {
        container_port = 8080
      }

      env {
        name  = "DB_HOST"
        value = google_alloydb_cluster.shd_cluster.ip_address
      }
      env {
        name  = "BUCKET_NAME"
        value = google_storage_bucket.shd_bucket.name
      }
    }
  }
  depends_on = [google_project_service.enabled_apis]
}

output "cloud_run_url" {
  value = google_cloud_run_v2_service.shd_api.uri
}
