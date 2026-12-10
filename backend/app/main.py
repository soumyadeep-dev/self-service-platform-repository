import re
import uuid
from datetime import datetime, timezone
from typing import Literal
import json
import ipaddress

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


class IAMRoleRequest(BaseModel):
    role_name: str = Field(min_length=1, max_length=64)
    description: str = Field(default="Created by CloudLaunch", max_length=1000)
    region: Literal["ap-south-1", "ap-southeast-1", "us-east-1", "us-west-2", "eu-west-1"] = "ap-south-1"
    trust_type: Literal["service", "account"] = "service"
    trusted_service: str | None = None
    trusted_account_id: str | None = None
    managed_policy_arns: list[str] = Field(default_factory=list, max_length=10)
    inline_policy_json: str | None = Field(default=None, max_length=10000)
    max_session_duration: int = Field(default=3600, ge=3600, le=43200)

    @field_validator("role_name")
    @classmethod
    def validate_role_name(cls, value: str) -> str:
        if not re.fullmatch(r"[A-Za-z0-9+=,.@_-]{1,64}", value):
            raise ValueError("Role name must be 1-64 characters and use IAM-supported characters.")
        if value.startswith("AWSServiceRoleFor"):
            raise ValueError("AWSServiceRoleFor is reserved for service-linked roles.")
        if not value.startswith("cloudlaunch-"):
            raise ValueError("For this MVP, role names must start with cloudlaunch-.")
        return value

    @field_validator("trusted_service")
    @classmethod
    def validate_service(cls, value: str | None) -> str | None:
        if value is not None and not re.fullmatch(r"[a-z0-9-]+\.amazonaws\.com", value):
            raise ValueError("Use a valid AWS service principal, e.g. ec2.amazonaws.com.")
        return value

    @field_validator("trusted_account_id", mode="before")
    @classmethod
    def validate_account_id(cls, value: str | None) -> str | None:
        # Browser forms may submit an empty string for an unused field.
        # Normalize it to None so service-trust roles do not require an account ID.
        if isinstance(value, str):
            value = value.strip()
            if value == "":
                return None

        if value is not None and (
            not isinstance(value, str) or not re.fullmatch(r"\d{12}", value)
        ):
            raise ValueError("Trusted AWS account ID must contain exactly 12 digits.")
        return value
    @field_validator("managed_policy_arns")
    @classmethod
    def validate_managed_policy_arns(cls, values: list[str]) -> list[str]:
        if len(values) != len(set(values)):
            raise ValueError("Duplicate managed policy ARNs are not allowed.")
        for arn in values:
            if not re.fullmatch(r"arn:aws:iam::(aws|\d{12}):policy/[A-Za-z0-9+=,.@_/-]+", arn):
                raise ValueError(f"Invalid IAM policy ARN: {arn}")
        return values

    @field_validator("inline_policy_json")
    @classmethod
    def validate_inline_policy(cls, value: str | None) -> str | None:
        if value:
            try:
                doc = json.loads(value)
            except json.JSONDecodeError as exc:
                raise ValueError("Inline policy must be valid JSON.") from exc
            if not isinstance(doc, dict) or not isinstance(doc.get("Statement"), (dict, list)):
                raise ValueError("Inline policy must be an IAM policy document with a Statement.")
            if doc.get("Version") != "2012-10-17":
                raise ValueError("Inline policy Version must be 2012-10-17.")
        return value

    def build_trust_policy(self) -> str:
        if self.trust_type == "service":
            if not self.trusted_service:
                raise ValueError("Select a trusted AWS service.")
            principal = {"Service": self.trusted_service}
        else:
            if not self.trusted_account_id:
                raise ValueError("Enter the trusted AWS account ID.")
            principal = {"AWS": f"arn:aws:iam::{self.trusted_account_id}:root"}
        return json.dumps({
            "Version": "2012-10-17",
            "Statement": [{"Effect": "Allow", "Principal": principal, "Action": "sts:AssumeRole"}],
        }, separators=(",", ":"))


