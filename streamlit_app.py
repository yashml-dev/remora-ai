from datetime import date
import streamlit as st

import remora_client as api

st.set_page_config(
    page_title="Remora AI — Never Lose the Context.",
    page_icon="🧿",
    layout="wide",
    initial_sidebar_state="expanded",
)

CUSTOM_CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

.stApp {
  background:
    radial-gradient(ellipse 60% 45% at 20% 0%, rgba(148, 117, 255, 0.14), transparent 60%),
    radial-gradient(ellipse 55% 45% at 85% 12%, rgba(57, 124, 255, 0.14), transparent 58%),
    radial-gradient(ellipse 45% 40% at 50% 85%, rgba(67, 224, 213, 0.08), transparent 60%),
    #08090D;
  color: #F5F5F7;
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
}

section[data-testid="stSidebar"] {
  background: rgba(17, 19, 26, 0.85) !important;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}

h1, h2, h3 {
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif !important;
  font-weight: 800 !important;
  letter-spacing: -0.03em;
  color: #F5F5F7;
}

.remora-eyebrow {
  font-family: 'Geist Mono', monospace;
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #43E0D5;
}

.remora-hero-title {
  font-size: 44px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.035em;
  color: #F5F5F7;
  margin: 12px 0 14px;
}

.remora-hero-title span {
  color: #43E0D5;
}

