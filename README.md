# Ransomware Readiness Assessment & Response Simulator

A comprehensive, local, multi-phased cybersecurity platform designed for enterprise ransomware posture evaluation, maturity benchmarking, safe behavioral detection simulation, interactive tabletop incident response exercises, and hardening.

---

## 🎨 Enterprise SOC Design & UI/UX Architecture

The platform features an **Enterprise Security Operations Center (SOC)** aesthetic inspired by industry platforms (CrowdStrike / Splunk / Sentinel):
* **Obsidian Canvas (`#090C10`) & Graphite Containers (`#161B22`):** Low eye-strain, high-contrast dark theme with `#30363D` borders.
* **Electric Amber (`#F59E0B`) & Crimson Alert (`#EF4444`):** Primary action accents with high-priority threat badges.
* **Vector Iconography:** Clean inline SVG icons replacing all emojis.
* **Minimal Status Indicators:** Glowing status dots in place of bulky badges.

---

## 🏗️ Architecture & Phased Roadmap

| Phase | Module | Status | Core Technologies |
|---|---|---|---|
| **Phase 1** | Project Foundation & RBAC Auth | ✅ Complete | Node.js, Express, MySQL, bcryptjs, JWT |
| **Phase 2** | Assessment Questionnaire & 10 Domains | ✅ Complete | MySQL, 10 Domains, 30 Controls, RTO/RPO |
| **Phase 3** | Scoring, Inherent Risk & 5-Level Maturity | ✅ Complete | Algorithmic Scoring, Critical Overrides |
| **Phase 4** | Harmless Local Sandbox Detection Engine | ✅ Operational | Chokidar, Telemetry Agent, Multi-Signal Engine |
| **Phase 5** | What-If Simulation Engine | ✅ Complete | Dynamic remediation modeling, 5 Blast-Radius Scenarios |
| **Phase 6** | Prioritized Recommendations Engine | ✅ Complete | ROI-based action plans, 3-Tier Categorization, Lifecycle Tracking |
| **Phase 7** | Data Visualization & Radar Charts | ✅ Complete | Chart.js interactive domain posture & industry benchmarks |
| **Phase 8** | Executive & Technical PDF Reports | ✅ Complete | PDFKit offline vector generation, executive & technical audits |
| **Phase 9** | Incident Response Tabletop Simulator | ✅ Complete | Interactive branching tabletop scenarios & debrief gap analysis |
| **Phase 10** | System Hardening & Defense Polish | ✅ Complete | Input validation, rate limiting, query safety & viva hardening |

---

## ⚙️ Phase 10: System Hardening & Security Audit

### 1. Hardening & Safety Controls
* **Input Validation Audit:** All 9 controllers strictly validate input parameters (parsing numeric IDs with `parseInt(val, 10)` and checking `isNaN()`, verifying required body parameters, and restricting enum fields to allowed values). Returns clean `400 Bad Request` responses on invalid input.
* **SQL Injection Safety:** 100% of database queries across controllers and services utilize parameterized SQL placeholders (`?`) via MySQL pool execution helper `db.query(sql, params)`.
* **Auth & JWT Hardening:** Emits an explicit security startup warning via `logger.warn` if `JWT_SECRET` is omitted from `.env`. `bcryptjs` password hashing enforces a cost factor of $\ge 10$.
* **Rate Limiting:** Protects `/api/auth/login` and `/api/auth/register` with `express-rate-limit` (10 requests / 15 mins per IP) returning `{ success: false, message: 'Too many attempts, please try again later.' }`.
* **Error Handling & Logging:** Uniform `try/catch` + `next(error)` pattern across all controllers with centralized error handling. No sensitive tokens or raw credentials in log streams.

---

## ⚙️ Phase 9: Incident Response Tabletop Simulator

### 1. Interactive Branching Tabletop Drills (`src/services/tabletopEngine.js`)
* **Interactive Branching Scenarios:**
  * `TTS-01`: Phishing Vector & Credential Theft Incident.
  * `TTS-02`: Public RDP Exposure & Ransomware Outbreak.
