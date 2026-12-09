import { useEffect, useState } from 'react'
import { Activity, ArrowUpRight, CheckCircle2, ChevronRight, Cloud, Database, ExternalLink, HardDrive, Layers3, LoaderCircle, Plus, ShieldCheck, Terminal, XCircle } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

function App() {
  const [form, setForm] = useState({ bucket_name: '', region: 'ap-south-1', environment: 'dev', versioning: true })
  const [request, setRequest] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)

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
          <article className="service-card muted"><div className="service-top"><div className="service-icon rds"><Database size={23}/></div><span className="soon">Coming next</span></div><h3>Amazon RDS</h3><p>Managed relational databases for application workloads.</p><div className="tags"><span>Database</span><span>Terraform</span></div><button className="disabled-btn" disabled>Coming soon</button></article>
          <article className="service-card muted"><div className="service-top"><div className="service-icon iam"><ShieldCheck size={23}/></div><span className="soon">Coming next</span></div><h3>IAM Role</h3><p>Reusable identity and access roles with approved policies.</p><div className="tags"><span>Security</span><span>Terraform</span></div><button className="disabled-btn" disabled>Coming soon</button></article>
        </div>

        {request && <section className="request-panel">
          <div className="request-head"><div><div className="eyebrow">PROVISIONING REQUEST</div><h2>{request.request_id}</h2></div><Status status={request.status}/></div>
          <div className="request-details"><div><small>Resource</small><strong>{request.bucket_name || 'S3 bucket'}</strong></div><div><small>Request status</small><strong>{request.status}</strong></div></div>
          {isWorking && <div className="progress-line"><LoaderCircle className="spin" size={17}/> GitHub Actions is provisioning your resource. This page checks status every 5 seconds.</div>}
          {status === 'SUCCESS' && <div className="success-line"><CheckCircle2 size={17}/> S3 bucket provisioning completed. The temporary GitHub runner will be removed automatically.</div>}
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
  </div>
}

function Status({status}) {
  const cls = status === 'SUCCESS' ? 'success' : status === 'FAILED' ? 'failed' : 'pending'
  return <span className={`status ${cls}`}><i/>{status || 'QUEUED'}</span>
}
export default App
