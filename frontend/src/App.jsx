import { useEffect, useState } from 'react'
import { Activity, ArrowUpRight, CheckCircle2, ChevronRight, Cloud, Database, ExternalLink, HardDrive, Layers3, LoaderCircle, Network, Plus, ShieldCheck, Terminal, XCircle } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

function App() {
  const [form, setForm] = useState({ bucket_name: '', region: 'ap-south-1', environment: 'dev', versioning: true })
  const [iamForm, setIamForm] = useState({ role_name: 'cloudlaunch-ec2-role', description: 'Role created by CloudLaunch', region: 'ap-south-1', trust_type: 'service', trusted_service: 'ec2.amazonaws.com', trusted_account_id: '', managed_policy_arns: 'arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess', inline_policy_json: '', max_session_duration: 3600 })
  const [request, setRequest] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [showIamForm, setShowIamForm] = useState(false)
  const [vpcForm, setVpcForm] = useState({ name: 'cloudlaunch-dev-vpc', region: 'ap-south-1', vpc_cidr: '10.0.0.0/16', public_subnet_1: '10.0.1.0/24', public_subnet_2: '10.0.2.0/24', private_subnet_1: '10.0.11.0/24', private_subnet_2: '10.0.12.0/24', enable_nat_gateway: false })
  const [showVpcForm, setShowVpcForm] = useState(false)
  const [rdsForm, setRdsForm] = useState({ name: 'cloudlaunch-dev-db', region: 'ap-south-1', vpc_name: 'cloudlaunch-dev-vpc', engine: 'postgres', database_name: 'appdb', master_username: 'cloudadmin', instance_class: 'db.t3.micro', allocated_storage: 20, allowed_cidr: '' })
  const [showRdsForm, setShowRdsForm] = useState(false)

  useEffect(() => {
    if (!request?.request_id || ['SUCCESS', 'FAILED'].includes(request.status)) return
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/v1/requests/${request.request_id}`)
        if (res.ok) setRequest(await res.json())
      } catch { /* API may briefly be unavailable; retain last known state. */ }
    }, 5000)
    return () => clearInterval(timer)
  }, [request?.request_id, request?.status])

  async function launch(e) {
    e.preventDefault()
    setBusy(true); setError(''); setRequest(null)
    try {
      const res = await fetch(`${API}/api/v1/resources/s3`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Could not submit request')
      setRequest(data)
      setShowForm(false)
    } catch (err) { setError(err.message || 'Unable to reach CloudLaunch API') }
    finally { setBusy(false) }
  }

  async function launchIamRole(e) {
    e.preventDefault(); setBusy(true); setError(''); setRequest(null)
    try {
      const managed = iamForm.managed_policy_arns.split('\n').map(x => x.trim()).filter(Boolean)
      const payload = { ...iamForm, managed_policy_arns: managed, max_session_duration: Number(iamForm.max_session_duration), inline_policy_json: iamForm.inline_policy_json.trim() || null }
      const res = await fetch(`${API}/api/v1/resources/iam-role`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await res.json()
      if (!res.ok) throw new Error(Array.isArray(data.detail) ? data.detail.map(x => x.msg).join('; ') : (data.detail || 'Could not submit IAM role request'))
      setRequest(data); setShowIamForm(false)
    } catch (err) { setError(err.message || 'Unable to reach CloudLaunch API') }
    finally { setBusy(false) }
  }


  async function launchVpc(e) {
    e.preventDefault(); setBusy(true); setError(''); setRequest(null)
    try {
      const payload = {
        name: vpcForm.name,
        region: vpcForm.region,
        vpc_cidr: vpcForm.vpc_cidr,
        public_subnet_cidrs: [vpcForm.public_subnet_1, vpcForm.public_subnet_2],
        private_subnet_cidrs: [vpcForm.private_subnet_1, vpcForm.private_subnet_2],
        enable_nat_gateway: vpcForm.enable_nat_gateway
      }
      const res = await fetch(`${API}/api/v1/resources/vpc`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await res.json()
      if (!res.ok) throw new Error(Array.isArray(data.detail) ? data.detail.map(x => x.msg).join('; ') : (data.detail || 'Could not submit VPC request'))
      setRequest(data); setShowVpcForm(false)
    } catch (err) { setError(err.message || 'Unable to reach CloudLaunch API') }
    finally { setBusy(false) }
  }

  async function launchRds(e) {
    e.preventDefault(); setBusy(true); setError(''); setRequest(null)
    try {
      const payload = { ...rdsForm, allocated_storage: Number(rdsForm.allocated_storage), allowed_cidr: rdsForm.allowed_cidr.trim() || null }
      const res = await fetch(`${API}/api/v1/resources/rds`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await res.json()
      if (!res.ok) throw new Error(Array.isArray(data.detail) ? data.detail.map(x => x.msg).join('; ') : (data.detail || 'Could not submit RDS request'))
      setRequest(data); setShowRdsForm(false)
    } catch (err) { setError(err.message || 'Unable to reach CloudLaunch API') }
    finally { setBusy(false) }
  }

  const status = request?.status || ''
  const isWorking = ['QUEUED', 'IN_PROGRESS'].includes(status)

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Cloud size={21}/></div><span>cloud<span className="brand-light">launch</span></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <button className="nav-item active"><Layers3 size={17}/> Resource catalog</button>
      <button className="nav-item"><HardDrive size={17}/> My resources <span className="nav-count">{request?.status === 'SUCCESS' ? 1 : 0}</span></button>
      <button className="nav-item"><Activity size={17}/> Activity</button>
      <div className="sidebar-bottom"><div className="avatar">DE</div><div><strong>Demo Engineer</strong><small>Developer workspace</small></div></div>
    </aside>

    <main className="main">
      <header className="topbar"><div className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>Resource catalog</strong></div><div className="top-right"><span className="env-pill"><span/> AWS sandbox</span><div className="avatar small">DE</div></div></header>
      <section className="content">
        <div className="welcome-row"><div><div className="eyebrow">INTERNAL DEVELOPER PLATFORM</div><h1>What do you want to build?</h1><p className="subhead">Launch approved cloud infrastructure without waiting for manual provisioning.</p></div><div className="welcome-icon"><Cloud size={29}/></div></div>

        <div className="stats">
          <div className="stat-card"><div className="stat-icon blue"><Layers3 size={18}/></div><div><small>Available services</small><strong>4</strong></div></div>
          <div className="stat-card"><div className="stat-icon green"><CheckCircle2 size={18}/></div><div><small>Successful launches</small><strong>{request?.status === 'SUCCESS' ? 1 : 0}</strong></div></div>
          <div className="stat-card"><div className="stat-icon purple"><Activity size={18}/></div><div><small>Active requests</small><strong>{isWorking || busy ? 1 : 0}</strong></div></div>
        </div>

        <div className="section-heading"><div><h2>Infrastructure catalog</h2><p>Choose a service to provision in your AWS account.</p></div><span className="catalog-tag"><ShieldCheck size={14}/> Approved templates</span></div>
        <div className="service-grid">
          <article className="service-card featured">
            <div className="service-top"><div className="service-icon s3"><Database size={23}/></div><span className="available"><i/> Available</span></div>
            <h3>Amazon S3</h3><p>Scalable object storage for data lakes, application assets and backups.</p>
            <div className="tags"><span>Storage</span><span>Terraform</span></div>
            <button className="launch-btn" onClick={() => setShowForm(true)}>Launch S3 <ArrowUpRight size={16}/></button>
          </article>
          <article className="service-card muted"><div className="service-top"><div className="service-icon glue"><Layers3 size={23}/></div><span className="soon">Coming next</span></div><h3>AWS Glue</h3><p>Serverless data integration and ETL processing.</p><div className="tags"><span>Data integration</span><span>Terraform</span></div><button className="disabled-btn" disabled>Coming soon</button></article>
          <article className="service-card"><div className="service-top"><div className="service-icon rds"><Database size={23}/></div><span className="available"><i/> Available</span></div><h3>Amazon RDS</h3><p>Provision private PostgreSQL or MySQL databases inside an existing CloudLaunch VPC.</p><div className="tags"><span>Database</span><span>Private networking</span><span>Terraform</span></div><button className="launch-btn" onClick={() => setShowRdsForm(true)}>Launch RDS <ArrowUpRight size={16}/></button></article>
          <article className="service-card"><div className="service-top"><div className="service-icon iam"><ShieldCheck size={23}/></div><span className="available"><i/> Available</span></div><h3>IAM Role</h3><p>Create roles with service or cross-account trust and managed or inline permissions.</p><div className="tags"><span>Security</span><span>Terraform</span></div><button className="launch-btn" onClick={() => setShowIamForm(true)}>Launch IAM Role <ArrowUpRight size={16}/></button></article>
          <article className="service-card">
            <div className="service-top"><div className="service-icon vpc"><Network size={23}/></div><span className="available"><i/> Available</span></div>
            <h3>Amazon VPC</h3><p>Provision a VPC with public and private subnets across two Availability Zones.</p>
            <div className="tags"><span>Networking</span><span>Terraform</span></div>
            <button className="launch-btn" onClick={() => setShowVpcForm(true)}>Launch VPC <ArrowUpRight size={16}/></button>
          </article>
        </div>

        {request && <section className="request-panel">
          <div className="request-head"><div><div className="eyebrow">PROVISIONING REQUEST</div><h2>{request.request_id}</h2></div><Status status={request.status}/></div>
          <div className="request-details"><div><small>Resource</small><strong>{request.bucket_name || request.role_name || request.resource_name || 'AWS resource'}</strong></div><div><small>Request status</small><strong>{request.status}</strong></div></div>
          {isWorking && <div className="progress-line"><LoaderCircle className="spin" size={17}/> GitHub Actions is provisioning your resource. This page checks status every 5 seconds.</div>}
          {status === 'SUCCESS' && <div className="success-line"><CheckCircle2 size={17}/> {request.resource_type === 'AWS_IAM_ROLE' ? 'IAM role' : request.resource_type === 'AWS_VPC' ? 'VPC' : request.resource_type === 'AWS_RDS' ? 'RDS database' : 'S3 bucket'} provisioning completed. The temporary GitHub runner will be removed automatically.</div>}
          {status === 'FAILED' && <div className="error-line"><XCircle size={17}/> Workflow failed. Open the run logs to inspect the Terraform error.</div>}
          {request.run_url && <a className="run-link" href={request.run_url} target="_blank" rel="noreferrer">Open GitHub Actions run <ExternalLink size={14}/></a>}
        </section>}

        {error && <div className="error-banner"><XCircle size={17}/>{error}</div>}
        <div className="bottom-note"><Terminal size={16}/><span>Provisioning runs in an ephemeral GitHub Actions runner. AWS credentials are supplied through OIDC, not stored in this portal.</span></div>
      </section>
    </main>

    {showForm && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowForm(false)}>
      <form className="modal" onSubmit={launch}>
        <div className="modal-head"><div><div className="eyebrow">AWS STORAGE</div><h2>Launch Amazon S3</h2><p>Configure your bucket. Terraform handles the provisioning.</p></div><button type="button" className="icon-button" onClick={() => setShowForm(false)}><XCircle size={20}/></button></div>
        <label>Bucket name <span>Required</span><input autoFocus required minLength="3" maxLength="63" pattern="[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]" placeholder="e.g. company-dev-data-001" value={form.bucket_name} onChange={e => setForm({...form, bucket_name:e.target.value})}/><small>Must be globally unique across AWS.</small></label>
        <div className="form-row"><label>AWS region<select value={form.region} onChange={e => setForm({...form,region:e.target.value})}><option value="ap-south-1">Asia Pacific (Mumbai)</option><option value="ap-southeast-1">Asia Pacific (Singapore)</option><option value="us-east-1">US East (N. Virginia)</option><option value="us-west-2">US West (Oregon)</option><option value="eu-west-1">Europe (Ireland)</option></select></label><label>Environment<select value={form.environment} onChange={e => setForm({...form,environment:e.target.value})}><option value="dev">Development</option><option value="qa">QA</option></select></label></div>
        <label className="toggle-label"><div><strong>Enable versioning</strong><small>Keep multiple versions of objects.</small></div><input type="checkbox" checked={form.versioning} onChange={e => setForm({...form,versioning:e.target.checked})}/></label>
        <div className="modal-foot"><button type="button" className="cancel-btn" onClick={() => setShowForm(false)}>Cancel</button><button className="primary-btn" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16}/> Submitting...</> : <><Plus size={16}/> Create S3 bucket</>}</button></div>
      </form>
    </div>}

    {showIamForm && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowIamForm(false)}>
      <form className="modal iam-modal" onSubmit={launchIamRole}>
        <div className="modal-head"><div><div className="eyebrow">AWS IDENTITY & ACCESS</div><h2>Create IAM Role</h2><p>Define who can assume this role and which permissions it receives.</p></div><button type="button" className="icon-button" onClick={() => setShowIamForm(false)}><XCircle size={20}/></button></div>
        <label>Role name <span>Required</span><input required maxLength="64" pattern="cloudlaunch-[A-Za-z0-9+=,.@_-]{1,52}" value={iamForm.role_name} onChange={e => setIamForm({...iamForm,role_name:e.target.value})}/><small>Must start with cloudlaunch- for this MVP.</small></label>
        <label>Description<input maxLength="1000" value={iamForm.description} onChange={e => setIamForm({...iamForm,description:e.target.value})}/></label>
        <div className="form-row"><label>AWS region<select value={iamForm.region} onChange={e => setIamForm({...iamForm,region:e.target.value})}><option value="ap-south-1">Asia Pacific (Mumbai)</option><option value="ap-southeast-1">Asia Pacific (Singapore)</option><option value="us-east-1">US East (N. Virginia)</option><option value="us-west-2">US West (Oregon)</option><option value="eu-west-1">Europe (Ireland)</option></select></label><label>Max session<select value={iamForm.max_session_duration} onChange={e => setIamForm({...iamForm,max_session_duration:Number(e.target.value)})}><option value="3600">1 hour</option><option value="7200">2 hours</option><option value="36000">10 hours</option><option value="43200">12 hours</option></select></label></div>
        <label>Trusted entity<select value={iamForm.trust_type} onChange={e => setIamForm({...iamForm,trust_type:e.target.value})}><option value="service">AWS service</option><option value="account">Another AWS account</option></select></label>
        {iamForm.trust_type === 'service' ? <label>Trusted AWS service<select value={iamForm.trusted_service} onChange={e => setIamForm({...iamForm,trusted_service:e.target.value})}><option value="ec2.amazonaws.com">EC2</option><option value="lambda.amazonaws.com">Lambda</option><option value="glue.amazonaws.com">Glue</option><option value="ecs-tasks.amazonaws.com">ECS Tasks</option><option value="events.amazonaws.com">EventBridge</option></select></label> : <label>Trusted AWS account ID<input required inputMode="numeric" pattern="[0-9]{12}" maxLength="12" placeholder="123456789012" value={iamForm.trusted_account_id} onChange={e => setIamForm({...iamForm,trusted_account_id:e.target.value})}/></label>}
        <label>Managed policy ARNs <span>One per line</span><textarea rows="3" value={iamForm.managed_policy_arns} onChange={e => setIamForm({...iamForm,managed_policy_arns:e.target.value})} placeholder="arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess"/><small>Attach existing AWS-managed or customer-managed policies. Limit: 10.</small></label>
        <label>Optional inline policy JSON<textarea rows="6" value={iamForm.inline_policy_json} onChange={e => setIamForm({...iamForm,inline_policy_json:e.target.value})} placeholder={`{
  "Version": "2012-10-17",
  "Statement": []
}`}/><small>Use least privilege. CloudLaunch validates JSON structure before dispatch.</small></label>
        <div className="iam-warning">This MVP supports AWS service and cross-account trust. Review permissions and trust before deployment. Avoid broad policies such as AdministratorAccess.</div>
        <div className="modal-foot"><button type="button" className="cancel-btn" onClick={() => setShowIamForm(false)}>Cancel</button><button className="primary-btn" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16}/> Submitting...</> : <><Plus size={16}/> Create IAM role</>}</button></div>
      </form>
    </div>}

    {showVpcForm && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowVpcForm(false)}>
      <form className="modal vpc-modal" onSubmit={launchVpc}>
        <div className="modal-head"><div><div className="eyebrow">AWS NETWORKING</div><h2>Launch Amazon VPC</h2><p>Create a two-AZ VPC with public and private subnets.</p></div><button type="button" className="icon-button" onClick={() => setShowVpcForm(false)}><XCircle size={20}/></button></div>
        <label>VPC name <span>Required</span><input required minLength="3" maxLength="32" pattern="[A-Za-z][A-Za-z0-9-]{2,31}" value={vpcForm.name} onChange={e => setVpcForm({...vpcForm,name:e.target.value})}/></label>
        <div className="form-row">
          <label>AWS region<select value={vpcForm.region} onChange={e => setVpcForm({...vpcForm,region:e.target.value})}><option value="ap-south-1">Asia Pacific (Mumbai)</option><option value="ap-southeast-1">Asia Pacific (Singapore)</option><option value="us-east-1">US East (N. Virginia)</option><option value="us-west-2">US West (Oregon)</option><option value="eu-west-1">Europe (Ireland)</option></select></label>
          <label>VPC CIDR<input required value={vpcForm.vpc_cidr} onChange={e => setVpcForm({...vpcForm,vpc_cidr:e.target.value})}/></label>
        </div>
        <div className="vpc-subnet-group"><strong>Public subnets</strong><div className="form-row"><label>Public subnet 1<input required value={vpcForm.public_subnet_1} onChange={e => setVpcForm({...vpcForm,public_subnet_1:e.target.value})}/></label><label>Public subnet 2<input required value={vpcForm.public_subnet_2} onChange={e => setVpcForm({...vpcForm,public_subnet_2:e.target.value})}/></label></div></div>
        <div className="vpc-subnet-group"><strong>Private subnets</strong><div className="form-row"><label>Private subnet 1<input required value={vpcForm.private_subnet_1} onChange={e => setVpcForm({...vpcForm,private_subnet_1:e.target.value})}/></label><label>Private subnet 2<input required value={vpcForm.private_subnet_2} onChange={e => setVpcForm({...vpcForm,private_subnet_2:e.target.value})}/></label></div></div>
        <label className="toggle-label"><div><strong>Enable NAT Gateway</strong><small>Allows private subnet outbound internet access. Additional AWS charges apply.</small></div><input type="checkbox" checked={vpcForm.enable_nat_gateway} onChange={e => setVpcForm({...vpcForm,enable_nat_gateway:e.target.checked})}/></label>
        <div className="iam-warning">Creates one Internet Gateway, two public subnets, two private subnets and route tables across two Availability Zones. NAT is disabled by default to control costs.</div>
        <div className="modal-foot"><button type="button" className="cancel-btn" onClick={() => setShowVpcForm(false)}>Cancel</button><button className="primary-btn" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16}/> Submitting...</> : <><Plus size={16}/> Create VPC</>}</button></div>
      </form>
    </div>}

    {showRdsForm && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowRdsForm(false)}>
      <form className="modal rds-modal" onSubmit={launchRds}>
        <div className="modal-head"><div><div className="eyebrow">AWS DATABASE</div><h2>Launch Amazon RDS</h2><p>CloudLaunch discovers the VPC and its private subnets by the VPC Name tag.</p></div><button type="button" className="icon-button" onClick={() => setShowRdsForm(false)}><XCircle size={20}/></button></div>
        <label>Database resource name <span>Required</span><input required minLength="3" maxLength="40" pattern="[A-Za-z][A-Za-z0-9-]{2,39}" value={rdsForm.name} onChange={e => setRdsForm({...rdsForm,name:e.target.value})}/></label>
        <div className="form-row"><label>AWS region<select value={rdsForm.region} onChange={e => setRdsForm({...rdsForm,region:e.target.value})}><option value="ap-south-1">Asia Pacific (Mumbai)</option><option value="ap-southeast-1">Asia Pacific (Singapore)</option><option value="us-east-1">US East (N. Virginia)</option><option value="us-west-2">US West (Oregon)</option><option value="eu-west-1">Europe (Ireland)</option></select></label><label>Database engine<select value={rdsForm.engine} onChange={e => setRdsForm({...rdsForm,engine:e.target.value})}><option value="postgres">PostgreSQL</option><option value="mysql">MySQL</option></select></label></div>
        <label>Existing CloudLaunch VPC name <span>Required</span><input required minLength="3" maxLength="32" pattern="[A-Za-z][A-Za-z0-9-]{2,31}" value={rdsForm.vpc_name} onChange={e => setRdsForm({...rdsForm,vpc_name:e.target.value})}/><small>Must exactly match the Name tag of a VPC previously created by CloudLaunch in the selected region. Its two private subnets are discovered automatically.</small></label>
        <div className="form-row"><label>Initial database name<input required maxLength="63" pattern="[A-Za-z][A-Za-z0-9_]{0,62}" value={rdsForm.database_name} onChange={e => setRdsForm({...rdsForm,database_name:e.target.value})}/></label><label>Master username<input required maxLength="16" pattern="[A-Za-z][A-Za-z0-9_]{0,15}" value={rdsForm.master_username} onChange={e => setRdsForm({...rdsForm,master_username:e.target.value})}/></label></div>
        <div className="form-row"><label>DB instance class<select value={rdsForm.instance_class} onChange={e => setRdsForm({...rdsForm,instance_class:e.target.value})}><option value="db.t3.micro">db.t3.micro</option><option value="db.t4g.micro">db.t4g.micro</option><option value="db.t3.small">db.t3.small</option><option value="db.t4g.small">db.t4g.small</option></select></label><label>Storage (GiB)<input type="number" min="20" max="100" step="1" required value={rdsForm.allocated_storage} onChange={e => setRdsForm({...rdsForm,allocated_storage:e.target.value})}/></label></div>
        <label>Allowed client CIDR <span>Optional</span><input placeholder="Leave blank to allow traffic from the VPC CIDR" value={rdsForm.allowed_cidr} onChange={e => setRdsForm({...rdsForm,allowed_cidr:e.target.value})}/><small>Use a narrower trusted IPv4 CIDR when possible. The database remains private and is never assigned a public IP.</small></label>
        <div className="iam-warning">Credentials are generated and managed by RDS in AWS Secrets Manager. This portal does not collect or display the database password. RDS, storage, backups and Secrets Manager can incur ongoing charges.</div>
        <div className="modal-foot"><button type="button" className="cancel-btn" onClick={() => setShowRdsForm(false)}>Cancel</button><button className="primary-btn" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16}/> Submitting...</> : <><Plus size={16}/> Create RDS database</>}</button></div>
      </form>
    </div>}
  </div>
}

function Status({status}) {
  const cls = status === 'SUCCESS' ? 'success' : status === 'FAILED' ? 'failed' : 'pending'
  return <span className={`status ${cls}`}><i/>{status || 'QUEUED'}</span>
}
export default App