* **Real-Time Score Delta Accumulation & Clamping:** Player choices dynamically adjust Containment, Data Loss Prevention, Downtime Mitigation, and Reputation Preservation scores ($0-100$ scale).
* **Step-by-Step Decision History:** Records full path sequence in `path_json` with terminal outcome evaluation (`BEST_CASE`, `MODERATE_IMPACT`, `SEVERE_BREACH`, `WORST_CASE`).
* **Contextual Debrief & Posture Gap Analysis:** Compares tabletop decision points against assessment questionnaire answers (e.g., `IRP-01`, `BKP-01`, `NET-03`, `IAM-01`) to highlight real posture gaps during incident response.

### 2. Key Files
* Controller: `src/controllers/tabletopController.js`
* Engine Service: `src/services/tabletopEngine.js`
* Routes: `src/routes/tabletopRoutes.js`

### 3. API Endpoints
* `GET /api/tabletop/scenarios`: Returns available tabletop exercise scenario templates.
* `POST /api/tabletop/runs`: Initiates a new tabletop exercise run (`{ assessment_id, scenario_id }`).
* `GET /api/tabletop/runs/:assessmentId`: Retrieves past tabletop run history for an assessment.
* `GET /api/tabletop/node/:nodeId`: Fetches node decision text, story stage, and available choice options.
* `POST /api/tabletop/choice`: Submits player choice (`{ run_id, choice_id }`), updates metrics, and advances story node.
* `GET /api/tabletop/runs/:runId/summary`: Returns full debrief report, outcome metrics, step timeline, and posture gap analysis.

---

## ⚙️ Phase 8: Executive & Technical PDF Reports

### 1. Deterministic Multi-Tier Report Generation (`src/services/reportService.js`)
Generates publication-ready, offline-first vector PDF audit reports with Enterprise SOC aesthetics (Obsidian `#090C10` header blocks, amber `#F59E0B` headings, and vector progress bars):
* **Executive Readiness Audit Report (2-3 Pages):**
  * **Executive Risk Narrative:** Deterministic summary of organizational posture, threat exposure, maturity caps, and critical failure implications.
  * **Core Posture Metrics:** Overall readiness percentage, inherent risk index ($0-100$), 5-level maturity tier, and critical fail-safe count.
  * **10-Domain Vector Visual:** PDFKit vector-rendered horizontal defense bars representing security coverage across all 10 defensive domains.
  * **Top Critical Safeguard Gaps:** Impact analysis and immediate remediation mandates for top unfulfilled critical controls.
* **Comprehensive Technical Audit Report:**
  * **10-Domain Granular Control Audit:** Exhaustive verification breakdown for all 30 controls with weight multipliers, status badges (`IMPLEMENTED`, `PARTIALLY_IMPLEMENTED`, `NOT_IMPLEMENTED`, `NOT_APPLICABLE`), and evidence notes.
  * **3-Tier Prioritized Remediation Roadmap:** ROI-ranked action items grouped into Immediate Quick Wins, Strategic Core Projects, and Operational Hardening.
  * **What-If Threat Simulation Kill-Chain:** Breakdown of latest attack simulation showing 5-stage progression, bottleneck analysis, and downtime/data loss projections against organizational RTO/RPO.

### 2. Key Files
* Controller: `src/controllers/reportController.js`
* PDF Service: `src/services/reportService.js`
* Routes: `src/routes/reportRoutes.js`

### 3. API Endpoints
* `GET /api/reports/:assessmentId/executive`: Streams Executive Readiness Audit PDF (`executive-report-assessment-{id}.pdf`).
* `GET /api/reports/:assessmentId/technical`: Streams Comprehensive Technical Audit PDF (`technical-report-assessment-{id}.pdf`).

---

## ⚙️ Phase 7: Data Visualization & Radar Charts

### 1. Multi-Domain Posture & Industry Overlays (`src/services/visualizationService.js`)
* **10-Domain Posture Radar Chart:** Renders Chart.js radar charts showing posture scores across all 10 security domains (`BKP`, `EDR`, `IAM`, `NET`, `EML`, `VUL`, `LOG`, `IRP`, `REC`, `AWR`).
* **Industry Benchmark Baselines:** Compares assessment posture against empirical industry baselines (Finance & Banking, Healthcare, Technology & SaaS, Retail, Energy).
* **Maturity Distribution Histograms & Gauges:** Provides visual score distribution cards and readiness/risk gauges.

### 2. Key Files
* Controller: `src/controllers/visualizationController.js`
* Service: `src/services/visualizationService.js`
* Routes: `src/routes/visualizationRoutes.js`

