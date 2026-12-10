variable "region" {
  description = "AWS region for the VPC."
  type        = string
}

variable "vpc_name" {
  description = "Name prefix for CloudLaunch VPC resources."
  type        = string
}

variable "vpc_cidr" {
  description = "IPv4 CIDR block for the VPC."
  type        = string
}

variable "public_subnet_cidrs" {
  description = "Exactly two public subnet CIDRs, one per Availability Zone."
  type        = list(string)
  validation {
    condition     = length(var.public_subnet_cidrs) == 2
    error_message = "Provide exactly two public subnet CIDRs."
  }
}

variable "private_subnet_cidrs" {
  description = "Exactly two private subnet CIDRs, one per Availability Zone."
  type        = list(string)
  validation {
    condition     = length(var.private_subnet_cidrs) == 2
    error_message = "Provide exactly two private subnet CIDRs."
  }
}

variable "enable_nat_gateway" {
  description = "Create one NAT Gateway for private subnet outbound internet access. NAT Gateway incurs hourly and data processing charges."
  type        = bool
  default     = false
}