class VPCRequest(BaseModel):
    name: str = Field(min_length=3, max_length=32)
    region: Literal["ap-south-1", "ap-southeast-1", "us-east-1", "us-west-2", "eu-west-1"] = "ap-south-1"
    vpc_cidr: str = "10.0.0.0/16"
    public_subnet_cidrs: list[str] = Field(default_factory=lambda: ["10.0.1.0/24", "10.0.2.0/24"], min_length=2, max_length=2)
    private_subnet_cidrs: list[str] = Field(default_factory=lambda: ["10.0.11.0/24", "10.0.12.0/24"], min_length=2, max_length=2)
    enable_nat_gateway: bool = False

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9-]{2,31}", value):
            raise ValueError("VPC name must start with a letter and contain 3-32 letters, numbers or hyphens.")
        return value

    @field_validator("vpc_cidr")
    @classmethod
    def validate_vpc_cidr(cls, value: str) -> str:
        try:
            network = ipaddress.ip_network(value, strict=True)
        except ValueError as exc:
            raise ValueError("Enter a valid IPv4 network CIDR, e.g. 10.0.0.0/16.") from exc
        if network.version != 4 or network.prefixlen > 20 or network.prefixlen < 16:
            raise ValueError("VPC CIDR must be IPv4 with a prefix between /16 and /20.")
        return str(network)

    @field_validator("public_subnet_cidrs", "private_subnet_cidrs")
    @classmethod
    def validate_subnet_cidrs(cls, values: list[str]) -> list[str]:
        parsed = []
        for value in values:
            try:
                network = ipaddress.ip_network(value, strict=True)
            except ValueError as exc:
                raise ValueError(f"Invalid subnet CIDR: {value}") from exc
            if network.version != 4 or network.prefixlen < 16 or network.prefixlen > 28:
                raise ValueError("Subnet CIDRs must be IPv4 networks between /16 and /28.")
            parsed.append(network)
        if len(set(parsed)) != len(parsed):
            raise ValueError("Subnet CIDRs must be unique.")
        return [str(x) for x in parsed]

    def validate_network_layout(self):
        vpc = ipaddress.ip_network(self.vpc_cidr)
        subnets = [ipaddress.ip_network(x) for x in self.public_subnet_cidrs + self.private_subnet_cidrs]
        if len(set(subnets)) != 4:
            raise ValueError("All four subnet CIDRs must be unique.")
        if any(not subnet.subnet_of(vpc) or subnet == vpc for subnet in subnets):
            raise ValueError("Every subnet CIDR must be contained within the VPC CIDR.")
        for i, subnet in enumerate(subnets):
            if any(subnet.overlaps(other) for other in subnets[i + 1:]):
                raise ValueError("Subnet CIDRs must not overlap.")


class RDSRequest(BaseModel):
    name: str = Field(min_length=3, max_length=40)
    region: Literal["ap-south-1", "ap-southeast-1", "us-east-1", "us-west-2", "eu-west-1"] = "ap-south-1"
    vpc_name: str = Field(min_length=3, max_length=32)
    engine: Literal["postgres", "mysql"] = "postgres"
    database_name: str = Field(default="appdb", min_length=1, max_length=63)
    master_username: str = Field(default="cloudadmin", min_length=1, max_length=16)
    instance_class: Literal["db.t3.micro", "db.t4g.micro", "db.t3.small", "db.t4g.small"] = "db.t3.micro"
    allocated_storage: int = Field(default=20, ge=20, le=100)
    allowed_cidr: str | None = None

    @field_validator("name", "vpc_name")
    @classmethod
    def validate_resource_names(cls, value: str) -> str:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9-]{2,39}", value):
            raise ValueError("Use 3-40 letters, numbers or hyphens, starting with a letter.")
        return value

    @field_validator("database_name")
    @classmethod
    def validate_database_name(cls, value: str) -> str:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,62}", value):
            raise ValueError("Database name must start with a letter and contain only letters, numbers or underscores.")
        return value

    @field_validator("master_username")
    @classmethod
    def validate_master_username(cls, value: str) -> str:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,15}", value):
            raise ValueError("Master username must start with a letter and contain up to 16 letters, numbers or underscores.")
        if value.lower() in {"admin", "root", "rdsadmin", "postgres"}:
            raise ValueError("Choose a non-reserved master username.")
        return value

    @field_validator("allowed_cidr")
    @classmethod
    def validate_allowed_cidr(cls, value: str | None) -> str | None:
        if value is None or value.strip() == "":
            return None
        try:
            network = ipaddress.ip_network(value.strip(), strict=True)
        except ValueError as exc:
            raise ValueError("Allowed CIDR must be a valid IPv4 network, e.g. 10.0.0.0/16.") from exc
        if network.version != 4 or network.prefixlen < 16:
            raise ValueError("For this MVP, allowed CIDR must be IPv4 /16 or narrower access scope (prefix /16-/32).")
        return str(network)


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