### 3. API Endpoints
* `GET /api/visualization/benchmarks`: Returns available industry benchmark baselines.
* `GET /api/visualization/assessment/:id`: Returns Chart.js-ready data structures for posture radar, benchmark overlays, and risk gauges.

---

## ⚙️ Phase 6: Prioritized Recommendations Engine

### 1. ROI-Based Action Prioritization (`src/services/recommendationEngine.js`)
Remediation action items are generated dynamically by scanning unfulfilled or partially implemented controls and calculating a **Priority Score**:

$$\text{Priority Score} = \left( \frac{\text{Control Weight} \times \text{Criticality Multiplier} \times \text{Domain Weight} \times \text{Risk Exposure} \times \text{Risk Reduction Score}}{\text{Effort Factor}} \right) \times 0.95$$

### 2. 3-Tier Enterprise Action Categorization
* ⚡ **Tier 1: Immediate Quick Wins (High Impact / Low Effort)**
* 🛡️ **Tier 2: Strategic Core Projects (High-Impact Foundational Architecture)**
* ⚙️ **Tier 3: Operational Hardening (Continuous Hygiene & Governance)**

### 3. Key Files
* Controller: `src/controllers/recommendationController.js`
* Engine Service: `src/services/recommendationEngine.js`
* Routes: `src/routes/recommendationRoutes.js`

### 4. API Endpoints
* `GET /api/recommendations/assessment/:assessmentId`: Returns prioritized recommendations grouped into 3 tiers with summary metrics.
* `POST /api/recommendations/generate`: Triggers dynamic generation/refresh of recommendations for an active assessment.
* `PATCH /api/recommendations/:id/status`: Updates resolution status (`OPEN`, `IN_PROGRESS`, `RESOLVED`, `ACCEPTED_RISK`).
* `GET /api/recommendations/templates`: Returns master library of all 30 control recommendation templates.

---

## ⚙️ Phase 5: What-If Ransomware Simulation Engine

### 1. Dynamic Remediation Modeling (`src/services/simulatorEngine.js`)
* **5 Realistic Attack Scenarios:** `SCN-01` (40% File Server Encryption), `SCN-02` (Spear-Phishing Endpoint Compromise), `SCN-03` (Offline Backup Destruction), `SCN-04` (Privileged Admin Domain Escalation), `SCN-05` (Network-Wide Enterprise Outbreak).
* **Interactive Control Toggle:** Evaluates score lift ($\Delta$), maturity tier shifts, and residual risk reduction.

### 2. Key Files
* Controller: `src/controllers/simulatorController.js`
* Engine Service: `src/services/simulatorEngine.js`
* Routes: `src/routes/simulatorRoutes.js`

### 3. API Endpoints
* `GET /api/simulator/scenarios`: Returns master attack scenario templates.
* `POST /api/simulator/run`: Computes simulation run metrics (`{ assessment_id, scenario_id, exposure_level }`).
* `GET /api/simulator/runs/:assessment_id`: Retrieves past simulation runs for an assessment.

---

## ⚙️ Phase 4: Harmless Local Sandbox Detection Engine

### 1. Safe Telemetry Agent (`src/services/sandboxAgent.js`)
* **Strict Safety Boundary:** Monitored path is hardcoded strictly to `./sandbox` within the local project directory.
* **Zero Real Cryptography:** Never modifies system files, OS directories, or critical data.
* **Automated Provisioning:** Automatically creates `./sandbox` on startup and provisions harmless dummy files (`.docx`, `.xlsx`, `.pdf`, `.sql`, `.bak`).
* **Real-Time Telemetry:** Uses `chokidar` to capture file-system events (`CREATE`, `MODIFY`, `RENAME`, `DELETE`) and logs them to the `detection_events` MySQL table.

### 2. Key Files
* Controller: `src/controllers/detectionController.js`
* Detection Engine: `src/services/detectionEngine.js`
* Agent: `src/services/sandboxAgent.js`
* Routes: `src/routes/detectionRoutes.js`

### 3. API Endpoints
* `GET /api/detection/events`: Live file telemetry feed from `./sandbox`.
* `GET /api/detection/alerts`: Active ransomware-like alerts with severity ratings and confidence scores.
* `GET /api/detection/status`: Live watcher status, target sandbox path, and monitored file count.
* `POST /api/detection/clear`: Clears event logs and alert history for fresh test runs.
* `POST /api/detection/reset`: Restores clean dummy test files in `./sandbox`.
* `POST /api/detection/simulate`: Programmatically executes the safe attack simulation.

