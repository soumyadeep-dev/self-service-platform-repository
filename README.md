<<<<<<< HEAD
# CloudLaunch — Self-Service AWS Provisioning Portal

A local-first starter project: a React UI lets a user request an S3 bucket; FastAPI validates the request and triggers a GitHub Actions workflow; GitHub Actions assumes an AWS IAM role using OIDC and runs Terraform; the ephemeral GitHub-hosted runner disappears after the job, while the S3 bucket and Terraform state remain.

## Architecture

React (Vite) → FastAPI → GitHub Actions `workflow_dispatch` → ephemeral GitHub-hosted runner → Terraform → AWS S3.

The backend never runs Terraform and never receives AWS credentials. GitHub Actions uses OIDC to assume a narrowly scoped AWS role.

## Prerequisites

- Python 3.10+
- Node.js 20+
- A GitHub repository containing this project
- An AWS account
- An S3 bucket created in advance for Terraform state (bootstrap it separately)
- An IAM role configured for GitHub Actions OIDC

## 1. Configure GitHub

Push this project to a GitHub repository. In the repository settings, add these **Actions secrets**:

- `AWS_ROLE_ARN`: IAM role ARN trusted by GitHub OIDC.
- `TF_STATE_BUCKET`: pre-created S3 bucket for Terraform state.

The workflow expects the default branch to be `main`. If you use another branch, update the `ref` in `backend/app/main.py` and the README accordingly.

## 2. Configure AWS OIDC

Create an IAM OIDC identity provider for `token.actions.githubusercontent.com` if your account does not already have one.

Create an IAM role with a trust policy scoped to your repository. Replace `YOUR_ORG/YOUR_REPO`:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {
      "Federated": "arn:aws:iam::YOUR_ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
    },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
      },
      "StringLike": {
        "token.actions.githubusercontent.com:sub": "repo:YOUR_ORG/YOUR_REPO:ref:refs/heads/main"
      }
    }
  }]
}
```

Attach a permissions policy that permits only the S3 operations needed for the bucket configuration and Terraform state bucket access. For a learning sandbox, you may start with a narrowly scoped policy for a dedicated bucket-name prefix; do not use AdministratorAccess for a shared or production account. The role needs state-bucket read/write/list access and permissions to create, tag, configure, inspect and delete the managed S3 bucket if you later add destroy.

For the first version, the workflow creates buckets with:
- public access blocked
- AES-256 server-side encryption
- versioning enabled
- ownership controls set to BucketOwnerEnforced

## 3. Configure backend

Copy `backend/.env.example` to `backend/.env` and set:

```env
GITHUB_TOKEN=github_pat_...
GITHUB_OWNER=YOUR_ORG
GITHUB_REPO=YOUR_REPO
GITHUB_WORKFLOW=provision-s3.yml
GITHUB_REF=main
```

Use a fine-grained GitHub token with access only to this repository and Actions workflow dispatch permissions. Keep it in the backend environment only. Never put it in React/Vite variables.

## 4. Run locally

### Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Edit .env, then:
uvicorn app.main:app --reload --port 8000
```

### Frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally http://localhost:5173).

## 5. What happens when you click Launch S3?

1. The browser sends the S3 configuration to FastAPI.
2. FastAPI validates the bucket name and environment.
3. FastAPI dispatches `.github/workflows/provision-s3.yml` with a generated request ID and the validated parameters.
4. GitHub Actions starts a fresh hosted runner.
5. The runner checks out the repo, configures AWS credentials through OIDC and runs Terraform.
6. Terraform writes state to the pre-created S3 state bucket, using a unique key per request.
7. The workflow finishes; the hosted runner is discarded. The provisioned S3 bucket and remote state remain.

The UI polls the backend for the GitHub Actions run status. There can be a short delay before GitHub exposes the new run.

## Important limitations of this starter

- This is a **learning MVP**, not production-ready.
- The portal provisions S3 only.
- The backend uses GitHub Actions run-name matching to find a request's run. For production, persist request records in PostgreSQL and send authenticated status callbacks or use a durable queue/orchestrator.
- The Terraform state bucket must exist before the first run. This project intentionally does not bootstrap its own state backend.
- Terraform `apply` is automatic after validation in this demo. Add a real approval gate before enabling production resources.
- Add authentication to the portal before exposing it to a network.
- The workflow uses GitHub-hosted runners, so it does not require you to operate a runner container. The runner environment is ephemeral and is removed after the job.
- Do not allow users to submit arbitrary Terraform, shell commands, provider blocks or backend configuration.

## Cost and cleanup

GitHub Actions usage depends on your plan and runner minutes. AWS charges for resources created and retained. An S3 bucket can incur storage, request and data-transfer charges.

To remove a bucket, use the AWS Console or a separately reviewed Terraform destroy workflow with the exact same state key. Do not delete the state file before the infrastructure is destroyed.

## Next upgrades

1. Add Cognito/OIDC login and role-based authorization.
2. Store requests, approvals and audit events in PostgreSQL.
3. Add plan review and manual approval before apply.
4. Add a dedicated destroy workflow.
5. Add Glue, IAM and Lambda as additional approved modules.
6. Add Prometheus/Grafana metrics and structured logs.
=======
# self-service-platform-repository
>>>>>>> 592011fd70eb7f62fbc6c66e8e10c9ba32e7779d