.remora-card {
  background: rgba(17, 19, 26, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 14px;
  padding: 18px 20px;
  backdrop-filter: blur(18px);
  margin-bottom: 14px;
}

.remora-card-cyan {
  background: linear-gradient(145deg, rgba(20, 26, 38, 0.86), rgba(13, 16, 24, 0.9));
  border: 1px solid rgba(67, 224, 213, 0.25);
  border-radius: 14px;
  padding: 18px 20px;
  backdrop-filter: blur(18px);
  margin-bottom: 14px;
}

.remora-badge {
  display: inline-block;
  font-family: 'Geist Mono', monospace;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 3px 9px;
  border-radius: 99px;
  border: 1px solid rgba(67, 224, 213, 0.3);
  color: #43E0D5;
  background: rgba(67, 224, 213, 0.1);
}

.remora-badge-violet {
  display: inline-block;
  font-family: 'Geist Mono', monospace;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 3px 9px;
  border-radius: 99px;
  border: 1px solid rgba(148, 117, 255, 0.35);
  color: #9475FF;
  background: rgba(148, 117, 255, 0.12);
}

.remora-warning {
  background: rgba(244, 189, 119, 0.07);
  border: 1px solid rgba(244, 189, 119, 0.26);
  border-radius: 12px;
  padding: 10px 14px;
  font-size: 12px;
  color: #f4bd77;
  margin-bottom: 16px;
}
</style>
"""

st.markdown(CUSTOM_CSS, unsafe_allow_html=True)


def _init_session_state() -> None:
    if "authenticated" not in st.session_state:
        st.session_state["authenticated"] = False
    if "account" not in st.session_state:
        st.session_state["account"] = None
    if "recovery_banner" not in st.session_state:
        st.session_state["recovery_banner"] = None


def _handle_api_error(exc: api.RemoraAPIError) -> None:
    st.error(str(exc))
    if exc.is_unauthorized:
        st.rerun()


def render_auth_gate() -> None:
    col_left, col_right = st.columns([1.1, 1], gap="large")

    with col_left:
        st.markdown('<div class="remora-eyebrow">REMORA AI · PERSON-CENTRIC MEMORY</div>', unsafe_allow_html=True)
        st.markdown(
            '<div class="remora-hero-title">Never lose <span>the context</span> of a conversation.</div>',
            unsafe_allow_html=True,
        )
        st.markdown(
            '<p style="color:#A1A1AA;font-size:15px;line-height:1.65;max-width:500px;">'
            "An AI-powered personal memory assistant that connects people, conversations and "
            "meaningful information into searchable contextual memories."
            "</p>",
            unsafe_allow_html=True,
        )
        st.markdown(
            '<div class="remora-card-cyan">'
            '<span class="remora-badge">AI Memory</span> &nbsp; '
            '<span class="remora-badge-violet">Face Recognition</span> &nbsp; '
            '<span class="remora-badge">Human-Reviewed</span><br/><br/>'
            '<small style="color:#A1A1AA;">'
            "Every profile, face embedding, document, and memory is strictly isolated to your account. "
            "Extracted memories remain pending until approved."
            "</small></div>",
            unsafe_allow_html=True,
        )
        st.markdown(
            '<div class="remora-warning">'
            "<strong>Free-Tier Hosting Notice:</strong> Render Free backend storage is ephemeral and may "
            "reset after inactivity or redeploys. Do not store sensitive real-world personal data."
            "</div>",
            unsafe_allow_html=True,
        )

    with col_right:
        if st.session_state.get("recovery_banner"):
            st.success("Account created! Save this one-time recovery code safely — it will not be shown again:")
            st.code(st.session_state["recovery_banner"], language="text")
            if st.button("I saved my recovery code — continue to workspace", type="primary", use_container_width=True):
                st.session_state["recovery_banner"] = None
                st.rerun()
            return

        st.markdown('<div class="remora-eyebrow">PRIVATE WORKSPACE ACCESS</div>', unsafe_allow_html=True)
        tab_login, tab_register, tab_reset = st.tabs(["Sign in", "Create account", "Forgot security code"])

        with tab_login:
            with st.form("login_form"):
                email = st.text_input("Email address", placeholder="name@example.com")
                code = st.text_input("Security code", type="password")
                submitted = st.form_submit_button("Sign in", type="primary", use_container_width=True)
            if submitted:
                try:
                    res = api.login(email, code)
                    st.session_state["authenticated"] = True
                    st.session_state["account"] = res.get("account")
                    st.rerun()
                except api.RemoraAPIError as exc:
                    st.error(str(exc))

        with tab_register:
            with st.form("register_form"):
                full_name = st.text_input("Full name", placeholder="Your full name")
                reg_email = st.text_input("Email address", placeholder="name@example.com")
                reg_code = st.text_input("Security code (min 8 chars, letters & numbers)", type="password")
                reg_confirm = st.text_input("Confirm security code", type="password")
                reg_sub = st.form_submit_button("Create account", type="primary", use_container_width=True)
            if reg_sub:
                try:
                    res = api.register(full_name, reg_email, reg_code, reg_confirm)
                    st.session_state["authenticated"] = True
                    st.session_state["account"] = res.get("account")
                    st.session_state["recovery_banner"] = res.get("recovery_code")
                    st.rerun()
                except api.RemoraAPIError as exc:
                    st.error(str(exc))

        with tab_reset:
            with st.form("reset_form"):
                r_email = st.text_input("Account email")
                r_rec = st.text_input("One-time recovery code", placeholder="remora-rec-...")
                r_new = st.text_input("New security code", type="password")
                r_conf = st.text_input("Confirm new security code", type="password")
                r_sub = st.form_submit_button("Reset security code", type="primary", use_container_width=True)
            if r_sub:
                try:
                    res = api.forgot_reset(r_email, r_rec, r_new, r_conf)
                    st.success(res.get("message", "Security code updated."))
                    if res.get("recovery_code"):
                        st.info("New one-time recovery code (save safely):")
                        st.code(res["recovery_code"], language="text")
                except api.RemoraAPIError as exc:
                    st.error(str(exc))


def render_dashboard(account: dict, persons: list, memories: list) -> None:
    st.markdown('<div class="remora-eyebrow">COMMAND CENTRE</div>', unsafe_allow_html=True)
    st.header(f"Welcome, {account.get('full_name', 'Owner')}")
    st.caption(f"Account: `{account.get('email', '')}` · Backend: `{api.get_backend_url()}`")

    pending = [m for m in memories if m["status"] == "pending"]
    approved = [m for m in memories if m["status"] == "approved"]

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Enrolled People", len(persons))
    c2.metric("Total Memories", len(memories))
    c3.metric("Pending Review", len(pending))
    c4.metric("Approved Context", len(approved))

    try:
        h = api.health()
        st.markdown(
            f'<div class="remora-card-cyan"><span class="remora-badge">Backend Healthy</span> '
            f'&nbsp; AI Provider: <code>{h.get("ai_provider")}</code> · '
            f'YuNet + SFace Ready: <code>{h.get("face_models_ready")}</code></div>',
            unsafe_allow_html=True,
        )
    except api.RemoraAPIError as exc:
        st.warning(f"Health check warning: {exc}")

    if pending:
        st.subheader("Pending Memory Reviews")
        person_map = {p["id"]: p["full_name"] for p in persons}
        for m in pending[:4]:
            st.markdown(
                f'<div class="remora-card"><span class="remora-badge">{m["category"]}</span> '
                f'<strong>{person_map.get(m["person_id"], m["person_id"])}</strong> · {m["memory_date"]}<br/>'
                f'{m["content"]}</div>',
                unsafe_allow_html=True,
            )


def render_people(persons: list) -> None:
    st.markdown('<div class="remora-eyebrow">IDENTITY DIRECTORY</div>', unsafe_allow_html=True)
    st.header("People, with permission.")

    with st.expander("➕ Register a new person", expanded=False):
        with st.form("create_person_form"):
            col1, col2 = st.columns(2)
            p_name = col1.text_input("Full name *")
            p_role = col2.text_input("Role")
            p_org = col1.text_input("Organization")
            p_consent = col2.checkbox("Explicit consent confirmed for face enrollment & memory storage")
            p_notes = st.text_area("Notes", height=70)
            if st.form_submit_button("Create profile", type="primary"):
                try:
                    api.create_person(
                        {
                            "full_name": p_name,
                            "role": p_role,
                            "organization": p_org,
                            "notes": p_notes,
                            "consent_given": p_consent,
                        }
                    )
                    st.success(f"Registered {p_name}.")
                    st.rerun()
                except api.RemoraAPIError as exc:
                    _handle_api_error(exc)

    if not persons:
        st.info("No profiles registered in your workspace yet.")
        return

    for p in persons:
        st.markdown(
            f'<div class="remora-card">'
            f'<strong>{p["full_name"]}</strong> &nbsp; '
            f'<span class="remora-badge">{"Consent Confirmed" if p["consent_given"] else "Consent Required"}</span><br/>'
            f'<small style="color:#A1A1AA;">{p.get("role","")} {("· " + p["organization"]) if p.get("organization") else ""} · '
            f'{p["embedding_count"]} face sample(s) · {p["approved_memory_count"]} approved · {p["pending_memory_count"]} pending</small>'
            f"</div>",
            unsafe_allow_html=True,
        )
        with st.expander(f"Manage {p['full_name']}"):
            with st.form(f"edit_{p['id']}"):
                e_name = st.text_input("Full name", value=p["full_name"])
                e_role = st.text_input("Role", value=p.get("role", ""))
                e_org = st.text_input("Organization", value=p.get("organization", ""))
                e_consent = st.checkbox("Consent given", value=bool(p["consent_given"]))
                c_save, c_del = st.columns([3, 1])
                if c_save.form_submit_button("Save changes", type="primary"):
                    try:
                        api.update_person(
                            p["id"],
                            {
                                "full_name": e_name,
                                "role": e_role,
                                "organization": e_org,
                                "consent_given": e_consent,
                            },
                        )
                        st.success("Profile updated.")
                        st.rerun()
                    except api.RemoraAPIError as exc:
                        _handle_api_error(exc)
                if c_del.form_submit_button("Delete profile"):
                    try:
                        api.delete_person(p["id"])
                        st.rerun()
                    except api.RemoraAPIError as exc:
                        _handle_api_error(exc)

            if p["consent_given"]:
                st.subheader("Face Enrollment (Snapshot)")
                snap = st.camera_input("Capture enrollment snapshot", key=f"cam_{p['id']}")
                up = st.file_uploader("Or upload clear face photo", type=["jpg", "jpeg", "png"], key=f"up_{p['id']}")
                img_source = snap or up
                if img_source and st.button("Enroll face sample", key=f"btn_enroll_{p['id']}"):
                    try:
                        res = api.enroll_face(p["id"], img_source.getvalue(), getattr(img_source, "name", "face.jpg"))
                        st.success(res.get("message", "Enrolled."))
                        st.rerun()
                    except api.RemoraAPIError as exc:
                        _handle_api_error(exc)
            else:
                st.warning("Explicit consent must be enabled before enrolling a face.")


def render_memories(persons: list, memories: list) -> None:
    st.markdown('<div class="remora-eyebrow">MEMORY LIBRARY &amp; REVIEW</div>', unsafe_allow_html=True)
    st.header("Trust is reviewed, not assumed.")

    person_map = {p["id"]: p["full_name"] for p in persons}
    col1, col2, col3 = st.columns([2, 1.5, 2])
    sel_person = col1.selectbox(
        "Filter by person",
        options=[""] + [p["id"] for p in persons],
        format_func=lambda pid: "All people" if pid == "" else person_map.get(pid, pid),
    )
    sel_status = col2.selectbox("Filter by status", options=["all", "pending", "approved", "rejected"])
    search_q = col3.text_input("Search approved memories", placeholder="Keyword...")

    if search_q.strip():
        try:
            srch = api.search_workspace(search_q.strip(), person_id=sel_person or None)
            st.subheader(f"Search results ({len(srch.get('memories', []))} memories)")
            for m in srch.get("memories", []):
                st.markdown(
                    f'<div class="remora-card-cyan"><span class="remora-badge">{m["category"]}</span> '
                    f'<strong>{person_map.get(m["person_id"], m["person_id"])}</strong> · {m["memory_date"]}<br/>'
                    f'{m["content"]}</div>',
                    unsafe_allow_html=True,
                )
            return
        except api.RemoraAPIError as exc:
            _handle_api_error(exc)
            return

    filtered = [
        m
        for m in memories
        if (not sel_person or m["person_id"] == sel_person)
        and (sel_status == "all" or m["status"] == sel_status)
    ]

    if not filtered:
        st.info("No memories match the selected filters.")
        return

    for m in filtered:
        p_name = person_map.get(m["person_id"], m["person_id"])
        status_badge = "remora-badge" if m["status"] == "approved" else "remora-badge-violet"
        st.markdown(
            f'<div class="remora-card">'
            f'<span class="remora-badge">{m["category"]}</span> '
            f'<span class="{status_badge}">{m["status"]}</span> &nbsp; '
            f'<strong>{p_name}</strong> · {m["memory_date"]} · Source: {m.get("source_title") or m["source_id"]}<br/><br/>'
            f'{m["content"]}'
            f"</div>",
            unsafe_allow_html=True,
        )
        b1, b2, b3, _ = st.columns([1, 1, 1.5, 4])
        if m["status"] == "pending":
            if b1.button("Approve", key=f"app_{m['id']}", type="primary"):
                try:
                    api.review_memory(m["id"], "approved")
                    st.rerun()
                except api.RemoraAPIError as exc:
                    _handle_api_error(exc)
            if b2.button("Reject", key=f"rej_{m['id']}"):
                try:
                    api.review_memory(m["id"], "rejected")
                    st.rerun()
                except api.RemoraAPIError as exc:
                    _handle_api_error(exc)
        if m["status"] == "approved" and m["category"] in ("commitment", "followup"):
            label = "Reopen" if m.get("completed") else "Mark complete"
            if b3.button(label, key=f"comp_{m['id']}"):
                try:
                    api.complete_memory(m["id"], not bool(m.get("completed")))
                    st.rerun()
                except api.RemoraAPIError as exc:
                    _handle_api_error(exc)


def render_documents(persons: list) -> None:
    st.markdown('<div class="remora-eyebrow">DOCUMENTS &amp; SOURCES</div>', unsafe_allow_html=True)
    st.header("Notes & document ingestion.")

    if not persons:
        st.info("Create a person profile first before uploading documents or notes.")
        return

    person_map = {p["id"]: p["full_name"] for p in persons}
    with st.form("ingest_doc_form"):
        c1, c2 = st.columns(2)
        pid = c1.selectbox("Person *", options=[p["id"] for p in persons], format_func=lambda x: person_map.get(x, x))
        s_type = c2.selectbox("Source type", options=["introduction", "meeting_notes", "transcript", "file_upload"])
        title = c1.text_input("Source title *", placeholder="e.g., Founder Intro Notes")
        i_date = c2.date_input("Interaction date", value=date.today())
        up_file = st.file_uploader("Upload document (.txt, .md, .pdf, .json, .csv)", type=["txt", "md", "pdf", "json", "csv"])
        raw_text = st.text_area("Or paste notes / transcript text", height=130)
        submitted = st.form_submit_button("Save source & extract memories", type="primary")

    if submitted:
        if not title.strip():
            st.error("Source title is required.")
        else:
            try:
                if up_file is not None:
                    res = api.upload_source_file(
                        pid,
                        title.strip(),
                        s_type,
                        i_date.isoformat(),
                        up_file.getvalue(),
                        up_file.name,
                        up_file.type,
                    )
                else:
                    if not raw_text.strip():
                        st.error("Provide text or upload a supported document.")
                        res = None
                    else:
                        res = api.ingest_source(
                            {
                                "person_id": pid,
                                "title": title.strip(),
                                "source_type": s_type,
                                "interaction_date": i_date.isoformat(),
                                "raw_content": raw_text.strip(),
                                "auto_extract": True,
                            }
                        )
                if res:
                    st.success(
                        f"Saved source '{res['source']['title']}' and extracted "
                        f"{len(res.get('extracted_memories', []))} pending memories."
                    )
                    for m in res.get("extracted_memories", []):
                        st.markdown(f"- **[{m['category']}]** {m['content']}")
            except api.RemoraAPIError as exc:
                _handle_api_error(exc)

    st.subheader("Saved Sources")
    try:
        sources = api.list_sources()
        if not sources:
            st.info("No sources saved yet.")
        for s in sources:
            st.markdown(
                f'<div class="remora-card"><strong>{s["title"]}</strong> · '
                f'<span class="remora-badge">{s["source_type"]}</span> · {s["interaction_date"]} · '
                f'{person_map.get(s["person_id"], s["person_id"])}<br/>'
                f'<small style="color:#A1A1AA;">{s["raw_content"][:240]}</small></div>',
                unsafe_allow_html=True,
            )
    except api.RemoraAPIError as exc:
        _handle_api_error(exc)


def render_sessions(persons: list) -> None:
    st.markdown('<div class="remora-eyebrow">TRANSCRIPTION SESSIONS</div>', unsafe_allow_html=True)
    st.header("Saved sessions.")
    person_map = {p["id"]: p["full_name"] for p in persons}

    try:
        sessions = api.list_sessions()
    except api.RemoraAPIError as exc:
        _handle_api_error(exc)
        return

    if not sessions:
        st.info("No transcription sessions recorded yet.")
        return

    for ses in sessions:
        p_name = person_map.get(ses["person_id"], ses["person_id"])
        with st.expander(f"{p_name} · {ses['started_at'][:16].replace('T', ' ')} ({ses['id']})"):
            st.caption(f"Provider: {ses.get('provider_info', '')} · Status: {ses.get('processing_status', '')}")
            st.text_area("Final transcript", value=ses.get("final_transcript", ""), height=140, disabled=True, key=f"tr_{ses['id']}")
            try:
                linked = api.list_session_memories(ses["id"])
                if linked:
                    st.markdown("**Linked memories:**")
                    for m in linked:
                        st.markdown(f"- `[{m['category']} · {m['status']}]` {m['content']}")
            except api.RemoraAPIError:
                pass


def render_identity_snapshot() -> None:
    st.markdown('<div class="remora-eyebrow">SNAPSHOT RECOGNITION</div>', unsafe_allow_html=True)
    st.header("Verify a snapshot.")
    st.caption(
        "Streamlit captures an explicit camera snapshot or uploaded photo and verifies it against "
        "your consenting enrolled profiles. Unknown or ambiguous matches never reveal private context."
    )

    snap = st.camera_input("Take a camera snapshot")
    up = st.file_uploader("Or upload a photo to recognize", type=["jpg", "jpeg", "png"])
    img = snap or up

    if img and st.button("Recognize snapshot", type="primary"):
        try:
            res = api.recognize_face(img.getvalue(), getattr(img, "name", "snapshot.jpg"))
            if res.get("matched") and res.get("person"):
                person = res["person"]
                sim = res.get("similarity")
                st.success(
                    f"Verified: {person['full_name']}"
                    + (f" ({sim * 100:.1f}% similarity)" if isinstance(sim, (int, float)) else "")
                )
                ctx = api.retrieve_context(person["id"])
                approved = ctx.get("memories", [])
                if not approved:
                    st.info(f"No approved memories recorded yet for {person['full_name']}.")
                else:
                    for m in approved[:5]:
                        st.markdown(
                            f'<div class="remora-card-cyan"><span class="remora-badge">{m["category"]}</span> '
                            f'{m["memory_date"]} · {m.get("source_title","")}<br/>{m["content"]}</div>',
                            unsafe_allow_html=True,
                        )
            else:
                st.warning(f"Access withheld ({res.get('status')}): {res.get('reason')}")
        except api.RemoraAPIError as exc:
            _handle_api_error(exc)


def main() -> None:
    _init_session_state()

    if not st.session_state["authenticated"]:
        try:
            status = api.auth_status()
            if status.get("authenticated"):
                st.session_state["authenticated"] = True
                st.session_state["account"] = status.get("account")
        except api.RemoraAPIError:
            pass

    if not st.session_state["authenticated"] or st.session_state.get("recovery_banner"):
        render_auth_gate()
        return

    account = st.session_state.get("account") or {}
    with st.sidebar:
        st.markdown('<div class="remora-eyebrow">REMORA AI</div>', unsafe_allow_html=True)
        st.markdown(f"**{account.get('full_name', 'Workspace')}**")
        st.caption(account.get("email", ""))
        page = st.radio(
            "Navigation",
            [
                "Overview",
                "People",
                "Memory Library",
                "Documents & Sources",
                "Sessions",
                "Identity Snapshot",
                "Settings",
            ],
        )
        st.divider()
        if st.button("Sign out", use_container_width=True):
            api.logout()
            st.rerun()

    st.markdown(
        '<div class="remora-warning">'
        "<strong>Ephemeral Free-Tier Notice:</strong> Free Render web services spin down after inactivity "
        "and use ephemeral local storage. Treat hosted data as temporary demo data."
        "</div>",
        unsafe_allow_html=True,
    )

    try:
        persons = api.list_persons()
        memories = api.list_memories()
    except api.RemoraAPIError as exc:
        _handle_api_error(exc)
        return

    if page == "Overview":
        render_dashboard(account, persons, memories)
    elif page == "People":
        render_people(persons)
    elif page == "Memory Library":
        render_memories(persons, memories)
    elif page == "Documents & Sources":
        render_documents(persons)
    elif page == "Sessions":
        render_sessions(persons)
    elif page == "Identity Snapshot":
        render_identity_snapshot()
    elif page == "Settings":
        render_settings(account, persons)


def render_settings(account: dict, persons: list) -> None:
    st.markdown('<div class="remora-eyebrow">WORKSPACE SETTINGS</div>', unsafe_allow_html=True)
    st.header("Account & privacy controls.")

    consented = sum(1 for p in persons if p.get("consent_given"))
    c1, c2 = st.columns(2)
    with c1:
        st.markdown(
            f'<div class="remora-card"><span class="remora-badge">Account</span><br/><br/>'
            f'<strong>{account.get("full_name", "Authenticated User")}</strong><br/>'
            f'<small style="color:#A1A1AA;">Email: {account.get("email", "—")}<br/>'
            f'Account ID: <code>{account.get("id", "—")}</code></small></div>',
            unsafe_allow_html=True,
        )
    with c2:
        st.markdown(
            f'<div class="remora-card-cyan"><span class="remora-badge">Privacy &amp; Consent</span><br/><br/>'
            f'<strong>{consented} of {len(persons)} profile(s) consented</strong><br/>'
            f'<small style="color:#A1A1AA;">Raw webcam video and raw microphone audio are never stored. '
            f'Backend URL: <code>{api.get_backend_url()}</code></small></div>',
            unsafe_allow_html=True,
        )

    if st.button("Sign out & invalidate session", type="secondary"):
        api.logout()
        st.rerun()


if __name__ == "__main__":
    main()
