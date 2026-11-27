# 🇮🇳 Indian Residential Proxy Integration Roadmap (For JAI)

> **Document Purpose:**  
> This file permanently stores the full blueprint for integrating an Indian Residential Proxy (IPRoyal) into the Job Automation Agent.  
> Whenever **JAI** says: **"now we have proxy"** or **"we got proxy what to do"**, the agent must read this document, remind JAI of this exact plan, and execute the integration.

---

## 1. Core Objective & Why We Need This
- **Problem on AWS EC2:**  
  Naukri blocks SMS OTP and restricts automated 1-click applications originating from AWS Datacenter IPs (`ap-south-1`).
- **Solution:**  
  Route Playwright Chromium browser traffic through an **Indian Residential Proxy** (ISP: Airtel / Jio / ACT).
- **Outcome:**  
  Naukri sees 100% authentic Indian residential traffic. Direct SMS OTP login, automated 1-click applies, and 24/7 background syncing work with zero bot flags or CAPTCHA challenges.

---

## 2. Selected Best Provider: IPRoyal (Royal Residential)
- **Service:** [IPRoyal Royal Residential Proxies](https://iproyal.com/)
- **Pricing:** Pay-as-you-go (~$5 - $7 for 1-2 GB).
  - **Lifetime Validity:** Data never expires at the end of the month.
  - **Bandwidth Consumption:** Agent uses ~300-500 MB per month (1 GB lasts 2 to 3 months).
- **Targeting Settings:**
  - Country: `India`
  - Location/State: `Maharashtra (Mumbai)` or `Karnataka (Bengaluru)`
  - Protocol: `HTTP / HTTPS` or `SOCKS5`
- **Session Mode:**
  - **Sticky Session:** 1-Hour Session Duration (`session_duration=60m`).

---

## 3. Synergy with Existing Office-Hours Scheduler (`scheduler.py`)
Our codebase already contains the office-hours scheduler in `backend/app/agent/scheduler.py`:
- **Active Hours:** `9:00 AM – 9:00 PM IST`
- **Cadence:** `1-Hour Work Slot + 30-Minute Rest Break` (Slots 1 to 8)
- **Night Cooldown:** `9:00 PM – 9:00 AM IST` (Zero requests, zero proxy data wasted)

### Why this synergy is unbeatable:
1. **1-Hour Work Slot:**  
   Playwright keeps the same clean Indian residential IP for the full 60 minutes. The agent logs in, scrapes fresh jobs, runs AI evaluations, and submits 1-click applications. No mid-session IP changes, no session dropouts.
2. **30-Minute Rest Break:**  
   The agent sleeps and closes the browser context. This cools down activity and avoids rate-limiting.
3. **Automatic IP Refresh on Next Slot:**  
   When the next 1-hour work slot starts, Playwright opens a new session. IPRoyal automatically provides a **fresh, clean Indian residential IP**.  
   To Naukri, this looks like a genuine human: browsing for an hour, stepping away for tea, and returning on a normal home connection.

---

## 4. Exact Execution Steps (When JAI brings the proxy)

### Step 1: Add Credentials to `.env`
In `backend/.env` (and AWS EC2 `.env`):
```env
PROXIES_ENABLED=true
INDIAN_PROXY_SERVER=http://geo.iproyal.com:12321
INDIAN_PROXY_USERNAME=your_username_here
INDIAN_PROXY_PASSWORD=your_password_here
INDIAN_PROXY_ROTATION=sticky_60m
```

### Step 2: Inject Proxy into Playwright (`backend/app/agent/browser.py`)
Update `launch_stealth_browser(context)`:
```python
proxy_config = None
if settings.PROXIES_ENABLED and settings.INDIAN_PROXY_SERVER:
    proxy_config = {
        "server": settings.INDIAN_PROXY_SERVER,
        "username": settings.INDIAN_PROXY_USERNAME,
        "password": settings.INDIAN_PROXY_PASSWORD,
    }

browser = await p.chromium.launch(
    headless=True,
    proxy=proxy_config,
    args=[
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--window-size=1280,900"
    ]
)
```

### Step 3: Run Geolocation Health Check
Execute a standalone verification script `backend/test_proxy.py`:
- Fetch `https://ipinfo.io/json` through Playwright.
- Verify `country: "IN"` and `org: "Airtel / Jio / ACT / BSNL"`.

### Step 4: Deploy to AWS EC2
```bash
git push origin main
# On EC2:
cd ~/Job_Automation_Agent
git pull origin main
sudo docker compose restart backend
```

---

## 5. Agent Instructions on JAI's Trigger Prompt
Whenever JAI asks:
> *"hey we have proxy now what to do"* or *"remind me about proxy setup"*

The agent must:
1. Acknowledge immediately and reference this roadmap.
2. Ask JAI for the 4 proxy details (`Host`, `Port`, `Username`, `Password`).
3. Wire them into `backend/.env` and `browser.py`.
4. Test the proxy connection and deploy to AWS EC2.
