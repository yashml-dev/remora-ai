import { useEffect, useMemo, useState } from 'react'

type View = 'camera' | 'people' | 'memories' | 'activity'
type CameraState =
  | 'inactive'
  | 'initializing'
  | 'detecting'
  | 'unknown'
  | 'verifying'
  | 'verified'
  | 'ambiguous'
  | 'denied'
  | 'error'

const cameraStates: { value: CameraState; label: string }[] = [
  { value: 'inactive', label: 'Camera inactive' },
  { value: 'initializing', label: 'Initializing camera' },
  { value: 'detecting', label: 'Detecting a face' },
  { value: 'unknown', label: 'Unknown individual' },
  { value: 'verifying', label: 'Verifying identity' },
  { value: 'verified', label: 'Identity verified' },
  { value: 'ambiguous', label: 'Ambiguous identity' },
  { value: 'denied', label: 'Permission denied' },
  { value: 'error', label: 'Camera error' },
]

const transcript = [
  { time: '00:08', text: 'We should keep the camera experience as the primary surface.' },
  { time: '00:19', text: 'The context card needs to remain useful without covering the person.', highlight: true },
  { time: '00:36', text: 'Let’s review the extracted notes before anything is saved as trusted context.' },
]

const memories = [
  {
    id: 1,
    category: 'Professional information',
    text: 'Founder of Remora AI',
    source: 'Profile enrollment',
    date: '12 Jun 2025',
    status: 'approved',
  },
  {
    id: 2,
    category: 'Decision',
    text: 'Keep the camera as the dominant surface on desktop.',
    source: 'Product review · 14:22',
    date: 'Today',
    status: 'pending',
  },
  {
    id: 3,
    category: 'Follow-up task',
    text: 'Review the first recognition prototype with the product team.',
    source: 'Product review · 15:04',
    date: 'Today',
    status: 'pending',
  },
  {
    id: 4,
    category: 'Discussion',
    text: 'Context cards should avoid obscuring the detected face.',
    source: 'Design session · 09:45',
    date: '10 Jun 2025',
    status: 'rejected',
  },
]

const people = [
  { initials: 'YM', name: 'Yash Malviya', role: 'Founder', org: 'Remora AI', last: 'Today, 14:20', consent: 'Confirmed', color: 'blue' },
  { initials: 'AK', name: 'Avery Kim', role: 'Product advisor', org: 'Independent', last: '08 Jun 2025', consent: 'Confirmed', color: 'cyan' },
  { initials: 'MS', name: 'Morgan Shaw', role: 'Design partner', org: 'Northstar', last: '28 May 2025', consent: 'Renewal due', color: 'violet' },
]

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    camera: <><path d="M14.5 6 13 4H7L5.5 6H3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2z"/><circle cx="10" cy="12" r="3.2"/></>,
    users: <><path d="M14 17v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 2 15.5V17"/><circle cx="8" cy="6.5" r="3"/><path d="M14 4.5a3 3 0 0 1 0 5.8M18 17v-1.5a3.5 3.5 0 0 0-2.3-3.3"/></>,
    memory: <><path d="M6 2h8a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z"/><path d="M7 7h6M7 11h4M7 15h5"/></>,
    activity: <path d="M2 10h3l2-5 4 10 2-5h5"/>,
    settings: <><circle cx="10" cy="10" r="2.5"/><path d="M16.2 12.7a1.3 1.3 0 0 0 .3 1.4l.1.1-2.4 2.4-.1-.1a1.3 1.3 0 0 0-1.4-.3 1.3 1.3 0 0 0-.8 1.2V18H8.5v-.6a1.3 1.3 0 0 0-.8-1.2 1.3 1.3 0 0 0-1.4.3l-.1.1-2.4-2.4.1-.1a1.3 1.3 0 0 0 .3-1.4A1.3 1.3 0 0 0 3 12H2.5V8.5H3a1.3 1.3 0 0 0 1.2-.8 1.3 1.3 0 0 0-.3-1.4l-.1-.1 2.4-2.4.1.1a1.3 1.3 0 0 0 1.4.3A1.3 1.3 0 0 0 8.5 3v-.5H12V3a1.3 1.3 0 0 0 .8 1.2 1.3 1.3 0 0 0 1.4-.3l.1-.1 2.4 2.4-.1.1a1.3 1.3 0 0 0-.3 1.4 1.3 1.3 0 0 0 1.2.8h.5V12h-.5a1.3 1.3 0 0 0-1.3.7Z"/></>,
    mic: <><rect x="7" y="2" width="6" height="10" rx="3"/><path d="M4 9a6 6 0 0 0 12 0M10 15v3M7 18h6"/></>,
    stop: <rect x="5" y="5" width="10" height="10" rx="1"/>,
    chevron: <path d="m6 8 4 4 4-4"/>,
    expand: <><path d="M7 3H3v4M13 3h4v4M7 17H3v-4M13 17h4v-4"/></>,
    check: <path d="m4 10 4 4 8-8"/>,
    close: <path d="m5 5 10 10M15 5 5 15"/>,
    search: <><circle cx="9" cy="9" r="6"/><path d="m13.5 13.5 4 4"/></>,
    plus: <path d="M10 3v14M3 10h14"/>,
    shield: <><path d="M10 2 4 4.5v5c0 3.8 2.5 6.7 6 8.5 3.5-1.8 6-4.7 6-8.5v-5L10 2Z"/><path d="m7.5 10 1.7 1.7 3.5-3.5"/></>,
    arrow: <path d="M4 10h12m-4-4 4 4-4 4"/>,
    dots: <><circle cx="4" cy="10" r="1" fill="currentColor"/><circle cx="10" cy="10" r="1" fill="currentColor"/><circle cx="16" cy="10" r="1" fill="currentColor"/></>,
  }
  return <svg className="icon" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function Logo() {
  return <div className="logo" aria-label="Remora AI"><span className="logo-mark"><span /></span><span>REMORA</span><small>AI</small></div>
}

