[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/Jayasurya227/badge.svg)](https://hub.xerj.org/contributors/Jayasurya227)

<div align="center">

# 🤖 Autonomous Job Automation Agent
### *Enterprise-Grade Multi-Tenant AI Career Command Center & SaaS Automation Engine*

[![Python Version](https://img.shields.io/badge/Python-3.12+-3776AB.svg?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18%2F19-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6+-646CFF.svg?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED.svg?logo=docker&logoColor=white)](https://www.docker.com/)
[![Nginx](https://img.shields.io/badge/Nginx-Reverse_Proxy-009639.svg?logo=nginx&logoColor=white)](https://nginx.org/)
[![Playwright](https://img.shields.io/badge/Playwright-Custom_Stealth-2EAD33.svg?logo=playwright&logoColor=white)](https://playwright.dev/)
[![Anthropic Claude](https://img.shields.io/badge/Anthropic_Claude-Haiku_5.5-D97706.svg?logo=anthropic&logoColor=white)](https://www.anthropic.com/)
[![Dual-Engine DB](https://img.shields.io/badge/Database-PostgreSQL_16_|_SQLite_(WAL)-003B57.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Proxy Ready](https://img.shields.io/badge/Proxy-Per--User_Indian_Sticky_IP-orange.svg)](https://iproyal.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

*An autonomous, distributed multi-tenant AI robotics platform engineered to automate the candidate job-search lifecycle. Features a custom zero-dependency Google Chrome / Playwright stealth engine for Naukri.com (and JobSpy support for Indeed), Anthropic Claude (`claude-haiku-5-5`) dynamic ATS scoring & batch card relevance filtering (`0%` hardcoded role filters), dynamic AI synonym search URL rotation, verified post-submit `Applied` confirmation gating, closed-loop recruiter action telemetry, persistent daily Resdex freshness boosting, real-time market radar skill-gap analytics, South-first 4-level Indian metro sticky proxy routing with failover, isolated per-user storage vaults, and full Docker containerization.*

[Live Demo](#-live-platform-demo) • [Key Capabilities](#-key-engineering--architecture-highlights) • [System Architecture](#️-system-architecture) • [Core Modules](#-core-capabilities--technical-innovations) • [Directory Structure](#-project-directory-structure) • [Quick Start](#-quick-start--deployment) • [Test Suites](#-verification-test-suites)

</div>

---

## 🎥 Live Platform Demo

https://github.com/user-attachments/assets/f34026b6-7476-42f2-a755-21356f544b2a

> **Interactive Architecture in Action:** Full end-to-end video walkthrough showcasing candidate profile synchronization, Claude ATS match intelligence, autonomous application workflows, live recruiter tracking telemetry, and the real-time Market Radar skill analytics engine.

---

## 💡 The Problem & The Autonomous Solution

### ⚠️ The Broken Reality of Modern Tech Hiring
Job searching in modern tech is severely inefficient for candidates:
1. **The ATS Black Hole:** Resumes sent blindly without ATS skill alignment or screening accuracy often get filtered out before human review.
2. **The "Freshness" Penalty:** On major recruiting portals like **Naukri.com**, recruiters sort candidate databases (Resdex) by *"Updated Recently"*. Profiles not refreshed regularly drop rapidly in recruiter search rankings.
3. **Application Fatigue:** Manually scouring job boards, tailoring resumes, answering repetitive screening questionnaires, and applying takes hours daily.
4. **Zero Transparency:** Candidates submit applications without closed-loop visibility into whether recruiters viewed their profile, downloaded their resume, or shortlisted them.

### 🚀 The Autonomous Solution
The **Autonomous Job Automation Agent** operates as a multi-tenant autonomous career proxy. Inside realistic Indian office hours (**9:00 AM – 9:00 PM IST**, 1-hour work + 30-minute rest cadence with randomized multi-user staggering), it discovers fresh listings, evaluates ATS compatibility via **Anthropic Claude (`claude-haiku-5-5`)**, solves dynamic screening drawers using the candidate's factual memory, applies autonomously using custom stealth Playwright automation, refreshes master resumes (`1 auto + 1 manual/day`) to preserve Resdex freshness, and streams live recruiter telemetry back to a responsive dashboard.

---

## 📊 Key Engineering & Architecture Highlights

<div align="center">

| Capability | Configuration / Scope | Engineering Implementation |
| :--- | :---: | :--- |
| **Autonomous 1-Click Apply** | **Standardized 20/day (High Score First)** | Daily `20/day` quota (`≥ 70%` match sorted highest-first), verified post-submit `Applied` proof gate (`APPLY_NOT_CONFIRMED` / post-click `LOGIN_REQUIRED` protection), and tri-engine chatbot Q&A solver |
| **Inbound Resdex Boost** | **1 Auto + 1 Manual / day** | Persistent `boost_history.json` caps survive Docker/server restarts; re-uploads master PDF |
| **ATS Fit & Discovery** | **7 Days • 25 Batch • ≥ 70% Gate** | `STANDARD_FRESHNESS_DAYS=7`, `STANDARD_BATCH_LIMIT=25`, `READY_MATCH_THRESHOLD=70`, `AUTO_APPLY_MATCH_THRESHOLD=70` (`1-Click ≥70%` auto-applies; `External ≥70%` queued in Review; `<70%` dropped) |
| **Dynamic Relevance & URLs** | **100% Profile-Driven (0% Hardcoding)** | Resume skills + AI batch card relevance (`relevance.py`), cached role synonyms (`query_expander.py`), slot-based AI synonym URL rotation (`scraper.py`), and preference spell-check |
| **Custom Stealth Engine** | **Google Chrome + Zero-Pkg Stealth** | System Google Chrome (`channel="chrome"`), Cubic Bézier cursor curves, `12–35ms` / `35–110ms` typing jitter, WebGL/Chrome DOM masking |
| **Multi-User Isolation** | **Per-User Vaults + Setup & Allowlist Guards** | JWT + bcrypt auth, strict per-`user_id` cookie/DB isolation, `Resume + Naukri` scheduler guard, `.env` `AUTOPILOT_ALLOWED_USER_IDS` maintenance toggle, and 2-step onboarding checklist |
| **Per-User Device Mask** | **5 GPU/UA + 5 Viewports** | Deterministic per-user Windows GPU/UA profiles (`RTX 3070/4060`, `Intel Iris/UHD`, `AMD Radeon`) & desktop viewports (`1280x800`–`1920x1080`) |
| **Cloud Geo-Stealth** | **South-First Sticky IP + Failover** | Auto-detects client Indian city (VPN-safe), routes via sticky metro + South-India/All-India cookie-free fallback on `ERR_TUNNEL`, and blocks heavy assets (`image`/`media`/`font`/ads) |
| **Concurrency & Scheduling** | **Default Auto-Pilot ON • `[1–4]` Workers** | `MAX_CONCURRENT_WORKERS` (default `2`), `NaukriRateLimiter` (`3.5s` + jitter), and `1–3m` randomized multi-user slot staggering (`9 AM – 9 PM IST`) |

</div>

---

## 🏗️ System Architecture

The platform follows a decoupled, event-driven architecture built for multi-tenant isolation, residential proxy efficiency, and stable cloud deployment (e.g. AWS EC2 `ap-south-1` `t3.medium` with Docker Compose):

```mermaid
flowchart TD
    subgraph Client ["Client Presentation Layer (Desktop / Mobile)"]
        Browser["User Browser (React + Vite SPA)"]
        Drawer["Naukri Recruiter Drawer"]
        Radar["Market Radar & Skill-Gap Analytics"]
        AdminUI["Executive Admin Portal"]
    end

    subgraph Gateway ["Reverse Proxy & Web Server (Nginx :5173 / :80)"]
        Nginx["Nginx Alpine Container"]
        Static["Vite Production Assets"]
        ProxyAPI["/api/ Proxy (X-Real-IP / X-Forwarded-For)"]
        ProxySSE["/api/events/stream (Zero-Buffering SSE)"]
    end

    subgraph Backend ["Application Core (FastAPI :8000)"]
        FastAPI["FastAPI Async Engine"]
        JWTAuth["JWT & bcrypt Security Guard"]
        GeoDetect["Client IP Geo-Detector (proxy_geo.py)"]
        TenantGuard["Row-Level Tenant Isolation Filter"]
        EventBus["Multi-Tenant Real-time SSE EventBus"]
        TaskQueue["MultiTenantTaskQueue (MAX_CONCURRENT_WORKERS & RateLimiter)"]
        Scheduler["Staggered Office-Hours Auto-Pilot (9 AM - 9 PM IST)"]
    end

    subgraph AI ["Cognitive AI Brain (Anthropic Claude)"]
        Claude["Claude Haiku 5.5 API Engine"]
        Relevance["Dynamic Skills & Batch Relevance (relevance.py)"]
        Scorer["ATS Fit & Relevance Evaluator"]
        QABank["Dynamic Screening Question Solver"]
    end

    subgraph Engine ["Automation & Intelligence Engines"]
        Crawler["Stealth Playwright Crawler + Synonym URL Rotation"]
        Applier["1-Click Apply + Verified 'Applied' Proof Gate"]
        Booster["Persistent Resdex Profile Booster"]
        Tracker["Closed-Loop Recruiter Action Tracker"]
        Market["Market Demand & Skill-Gap Analyzer"]
    end

    subgraph Network ["Stealth, Bandwidth & Proxy Layer"]
        Stealth["Custom Stealth + Per-User GPU/Viewport Mask"]
        BwSaver["Bandwidth Saver (Blocks Image/Media/Font/Ads)"]
        ProxyRouter["Per-User Sticky Proxy Router (config.py)"]
        IndianProxy["Indian Metro Residential Proxy (IPRoyal / DataImpulse)"]
        DirectNet["Direct Outbound (Local Dev)"]
    end

    subgraph StorageVaults ["Tenant Storage & Persistence Layer"]
        subgraph UserVaults ["Per-User Vaults (/app/data/users/{uid}/)"]
            Profile["profile.json & boost_history.json"]
            GeoCache["proxy_geo.json (Detected Indian Metro)"]
            Resume["uploaded_resume.pdf"]
            Cookies["browser_session/ & indeed_session/"]
            Snapshots["output/snapshots/ (Visual Proof)"]
        end
        DB[("Dual-Engine DB (PostgreSQL 16 / SQLite WAL)")]
    end

    Browser <-->|HTTP / SSE| Nginx
    Nginx --> Static
    Nginx --> ProxyAPI --> FastAPI
    Nginx --> ProxySSE --> EventBus

    FastAPI --> JWTAuth --> GeoDetect
    JWTAuth --> TenantGuard --> TaskQueue
    TaskQueue --> Scheduler
    Scheduler --> Engine

    Engine <--> AI
    Engine --> Stealth --> BwSaver --> ProxyRouter
    ProxyRouter -->|u{uid}_YYYYMMDD| IndianProxy --> Naukri["Naukri.com / Indeed"]
    ProxyRouter --> DirectNet --> Naukri

    GeoDetect --> GeoCache
    Engine <--> UserVaults
    TenantGuard <--> DB
```

---

## 🎯 Core Capabilities & Technical Innovations

### 1. 🔄 Closed-Loop Recruiter Action Tracker (`naukri_tracker.py`)
Standard bots apply to jobs and forget. This engine introduces a complete feedback loop:
- Periodically queries Naukri recruiter activity feeds via authenticated per-user Chromium sessions (`BrowserSessionManager`).
- Ingests events: **Resume Downloaded**, **Profile Viewed**, **Contact Viewed**, **Shortlisted**, **Not Shortlisted**, and **Direct Recruiter Invitations**.
- Dispatches unread badge counts to the frontend notification bell (`NaukriNotificationDrawer.jsx`), ordering notifications newest-first, pairing each alert with a direct deep link (`Tap to view on Naukri`), and auto-opening the matching tab (`Actions` / `Invites` / `All`) with live tab counts.

### 2. ⚡ Persistent Daily Resdex Profile Booster (`booster.py`)
- Naukri's recruiter search portal (Resdex) prioritizes active candidates sorted by *"Updated Today"*.
- Re-uploads the candidate's master PDF resume under full stealth script protection (`build_stealth_js`) and enforces a **1 Auto + 1 Manual Per Day** limit + 5-minute anti-spam cooldown.
- Persists daily counters and timestamps to `data/users/{uid}/boost_history.json` so limits survive Docker container restarts without duplicate uploads.

### 3. 📊 Real-Time Market Radar & Skill-Gap Analytics (`market_intelligence.py`)
- Analyzes unstructured text across live scraped job postings to compute skill frequency across frameworks, languages, and cloud tools.
- Compares live market demand against the candidate's active profile, rendering SVG donut charts and actionable skill-gap alerts.

### 4. 🤖 Tri-Engine Screening Chatbot Solver (`qa_bank.py` & `applier.py`)
Solves multi-step application drawers and recruiter modal questionnaires:
- **Layer 1 (Deterministic Memory):** Instant recall of candidate parameters (Notice Period, Current/Expected CTC, Preferred Location, Total Experience).
- **Layer 2 (Adaptive Fresher Skip):** Detects fresher status and selects *"Not Disclosed / Negotiable"*, clicks *"Skip"*, or supplies safe numeric fallbacks (`0`).
- **Layer 3 (LLM Reasoning Bridge):** Invokes **Anthropic Claude (`claude-haiku-5-5`)** (`max_tokens=1500` + empty-response guard) for custom technical MCQs and situational prompts grounded strictly in the candidate's verified profile.
- **Strict Post-Submit Verification Gate (`applier.py`):** Never marks a job `Applied` blindly after clicking; waits for post-submit rendering and verifies exact Naukri confirmation (`Applied`, `Already Applied`, `Application sent`, `Successfully applied`, or confirmed chatbot completion). If an unsubmitted `Apply` button remains open (`APPLY_NOT_CONFIRMED`) or a post-click login modal triggers (`LOGIN_REQUIRED`), the job safely stays in `Ready` (`Review`) without consuming daily quota.

### 5. 🔍 100% Dynamic Role/Skill Relevance & Synonym URL Rotation (`relevance.py`, `query_expander.py`, `scraper.py`)
- **Zero Hardcoded Roles or Blocklists (`relevance.py`):** Filters scraped job cards dynamically against each user's uploaded resume skills (`extract_profile_skill_set`) + AI-expanded role phrases + an ambiguous-card Claude batch evaluator (`max_tokens=2500`) with local token/skill fallback.
- **Dynamic AI Synonym URL Rotation (`scraper.py`):** Rotates per-user `(role, location)` search passes across real metro hubs (`filter_search_locations`) and dynamically cycles `query_expander.py` equivalent role titles (`select_dynamic_url_keyword`) in subsequent slots without increasing per-slot browser calls, alongside AI role/location spell-checking (`check_preference_spelling`) and poisoned fallback cache eviction.

### 5. 🛡️ Enterprise Multi-Tenancy, Scheduling & Cryptographic Security
- **Physical Vault Isolation (`data/users/{user_id}/`):** Resumes, parsed JSON profiles, boost history, proxy geo cache, persistent Chromium cookies (with strict per-`user_id` cookie injection guard), and diagnostic error snapshots are partitioned per user with `threading.Lock` / `asyncio.Lock` browser singleton guards (`get_user_browser_lock`).
- **Staggered Office-Hours Scheduler & Readiness/Pause Guards (`scheduler.py` & `task_queue.py`):** Auto-Pilot defaults to `ON` (`True`, user-toggleable) with a **2-Step Quick Setup Checklist** (`1. Upload Resume`, `2. Connect Naukri`). Runs inside `9:00 AM – 9:00 PM IST` (`1-Hour Work + 30-Min Rest` slots) ONLY for users passing both `is_user_ready_for_autopilot` (`Resume PDF + active Naukri session`) and `is_user_execution_allowed` (controlled cleanly via `.env` `AUTOPILOT_ALLOWED_USER_IDS` without disconnecting saved sessions). Staggers multi-tenant runs across random `1–3m` intervals (`MAX_CONCURRENT_WORKERS` `[1–4]`, `NaukriRateLimiter` `3.5s` + jitter).
- **Master User Protection Shield (`user_cleanup.py`):** Administrative cleanup routines block deletion of Master User ID `1` (`Rayavaram Jayasurya`) unless `allow_master_purge=True` is explicitly passed.
- **Private Beta Approval Gate (`admin.py` & `email_service.py`):** New registrations require admin approval (`User.is_approved == True`) and receive deep-linked HTML approval notifications configured via `APP_URL`.

### 7. 🌐 Custom Stealth Engine, South-First Sticky Proxy & Failover (`stealth.py`, `proxy_geo.py`, `config.py`)
- **Custom Google Chrome & Zero-Dependency Stealth (`stealth.py` & `Dockerfile`):** Uses genuine Google Chrome (`channel="chrome"`) in production Docker containers alongside `build_stealth_js(fp)` (`navigator.webdriver = undefined`, WebGL vendor/renderer spoofing, Chrome runtime/plugins, subtle canvas noise, notification permission alignment), `--disable-blink-features=AutomationControlled`, Cubic Bézier curved mouse trajectories (`generate_bezier_trajectory`), and human typing jitter (`12–35ms` chatbot / `35–110ms` forms).
- **Per-User Deterministic Device Masking & Viewports:** Assigns each `user_id` a consistent Windows Chrome profile (`NVIDIA RTX 3070`, `Intel Iris Xe`, `NVIDIA RTX 4060`, `AMD Radeon`, `Intel UHD 630` with Chrome-accurate `4`/`8` GB `deviceMemory`) and a safe desktop viewport (`1280x800` to `1920x1080`) uniformly across auth, scrape, apply, boost, and tracker modules.
- **Smart Bandwidth Saver:** Headless contexts (`browser.py`, `scraper.py`, `applier.py`, `booster.py`) abort `image`, `media`, `font`, and analytics/ad trackers (`google-analytics`, `doubleclick`, `googletagmanager`, `facebook`, `hotjar`, `clarity`) via `apply_bandwidth_saver_sync/async` — cutting proxy GB usage by ~50–70% while keeping HTML/CSS/JS/XHR intact and leaving OTP login (`headless_auth.py`) unobstructed.
- **4-Level Indian Metro Sticky Proxy (`proxy_geo.py` & `config.py`):**
  1. Auto-detected real Indian client metro from login/Naukri-connect `X-Real-IP` / `X-Forwarded-For` headers (background non-blocking lookup; strictly ignores non-Indian VPNs & private IPs).
  2. Candidate `PersonalInfo.location` (maps Indian towns/villages/states to nearest metro hubs: `hyderabad`, `bangalore`, `chennai`, `mumbai`, `pune`, `delhi`).
  3. Candidate `Preferences.preferred_locations`.
  4. Deterministic metro fallback per `user_id` (e.g. for `Remote`-only profiles).
  Supports **IPRoyal**, **DataImpulse**, and **Generic** credentials with daily per-user sticky sessions (`u{user_id}_{YYYYMMDD}`), automatic `ERR_TUNNEL` rotation (`get_playwright_proxy_fallback_configs` cycling Primary Sticky → Same-City Fresh IP → South Indian Metros → All-India Cookie-Free Fallback for public scraping), plus authenticated `get_proxy_url(user_id=...)` wiring into JobSpy (`scrape_jobs`).

---

## 🛠️ Senior Engineering Competencies Demonstrated

| Technical Domain | Competencies & Architectural Patterns Implemented |
| :--- | :--- |
| **Distributed Systems & Concurrency** | Per-user `threading.Lock` / `asyncio.Lock` browser guards, randomized staggered scheduling, configurable worker pools (`MAX_CONCURRENT_WORKERS`), anti-bot rate limiting. |
| **Autonomous AI Engineering** | Anthropic Claude (`claude-haiku-5-5`) orchestration, structured JSON validation, weighted ATS scoring (`≥ 70%` High-Score-First auto-apply & Review queue), batch card relevance, Q&A memory caching. |
| **Browser Automation & Geo-Stealth** | Custom Playwright stealth engine, deterministic multi-tenant GPU/UA & viewport masking, Cubic Bézier motion, Playwright network route filtering, sticky Indian residential proxy rotation. |
| **Full-Stack Application Development** | FastAPI REST APIs, Pydantic v2 validation, SQLAlchemy 2.0 ORM (`PostgreSQL 16` & `SQLite WAL`), JWT + bcrypt auth, non-blocking Geo-IP client detection. |
| **Frontend Architecture** | React + Vite 6, Tailwind CSS, SVG skill-gap donut visualizations, mobile-responsive Kanban & table views, real-time SSE telemetry. |
| **DevOps & Cloud Packaging** | Docker Compose stack (`db` PostgreSQL 16 + `backend` Playwright + `frontend` Nginx Alpine with zero-buffering SSE, `shm_size: 2gb`, non-root user). |

---

## 📂 Project Directory Structure

```text
Job_Automation_Agent/
├── docker-compose.yml                # Multi-container stack (PostgreSQL 16 + FastAPI Backend + Nginx Frontend)
├── docker-compose.override.yml.example # Optional local Docker Compose overrides
├── Dockerfile.backend                # Root backend image definition
├── Dockerfile.frontend               # Root frontend image definition
├── .env.example                      # Local environment variables template
├── .env.docker.example               # Production Docker environment template
├── start.sh                          # 1-command startup script (Linux / macOS / Cloud VM)
├── start.bat                         # 1-command startup script (Windows)
├── start_agent.bat                   # Local bare-metal startup script (Windows)
├── pyrightconfig.json                # Python type-checking configuration
├── INDIAN_PROXY_INTEGRATION_ROADMAP.md # Indian residential proxy integration blueprint
├── MULTI_USER_DOCKER_ROADMAP.md      # SaaS multi-tenant & Docker verification ledger
├── scripts/
│   └── migrate_to_cloud.py           # Cloud database & vault migration helper
├── backend/
│   ├── Dockerfile                    # Production backend container (Python 3.12, Playwright Chromium)
│   ├── docker-entrypoint.sh          # Container startup & DB initialization script
│   ├── main.py                       # FastAPI server entry point, routers & REST endpoints
│   ├── login_session.py              # Interactive login helper & portal session validator
│   ├── port_bridge.py                # Local network port bridge helper
│   ├── requirements.txt              # Pinned Python dependencies (FastAPI, Playwright, JobSpy, Anthropic)
│   ├── .env.example                  # Backend environment template
│   ├── app/
│   │   ├── agent/                    # Autonomous agent, stealth & scheduling modules
│   │   │   ├── applier.py            # Playwright 1-Click apply, verified 'Applied' gate, chatbot drawer & fresher skip
│   │   │   ├── booster.py            # Persistent daily Resdex recruiter profile booster
│   │   │   ├── browser.py            # Per-user persistent Chromium context manager
│   │   │   ├── headless_auth.py      # Per-user headless mobile OTP authenticator (Naukri & Indeed)
│   │   │   ├── ingestion.py          # Deduplication, scoring classification & High-Score-First 1-click apply loop
│   │   │   ├── llm.py                # Anthropic Claude client wrapper & JSON parser
│   │   │   ├── mailer.py             # Automated outreach email dispatch
│   │   │   ├── market_intelligence.py # Market radar & skill-gap analytics engine
│   │   │   ├── naukri_tracker.py     # Closed-loop recruiter action polling & tracking
│   │   │   ├── outreach.py           # Recruiter outreach generation & workflows
│   │   │   ├── pdf_generator.py      # ATS-formatted tailored PDF resume builder
│   │   │   ├── qa_bank.py            # Screening questionnaire solver & candidate fact memory
│   │   │   ├── query_expander.py     # Semantic search term expander & dynamic AI spell-checker
│   │   │   ├── relevance.py          # 100% dynamic profile-skills & Claude batch card relevance engine
│   │   │   ├── resume_parser.py      # AI resume extractor and parser
│   │   │   ├── scheduler.py          # Staggered office-hours Auto-Pilot scheduler (9AM-9PM IST) & setup/allowlist guards
│   │   │   ├── scorer.py             # Claude ATS evaluation and weighted scoring
│   │   │   ├── scraper.py            # Stealth Naukri Playwright crawler, AI synonym URL rotation & JobSpy aggregator
│   │   │   ├── stealth.py            # Custom stealth JS, device/viewport masks, bandwidth saver & Bézier motion
│   │   │   ├── task_queue.py         # MultiTenantTaskQueue with configurable workers & rate limiter
│   │   │   └── workflow.py           # LangGraph application workflow state machine
│   │   ├── core/                     # Core infrastructure, security, geo & storage utilities
│   │   │   ├── email_service.py      # Executive HTML email notifications (approval & alerts)
│   │   │   ├── proxy_geo.py          # 4-level Indian metro proxy resolver & client IP auto-detector
│   │   │   ├── security.py           # JWT token generation, verification & bcrypt hashing
│   │   │   ├── user_cleanup.py       # Surgical tenant purge with Master User Deletion Shield
│   │   │   └── user_storage.py       # Per-user vault path resolver & browser mutex locks
│   │   ├── db/                       # Multi-tenant models, session, seed & CRUD operations
│   │   │   ├── crud.py               # Tenant-scoped job records, daily quotas & transactions
│   │   │   ├── migrate_multitenant.py # Multi-tenant schema migration utility
│   │   │   ├── models.py             # Declarative SQLAlchemy models with user_id foreign keys
│   │   │   ├── seed_master_user.py   # Master tenant initialization helper
│   │   │   └── session.py            # Thread-safe dual-engine session maker (Postgres / SQLite WAL)
│   │   ├── routers/                  # API routing controllers
│   │   │   ├── admin.py              # Master admin portal & user approval endpoints
│   │   │   ├── auth.py               # /api/auth/register, /api/auth/login (with geo hook), /api/auth/me
│   │   │   ├── feedback.py           # User feedback and Wall of Love ratings
│   │   │   ├── market_intelligence.py # Market radar distribution & skill-gap endpoints
│   │   │   └── naukri_tracker.py     # Recruiter action notifications & unread counter
│   │   ├── schemas/                  # Pydantic v2 validation schemas
│   │   │   ├── api.py
│   │   │   ├── auth.py
│   │   │   ├── match.py
│   │   │   ├── outreach.py
│   │   │   └── profile.py
│   │   ├── utils/                    # Shared utilities & SSE EventBus
│   │   │   ├── event_bus.py          # Multi-tenant real-time event streaming bus
│   │   │   └── rate_limiter.py       # API rate-limiting utilities
│   │   └── config.py                 # Env configs, proxy URL/sticky session builder & JWT settings
│   ├── data/
│   │   ├── jobs.db                   # Multi-tenant SQLite database (local dev)
│   │   └── users/                    # Per-user isolated storage vaults
│   │       └── {user_id}/            # profile.json, uploaded_resume.pdf, boost_history.json, proxy_geo.json, browser_session/
│   ├── test_feature2_e2e.py          # Market radar & skill-gap E2E test suite
│   ├── test_naukri_tracker_e2e.py    # Recruiter tracker E2E verification suite
│   ├── test_private_beta_e2e.py      # Private beta approval security E2E suite
│   └── tests/                        # Unit, integration, stealth & multi-phase test suites
│       ├── test_stealth.py           # Stealth DOM, bandwidth saver, viewports, booster persistence, staggering & proxy geo (15 tests)
│       ├── test_browser.py           # Persistent Chromium session & stealth overrides (5 checks)
│       ├── test_phase1.py            # Multi-Tenant Schema & JWT Authentication
│       ├── test_phase2_step1-4.py    # Storage Vaults, Session Isolation & OTP Flow
│       ├── test_phase3_step1-3.py    # Concurrent Task Queue & SSE Guard
│       ├── test_phase4_step1-3.py    # Dockerfiles, Nginx & Docker Compose Validation
│       ├── test_phase5_step1-3.py    # Concurrent Execution & Tenant Purge
│       └── test_production_certification.py # Production readiness checks
├── frontend/
│   ├── Dockerfile                    # Production Node 20 Vite build + Nginx Alpine container
│   ├── nginx.conf                    # Reverse proxy, X-Real-IP/X-Forwarded-For headers & zero-buffering SSE
│   ├── src/
│   │   ├── components/               # React UI component library
│   │   │   ├── AccountsSettings.jsx  # Portal connection settings & Mailer config
│   │   │   ├── AdminPortalModal.jsx  # Administrative control center & beta approvals
│   │   │   ├── ApplicationHistory.jsx # Application archive & telemetry history
│   │   │   ├── ApplicationModal.jsx  # Interactive application review modal
│   │   │   ├── AuthPage.jsx          # Multi-user Sign Up, Sign In & onboarding screen
│   │   │   ├── DiscoveryModal.jsx    # Manual job discovery trigger dialog (7d / 25 batch / ≥70%)
│   │   │   ├── DonutChart.jsx        # Visual SVG donut chart for skill-gap distribution
│   │   │   ├── FeedbackModal.jsx     # User review submission & Wall of Love
│   │   │   ├── JobModal.jsx          # Detailed job inspection & ATS scorecard
│   │   │   ├── KanbanBoard.jsx       # Interactive status board with responsive cards
│   │   │   ├── MarketRadarModal.jsx  # Live market trends & candidate skill-gap radar
│   │   │   ├── Navbar.jsx            # Tenant avatar, health indicators, notification bell
│   │   │   ├── NaukriNotificationDrawer.jsx # Auto-tabbing recruiter action alerts drawer
│   │   │   ├── ProfileEditor.jsx     # Per-user profile editor, tactile resume upload & Auto-Pilot toggle
│   │   │   ├── QuotaModal.jsx        # Daily quota warning & custom limit editor
│   │   │   ├── StatsBar.jsx          # Live analytics and KPI performance counters
│   │   │   ├── TableView.jsx         # Data grid alternative view
│   │   │   └── Toast.jsx             # Notification toast alerts
│   │   ├── context/
│   │   │   └── AuthContext.jsx       # React Auth provider managing JWT tokens & tenant state
│   │   ├── utils/
│   │   │   └── jobClassification.js  # 1-Click vs External Company link classification
│   │   ├── api.js                    # Central API client with Bearer auth & SSE telemetry
│   │   ├── App.jsx                   # Application shell, modals, and tab routing
│   │   ├── App.css                   # Layout stylings
│   │   ├── index.css                 # Glassmorphic tokens, themes, and mobile media queries
│   │   └── main.jsx                  # React DOM entry point
│   ├── package.json                  # Frontend dependencies
│   └── vite.config.js                # Vite dev server configuration
├── docs/                             # Architecture blueprints, standards & roadmaps
├── .gitignore                        # Enterprise gitignore preventing secret/cookie leakage
├── LICENSE                           # MIT License
└── README.md                         # System documentation
```

---

## ⚡ Quick Start & Deployment

### Method 1: Production Docker Launch (Recommended)

Ensure [Docker](https://www.docker.com/) and [Docker Compose](https://docs.docker.com/compose/) are installed.

1. **Clone the Repository**:
   ```bash
   git clone https://github.com/Jayasurya227/Job_Automation_Agent.git
   cd Job_Automation_Agent
   ```

2. **Configure Environment Variables**:
   ```bash
   cp .env.docker.example .env
   ```
   Open `.env` and set your credentials:
   ```ini
   ANTHROPIC_API_KEY="sk-ant-your-actual-anthropic-key"
   CLAUDE_MODEL="claude-haiku-5-5"
   JWT_SECRET_KEY="your_64_char_random_hex_secret_key"
   APP_URL="http://localhost:5173"

   # Worker concurrency (clamped safely to [1, 4], default 2 for 4 GB RAM VMs)
   MAX_CONCURRENT_WORKERS=2

   # Optional: Pause background/manual automation for all except listed user IDs (empty = all users)
   # AUTOPILOT_ALLOWED_USER_IDS="1"

   # Optional: SMTP credentials for Beta approval & OTP recovery emails
   # SMTP_HOST="smtp.gmail.com"
   # SMTP_PORT="587"
   # SMTP_USER="your_sender@gmail.com"
   # SMTP_PASSWORD="your_app_password"

   # Optional: Indian Residential Proxy (Recommended on AWS/GCP/Docker cloud servers)
   RESIDENTIAL_PROXY_SERVER="http://geo.iproyal.com:12321"
   RESIDENTIAL_PROXY_USERNAME="your_proxy_username"
   RESIDENTIAL_PROXY_PASSWORD="your_proxy_password"
   RESIDENTIAL_PROXY_PROVIDER="iproyal"          # iproyal | dataimpulse | generic
   RESIDENTIAL_PROXY_CITY_TARGETING="true"       # true | false

   # Docker Compose automatically provides PostgreSQL 16 via DATABASE_URL;
   # for bare-metal local dev, leave unset for SQLite WAL or provide PostgreSQL URL:
   # DATABASE_URL="postgresql+psycopg2://user:pass@localhost:5432/jobs_db"
   ```

3. **Start the Platform**:
   - **On Linux / macOS / Cloud VM**:
     ```bash
     chmod +x start.sh
     ./start.sh
     ```
   - **On Windows**:
     ```cmd
     start.bat
     ```
   - **Or directly via Docker Compose**:
     ```bash
     docker compose up -d --build
     ```

4. **Access the Web Console**:
   - Open your browser at **`http://localhost:5173`** (or your server's Elastic IP / domain).
   - Register your account and sign in.
   - Your isolated tenant vault is automatically initialized at `data/users/{your_user_id}/`.

---

### Method 2: Local Developer Setup (Bare Metal)

#### Backend Setup:
```bash
cd backend

# Create and activate Python virtual environment
python -m venv venv

# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Install Playwright browser engine
playwright install chromium

# Configure environment variables
cp .env.example .env
```
Ensure `ANTHROPIC_API_KEY` and `JWT_SECRET_KEY` are set in `backend/.env`, then run:
```bash
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
*Backend runs on `http://127.0.0.1:8000` (Swagger docs available at `http://127.0.0.1:8000/docs`).*

#### Frontend Setup:
Open a separate terminal window:
```bash
cd frontend
npm install
npm run dev
```
*Frontend runs on `http://localhost:5173`.*

---

## 🔒 Security & Anti-Detection Matrix

| Security / Anti-Detection Layer | Implementation Details |
| :--- | :--- |
| **Row-Level Tenant Security** | Every database query enforces `WHERE user_id = current_user.id`. Cross-user data leakage is prevented at the ORM query layer. |
| **Zero-Theft Storage Vaults** | Resumes, tailored PDFs, `boost_history.json`, and `proxy_geo.json` are stored strictly in `data/users/{uid}/`. |
| **Anti-Hijacking OTP Guard** | Naukri/Indeed OTP sessions and Playwright cookies are partitioned in `data/users/{uid}/browser_session/` (`indeed_session/`) with per-user browser mutex locks. |
| **Custom Stealth & Device Masks** | Deterministic per-user Windows GPU/UA profiles, Chrome-accurate `4`/`8` GB `deviceMemory`, safe desktop viewports (`1280x800`–`1920x1080`), Bézier cursor trajectories, and `12–35ms` / `35–110ms` typing jitter. |
| **Smart Bandwidth Saver** | Headless contexts block `image`, `media`, `font`, and ad/analytics trackers (`google-analytics`, `doubleclick`, etc.) while keeping HTML/CSS/JS/API and OTP pages functional. |
| **4-Level Indian Sticky Proxy** | Auto-detects client Indian city (ignoring VPNs & private IPs), falls back through `PersonalInfo.location` → `preferred_locations` → deterministic metro, and assigns `u{uid}_{YYYYMMDD}` sticky sessions. |
| **Staggered Multi-User Cadence** | Office-hours scheduler (`9 AM–9 PM IST`, `1h work / 30m rest`) shuffles active tenants and staggers triggers across `1–3m` gaps within a `30m` spread. |
| **Persistent Booster & Daily Caps** | Standardized `20/day` auto-apply limit (High-Score-First at `≥ 70%`) and persistent `1 auto + 1 manual/day` Resdex boost caps survive container restarts. |
| **Strict Applied Confirmation** | Post-submit gate verifies real Naukri `Applied` / `Already Applied` / `Application sent` confirmation; unconfirmed attempts stay in `Ready` (`Review`). |
| **Setup & Allowlist Guards** | Background Auto-Pilot enforces `Resume PDF + connected Naukri session` and optional `AUTOPILOT_ALLOWED_USER_IDS` maintenance allowlisting without resetting saved sessions. |
| **Private Beta Admin Gate** | Background auto-pilot execution requires administrative approval (`User.is_approved == True`). |
| **Anti-Eavesdropping SSE Guard** | Real-time event streams (`/api/events/stream`) require valid JWT authentication and scope events strictly to `user_id`. |
| **Master User Deletion Shield** | Tenant cleanup functions in `user_cleanup.py` refuse deletion of Master User ID `1` (`Rayavaram Jayasurya`) unless explicitly overridden. |
| **Dual-Engine DB Support** | Runs on PostgreSQL 16 in Docker Compose or embedded SQLite (WAL mode) locally via `DATABASE_URL` with zero code rewrites. |

---

## 🧪 Verification Test Suites

Automated test suites are located in `backend/` and `backend/tests/`:

| Test Suite | Scope & Verification Coverage | Status |
| :--- | :--- | :--- |
| **`tests/test_stealth.py`** | Stealth DOM spoofing, Bézier math, bot challenge detection, bandwidth saver, per-user viewports/GPU masks, JobSpy proxy, persistent booster caps, worker env bounds, staggered scheduling & 4-level proxy geo (`15` tests) | ✅ Passed (`15/15`) |
| **`tests/test_browser.py`** | Persistent Chromium context, cookie retention across restarts, `navigator.webdriver` neutralization & pacing (`5` checks) | ✅ Passed (`5/5`) |
| **`test_naukri_tracker_e2e.py`** | Closed-loop recruiter action polling, event ingestion & notification drawer deep links | ✅ Passed |
| **`test_feature2_e2e.py`** | Market radar distribution, tech demand aggregation, and profile skill-gap analytics | ✅ Passed |
| **`test_private_beta_e2e.py`** | Private beta registration, admin approval workflow, and scheduler execution gates | ✅ Passed |
| **`tests/test_phase1.py`** | Users DB schema, password hashing, JWT creation & validation, tenant-scoped queries | ✅ Passed |
| **`tests/test_phase2_step1-4.py`** | Per-user storage vaults, zero-theft resume checks, headless OTP flow, tenant portal logout | ✅ Passed |
| **`tests/test_phase3_step1-3.py`** | `MultiTenantTaskQueue` concurrency, per-user lock isolation, SSE anti-eavesdropping guard | ✅ Passed |
| **`tests/test_phase4_step1-3.py`** | Dockerfile configurations, Nginx reverse proxy syntax, Docker Compose service validation | ✅ Passed |
| **`tests/test_phase5_step1-3.py`** | Concurrent multi-tenant execution, discrete skill profiles, snapshot isolation & tenant purge | ✅ Passed |

Run the stealth, proxy, and browser verification suites from `backend/`:
```bash
cd backend

# On Windows (venv):
.\venv\Scripts\python.exe -m pytest tests/test_stealth.py -v
$env:PYTHONPATH="."; .\venv\Scripts\python.exe tests/test_browser.py

# On Linux/macOS:
python -m pytest tests/test_stealth.py -v
PYTHONPATH=. python tests/test_browser.py
```

Run end-to-end feature suites from `backend/`:
```bash
cd backend
python test_naukri_tracker_e2e.py
python test_feature2_e2e.py
python test_private_beta_e2e.py
```

---

## 👨‍💻 Lead Architect & Benchmark Reference

This platform was designed, engineered, and architected by **Rayavaram Jayasurya (JAI)**.

The reference architecture has been reviewed, selected, and indexed into the **[XERJ Corpus Hub](https://hub.xerj.org/contributors/Jayasurya227)** (founded by Ivan Novikov, Y Combinator alumnus & Wallarm CEO) as a verified worked example for AI coding agents retrieving battle-tested automation architectures.

- **Lead Architect:** [Rayavaram Jayasurya (JAI)](https://github.com/Jayasurya227)
- **Verified Contributor Profile:** [https://hub.xerj.org/contributors/Jayasurya227](https://hub.xerj.org/contributors/Jayasurya227)
- **Official Engine Repository:** [https://github.com/xerj-org/xerj](https://github.com/xerj-org/xerj)

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