@app.post("/api/v1/resources/iam-role", status_code=202)
async def launch_iam_role(request: IAMRoleRequest):
    request_id = f"CL-{uuid.uuid4().hex[:10].upper()}"
    try:
        trust_policy = request.build_trust_policy()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    payload = {
        "ref": settings.github_ref,
        "inputs": {
            "request_id": request_id,
            "role_name": request.role_name,
            "description": request.description,
            "region": request.region,
            "trust_policy_json": trust_policy,
            "managed_policy_arns_json": json.dumps(request.managed_policy_arns),
            "inline_policy_json": request.inline_policy_json or "",
            "max_session_duration": str(request.max_session_duration),
        },
    }
    url = (
        f"https://api.github.com/repos/{settings.github_owner}/"
        f"{settings.github_repo}/actions/workflows/provision-iam-role.yml/dispatches"
    )
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(url, headers=github_headers(), json=payload)
    if response.status_code != 204:
        raise HTTPException(status_code=502, detail=f"GitHub Actions dispatch failed ({response.status_code}): {response.text[:500]}")
    return {
        "request_id": request_id,
        "status": "QUEUED",
        "resource_type": "AWS_IAM_ROLE",
        "role_name": request.role_name,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "message": "IAM role provisioning workflow dispatched to GitHub Actions.",
    }


@app.post("/api/v1/resources/vpc", status_code=202)
async def launch_vpc(request: VPCRequest):
    try:
        request.validate_network_layout()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    request_id = f"CL-{uuid.uuid4().hex[:10].upper()}"
    payload = {
        "ref": settings.github_ref,
        "inputs": {
            "request_id": request_id,
            "vpc_name": request.name,
            "region": request.region,
            "vpc_cidr": request.vpc_cidr,
            "public_subnet_cidrs_json": json.dumps(request.public_subnet_cidrs),
            "private_subnet_cidrs_json": json.dumps(request.private_subnet_cidrs),
            "enable_nat_gateway": str(request.enable_nat_gateway).lower(),
        },
    }
    url = (
        f"https://api.github.com/repos/{settings.github_owner}/"
        f"{settings.github_repo}/actions/workflows/provision-vpc.yml/dispatches"
    )
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(url, headers=github_headers(), json=payload)
    if response.status_code != 204:
        raise HTTPException(status_code=502, detail=f"GitHub Actions dispatch failed ({response.status_code}): {response.text[:500]}")
    return {
        "request_id": request_id,
        "status": "QUEUED",
        "resource_type": "AWS_VPC",
        "resource_name": request.name,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "message": "VPC provisioning workflow dispatched to GitHub Actions.",
    }


@app.post("/api/v1/resources/rds", status_code=202)
async def launch_rds(request: RDSRequest):
    request_id = f"CL-{uuid.uuid4().hex[:10].upper()}"
    payload = {
        "ref": settings.github_ref,
        "inputs": {
            "request_id": request_id,
            "db_name": request.name,
            "region": request.region,
            "vpc_name": request.vpc_name,
            "engine": request.engine,
            "database_name": request.database_name,
            "master_username": request.master_username,
            "instance_class": request.instance_class,
            "allocated_storage": str(request.allocated_storage),
            "allowed_cidr": request.allowed_cidr or "",
        },
    }
    url = (
        f"https://api.github.com/repos/{settings.github_owner}/"
        f"{settings.github_repo}/actions/workflows/provision-rds.yml/dispatches"
    )
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(url, headers=github_headers(), json=payload)
    if response.status_code != 204:
        raise HTTPException(status_code=502, detail=f"GitHub Actions dispatch failed ({response.status_code}): {response.text[:500]}")
    return {
        "request_id": request_id,
        "status": "QUEUED",
        "resource_type": "AWS_RDS",
        "resource_name": request.name,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "message": "RDS provisioning workflow dispatched to GitHub Actions.",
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
        (run for run in runs if run.get("display_title", run.get("name")) == f"CloudLaunch - {request_id}"),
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
