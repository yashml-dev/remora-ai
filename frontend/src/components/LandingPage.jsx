import { FigmaIcon } from './FigmaIcon';

export default function LandingPage({ onOpenAuth }) {
  return (
    <div className="app-shell">
      <div className="ambient-light" />

      {/* Top Navigation */}
      <header className="landing-nav">
        <div className="logo" aria-label="Remora AI">
          <span className="logo-mark">
            <span />
          </span>
          <span>REMORA</span>
          <small>AI</small>
        </div>

        <nav className="landing-links" aria-label="Landing">
          <a href="#product">Product</a>
          <a href="#features">Features</a>
          <a href="#how-it-works">How It Works</a>
          <a href="#technology">Technology</a>
        </nav>

        <div className="landing-actions">
          <button
            type="button"
            className="secondary-button"
            style={{ padding: '9px 15px' }}
            onClick={() => onOpenAuth('login')}
          >
            Log in
          </button>
          <button
            type="button"
            className="primary-button"
            style={{ padding: '9px 16px' }}
            onClick={() => onOpenAuth('register')}
          >
            Get Started
          </button>
        </div>
      </header>

      {/* Two-Column Hero Section */}
      <section id="product" className="landing-hero">
        <div>
          <span className="eyebrow">Person-centric AI memory</span>
          <h1 className="hero-title">
            Never lose <span>the context</span> of a conversation.
          </h1>
          <p className="hero-subtitle">
            An AI-powered personal memory assistant that connects people, conversations and
            meaningful information into searchable contextual memories.
          </p>

          <div className="hero-ctas">
            <button
              type="button"
              className="primary-button"
              onClick={() => onOpenAuth('register')}
            >
              Explore Remora
              <FigmaIcon name="arrow" size={15} />
            </button>
            <a href="#how-it-works" className="secondary-button" style={{ textDecoration: 'none' }}>
              How It Works
            </a>
          </div>

          <div className="hero-pills">
            <span className="hero-pill">
              <i />
              AI Memory
            </span>
            <span className="hero-pill">
              <i />
              Face Recognition
            </span>
            <span className="hero-pill">
              <i />
              Contextual Intelligence
            </span>
          </div>
        </div>

        {/* Floating Glassmorphic Interface Composition */}
        <div className="hero-stage" aria-label="Remora AI Workspace Preview">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="status-pill success" style={{ padding: '8px 12px' }}>
              <span className="status-dot" />
              <div>
                <strong>Recognition Ready</strong>
                <small>Consent-verified identity gate</small>
              </div>
            </div>
            <span className="eyebrow" style={{ fontSize: '9px', color: 'var(--muted)' }}>
              Interface Preview
            </span>
          </div>

          <div className="glass-panel-cyan">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div className="person-avatar">
                YM
                <span className="verified-mark">
                  <FigmaIcon name="check" size={10} />
                </span>
              </div>
              <div>
                <span className="eyebrow" style={{ fontSize: '9px' }}>Person Identity Panel</span>
                <div style={{ fontSize: '15px', fontWeight: 700, marginTop: '2px' }}>
                  Enrolled Contact Profile
                </div>
                <div style={{ fontSize: '11px', color: 'var(--muted)' }}>
                  Consent confirmed · Scoped to owner account
                </div>
              </div>
            </div>
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span className="eyebrow" style={{ fontSize: '9px' }}>Contextual Memory Card</span>
              <p className="memory-line" style={{ margin: 0 }}>
                Approved facts, decisions, and commitments surface with source provenance.
              </p>
              <p className="memory-line" style={{ margin: 0 }}>
                Uncertain or unconsented faces never reveal private context.
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="glass-panel">
              <span className="eyebrow" style={{ fontSize: '9px', color: 'var(--violet)' }}>
                Conversation Summary
              </span>
              <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '8px 0 0', lineHeight: 1.55 }}>
                Transcripts and uploaded documents extract into pending candidates for human review.
              </p>
            </div>

            <div className="glass-panel">
              <span className="eyebrow" style={{ fontSize: '9px' }}>Memory Activity</span>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '42px', marginTop: '12px' }}>
                <span style={{ flex: 1, height: '40%', borderRadius: '4px', background: 'rgba(57,124,255,0.35)' }} />
                <span style={{ flex: 1, height: '70%', borderRadius: '4px', background: 'rgba(148,117,255,0.45)' }} />
                <span style={{ flex: 1, height: '55%', borderRadius: '4px', background: 'rgba(57,124,255,0.45)' }} />
                <span style={{ flex: 1, height: '90%', borderRadius: '4px', background: 'var(--cyan)' }} />
                <span style={{ flex: 1, height: '65%', borderRadius: '4px', background: 'rgba(67,224,213,0.45)' }} />
              </div>
            </div>
          </div>

          <div
            className="glass-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderColor: 'rgba(148, 117, 255, 0.25)',
            }}
          >
            <span style={{ fontSize: '11px', color: 'var(--white)' }}>
              Human-in-the-loop review active
            </span>
            <span className="eyebrow" style={{ fontSize: '9px' }}>Pending → Approved</span>
          </div>
        </div>
      </section>

      {/* Four Product Principles Bottom Strip */}
      <section className="principles-strip" id="features">
        <div className="principle-card">
          <span className="eyebrow">01 · Identity</span>
          <strong>Person-centric Memory</strong>
          <p>Every fact, document, session, and commitment stays anchored to a verified profile.</p>
        </div>
        <div className="principle-card">
          <span className="eyebrow">02 · Recall</span>
          <strong>Contextual Retrieval</strong>
          <p>Prioritizes approved facts, decisions, and open commitments with dates and sources.</p>
        </div>
        <div className="principle-card">
          <span className="eyebrow">03 · Trust</span>
          <strong>Human-reviewed Memories</strong>
          <p>Extracted candidates stay pending until you explicitly approve or reject them.</p>
        </div>
        <div className="principle-card">
          <span className="eyebrow">04 · Security</span>
          <strong>Privacy-first Design</strong>
          <p>Argon2id auth, strict account isolation, consent checks, and zero raw audio/video storage.</p>
        </div>
      </section>

      {/* How It Works & Technology */}
      <section id="how-it-works" className="landing-section">
        <span className="eyebrow">How It Works</span>
        <h2 style={{ fontSize: '28px', fontWeight: 700, margin: '8px 0 22px' }}>
          From recognition to reviewed context.
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          <div className="glass-panel">
            <span className="eyebrow">Step 1</span>
            <strong style={{ display: 'block', margin: '8px 0 6px', fontSize: '14px' }}>Enroll with consent</strong>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)', lineHeight: 1.6 }}>
              Register contacts with explicit consent and enroll facial embeddings via YuNet + SFace.
            </p>
          </div>
          <div className="glass-panel">
            <span className="eyebrow">Step 2</span>
            <strong style={{ display: 'block', margin: '8px 0 6px', fontSize: '14px' }}>Ingest &amp; transcribe</strong>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)', lineHeight: 1.6 }}>
              Upload PDF, Markdown, or text documents, or capture explicit speech transcription sessions.
            </p>
          </div>
          <div className="glass-panel">
            <span className="eyebrow">Step 3</span>
            <strong style={{ display: 'block', margin: '8px 0 6px', fontSize: '14px' }}>Review &amp; recall</strong>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)', lineHeight: 1.6 }}>
              Approve extracted memories before they surface in the 10-second recognition flashcard.
            </p>
          </div>
        </div>
      </section>

      <section id="technology" className="landing-section" style={{ paddingBottom: '72px' }}>
        <div className="glass-panel" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
          <div>
            <span className="eyebrow">Technology Stack</span>
            <h3 style={{ fontSize: '20px', fontWeight: 700, margin: '6px 0 4px' }}>
              FastAPI · SQLite · OpenCV YuNet &amp; SFace · React 19 · Streamlit
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)' }}>
              Modular architecture with Argon2id security codes, HttpOnly sessions, and strict account isolation.
            </p>
          </div>
          <button type="button" className="primary-button" onClick={() => onOpenAuth('login')}>
            Open Workspace
            <FigmaIcon name="arrow" size={14} />
          </button>
        </div>
      </section>
    </div>
  );
}
