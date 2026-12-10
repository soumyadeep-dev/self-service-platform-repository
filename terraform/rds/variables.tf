variable "region" {
  description = "AWS region for the database."
  type        = string
}

variable "request_id" {
  description = "CloudLaunch request ID used to create unique resource identifiers."
  type        = string
}

variable "db_name" {
  description = "Friendly CloudLaunch database name."
  type        = string
}
}

variable "engine" {
  description = "RDS engine."
  type        = string
  validation {
    condition     = contains(["postgres", "mysql"], var.engine)
    error_message = "Engine must be postgres or mysql."
  }
}

variable "database_name" {
  description = "Initial database/schema name."
  type        = string
}

variable "master_username" {
  description = "Master database username. Password is generated and managed by RDS in Secrets Manager."
  type        = string
}

variable "instance_class" {
  description = "RDS DB instance class."
  type        = string
  default     = "db.t3.micro"
}

variable "allocated_storage" {
  description = "Allocated storage in GiB."
  type        = number
  default     = 20
}

variable "vpc_id" {
  description = "Discovered VPC ID."
  type        = string
}

variable "vpc_cidr" {
  description = "VPC CIDR used as the default database ingress source."
  type        = string
}

variable "private_subnet_ids" {
  description = "Two discovered private subnet IDs in distinct Availability Zones."
  type        = list(string)
  validation {
    condition     = length(var.private_subnet_ids) >= 2
    error_message = "At least two private subnet IDs are required."
  }
}

variable "allowed_cidr" {
  description = "Optional narrower CIDR allowed to connect to the database. Defaults to the VPC CIDR."
  type        = string
  default     = ""
}
