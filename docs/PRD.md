# Fleet Readiness Platform - Product Requirements Document (PRD)

**Version**: 1.0  
**Status**: Approved for Development  
**Last Updated**: July 2026  

---

## 1. PRODUCT OVERVIEW

### Vision Statement
Provide vendors and fleet operators with a **vendor-neutral operational intelligence layer** that unifies asset management, maintenance workflows, and technician dispatch across multiple manufacturers and locations.

### Mission
Enable 20-30% operational efficiency gains through:
- **Single source of truth** for fleet readiness (no more switching between manufacturer systems)
- **Intelligent technician dispatch** (right person, right skills, right time)
- **Predictive maintenance** (prevent failures before they occur)
- **Complete audit trail** (compliance-ready, immutable records)

### Target Market
- **Primary**: Defense/aerospace, oil & gas, mining, utilities (Fortune 500)
- **Secondary**: Emergency services, logistics, agriculture
- **Fleet Size**: 50-500 mixed-type assets per organization
- **TAM**: $2B+ (US market alone)

### Key Success Criteria (MVP Launch)
- ✅ 2-3 pilot customers onboarded
- ✅ <4 hours to first asset registration
- ✅ >80% technician mobile app adoption
- ✅ Pilot customers report 15%+ efficiency gain
- ✅ Pilot NPS >50

---

## 2. USER PERSONAS & USE CASES

### Persona 1: Fleet Operations Manager (Sarah)
**Role**: Oversees entire mixed fleet (50-200 assets)

**Goals**:
- See real-time readiness status (which assets are ready to deploy)
- Predict downtime before it happens
- Optimize asset allocation across locations

**Pain Points**:
- Currently uses 5+ different manufacturer portals; no unified view
- Doesn't know which assets are actually available until technician reports
- Manual handoffs between maintenance, parts, and dispatch teams

**Key Workflows**:
- 1. Morning: Check fleet readiness dashboard (5 min)
- 2. Identify assets needing maintenance (status red/yellow)
- 3. Allocate technicians/parts to priority jobs
- 4. Monitor progress throughout day
- 5. Evening: Review KPI report (MTTR, availability)

**Success Metric**: Achieve 95% fleet availability, reduce unplanned downtime 30%

---

### Persona 2: Maintenance Supervisor (Marcus)
**Role**: Manages 3-5 technicians, schedules work

**Goals**:
- Assign jobs to most qualified technicians efficiently
- Ensure parts availability before job starts
- Track team workload and performance
- Maintain compliance/audit records

**Pain Points**:
- Manually matching technician skills to job requirements
- Technicians often discover missing parts mid-repair
- No historical performance data to evaluate technicians
- Paper-based maintenance logs (compliance risk)

**Key Workflows**:
- 1. Morning: Review open maintenance cases (10 min)
- 2. Check technician availability/skills (5 min)
- 3. Assign work orders (match skills + availability + location)
- 4. Monitor work progress via status updates
- 5. Approve inspections and close completed cases
- 6. Weekly: Generate compliance report

**Success Metric**: Reduce case assignment time 50%, improve first-time fix rate to 90%

---

### Persona 3: Field Technician (Alex)
**Role**: Performs repairs in field, often without office access

**Goals**:
- Know exactly what job needs to be done
- Access repair procedure & parts list instantly
- Log work efficiently (in field, not back at office)
- Understand asset history

**Pain Points**:
- Currently writes on paper; transcribes back in office (error-prone)
- Doesn't have access to manuals in field (no network)
- Discover missing parts mid-repair; waste 2-3 hours
- Can't see asset maintenance history

**Key Workflows**:
- 1. Morning: Receive job notification on mobile
- 2. Download job details (offline capable)
- 3. Travel to asset location
- 4. Review repair procedure & check parts
- 5. Perform repair (log time, parts, photos)
- 6. Update job status (completed)
- 7. Sync to server when back online

**Success Metric**: Reduce repair time 20%, eliminate paper logs, zero data loss

---

### Persona 4: Compliance Officer (Janet)
**Role**: Ensures regulatory compliance, audits maintenance records