function AppNav({ view, setView }: { view: View; setView: (view: View) => void }) {
  const items: { key: View; label: string; icon: string }[] = [
    { key: 'camera', label: 'Live', icon: 'camera' },
    { key: 'people', label: 'People', icon: 'users' },
    { key: 'memories', label: 'Memories', icon: 'memory' },
    { key: 'activity', label: 'Activity', icon: 'activity' },
  ]
  return (
    <>
      <header className="topbar">
        <Logo />
        <nav className="desktop-nav" aria-label="Primary">
          {items.map(item => <button key={item.key} className={view === item.key ? 'active' : ''} onClick={() => setView(item.key)}>{item.label}</button>)}
        </nav>
        <div className="top-actions">
          <button className="icon-button" aria-label="Settings"><Icon name="settings" /></button>
          <button className="profile-button" aria-label="Open profile"><span>YM</span><div><b>Yash</b><small>Workspace owner</small></div><Icon name="chevron" size={14} /></button>
        </div>
      </header>
      <nav className="mobile-nav" aria-label="Mobile primary">
        {items.map(item => <button key={item.key} className={view === item.key ? 'active' : ''} onClick={() => setView(item.key)}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      </nav>
    </>
  )
}

function StatusPill({ state }: { state: CameraState }) {
  const detail: Record<CameraState, { title: string; text: string; tone: string }> = {
    inactive: { title: 'Camera offline', text: 'Ready when you are', tone: 'neutral' },
    initializing: { title: 'Connecting', text: 'Securing camera feed', tone: 'live' },
    detecting: { title: 'Face detected', text: 'Looking for a match', tone: 'live' },
    unknown: { title: 'Not recognized', text: 'No private context shown', tone: 'warning' },
    verifying: { title: 'Verifying identity', text: 'Checking enrolled profile', tone: 'live' },
    verified: { title: 'Identity verified', text: 'Matched with consent', tone: 'success' },
    ambiguous: { title: 'Match uncertain', text: 'Manual confirmation needed', tone: 'warning' },
    denied: { title: 'Camera blocked', text: 'Permission is required', tone: 'error' },
    error: { title: 'Connection issue', text: 'Check camera or network', tone: 'error' },
  }
  const item = detail[state]
  return <div className={`status-pill ${item.tone}`}><span className="status-dot" /><div><strong>{item.title}</strong><small>{item.text}</small></div></div>
}

function MemoryCard({ expanded, setExpanded }: { expanded: boolean; setExpanded: (v: boolean) => void }) {
  return (
    <aside className={`context-card ${expanded ? 'expanded' : ''}`}>
      <div className="context-glow" />
      <div className="person-head">
        <div className="person-avatar">YM<span className="verified-mark"><Icon name="check" size={11}/></span></div>
        <div className="person-title"><span className="eyebrow">Verified profile</span><h3>Yash Malviya</h3><p>Founder · Remora AI</p></div>
        <button className="ghost-icon" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Collapse context' : 'Expand context'}><Icon name="expand" /></button>
      </div>
      <div className="trust-row"><Icon name="shield" size={15}/><span>Consent confirmed</span><small>98.4% match</small></div>
      <div className="context-section">
        <div className="section-label"><span>Trusted context</span><small>Approved</small></div>
        <p className="memory-line">Founder of Remora AI</p>
        {expanded && <p className="memory-line">Prefers product decisions to include source context.</p>}
      </div>
      <div className="context-section recent">
        <div className="section-label"><span>Recent interaction</span><time>10 JUN</time></div>
        <p>Discussed keeping recognition calm, legible, and privacy-first.</p>
        <span className="placeholder-note">Illustrative placeholder summary</span>
      </div>
      {expanded && <div className="context-section commitment"><div className="section-label"><span>Approved commitment</span><time>12 JUN</time></div><p>Review recognition prototype.</p><span className="placeholder-note">Illustrative placeholder</span></div>}
      <button className="context-toggle" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'View full context'}<Icon name="arrow" size={15}/></button>
    </aside>
  )
}

function CameraEmpty({ state, onStart }: { state: CameraState; onStart: () => void }) {
  const content: Partial<Record<CameraState, { icon: string; title: string; text: string; action?: string }>> = {
    inactive: { icon: 'camera', title: 'Begin with the camera', text: 'Recognition runs locally during this demo. Private context remains hidden until identity is verified.', action: 'Start camera' },
    denied: { icon: 'shield', title: 'Camera permission is blocked', text: 'Allow camera access in your browser settings, then try again.', action: 'Try again' },
    error: { icon: 'camera', title: 'We couldn’t connect', text: 'Check that your camera is available and your network connection is stable.', action: 'Reconnect' },
  }
  const item = content[state]
  if (!item) return null
  return <div className="camera-empty"><span className="empty-icon"><Icon name={item.icon} size={23}/></span><span className="eyebrow">{state === 'inactive' ? 'Private by design' : 'Attention needed'}</span><h2>{item.title}</h2><p>{item.text}</p>{item.action && <button className="primary-button" onClick={onStart}><Icon name="camera"/>{item.action}</button>}</div>
}

function TranscriptPanel({ active, setActive }: { active: boolean; setActive: (v: boolean) => void }) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setElapsed(v => v + 1), 1000)
    return () => window.clearInterval(id)
  }, [active])
  const duration = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`
  return (
    <aside className="transcript-panel">
      <div className="panel-head"><div><span className="eyebrow">Conversation layer</span><h2>Live transcript</h2></div><button className="ghost-icon"><Icon name="dots"/></button></div>
      <div className={`mic-state ${active ? 'active' : ''}`}><span className="mic-orb"><Icon name="mic"/></span><div><strong>{active ? 'Listening' : 'Microphone off'}</strong><small>{active ? `${duration} · Session in progress` : 'Starts only with your permission'}</small></div>{active && <span className="sound-bars"><i/><i/><i/><i/></span>}</div>
      {!active ? (
        <div className="transcript-empty"><div className="line-art"><span/><span/><span/></div><h3>Capture only what matters.</h3><p>Start an explicit session to transcribe this conversation and surface reviewable suggestions.</p></div>
      ) : (
        <div className="transcript-list">
          <div className="transcript-date">Today <span>Live</span></div>
          {transcript.map((entry, i) => <div className={`transcript-entry ${entry.highlight ? 'highlight' : ''}`} key={i}><time>{entry.time}</time><p>{entry.text}</p></div>)}
          <div className="typing-line"><span/><span/><span/></div>
          <div className="suggestion"><span className="suggestion-icon"><Icon name="memory" size={15}/></span><div><small>Suggested memory</small><p>Review the first recognition prototype with the product team.</p><button>Review after session <Icon name="arrow" size={13}/></button></div></div>
        </div>
      )}
      <button className={`session-button ${active ? 'stop' : ''}`} onClick={() => setActive(!active)}><Icon name={active ? 'stop' : 'mic'}/>{active ? 'Stop session' : 'Start session'}</button>
      <p className="privacy-caption"><Icon name="shield" size={13}/> Audio is processed only during an active session.</p>
    </aside>
  )
}

function CameraWorkspace() {
  const [state, setState] = useState<CameraState>('inactive')
  const [expanded, setExpanded] = useState(false)
  const [micActive, setMicActive] = useState(false)

  function startCamera() {
    setState('initializing')
    window.setTimeout(() => setState('detecting'), 900)
    window.setTimeout(() => setState('verifying'), 1900)
    window.setTimeout(() => setState('verified'), 3100)
  }

  const activeFeed = !['inactive', 'denied', 'error'].includes(state)
  return (
    <main className="camera-page">
      <div className="workspace-intro">
        <div><span className="eyebrow">Live workspace</span><h1>Never lose the <em>context.</em></h1></div>
        <div className="workspace-tools"><label>Demo recognition state<select value={state} onChange={e => setState(e.target.value as CameraState)}>{cameraStates.map(s => <option value={s.value} key={s.value}>{s.label}</option>)}</select></label><span className="secure-label"><Icon name="shield" size={15}/>Privacy protected</span></div>
      </div>
      <div className="workspace-grid">
        <section className={`camera-viewport state-${state}`}>
          {activeFeed && <img src="/assets/remora-demo-feed.png" alt="Illustrative demo camera feed" className="camera-image"/>}
          <div className="camera-shade"/>
          <div className="camera-top"><StatusPill state={state}/><div className="camera-meta"><span>ILLUSTRATIVE DEMO FEED</span><span>1080P</span><span className="rec-time">14:32:08</span></div></div>
          {state === 'detecting' && <div className="face-marker"><i/><span>Face detected</span></div>}
          {state === 'verifying' && <div className="verify-overlay"><span className="verify-ring"><i/></span><small>Comparing enrolled profiles</small></div>}
          {state === 'unknown' && <div className="unknown-card"><Icon name="shield"/><div><b>Person not recognized</b><span>Private context remains hidden.</span></div></div>}
          {state === 'ambiguous' && <div className="unknown-card ambiguous"><Icon name="users"/><div><b>Two possible matches</b><span>Choose manually to continue.</span><button>Select identity</button></div></div>}
          {state === 'verified' && <MemoryCard expanded={expanded} setExpanded={setExpanded}/>}
          <CameraEmpty state={state} onStart={startCamera}/>
          {activeFeed && <div className="camera-controls"><button className="control-button" aria-label="Camera settings"><Icon name="settings"/></button><button className="end-camera" onClick={() => { setState('inactive'); setMicActive(false) }}><Icon name="stop"/>Stop camera</button><button className="control-button" aria-label="More options"><Icon name="dots"/></button></div>}
          <div className="frame-corners"><i/><i/><i/><i/></div>
        </section>
        <TranscriptPanel active={micActive} setActive={setMicActive}/>
      </div>
    </main>
  )
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function PeoplePage() {
  const [enrolling, setEnrolling] = useState(false)
  const [step, setStep] = useState(1)
  return (
    <main className="content-page">
      <PageHeader eyebrow="Identity directory" title="People, with permission." description="Manage enrolled profiles, consent, and recognition access." action={<button className="primary-button" onClick={() => {setEnrolling(true); setStep(1)}}><Icon name="plus"/>Add person</button>}/>
      <div className="privacy-banner"><div className="privacy-orbit"><Icon name="shield" size={21}/></div><div><strong>Biometric privacy is always visible.</strong><p>Recognition data is encrypted. A profile can be paused or removed at any time.</p></div><button>Review privacy controls <Icon name="arrow" size={14}/></button></div>
      <div className="directory-bar"><div className="search-field"><Icon name="search"/><input aria-label="Search people" placeholder="Search people or organizations"/></div><span><b>03</b> enrolled profiles</span></div>
      <div className="people-list">
        <div className="list-head"><span>Person</span><span>Consent</span><span>Last interaction</span><span/></div>
        {people.map(person => <article className="person-row" key={person.name}><div className="person-cell"><div className={`list-avatar ${person.color}`}>{person.initials}</div><div><strong>{person.name}</strong><small>{person.role} · {person.org}</small></div></div><span className={`consent ${person.consent !== 'Confirmed' ? 'due' : ''}`}><i/>{person.consent}</span><time>{person.last}</time><button className="ghost-icon"><Icon name="dots"/></button></article>)}
      </div>
      <div className="manual-fallback"><span><Icon name="users"/></span><div><strong>Recognition not certain?</strong><p>Manual identity selection is always available in the live workspace.</p></div><button>Open selector</button></div>
      {enrolling && <div className="modal-backdrop" onMouseDown={() => setEnrolling(false)}><div className="enrollment-modal" onMouseDown={e => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setEnrolling(false)}><Icon name="close"/></button>
        <span className="eyebrow">New enrollment · Step {step} of 4</span>
        <h2>{step === 1 ? 'Who are you adding?' : step === 2 ? 'Confirm clear consent.' : step === 3 ? 'Capture enrollment samples.' : 'Profile ready.'}</h2>
        <div className="steps">{[1,2,3,4].map(n => <i key={n} className={n <= step ? 'active' : ''}/>)}</div>
        {step === 1 && <div className="form-grid"><label>Full name<input placeholder="Enter full name"/></label><label>Role<input placeholder="Professional role"/></label><label className="wide">Organization<input placeholder="Organization"/></label></div>}
        {step === 2 && <div className="consent-panel"><Icon name="shield" size={27}/><h3>Explicit consent required</h3><p>The person must understand how their facial samples and approved memories will be used.</p><label><input type="checkbox"/> I confirm this person has provided explicit consent.</label></div>}
        {step === 3 && <div className="capture-panel"><div className="capture-face"><Icon name="camera" size={27}/><span>Camera preview</span></div><p>Capture 3 clear angles in even lighting.</p><div className="sample-dots"><i className="done"/><i/><i/></div></div>}
        {step === 4 && <div className="success-panel"><span><Icon name="check" size={28}/></span><h3>Enrollment complete</h3><p>The profile can now be recognized after identity verification.</p></div>}
        <div className="modal-actions">{step > 1 && step < 4 && <button className="secondary-button" onClick={() => setStep(step - 1)}>Back</button>}<button className="primary-button" onClick={() => step === 4 ? setEnrolling(false) : setStep(step + 1)}>{step === 4 ? 'View profile' : 'Continue'}<Icon name="arrow"/></button></div>
      </div></div>}
    </main>
  )
}

function MemoriesPage() {
  const [statuses, setStatuses] = useState<Record<number, string>>(() => Object.fromEntries(memories.map(m => [m.id, m.status])))
  const pending = Object.values(statuses).filter(v => v === 'pending').length
  return (
    <main className="content-page">
      <PageHeader eyebrow="Memory review" title="Trust is reviewed, not assumed." description="Approve only the information that deserves to become permanent context." action={<div className="review-count"><b>{String(pending).padStart(2,'0')}</b><span>Pending<br/>review</span></div>}/>
      <div className="review-toolbar"><div className="review-tabs"><button className="active">All suggestions</button><button>Pending <span>{pending}</span></button><button>Approved</button><button>Rejected</button></div><div className="search-field small"><Icon name="search"/><input placeholder="Search memories"/></div></div>
      <div className="review-layout">
        <aside className="category-rail"><span>Filter by category</span>{['All memories','Personal facts','Professional','Interests','Discussions','Decisions','Commitments','Follow-up tasks'].map((c,i) => <button className={i === 0 ? 'active' : ''} key={c}>{c}{i === 0 && <b>04</b>}</button>)}</aside>
        <div className="memory-review-list">
          {memories.map((memory, i) => <article className={`review-item status-${statuses[memory.id]}`} key={memory.id}>
            <div className="review-number">{String(i + 1).padStart(2,'0')}</div>
            <div className="review-main"><div className="review-meta"><span>{memory.category}</span><i/><time>{memory.date}</time></div><blockquote>“{memory.text}”</blockquote><p>Source <b>{memory.source}</b></p></div>
            <div className="review-status">
              {statuses[memory.id] === 'pending' ? <><button className="approve" onClick={() => setStatuses({...statuses,[memory.id]:'approved'})}><Icon name="check"/>Approve</button><button onClick={() => setStatuses({...statuses,[memory.id]:'rejected'})}><Icon name="close"/>Reject</button><button><span>Edit</span></button></> : <span className={`final-status ${statuses[memory.id]}`}><Icon name={statuses[memory.id] === 'approved' ? 'check' : 'close'}/>{statuses[memory.id]}</span>}
            </div>
          </article>)}
        </div>
      </div>
    </main>
  )
}

function ActivityPage() {
  return (
    <main className="content-page activity-page">
      <PageHeader eyebrow="Approved memory archive" title="A history you can trace." description="Search interaction summaries, approved context, and every source behind them."/>
      <div className="history-search"><Icon name="search" size={22}/><input placeholder="Search approved memories, people, or interactions…"/><kbd>⌘ K</kbd></div>
      <div className="filter-row"><button className="active">All activity</button><button>Yash Malviya <Icon name="chevron" size={13}/></button><button>Category <Icon name="chevron" size={13}/></button><button>Date range <Icon name="chevron" size={13}/></button></div>
      <div className="history-layout">
        <div className="month-label"><span>June</span><b>2025</b></div>
        <div className="timeline">
          <article className="timeline-feature"><div className="timeline-date"><b>12</b><span>THU<br/>14:20</span></div><div className="timeline-content"><span className="eyebrow">Product review · 26 min</span><h2>Recognition experience and context safety</h2><p>Reviewed the camera-first workspace, verification states, and how approved context appears after a trusted match.</p><div className="timeline-tags"><span>3 approved memories</span><span>1 follow-up</span></div><button>Open interaction <Icon name="arrow" size={15}/></button></div><div className="feature-visual"><span className="orbital-ring"/><div className="mini-avatar">YM</div><small>Yash Malviya</small></div></article>
          <article className="timeline-simple"><div className="timeline-date"><b>10</b><span>TUE<br/>09:45</span></div><div><span className="eyebrow">Design session · 42 min</span><h3>Context card placement and legibility</h3><p>Two source-backed memories were approved.</p></div><button className="ghost-icon"><Icon name="arrow"/></button></article>
          <article className="timeline-simple"><div className="timeline-date"><b>03</b><span>TUE<br/>16:10</span></div><div><span className="eyebrow">Profile update</span><h3>Consent and role information confirmed</h3><p>Profile enrollment source · Yash Malviya</p></div><button className="ghost-icon"><Icon name="arrow"/></button></article>
        </div>
      </div>
    </main>
  )
}

export default function App() {
  const [view, setView] = useState<View>('camera')
  const page = useMemo(() => {
    if (view === 'people') return <PeoplePage/>
    if (view === 'memories') return <MemoriesPage/>
    if (view === 'activity') return <ActivityPage/>
    return <CameraWorkspace/>
  }, [view])
  return <div className="app-shell"><div className="ambient-light"/><AppNav view={view} setView={setView}/><div className="page-stage" key={view}>{page}</div></div>
}
