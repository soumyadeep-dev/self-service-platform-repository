import re
import uuid
from datetime import datetime, timezone
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    github_token: str
    github_owner: str
    github_repo: str
    github_workflow: str = "provision-s3.yml"
    github_ref: str = "main"
    cors_origins: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
app = FastAPI(title="CloudLaunch API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.cors_origins.split(",")],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

BUCKET_RE = re.compile(r"^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$")


class S3Request(BaseModel):
    bucket_name: str = Field(min_length=3, max_length=63)
    region: Literal[
        "ap-south-1", "ap-southeast-1", "us-east-1", "us-west-2", "eu-west-1"
    ] = "ap-south-1"
    environment: Literal["dev", "qa"] = "dev"
    versioning: bool = True

    @field_validator("bucket_name")
    @classmethod
    def validate_bucket_name(cls, value: str) -> str:
        if not BUCKET_RE.fullmatch(value):
            raise ValueError("Use 3–63 lowercase letters, numbers, dots or hyphens; start/end with a letter or number.")
        if ".." in value or ".-" in value or "-." in value:
            raise ValueError("Bucket name contains an invalid adjacent character sequence.")
        # Avoid common non-DNS-compatible S3 naming patterns.
        if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", value):
            raise ValueError("Bucket name cannot be formatted as an IP address.")
        return value


def github_headers():
    return {
        "Authorization": f"Bearer {settings.github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


@app.get("/health")
async def health():
    return {"status": "ok", "service": "cloudlaunch-api"}


@app.post("/api/v1/resources/s3", status_code=202)
async def launch_s3(request: S3Request):
    request_id = f"CL-{uuid.uuid4().hex[:10].upper()}"
    payload = {
        "ref": settings.github_ref,
        "inputs": {
            "request_id": request_id,
            "bucket_name": request.bucket_name,
            "region": request.region,
            "environment": request.environment,
            "versioning": str(request.versioning).lower(),
        },
    }
    url = (
        f"https://api.github.com/repos/{settings.github_owner}/"
        f"{settings.github_repo}/actions/workflows/{settings.github_workflow}/dispatches"
    )
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(url, headers=github_headers(), json=payload)

    if response.status_code != 204:
        detail = response.text[:500]
        raise HTTPException(
            status_code=502,
            detail=f"GitHub Actions dispatch failed ({response.status_code}): {detail}",
        )

    return {
        "request_id": request_id,
        "status": "QUEUED",
        "resource_type": "AWS_S3",
        "bucket_name": request.bucket_name,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "message": "Provisioning workflow dispatched to GitHub Actions.",
    }


@app.get("/api/v1/requests/{request_id}")
async def get_request_status(request_id: str):
    if not re.fullmatch(r"CL-[A-F0-9]{10}", request_id):
        raise HTTPException(status_code=400, detail="Invalid request ID.")

    url = (
        f"https://api.github.com/repos/{settings.github_owner}/"
        f"{settings.github_repo}/actions/runs"
    )
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            url,
            headers=github_headers(),
            params={"per_page": 100},
        )

    if response.status_code != 200:
        raise HTTPException(status_code=502, detail="Unable to retrieve workflow status.")

    runs = response.json().get("workflow_runs", [])
    matching = next(
        (run for run in runs if run.get("name") == f"CloudLaunch - {request_id}"),
        None,
    )
    if not matching:
        return {"request_id": request_id, "status": "QUEUED", "message": "Waiting for GitHub Actions runner."}

    conclusion = matching.get("conclusion")
    status = matching.get("status")
    if status != "completed":
        friendly_status = "IN_PROGRESS"
    elif conclusion == "success":
        friendly_status = "SUCCESS"
    else:
        friendly_status = "FAILED"

    return {
        "request_id": request_id,
        "status": friendly_status,
        "workflow_status": status,
        "conclusion": conclusion,
        "run_url": matching.get("html_url"),
        "updated_at": matching.get("updated_at"),
    }
