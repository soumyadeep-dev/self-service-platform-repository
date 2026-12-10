locals {
  identifier = "cl-${lower(replace(var.request_id, "_", "-"))}"
  port       = var.engine == "postgres" ? 5432 : 3306
  ingress    = var.allowed_cidr != "" ? var.allowed_cidr : var.vpc_cidr
  common_tags = {
    ManagedBy = "CloudLaunch"
    CreatedBy = "Terraform"
    Project   = "CloudLaunch"
    RequestId = var.request_id
    Name      = var.db_name
  }
}

resource "aws_db_subnet_group" "this" {
  name        = "${local.identifier}-subnets"
  description = "Private subnet group for ${var.db_name}"
  subnet_ids  = var.private_subnet_ids
  tags        = local.common_tags
}

resource "aws_security_group" "this" {
  name        = "${local.identifier}-db-sg"
  description = "Private database access for ${var.db_name}"
  vpc_id      = var.vpc_id

  ingress {
    description = "Database traffic from approved CIDR"
    from_port   = local.port
    to_port     = local.port
    protocol    = "tcp"
    cidr_blocks = [local.ingress]
  }

  egress {
    description = "Allow response traffic and required outbound connections"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = local.common_tags
}

resource "aws_db_instance" "this" {
  identifier                   = local.identifier
  engine                       = var.engine
  instance_class               = var.instance_class
  allocated_storage            = var.allocated_storage
  storage_type                 = "gp3"
  storage_encrypted            = true
  db_name                      = var.database_name
  username                     = var.master_username
  manage_master_user_password  = true
  port                         = local.port
  db_subnet_group_name         = aws_db_subnet_group.this.name
  vpc_security_group_ids       = [aws_security_group.this.id]
  publicly_accessible          = false
  multi_az                     = false
  backup_retention_period      = 1
  auto_minor_version_upgrade   = true
  copy_tags_to_snapshot        = true
  deletion_protection          = false
  apply_immediately            = false
  skip_final_snapshot          = false
  final_snapshot_identifier    = "${local.identifier}-final"
  enabled_cloudwatch_logs_exports = var.engine == "postgres" ? ["postgresql", "upgrade"] : ["error", "general", "slowquery"]

  tags = local.common_tags
}