**Goals**:
- Prove all maintenance completed per regulations (FAA, OSHA, ISO)
- Track warranty coverage and recalls
- Generate audit-ready compliance reports
- Verify SLA adherence

**Pain Points**:
- Scattered records across multiple systems; hard to audit
- No consistent format for maintenance documentation
- Cannot quickly prove asset was maintained when required
- Manual Excel spreadsheet compilation (error-prone)

**Key Workflows**:
- 1. Quarterly audit: Generate compliance report (1 day vs. 1 week currently)
- 2. Search for all work on asset XYZ (in last 24 months)
- 3. Export audit trail (who did what when)
- 4. Verify warranty/recall status
- 5. Generate SLA compliance report

**Success Metric**: Reduce audit preparation time 80%, zero compliance violations

---

## 3. CORE FEATURES & WORKFLOWS

### Feature 1: Asset Registry

**Description**: Central inventory of all fleet assets (drones, vehicles, generators, robots, etc.) from multiple manufacturers.

**User Story**:
```
As a fleet manager,
I want to register all assets in one place,
So that I have a single source of truth for what we own.
```

**Acceptance Criteria**:
- [ ] Can register asset with: code, name, serial, manufacturer, model, location
- [ ] Can upload asset photo
- [ ] Can track asset lifecycle (new → active → maintenance → retired)
- [ ] Can link manufacturer account (for telemetry integration, future)
- [ ] Can view asset history (all maintenance, repairs, incidents)
- [ ] Can filter assets by type, manufacturer, location, status
- [ ] Can bulk import assets from CSV
- [ ] Multi-tenant isolation (company A cannot see company B's assets)

**Success Metrics**:
- Asset registration time: <5 min per asset
- Search/filter asset: <2 seconds
- View asset history: <1 second

---

### Feature 2: Defect Reporting

**Description**: Quick way for anyone (technician, manager, automated system) to report issues found on assets.

**User Story**:
```
As a technician in the field,
I want to report a defect on my mobile,
So that a maintenance case is automatically created.
```

**Acceptance Criteria**:
- [ ] Can report defect from mobile or web
- [ ] Can attach photos/videos
- [ ] Can set severity (critical, high, medium, low)
- [ ] Can add description and initial diagnosis
- [ ] Defect triggers automatic maintenance case creation
- [ ] Defect linked to asset and reporter
- [ ] Supervisor notified (in-app + email)
- [ ] Offline capable (mobile app can queue report without network)
- [ ] Duplicate defects can be merged

**Success Metrics**:
- Defect report time: <2 min
- Supervisor notification delay: <5 seconds
- Defect-to-case lag: <30 seconds

---

### Feature 3: Maintenance Case Lifecycle

**Description**: Track remediation plan from issue detection through resolution and quality check.

**User Story**:
```
As a maintenance supervisor,
I want to create a case from a defect and track it to completion,
So that all repairs are documented and tracked.
```

**Workflow States**:
```
Open → Assigned → In Progress → Inspection → Completed → Archived
  ↓ (can move to)
  On Hold / Cancelled
```

**Acceptance Criteria**:
- [ ] Case created from defect automatically (pre-filled with defect info)
- [ ] Manual case creation also supported (for scheduled maintenance)
- [ ] Required skills identified (based on repair type)
- [ ] Spare parts requirements estimated
- [ ] SLA deadline calculated (based on priority + customer contract)
- [ ] Can assign to technician (with recommendation engine - Phase 3)
- [ ] Can track parts usage and cost
- [ ] Can add case notes (not just technician notes)
- [ ] State transition validates required data (e.g., can't close without inspection)
- [ ] Full audit trail (who changed what when)

**Success Metrics**:
- Case-to-assignment time: <30 min
- Case creation time: <5 min
- Status visibility: <3 second dashboard refresh

---

### Feature 4: Work Order Management

**Description**: Task assignment and execution tracking for technicians.

**User Story**:
```
As a technician,
I want to see my assigned work on my mobile,
So I can prioritize and execute repairs efficiently.
```

**Acceptance Criteria**:
- [ ] Work order created from maintenance case
- [ ] Contains: asset info, repair procedure, parts needed, tools, estimated duration
- [ ] Can be assigned to single technician
- [ ] Technician sees list of assigned work (sorted by priority/SLA)
- [ ] Technician can acknowledge receipt
- [ ] Can update status: assigned → acknowledged → in progress → paused → completed
- [ ] Technician logs: actual time worked, parts used (with serial numbers), notes, photos
- [ ] Requires inspection before completion
- [ ] Mobile app shows work offline (syncs when online)
- [ ] Can reassign if technician becomes unavailable
- [ ] Performance metrics tracked (time vs. estimate, parts waste, quality)

**Success Metrics**:
- Assignment notification: <1 second
- Mobile app load: <3 seconds
- Offline sync: <10 seconds when reconnected

---

### Feature 5: Technician Dispatch & Assignment

**Description**: Intelligent assignment of work to most suitable technicians.

**Phase 1 (MVP)**:
- Manual assignment with rule-based recommendations
- Manager selects technician from filtered list
- Filter by: skills match, availability, location, current workload

**Phase 3 (AI)**:
- ML-powered ranking (considers all factors above)
- Explainable recommendations (why this technician selected)
- Auto-assignment (if recommendation confidence high)

**User Story**:
```
As a maintenance manager,
I want to assign work to the most capable available technician,
So that jobs are completed faster and with higher quality.
```

**Acceptance Criteria (MVP)**:
- [ ] Show all technicians with required skills
- [ ] Filter by availability (next 24h, next 7d, anytime)
- [ ] Show current workload (hours committed)
- [ ] Show location (distance to asset)
- [ ] Show performance metrics (repair success rate, avg duration)
- [ ] Show previous experience with asset type/manufacturer
- [ ] One-click assignment
- [ ] Technician receives notification (in-app + SMS optional)
- [ ] Can reassign if needed

**Success Metrics**:
- Assignment time: <5 min
- Time to first repair on assigned job: <2 hours
- First-time fix rate: >85% (Phase 3: >90% with AI)

---

### Feature 6: Inspection & Quality Assurance

**Description**: QA sign-off before asset returned to service.

**User Story**:
```
As a QA supervisor,
I want to inspect completed work,
So that we maintain quality standards and catch issues before deployment.
```

**Acceptance Criteria**:
- [ ] Technician cannot close work order without scheduling inspection
- [ ] Inspector reviews repair (photos, notes, parts used)
- [ ] Inspector performs functional test (asset works correctly)
- [ ] Results: Pass, Fail, or Conditional (pass with notes)
- [ ] If fail: creates new defect + case for rework
- [ ] If pass: asset automatically returned to service
- [ ] Inspection approval authority defined by role
- [ ] Signature/sign-off tracked (compliance)
- [ ] Inspection history kept for auditing

**Success Metrics**:
- Inspection time: <30 min per work order
- First-pass rate: >95%
- Rework rate: <5%

---

### Feature 7: Spare Parts Inventory

**Description**: Track spare parts availability, reorder points, procurement.

**User Story**:
```
As a maintenance supervisor,
I want to know if parts are in stock before assigning work,
So that technician doesn't waste time discovering missing parts mid-repair.
```

**Acceptance Criteria**:
- [ ] Part registry (SKU, manufacturer, compatibility)
- [ ] Inventory levels by location (central warehouse + field sites)
- [ ] Quantity tracking: available, reserved, damaged, obsolete
- [ ] Reorder configuration (threshold, quantity, lead time)
- [ ] Automatic low-stock alerts (when available falls below threshold)
- [ ] Parts reserved when work order assigned
- [ ] Parts consumed when work order completed
- [ ] Supplier information linked (for reordering)
- [ ] Purchase order tracking
- [ ] Part cost tracking (cost per job visible)
- [ ] Inventory reconciliation reports

**Success Metrics**:
- Parts availability at job start: >95%
- Stock-out incidents: <5/month (for 100-asset fleet)
- Inventory accuracy: >99%

---

### Feature 8: Technician Profiles & Skills

**Description**: Track technician certifications, expertise, performance history.

**User Story**:
```
As a maintenance manager,
I want to see which technicians are certified for which repairs,
So I can match jobs to skills correctly.
```

**Acceptance Criteria**:
- [ ] Technician profile: name, location, contact, status
- [ ] Skills matrix: skill name, proficiency level (novice/intermediate/expert)
- [ ] Certifications: issuer, expiry date, automatic alerts for expiring certs
- [ ] Training history: asset types trained on
- [ ] Performance metrics (self-updating):
  - Total repairs completed
  - Average repair time
  - First-time fix rate
  - Customer satisfaction score
  - Cost impact (waste, rework)
- [ ] Availability calendar: recurring schedule + exceptions (time off, training)
- [ ] Work history: past 50 repairs with outcomes
- [ ] Can view all available technicians with required skill
- [ ] Can bulk import technician data from HR system (future)

**Success Metrics**:
- Skill match accuracy: >95%
- Certification expiry catches: 100% (no expired certs in field)
- Technician availability accuracy: >99%

---

### Feature 9: Readiness Dashboard

**Description**: Real-time view of fleet status and operational metrics.

**User Story**:
```
As a fleet operations manager,
I want to see at a glance how many assets are ready to deploy,
So I can make resource decisions instantly.
```

**Dashboard Sections**:

#### 9.1 Fleet Status Overview
- [ ] Total assets: breakdown by status (green/yellow/red/maintenance)
- [ ] Availability percentage (ready-to-deploy / total)
- [ ] Visual indicators: green (ready), yellow (caution/due for maintenance), red (down)
- [ ] Filter by asset type, location, manufacturer
- [ ] Click-through to detailed status

#### 9.2 Maintenance Pipeline
- [ ] Open defects: count by severity
- [ ] Active cases: count by status
- [ ] Work orders: count by status, technician workload
- [ ] Overdue cases: SLA breaches
- [ ] Click-through to cases

#### 9.3 Technician Workload
- [ ] Technician availability: available, busy, on leave
- [ ] Current workload: hours committed vs. available
- [ ] By location
- [ ] Performance today/this week

#### 9.4 KPI Metrics
- [ ] MTTR (Mean Time To Repair): target vs. actual
- [ ] Availability: trend over time
- [ ] Technician utilization: %
- [ ] First-time fix rate: %
- [ ] Parts waste: $
- [ ] Comparison: this week vs. last week

**Acceptance Criteria**:
- [ ] Dashboard loads in <3 seconds
- [ ] Auto-refresh every 5-10 seconds
- [ ] Mobile-responsive (works on tablets)
- [ ] Drill-down to asset detail
- [ ] Drill-down to case detail
- [ ] Customizable widgets (manager can choose what to see)
- [ ] Export as PDF report

**Success Metrics**:
- Dashboard load: <3 seconds
- Data freshness: <10 seconds
- Mobile usability: >4/5 rating

---

### Feature 10: Audit Log & Compliance

**Description**: Immutable record of all system actions for regulatory compliance.

**User Story**:
```
As a compliance officer,
I want to prove that all work was completed and documented,
So we can pass audits and demonstrate regulatory compliance.
```

**Acceptance Criteria**:
- [ ] Every state change logged: who, what, when, before/after state
- [ ] Immutable (cannot be edited or deleted)
- [ ] Timestamp precision to milliseconds
- [ ] User attribution (IP address, user account, role)
- [ ] Searchable: by entity, user, date range, action type
- [ ] Exportable: compliance-ready format (PDF, CSV)
- [ ] Retention policy: default 7 years, configurable
- [ ] Archive to cold storage (S3) after 1 year
- [ ] Integration with Elasticsearch for advanced search
- [ ] Audit trail on audit log itself (who viewed what when)

**Compliance Standards**:
- [ ] FAA Part 107 (drone maintenance records)
- [ ] OSHA 1910 (equipment maintenance, safety)
- [ ] ISO 19011 (audit trail requirements)
- [ ] SOC 2 Type II (multi-tenant isolation, access controls)

**Success Metrics**:
- Audit report generation: <1 hour (currently 1 week)
- Audit-ready export: <5 minutes
- Search speed: <2 seconds (even 1M+ events)

---

### Feature 11: Document & Knowledge Base

**Description**: Store and search manuals, service bulletins, work instructions.

**User Story**:
```
As a technician in the field,
I want to access repair procedures and manuals for my asset,
So I know the correct steps and don't have to call for guidance.
```

**Acceptance Criteria**:
- [ ] Upload documents (PDF, images, documents)
- [ ] Link documents to asset types/models
- [ ] Version control (track amendments, superseded versions)
- [ ] Full-text search (searchable even in PDF)
- [ ] Mobile offline support (download for offline viewing)
- [ ] Manufacturer integration (auto-fetch updates from OEM)
- [ ] Access control (different docs visible to different roles)
- [ ] Document audit (who viewed what when)
- [ ] Search is fast: <2 seconds for 10K docs
- [ ] Can tag documents (e.g., "recall", "urgent", "new_procedure")

**Planned Phase 2+**:
- [ ] Semantic search (find similar issues to current one)
- [ ] AI extraction (pull key procedures from long manuals)

**Success Metrics**:
- Document found: <30 seconds
- Technician time on manual: <3 minutes
- Mobile search works offline: >95% success rate

---

### Feature 12: Notifications & Communication

**Description**: Keep technicians and managers informed of work updates.

**Channels**:
- [ ] In-app notifications (high priority)
- [ ] Email (medium priority)
- [ ] SMS (critical alerts only, configurable)

**Triggers**:
- [ ] New work order assigned to technician
- [ ] Work order updated by supervisor
- [ ] Inspection approved/failed
- [ ] Parts low stock
- [ ] SLA deadline approaching
- [ ] Technician overdue (SLA breached)
- [ ] Manufacturer recall issued (future)

**Acceptance Criteria**:
- [ ] Notification delivery: <5 seconds
- [ ] Read status tracked
- [ ] Can disable notification types per user preference
- [ ] Do not disturb mode (don't send after hours)
- [ ] Notification history (view past notifications)
- [ ] Mobile push notifications (via Expo)

---

## 4. MVP VS FUTURE

### MVP Features (Phase 1, 6 Months)
✅ Asset registry  
✅ Defect reporting  
✅ Maintenance cases  
✅ Work orders  
✅ Technician profiles & skills  
✅ Manual technician assignment  
✅ Inspections  
✅ Parts inventory (basic)  
✅ Readiness dashboard  
✅ Audit log  
✅ Documents  
✅ Mobile app (offline-capable)  
✅ Notifications (email)  
✅ RBAC (Admin, Manager, Technician, Viewer)  

### Phase 2 Features (Months 7-12)
🔄 Spare parts forecasting  
🔄 Advanced reporting & KPI dashboards  
🔄 SLA tracking & alerts  
🔄 Email notifications (production)  
🔄 Supplier portal (limited access)  
🔄 Elasticsearch (semantic document search)  
🔄 Manufacturer telemetry APIs (start integrations)  

### Phase 3 Features (Months 13-18)
🚀 AI technician assignment  
🚀 Predictive failure risk scoring  
🚀 Fleet readiness forecasting  
🚀 Maintenance prioritization engine  
🚀 Similar issues detection (ML)  

### Phase 4 Features (Months 19+)
🔮 Manufacturer OEM portal integration  
🔮 Third-party technician marketplace  
🔮 Advanced workflow automation  
🔮 Multi-region deployment  
🔮 ERP system integration  

---

## 5. NON-FUNCTIONAL REQUIREMENTS

### Performance
- API response: <200ms (p95)
- Dashboard load: <3 seconds
- Mobile app startup: <5 seconds
- Search (10K docs): <2 seconds
- Database query: <100ms (p95)

### Scalability
- Support 1000+ organizations
- Support 10,000+ concurrent users
- Support 100K+ assets
- Support 1M+ audit log events
- Horizontal scaling (stateless services)

### Reliability
- Uptime: 99.9%
- Data backup: daily, 30-day retention
- RTO (Recovery Time Objective): 4 hours
- RPO (Recovery Point Objective): 1 hour
- Zero data loss (immutable audit trail)

### Security
- Encryption at rest (TDE, AES-256)
- Encryption in transit (TLS 1.3)
- Multi-tenant isolation (tested, audited)
- Role-based access control (enforced at API)
- OAuth 2.0 + OIDC (for SSO)
- Regular security audits (quarterly)

### Compliance
- HIPAA (if medical devices)
- FAA Part 107 (drone records)
- OSHA 1910 (safety logs)
- ISO 19011 (audit trails)
- SOC 2 Type II (multi-tenancy, access control)

### Usability
- Time to first asset: <4 hours
- Time to first work order: <10 minutes
- Technician adoption: >80%
- Manager adoption: 100% (required)
- Customer satisfaction: NPS >50

---

## 6. ACCEPTANCE CRITERIA FOR MVP LAUNCH

### Functional
- [ ] All 12 core features working end-to-end
- [ ] No critical bugs (only low/medium priority items)
- [ ] Data integrity tests pass (multi-tenant isolation verified)
- [ ] API documentation complete (OpenAPI/Swagger)

### Quality
- [ ] Backend test coverage: >80%
- [ ] Frontend E2E tests: all core workflows covered
- [ ] Performance: dashboard <3s, API <200ms
- [ ] Security: penetration test passed, no high-risk vulnerabilities

### Compliance
- [ ] Audit log immutability verified
- [ ] Compliance export format defined (FAA, OSHA, SOC 2)
- [ ] Data retention policy implemented
- [ ] GDPR right-to-delete implemented (soft delete + purge)

### Deployment
- [ ] Docker builds successful (backend, web)
- [ ] Kubernetes manifests created
- [ ] CI/CD pipeline operational (test, build, deploy)
- [ ] Staging environment mirrors production

### Documentation
- [ ] API specification (OpenAPI)
- [ ] Architecture decision record (ADR)
- [ ] Deployment guide
- [ ] Troubleshooting guide
- [ ] User guide (manager + technician)

### Pilot Customer Readiness
- [ ] 2-3 pilot customers identified
- [ ] Customer data migration plan ready
- [ ] SLA/support agreement drafted
- [ ] Training materials prepared

---

## 7. SUCCESS METRICS & KPIs

### Product Success
- [ ] MVP launch: Month 6 (on time)
- [ ] Pilot customer onboarding: <2 days
- [ ] Pilot customer NPS: >50
- [ ] First-paying customer: Month 12
- [ ] ARR target: $50K-100K by end of Phase 2

### Platform Success
- [ ] Uptime: 99.9%
- [ ] API latency (p95): <200ms
- [ ] Page load (p95): <3 seconds
- [ ] Test coverage: >80%

### User Success
- [ ] Fleet operations: 15%+ efficiency gain
- [ ] Technician utilization: 80%+
- [ ] First-time fix rate: 90%+
- [ ] MTTR reduction: 30%
- [ ] Parts availability at job: 95%+

### Business Success
- [ ] Customer acquisition: 1 customer/month (Phase 2+)
- [ ] Customer retention: >95% (no churn in pilot)
- [ ] Customer expansion: 80%+ add users/assets (growth)
- [ ] NPS >50 (at least satisfied)

---

## 8. ASSUMPTIONS & DEPENDENCIES

### Assumptions
1. Pilot customers available for Phase 2
2. PostgreSQL sufficient for MVP (Elasticsearch Phase 2)
3. Manufacturer API partnerships Phase 2+ (not MVP)
4. Historical data available for AI training (Phase 3)
5. Technician mobile adoption >80% (critical success factor)

### Dependencies
- Node.js + Express (backend)
- React + Next.js (web)
- React Native + Expo (mobile)
- PostgreSQL (database)
- Redis (cache, sessions)
- RabbitMQ (message queue)
- S3 (file storage)
- GitHub Actions (CI/CD)

---

## 9. OPEN QUESTIONS (For Stakeholder Decisions)

1. **Pilot Timeline**: Free pilots in Phase 1, or wait for Phase 2 production?
2. **Pricing Model**: Per-asset, per-user, or tiered features?
3. **Supplier Portal**: Included in MVP, or Phase 2 premium feature?
4. **Offline Capability**: Full offline (Phase 1), or partial (Phase 2)?
5. **SLA Enforcement**: Automatic escalation, or manual review?
6. **Search Technology**: PostgreSQL FTS (Phase 1), or Elasticsearch (Phase 2)?

---

**Document Owner**: Product Manager  
**Last Review**: July 2026  
**Next Review**: Monthly (update with learnings from development)
