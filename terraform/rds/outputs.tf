output "db_instance_identifier" {
  description = "RDS DB instance identifier."
  value       = aws_db_instance.this.identifier
}

output "db_endpoint" {
  description = "Private DNS endpoint and port."
  value       = aws_db_instance.this.endpoint
}

output "db_address" {
  description = "Private DNS address."
  value       = aws_db_instance.this.address
}

output "db_port" {
  description = "Database port."
  value       = aws_db_instance.this.port
}

output "db_engine" {
  description = "Database engine."
  value       = aws_db_instance.this.engine
}

output "db_security_group_id" {
  description = "Security group controlling database ingress."
  value       = aws_security_group.this.id
}

output "master_user_secret_arn" {
  description = "Secrets Manager ARN containing the RDS-generated master credentials."
  value       = aws_db_instance.this.master_user_secret[0].secret_arn
}

output "vpc_id" {
  description = "VPC discovered for this database."
  value       = var.vpc_id
}

output "private_subnet_ids" {
  description = "Private subnets used by the DB subnet group."
  value       = var.private_subnet_ids
}