---

## 🚀 Quick Setup & Execution Guide

### Prerequisites
* **Node.js**: v18+ installed.
* **MySQL Server**: 8.0+ running locally.

### 1. Configure Environment (`.env`)
```env
PORT=3000
NODE_ENV=development
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=ransomware_readiness_db
JWT_SECRET=ransomware_readiness_jwt_secret_key_viva_2026
JWT_EXPIRES_IN=8h
SANDBOX_PATH=./sandbox
```

### 2. Install Dependencies & Start Server
```bash
npm install
npm start
```

### 3. Access Web Application
* **Portal URL**: [http://localhost:3000](http://localhost:3000)
* **Default Admin**: `admin` / `Admin@123`
* **Default Assessor**: `assessor` / `Assessor@123`

---

## 🧪 Verification & Testing Suites

Execute automated verification suites for Phases 6, 8, 9, and 10:

```bash
node scripts/verify_phase6.js
node scripts/verify_phase8.js
node scripts/verify_phase9.js
node scripts/verify_phase10.js
```

---

## 🎓 Final-Year Viva Defense Points

### 1. Overall System Architecture
* **Layered Separation:** Built using clean MVC/Layered architecture (`routes` $\rightarrow$ `controllers` $\rightarrow$ `services` $\rightarrow$ `config/db`). Controllers remain lightweight, handling request validation and response formatting (`{ success, message, data }`), while services encapsulate core cybersecurity logic.
* **Database & Query Safety:** Uses MySQL with `mysql2/promise`. 100% of SQL queries use parameterized placeholders (`?`) to prevent SQL injection vulnerabilities.

### 2. Safety & Evaluation Boundary
* **Why is the Sandbox Detection Engine safe for defense?**
  The detection engine operates strictly within `./sandbox` inside the application workspace. It uses `chokidar` for file event monitoring and evaluates harmless file operations (extension changes like `.locked`, rapid write bursts). It executes **zero real encryption algorithms** and touches no system files.

### 3. Phase-by-Phase Defense Rationale

| Phase | Viva Defense Question | Key Technical Answer |
|---|---|---|
| **Phase 1** | *Why use JWT with RBAC instead of sessions?* | Stateless JWT tokens simplify API security for SOC dashboards; RBAC (`admin` vs `assessor`) ensures strict access control. |
| **Phase 2** | *Why 10 Domains and 30 Controls?* | Aligned with NIST CSF v2.0 and CISA Ransomware Readiness Guide (RRG), capturing key pillars (Backups, EDR, IAM, Network, Email, Vuln Mgmt, Logging, IRP, Recovery, Awareness). |
| **Phase 3** | *Why use Critical Control Overrides?* | If critical safeguards (e.g. immutable backups `BKP-01`, MFA `IAM-01`) fail, maturity is capped at Tier 1 (*Vulnerable*) regardless of non-critical points, reflecting real ransomware risk. |
| **Phase 4** | *How does sliding-window rate evaluation work?* | `DetectionEngine` buffers events over a 5-second sliding window to evaluate frequency bursts and uses a 4-second cooldown per rule to prevent alert flooding. |
| **Phase 5** | *Why include a What-If Simulator?* | Allows security leaders to model the mathematical ROI of implementing specific controls against realistic attack scenarios before committing capital. |
| **Phase 6** | *How are recommendations prioritized?* | Using a weighted ROI formula balancing Control Weight, Criticality Multiplier, Risk Exposure, and Implementation Effort Factor. |
| **Phase 7** | *Why display multi-domain radar charts & benchmarks?* | Visualizes domain posture gaps instantly against empirical industry baselines (Finance, Healthcare, Tech) for executive clarity. |
| **Phase 8** | *Why offline vector PDF generation with PDFKit?* | Ensures audit reports can be generated locally without external SaaS API dependencies, preserving data privacy. |
| **Phase 9** | *Why build a Tabletop Incident Response Simulator?* | Tests human decision-making under simulated ransomware pressure and correlates choices with baseline control gaps (e.g. missing IRP-01 or IAM-01). |
| **Phase 10**| *What hardening measures were applied for production readiness?* | Strict input validation on all numeric IDs and enums, 100% SQL parameterization, rate limiting on auth routes (10 req/15 min), missing JWT secret startup logging, and uniform error handling. |
