output "role_name" {
  value       = aws_iam_role.this.name
  description = "Created IAM role name."
}

output "role_arn" {
  value       = aws_iam_role.this.arn
  description = "Created IAM role ARN."
}

output "role_unique_id" {
  value       = aws_iam_role.this.unique_id
  description = "AWS unique identifier for the role."
}
