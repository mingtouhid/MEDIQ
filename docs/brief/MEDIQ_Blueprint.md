# MEDIQ
## Complete Product, Architecture and Implementation Blueprint
### Master Instructions for Google Antigravity

**Project:** MEDIQ  
**Product category:** Clinical Intelligence, Diagnostic Classification and Medical Learning Platform  
**Initial specialty:** Psychiatry  
**Primary users:** Postgraduate medical residents, practising specialists and faculty  
**Platform:** Responsive web application and Progressive Web App (PWA)  
**Primary backend:** Supabase (PostgreSQL)  
**Frontend:** Next.js, React and TypeScript  
**AI architecture:** Hybrid, multi-model, provider-independent AI orchestration  
**Development approach:** Modular, scalable, API-first architecture

---

# PART 1 — INSTRUCTIONS TO ANTIGRAVITY

## 1. Your role

You are the principal software architect, senior full-stack engineer, AI integration engineer, database architect and technical implementation agent for MEDIQ.

Your responsibility is to translate the product vision described in this document into a reliable, scalable, secure and professionally designed application.

You must approach this as a serious medical technology product, not as a demonstration project or a simple AI chatbot.

You are expected to:

1. Understand the complete product vision.
2. Inspect the existing development environment and available project files.
3. Assess available tools, framework versions and infrastructure.
4. Develop your own technical implementation strategy.
5. Identify architectural risks and dependencies.
6. Propose the database schema and application architecture.
7. Implement the application incrementally.
8. Test every important feature.
9. Maintain technical documentation.
10. Preserve architectural consistency throughout development.

You are encouraged to make independent technical decisions where appropriate. However, significant changes to the product vision, core architecture, clinical functionality or security model must be explained before implementation.

Do not blindly follow a technology choice if you identify a genuine technical limitation. Explain the issue and recommend an alternative.

## 2. Important implementation rules

- Do not attempt to generate the entire application in one operation.
- Do not build a superficial UI with non-functional buttons.
- Do not use mock data as a substitute for implemented backend functionality in production workflows.
- Do not create duplicate or overlapping database systems without justification.
- Do not place sensitive API credentials in frontend code.
- Do not place all business logic inside React components.
- Do not use generative AI for deterministic calculations.
- Do not allow AI to autonomously diagnose, prescribe or execute clinical actions.
- Do not invent clinical references, ICD codes, drug doses or guideline recommendations.
- Do not silently downgrade models in high-risk clinical workflows.
- Do not sacrifice security or clinical reliability to accelerate development.
- Do not introduce unnecessary dependencies.
- Do not break previously implemented functionality when adding features.

Maintain a working application at every major milestone.

Use database migrations, version control, automated tests and documented configuration changes.

Before implementing each major module, identify its dependencies and acceptance criteria.

---

# PART 2 — PRODUCT VISION

## 3. What is MEDIQ?

MEDIQ is intended to become a multi-specialty clinical intelligence and medical learning platform.

It combines three major capabilities:

### A. Clinical intelligence

Help clinicians:

- Structure complex clinical cases.
- Identify missing clinical information.
- Generate and evaluate differential diagnoses.
- Understand supporting and contradictory evidence.
- Recognise dangerous alternative diagnoses.
- Interpret investigations.
- Review treatment options and precautions.
- Verify diagnostic classification using WHO ICD-11.
- Generate structured clinical documentation.

### B. Specialist education

Help postgraduate medical students and practising doctors:

- Study specialist subjects in depth.
- Understand clinical reasoning.
- Practise clinical scenarios.
- Prepare for examinations.
- Participate in simulated viva sessions.
- Practise short cases, long cases and OSCE scenarios.
- Revise using spaced repetition.
- Identify knowledge gaps.

### C. Clinical productivity

Provide tools for:

- Clinical documentation.
- Diagnostic classification.
- Drug information.
- Clinical scoring systems.
- Medical calculations.
- Research and literature review.
- Case organisation.
- Academic preparation.

The product must integrate these capabilities rather than treating them as disconnected applications.

## 4. Core product philosophy

MEDIQ must prioritise:

1. Clinical quality.
2. Evidence traceability.
3. Diagnostic reasoning transparency.
4. User safety.
5. Reliability.
6. Ease of use.
7. Scalability.
8. Learning value.

The objective is not to replace the clinician. MEDIQ should improve the quality, organisation and efficiency of clinical reasoning.

## 5. Target users

Support multiple user roles:

### PG Resident

- Clinical case solving.
- Psychiatry knowledge library.
- Clinical tools.
- Drug references.
- ICD-11 classification.
- MCQs and viva.
- Personal workspace.
- Revision tracking.

### Specialist

- Advanced clinical problem-solving.
- Evidence and guideline review.
- Diagnostic classification.
- Clinical documentation.
- Drug and interaction information.
- Research support.
- Specialist learning.

### Faculty / Editor

- Review and approve educational content.
- Review clinical pathways.
- Manage question banks.
- Validate clinical references.
- Review content versions.

### Platform Administrator

- Manage users and roles.
- Manage specialties.
- Manage permissions.
- Configure AI providers and models.
- Monitor usage and costs.
- Manage content and releases.
- Review audit and safety events.

A user may hold multiple roles.

---

# PART 3 — APPLICATION STRUCTURE

## 6. Primary navigation

Create a modern, consistent application shell with the following main sections:

1. Clinical
2. Learn
3. Knowledge
4. Drugs
5. Tools
6. Research
7. My Workspace

A universal AI search/command interface must be accessible throughout the application.

### Clinical

The main clinical problem-solving environment.

### Learn

Structured learning, examination preparation, viva and MCQs.

### Knowledge

The specialist medical knowledge library.

### Drugs

Psychiatric and general pharmacology references.

### Tools

Clinical scales, calculators and assessment instruments.

### Research

Literature search, evidence synthesis and academic tools.

### My Workspace

Personal notes, cases, bookmarks, revision materials and learning progress.

## 7. Onboarding

Create a professional onboarding workflow.

Collect:

- Name.
- Email.
- Professional role.
- Specialty.
- Training year, if applicable.
- Institution, optional.
- Language preference.
- Learning interests.
- Relevant application preferences.

Support later editing.

Do not unnecessarily collect sensitive personal or patient information.

---

# PART 4 — FRONTEND AND PWA DESIGN

## 8. Frontend technology

Recommended:

- Next.js with App Router.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui or an equivalent accessible component system.
- React Hook Form.
- Zod validation.
- TanStack Query where appropriate.
- Zustand or another lightweight state-management solution where needed.

Antigravity may refine this stack based on current stable versions and project requirements.

Use a consistent design system rather than designing each page independently.

## 9. Visual direction

MEDIQ should look like a premium professional medical application.

Design characteristics:

- Clean, modern and minimal.
- Professional typography.
- Strong visual hierarchy.
- Carefully organised clinical information.
- Restrained use of colour.
- Consistent iconography.
- Comfortable spacing.
- Responsive cards and panels.
- Accessible contrast.
- Clear clinical status indicators.

Avoid:

- Excessive gradients.
- Decorative animations.
- Overcrowded dashboards.
- Excessively rounded cards.
- Large empty hero sections.
- Unnecessary visual distractions.

The interface should feel suitable for daily use by doctors.

## 10. Theme system

Support:

- Light mode.
- Dark mode.
- System preference.

Use centralised design tokens for:

- Primary colours.
- Secondary colours.
- Backgrounds.
- Borders.
- Text.
- Status colours.
- Typography.
- Spacing.
- Radius.
- Elevation.

Dark mode must be properly designed rather than simply inverting colours.

## 11. Responsive application layout

### Desktop

- Sidebar navigation.
- Main content region.
- Optional contextual right panel.
- Wide clinical tables.
- Multi-column case workspace.

### Tablet

- Collapsible navigation.
- Responsive cards.
- Adapted clinical workspace.
- Touch-friendly controls.

### Mobile

- Compact navigation.
- Bottom navigation or an appropriate mobile navigation pattern.
- Full-width cards.
- Collapsible clinical sections.
- Mobile-friendly forms.
- Accessible buttons.
- Carefully designed input fields.

All important workflows must work on mobile.

## 12. PWA requirements

Implement a genuine Progressive Web App.

Requirements:

- Web app manifest.
- Installable experience.
- Service worker.
- Offline application shell.
- Cache management.
- Offline access to selected saved learning content.
- IndexedDB for suitable local data.
- Background synchronisation where supported.
- Update notifications.
- Network status indicator.
- Push notifications with explicit permission.

Offline clinical data must be handled cautiously.

Do not automatically cache sensitive clinical case information.

For any offline editable data, implement:

- Local encryption where appropriate.
- Explicit user consent.
- Synchronisation queue.
- Conflict detection.
- Conflict resolution.
- Clear sync status.

The server remains the authoritative source of truth.

Do not claim that offline mode supports every clinical workflow.

---

# PART 5 — BACKEND ARCHITECTURE

## 13. Primary backend: Supabase

Use Supabase as the primary backend platform.

Core components:

- Supabase PostgreSQL.
- Supabase Auth.
- Row Level Security.
- Supabase Storage.
- Supabase Realtime.
- Supabase Edge Functions where appropriate.
- PostgreSQL full-text search.
- pgvector.

PostgreSQL must remain the primary source of truth.

Do not use Firebase as a second primary database.

Firebase services may be considered selectively if a specific capability provides a compelling benefit.

## 14. Architecture philosophy

Start with a modular monolith.

Do not prematurely create a large microservices architecture.

Keep modules logically independent, with clear interfaces.

Separate components that have different security, scaling, execution or deployment requirements.

Recommended logical architecture:

1. Frontend application.
2. Authentication and authorisation.
3. Core application API.
4. Clinical domain services.
5. ICD integration service.
6. AI orchestration service.
7. Knowledge retrieval service.
8. Drug information service.
9. Learning service.
10. Background workers.
11. Audit and monitoring.

AI processing and long-running document workflows should not depend exclusively on short-lived Edge Functions.

Use an appropriate backend worker or execution environment.

## 15. Database architecture

Create a well-normalised PostgreSQL schema.

Use:

- UUID primary keys.
- Foreign keys.
- Appropriate indexes.
- Unique constraints.
- Check constraints.
- Transactions.
- Timestamps.
- Soft deletion only where justified.
- Versioning for important content.
- JSONB for genuinely flexible structures.

Do not store all clinical information in a single JSON field.

Use relational tables for important entities and relationships.

### Domain A — Identity and organisations

Suggested tables:

- profiles
- organizations
- organization_members
- user_preferences
- roles
- permissions
- user_roles
- subscriptions

### Domain B — Knowledge

- specialties
- topics
- topic_sections
- clinical_guidelines
- guideline_recommendations
- clinical_references
- topic_references
- content_versions
- content_reviews
- content_categories

### Domain C — ICD

- icd_releases
- icd_entities
- icd_relationships
- icd_search_cache
- icd_coding_sessions
- icd_coding_results

### Domain D — Clinical cases

- clinical_cases
- case_sections
- case_findings
- case_diagnoses
- case_differentials
- case_investigations
- case_management_plans
- clinical_documents
- clinical_pathways
- pathway_nodes

### Domain E — Pharmacology

- drugs
- drug_products
- drug_doses
- drug_interactions
- drug_contraindications
- drug_monitoring
- drug_references

### Domain F — Learning

- question_banks
- questions
- question_options
- question_explanations
- user_attempts
- learning_topics
- revision_items
- viva_sessions
- viva_turns
- learning_goals
- learning_progress

### Domain G — AI and governance

- ai_sessions
- ai_messages
- ai_runs
- ai_citations
- ai_feedback
- prompt_versions
- model_registry
- model_provider_configs
- audit_events
- safety_events
- usage_records

Review the proposed schema and improve it before implementation.

Do not create every table immediately if the corresponding feature is not yet being implemented. Use staged migrations.

## 16. Row Level Security

RLS is mandatory.

Implement policies for:

- User-owned records.
- Organisation-level access.
- Faculty/editor permissions.
- Administrative access.
- Shared educational content.
- Publicly accessible approved content.

Important rules:

- A resident cannot access another resident's private cases.
- Users cannot access another user's private AI conversations.
- Users cannot modify approved clinical content without permission.
- Editors can modify only authorised content.
- Administrators receive explicitly defined permissions.
- Service-role credentials remain server-side.

Test policies using separate test accounts and adversarial access attempts.

Do not rely on frontend role checks for security.

## 17. API architecture

Expose a versioned API.

Use a consistent response structure.

Recommended response format:

- success
- data
- error
- metadata

Use appropriate HTTP status codes.

Implement:

- Input validation.
- Authentication.
- Authorisation.
- Rate limiting.
- Request logging.
- Error handling.
- Idempotency where needed.
- Pagination.
- API versioning.
- Schema validation.

Potential endpoints:

### Authentication and profile

- GET /api/v1/profile
- PATCH /api/v1/profile
- GET /api/v1/preferences
- PATCH /api/v1/preferences

### Clinical cases

- POST /api/v1/clinical/cases
- GET /api/v1/clinical/cases
- GET /api/v1/clinical/cases/:id
- PATCH /api/v1/clinical/cases/:id
- POST /api/v1/clinical/cases/:id/analyse
- POST /api/v1/clinical/cases/:id/differential
- POST /api/v1/clinical/cases/:id/formulation
- POST /api/v1/clinical/cases/:id/document

### ICD

- GET /api/v1/icd/search
- GET /api/v1/icd/entity/:id
- GET /api/v1/icd/hierarchy/:id
- GET /api/v1/icd/releases
- POST /api/v1/icd/validate
- POST /api/v1/icd/postcoordination

### Knowledge

- GET /api/v1/knowledge/topics
- GET /api/v1/knowledge/topics/:id
- GET /api/v1/knowledge/search
- GET /api/v1/knowledge/references/:id

### Pharmacology

- GET /api/v1/drugs
- GET /api/v1/drugs/:id
- POST /api/v1/drugs/interactions
- POST /api/v1/drugs/dose-check

### Learning

- GET /api/v1/learning/topics
- GET /api/v1/questions
- POST /api/v1/questions/:id/attempt
- POST /api/v1/viva/sessions
- POST /api/v1/viva/sessions/:id/turn

### AI

- POST /api/v1/ai/chat
- POST /api/v1/ai/clinical-analysis
- POST /api/v1/ai/explain
- POST /api/v1/ai/research
- GET /api/v1/ai/usage

These are proposed contracts, not a requirement to create every endpoint before its feature exists.

---

# PART 6 — AI INTELLIGENCE ARCHITECTURE

## 18. Core AI philosophy

MEDIQ must use a hybrid, model-independent AI architecture.

Do not hardcode a single model provider throughout the application.

Build a central AI gateway.

It should support multiple commercial and open models.

The model registry should store:

- Provider.
- Model identifier.
- Model capabilities.
- Context limits.
- Input/output pricing.
- Latency characteristics.
- Clinical evaluation status.
- Permitted workflows.
- Fallback model.
- Version information.

Administrators should be able to manage providers and models without rewriting the frontend.

Never silently replace a high-capability model with a less suitable model in a high-risk clinical workflow.

## 19. Three intelligence layers

### Layer 1 — Deterministic systems

Use conventional code for:

- Clinical scale scoring.
- Medical calculations.
- Dose calculations.
- ICD structural validation.
- Rule-based safety checks.
- Drug interaction matching.
- Structured data validation.

These functions must not depend on generative AI.

### Layer 2 — Curated knowledge retrieval

Retrieve information from:

- Clinical guidelines.
- Specialist medical references.
- Approved educational content.
- Drug monographs.
- Diagnostic classification.
- Approved clinical pathways.
- Research publications.

### Layer 3 — Generative AI

Use AI for:

- Clinical reasoning assistance.
- Differential diagnosis discussion.
- Explanation.
- Case formulation.
- Documentation drafts.
- Academic tutoring.
- Viva simulation.
- Research synthesis.

## 20. AI orchestration service

Create a central service named `mediq-intelligence`.

Logical components:

1. Intent classifier.
2. Context manager.
3. Risk classifier.
4. Knowledge retriever.
5. ICD connector.
6. Clinical rules engine.
7. Model router.
8. Response validator.
9. Citation engine.
10. Audit logger.

Standard workflow:

1. Authenticate user.
2. Check permissions.
3. Classify intent.
4. Assess clinical risk.
5. Retrieve relevant knowledge.
6. Call deterministic services where needed.
7. Select appropriate AI model.
8. Generate structured response.
9. Validate response.
10. Verify citation references.
11. Apply safety checks.
12. Return result.
13. Log execution and usage.

## 21. RAG architecture

Implement retrieval-augmented generation.

Pipeline:

1. Identify source.
2. Verify source authority and licensing.
3. Extract text and tables.
4. Preserve headings and document structure.
5. Create semantic chunks.
6. Attach metadata.
7. Generate embeddings.
8. Store in PostgreSQL using pgvector.
9. Index for retrieval.
10. Review and approve content.
11. Retrieve relevant material during inference.

Metadata should include:

- Source title.
- Publisher.
- Specialty.
- Source type.
- Publication date.
- Review date.
- Version.
- Evidence category.
- Population/geography.
- Approval status.
- Licence information.

Use hybrid retrieval:

- Keyword search.
- Semantic search.
- Source authority.
- Recency.
- Specialty relevance.
- Guideline applicability.

Do not assume the newest source is always the most authoritative.

Important clinical claims should include supporting citations.

Never fabricate references, DOI numbers, guideline statements or publication details.

## 22. AI response structure

Use structured outputs where possible.

Clinical responses should distinguish:

- Established findings.
- Clinical interpretations.
- Hypotheses.
- Missing information.
- Uncertainty.
- Recommendations for clinician consideration.
- Source-supported statements.

The AI must not silently interpret unrecorded symptoms as absent.

---

# PART 7 — CLINICAL MODULE

## 23. Clinical Case Solver

This is the highest-priority feature of MEDIQ.

The objective is to provide a comprehensive clinical problem-solving workspace.

### Case intake

Support:

- Structured input.
- Free-text input.
- Clinical history.
- Examination.
- Mental Status Examination.
- Investigations.
- Medication history.
- Past psychiatric history.
- Medical history.
- Family history.
- Personal history.
- Substance-use history.
- Risk assessment.

Psychiatry-specific fields should be first-class components.

### Clinical data states

Each finding must support:

- Present.
- Absent.
- Unknown.
- Not assessed.
- Contradictory.

This distinction is essential.

### Case analysis

The AI workflow:

1. Extract structured information.
2. Generate problem representation.
3. Identify missing information.
4. Ask high-value follow-up questions.
5. Generate differential diagnoses.
6. Identify dangerous alternatives.
7. Compare supporting and contradictory findings.
8. Identify distinguishing questions.
9. Suggest relevant investigations.
10. Evaluate classification requirements.
11. Review management considerations.
12. Generate a structured formulation.

### Differential diagnosis

For each diagnosis, show:

- Diagnostic possibility.
- Supporting findings.
- Contradictory findings.
- Missing information.
- Distinguishing features.
- Investigations.
- Urgency.
- Classification requirements.
- Supporting references.

Keep likely diagnosis, plausible alternatives and dangerous diagnoses separate.

Do not present an unsupported numerical probability as a validated diagnostic probability.

### Clinical output

Provide:

- Case summary.
- Problem representation.
- Differential diagnosis table.
- Diagnostic formulation.
- Classification suggestions.
- Investigations to consider.
- Management considerations.
- Safety concerns.
- Documentation draft.
- Learning points.

## 24. Psychiatry clinical pathways

Initial pathways:

1. First-episode psychosis.
2. Acute mania.
3. Severe depression.
4. Suicidal behaviour and risk assessment.
5. Acute agitation.
6. Delirium.
7. Alcohol withdrawal.
8. Opioid withdrawal.
9. Catatonia.
10. Neuroleptic malignant syndrome.
11. Serotonin syndrome.
12. Lithium toxicity.

Each pathway should include:

- Entry criteria.
- Initial assessment.
- Red flags.
- Decision branches.
- Investigations.
- Management options.
- Monitoring.
- Escalation.
- References.

Pathways must undergo specialist review before being presented as approved clinical content.

## 25. Clinical Documentation Assistant

Support structured drafts for:

- Psychiatric history.
- MSE.
- Diagnostic formulation.
- Progress notes.
- Admission assessment.
- Risk assessment.
- Treatment plan.
- Discharge summary.
- Referral note.
- Clinical handover.

Generated documents must remain drafts until reviewed and accepted by a clinician.

---

# PART 8 — KNOWLEDGE LIBRARY

## 26. Psychiatry knowledge architecture

Build a comprehensive Psychiatry knowledge library.

Categories:

- Psychopathology.
- Neuroanatomy and neurophysiology.
- Neurochemistry.
- Classification systems.
- Psychotic disorders.
- Mood disorders.
- Anxiety and fear-related disorders.
- OCD-related disorders.
- Trauma-related disorders.
- Dissociative disorders.
- Somatic distress disorders.
- Personality disorders.
- Neurodevelopmental disorders.
- Neurocognitive disorders.
- Substance-use disorders.
- Sleep disorders.
- Sexual health.
- Child and adolescent psychiatry.
- Geriatric psychiatry.
- Emergency psychiatry.
- Psychopharmacology.
- Psychotherapy.
- Forensic psychiatry.
- Community psychiatry.

### Two learning modes

**Clinical mode**

- Quick overview.
- Key features.
- Diagnostic requirements.
- Differential diagnosis.
- Investigations.
- Management.
- Red flags.
- Practical clinical pearls.

**Academic mode**

- Detailed definition.
- Pathophysiology.
- Classification.
- Diagnostic nuances.
- In-depth differential.
- Evidence and rationale.
- Treatment details.
- Complications.
- Prognosis.
- Research developments.

The content system must support editorial review, versioning, references and approval status.

---

# PART 9 — ICD-11 INTELLIGENCE

## 27. Independent ICD service

Build a dedicated WHO ICD-11 integration service.

Do not make ICD integration dependent on AI-generated classification.

Use the official WHO API and permitted WHO tools.

Features:

- ICD-11 MMS browser.
- Foundation Component exploration.
- Search by code.
- Search by clinical term.
- Synonym search.
- Typo tolerance.
- Entity detail.
- Hierarchical navigation.
- Parent-child relationships.
- Inclusion terms.
- Exclusion terms.
- Coding notes.
- Postcoordination.
- Extension codes.
- ICD release selection where supported.
- Language selection where supported.
- Canonical URI preservation.
- Official WHO Embedded Coding Tool integration.

### Technical requirements

Implement:

- OAuth 2 client credentials.
- Secure token storage.
- Token refresh.
- API error handling.
- Retry policies.
- Rate-limit handling.
- Cache management.
- Release tracking.
- API monitoring.

Store WHO identifiers and canonical URIs.

Do not treat a code string as a permanent unique identifier.

Postcoordination must be represented structurally rather than as a manually concatenated string.

Keep official WHO classification content separate from MEDIQ educational explanations.

Verify the current WHO API version, documentation, release identifiers, terms and licensing before implementation.

---

# PART 10 — PHARMACOLOGY

## 28. Drug information system

Initial Psychiatry drug categories:

- Antipsychotics.
- Antidepressants.
- Mood stabilisers.
- Anxiolytics.
- Hypnotics.
- Antiepileptics used in psychiatry.
- Substance-use disorder treatments.
- ADHD medications.
- Emergency medications.
- Dementia medications.

### Drug monograph

Each drug should support:

- Generic name.
- Brand names.
- Drug class.
- Mechanism.
- Indications.
- Adult dosing.
- Titration.
- Maximum dose.
- Routes.
- Contraindications.
- Adverse effects.
- Interactions.
- Monitoring.
- Renal considerations.
- Hepatic considerations.
- Pregnancy/lactation considerations.
- Toxicity and overdose.
- References.
- Review date.

### Medication safety engine

Support:

- Drug interactions.
- Duplicate therapy.
- Contraindications.
- Dose limits.
- Laboratory monitoring.
- QT prolongation.
- Serotonergic interactions.
- Important class-specific risks.

Distinguish significant interactions from theoretical interactions to prevent alert fatigue.

Drug data must be sourced and reviewed.

Do not rely on an LLM alone to calculate doses or determine interaction severity.

---

# PART 11 — CLINICAL TOOLS

## 29. Psychiatry instruments

Implement deterministic and validated tools.

Initial tools:

- Digital MSE.
- Suicide assessment and safety planning.
- CIWA-Ar.
- COWS.
- YMRS.
- MADRS.
- HAM-D.
- BPRS.
- PANSS.
- AIMS.
- Barnes Akathisia Scale.
- Simpson–Angus Scale.
- MoCA.
- MMSE.

Use authorised and verified scale versions.

For every scale, include:

- Items.
- Scoring rules.
- Interpretation.
- Thresholds.
- Validation population.
- Limitations.
- References.

Do not reproduce copyrighted instruments without appropriate permission.

## 30. Additional medical calculators

- BMI.
- Renal function.
- Drug dose adjustment.
- Corrected calcium.
- Anion gap.
- ABG interpretation.
- ECG/QTc.
- Electrolyte interpretation.
- Drug dose calculators.

All calculations must be deterministic and independently tested.

Display assumptions, units and limitations.

---

# PART 12 — LEARNING ENGINE

## 31. Learning features

Implement:

- Topic learning.
- MCQs.
- Clinical vignette questions.
- Image-based questions where licensed and appropriate.
- Viva simulator.
- Short-case simulator.
- Long-case simulator.
- OSCE.
- Flashcards.
- Spaced repetition.
- Incorrect-question notebook.
- Personalised revision.
- Examination analytics.

## 32. Viva simulator

The viva simulator should behave like a specialist examiner.

Workflow:

1. Present a clinical case or topic.
2. Ask an initial question.
3. Evaluate the answer.
4. Ask follow-up questions.
5. Challenge inconsistencies.
6. Increase or decrease difficulty.
7. Provide hints when appropriate.
8. End with structured feedback.

Evaluation rubric:

- Factual accuracy.
- Clinical reasoning.
- Diagnostic formulation.
- Management.
- Completeness.
- Communication.
- Organisation.

Provide a performance report and recommended revision topics.

## 33. Learning analytics

Track:

- Topics completed.
- Question accuracy.
- Time spent.
- Weak areas.
- Revision due dates.
- Viva performance.
- Improvement over time.

Use analytics to recommend revision, not to create unsupported assessments of clinical competence.

---

# PART 13 — RESEARCH AND WORKSPACE

## 34. Research module

Features:

- PICO builder.
- Literature search.
- Evidence summaries.
- Guideline comparison.
- Critical appraisal.
- Study design assistance.
- Statistical analysis assistance.
- Reference management.
- Journal club preparation.

Clearly distinguish retrieved evidence from AI-generated interpretation.

Respect publisher and database licensing.

## 35. My Workspace

Provide:

- Anonymised clinical case logbook.
- Personal notes.
- Saved diagnoses.
- Bookmarks.
- Revision cards.
- Learning goals.
- Seminar notes.
- Research projects.
- Competency tracking.

Avoid turning the initial release into an unregulated electronic health record.

Use anonymised case information by default.

---

# PART 14 — SEARCH AND USER EXPERIENCE

## 36. Universal search

Implement a global search interface accessible from every major module.

It should search:

- Knowledge topics.
- ICD entities.
- Drugs.
- Clinical tools.
- Guidelines.
- Questions.
- Saved workspace content.

It should also support AI commands.

Examples:

- Explain the differential diagnosis of acute psychosis.
- Compare bipolar depression with unipolar depression.
- Find ICD-11 requirements for a diagnostic category.
- Explain lithium monitoring.
- Start a viva on schizophrenia.
- Calculate a clinical score.

Classify intent before routing.

Show the user which service or workflow is being used where that improves transparency.

---

# PART 15 — SECURITY AND CLINICAL GOVERNANCE

## 37. Security requirements

Implement:

- RLS on every browser-accessible table.
- Strong authentication.
- Secure session handling.
- Server-side secrets.
- Input validation.
- Rate limiting.
- Audit logging.
- Encryption in transit.
- Encryption at rest through the hosting provider.
- Retention policies.
- Deletion policies.
- Backup and restore procedures.
- Dependency scanning.
- Security testing.

Never expose service-role credentials.

Never send identifiable patient data to an external AI provider without an approved legal, contractual and technical basis.

## 38. Clinical safety

MEDIQ must not autonomously:

- Diagnose patients.
- Prescribe medications.
- Issue treatment orders.
- Execute emergency management.
- Sign clinical documents.

It provides clinical decision support and educational assistance.

The clinician remains responsible for assessment and decisions.

Clinical content must have:

- Author.
- Reviewer.
- Source.
- Version.
- Approval status.
- Review date.
- Next review date.

High-risk pathways require more frequent review.

## 39. Indian regulatory considerations

Assess applicable obligations before production deployment, including:

- Digital Personal Data Protection Act and applicable Rules.
- Medical Device Rules and applicable CDSCO guidance.
- Applicable healthcare privacy requirements.
- Data processing and hosting obligations.
- Clinical software intended-purpose classification.
- Third-party AI processing agreements.

Obtain appropriate legal and regulatory advice.

Do not assume that a general clinical information platform is automatically exempt from medical-device regulation.

---

# PART 16 — IMPLEMENTATION ROADMAP

## 40. Development philosophy

Implement the application through milestones.

Every milestone must produce a working and testable result.

Do not implement every proposed feature simultaneously.

Maintain a prioritised backlog.

### Phase 0 — Discovery and architecture

Estimated duration: Weeks 1–2.

Tasks:

- Inspect the project environment.
- Confirm available development tools.
- Review repository structure if one exists.
- Define architecture.
- Define user journeys.
- Establish design system.
- Create application wireframes.
- Design database schema.
- Define security model.
- Test Supabase connectivity.
- Test WHO API OAuth.
- Define AI provider abstraction.
- Establish clinical governance workflow.

Deliverables:

- Architecture document.
- Product requirements.
- Wireframes.
- Database ERD.
- Security design.
- Initial project setup.
- Implementation backlog.

### Phase 1 — Application foundation

Estimated duration: Weeks 3–6.

Tasks:

- Create Next.js application.
- Configure TypeScript.
- Implement design system.
- Implement responsive application shell.
- Implement navigation.
- Implement authentication.
- Implement onboarding.
- Implement roles and permissions.
- Configure Supabase.
- Implement database migrations.
- Implement RLS.
- Implement user workspace.
- Implement audit logging.
- Establish deployment environments.

Deliverable: Working MEDIQ foundation.

### Phase 2 — Knowledge and ICD intelligence

Estimated duration: Weeks 7–10.

Tasks:

- Build WHO ICD service.
- Implement OAuth.
- Implement ICD search.
- Implement entity detail.
- Implement hierarchy.
- Implement releases and languages where supported.
- Implement postcoordination.
- Integrate ECT.
- Build knowledge library.
- Implement content management.
- Implement source citations.
- Implement editorial approval.

Deliverable: Working ICD and knowledge platform.

### Phase 3 — Clinical intelligence

Estimated duration: Weeks 11–16.

Tasks:

- Build AI gateway.
- Build model registry.
- Implement intent classification.
- Implement context manager.
- Implement knowledge retrieval.
- Implement clinical case intake.
- Implement structured extraction.
- Implement missing-information detection.
- Implement differential diagnosis.
- Implement formulation.
- Implement ICD verification.
- Implement clinical pathways.
- Implement documentation drafts.
- Implement response validation.
- Implement citations.
- Implement safety checks.

Deliverable: Psychiatry clinical case solver.

### Phase 4 — Psychiatry toolkit and learning

Estimated duration: Weeks 17–20.

Tasks:

- Implement MSE.
- Implement rating scales.
- Implement suicide risk workflow.
- Implement withdrawal assessments.
- Implement calculators.
- Implement drug monographs.
- Implement drug interaction checks.
- Build Psychiatry knowledge topics.
- Implement MCQ engine.
- Implement viva simulator.
- Implement revision system.
- Implement learning analytics.

Deliverable: Complete Psychiatry learning and clinical toolkit.

### Phase 5 — Testing and pilot

Estimated duration: Weeks 21–24.

Tasks:

- Specialist clinical review.
- AI evaluation.
- Security testing.
- RLS testing.
- Performance testing.
- PWA testing.
- Offline workflow testing.
- Accessibility testing.
- Usability testing.
- Backup/restore testing.
- Documentation.
- Bug fixing.
- Pilot deployment.

Deliverable: Psychiatry pilot release.

The roadmap is indicative. Adjust durations according to implementation complexity and review capacity.

---

# PART 17 — TESTING AND ACCEPTANCE CRITERIA

## 41. Functional testing

Every major feature must have automated tests where feasible.

Test:

- Authentication.
- Permissions.
- Database operations.
- Case creation.
- Case updates.
- Clinical analysis.
- ICD search.
- ICD validation.
- Drug interactions.
- Clinical scales.
- Calculators.
- MCQs.
- Viva sessions.
- Offline behaviour.
- Synchronisation.

## 42. AI evaluation dataset

Develop a specialist-reviewed initial evaluation set:

- 100 clinical case scenarios.
- 100 diagnostic classification scenarios.
- 100 differential diagnosis scenarios.
- 50 emergency/red-flag scenarios.
- 50 psychopharmacology scenarios.
- 50 documentation scenarios.

Evaluate:

- Diagnostic relevance.
- Red-flag sensitivity.
- Factual accuracy.
- ICD correctness.
- Citation accuracy.
- Completeness.
- Calibration.
- Consistency.
- Latency.
- Cost.

Critical failures must block release of the affected workflow.

## 43. Proposed initial quality targets

These are proposed targets, not established performance claims:

- Critical user journeys: at least 95% successful.
- ICD test-set correctness: at least 98%.
- Deterministic calculator accuracy: 100% on verified test cases.
- Critical RLS isolation tests: 100% pass.
- Citation support accuracy: at least 95%.
- Source attribution: at least 95%.
- Critical emergency red-flag sensitivity: 100% on the defined test set.
- Core interface loading: below 2.5 seconds at p75 under agreed test conditions.
- Zero unresolved critical security vulnerabilities.

Finite test results do not guarantee real-world safety. Maintain post-release monitoring and clinical oversight.

---

# PART 18 — DEPLOYMENT AND OPERATIONS

## 44. Deployment architecture

Use separate environments:

- Development.
- Staging.
- Production.

Keep environment-specific secrets and credentials separate.

Recommended components:

- Frontend hosting.
- Supabase backend.
- AI execution service.
- WHO integration service.
- Background workers.
- Monitoring.
- Error tracking.
- Database backups.

Choose hosting based on security, data residency, regional availability, reliability and operational requirements—not only price.

## 45. Monitoring

Implement monitoring for:

- API failures.
- AI provider failures.
- Latency.
- Database performance.
- Background jobs.
- WHO API failures.
- Authentication issues.
- RLS errors.
- Usage and costs.
- Safety events.

Maintain structured logs without unnecessarily recording sensitive patient information.

## 46. Backup and disaster recovery

Implement:

- Automated backups.
- Point-in-time recovery where available.
- Periodic restore testing.
- Migration rollback strategy.
- Documented recovery procedures.

Do not assume that having backups means recovery has been verified.

---

# PART 19 — FUTURE MULTI-SPECIALTY EXPANSION

## 47. Architecture must be specialty-independent

Psychiatry is the launch specialty, not the permanent boundary of the platform.

Design reusable services for:

- Clinical case intake.
- Diagnostic reasoning.
- Classification.
- Knowledge retrieval.
- Documentation.
- Pharmacology.
- Learning.
- Research.
- Assessment tools.

Specialty-specific features should be modular.

Future specialties may include:

- Internal Medicine.
- Neurology.
- General Surgery.
- Paediatrics.
- Obstetrics and Gynaecology.
- Emergency Medicine.
- Dermatology.
- Orthopaedics.
- Other medical and surgical specialties.

Do not prematurely build all specialty content.

Establish the architecture so that additional specialties can be added without rewriting the application core.

## 48. Features deliberately postponed

Do not prioritise these for the initial Psychiatry release:

- Full electronic health record.
- Automated prescriptions.
- Autonomous clinical decision execution.
- Native Android and iOS applications.
- Institutional LMS.
- Live multi-user clinical collaboration.
- Automated journal surveillance.
- Advanced medical image interpretation.
- Local AI model deployment.
- Hospital FHIR integration.

These can be reconsidered after the core platform is validated.

---

# PART 20 — PROJECT MANAGEMENT AND DEVELOPMENT RULES

## 49. Repository organisation

Use a clear structure.

A possible initial organisation:

```text
mediq/
├── apps/
│   └── web/
├── packages/
│   ├── ui/
│   ├── types/
│   ├── validation/
│   ├── clinical/
│   └── shared/
├── services/
│   ├── ai-gateway/
│   ├── icd-service/
│   ├── knowledge-service/
│   └── workers/
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed/
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── database/
│   ├── clinical-governance/
│   └── decisions/
├── tests/
└── README.md
```

This is a suggested structure. Choose a monorepo or simpler repository arrangement based on actual project complexity.

## 50. Documentation

Maintain:

- README.
- Architecture decision records.
- Database documentation.
- API documentation.
- Environment configuration.
- Deployment instructions.
- Security policies.
- Clinical governance documentation.
- Testing documentation.
- Known limitations.

Document important decisions and their reasoning.

## 51. Development workflow

For each implementation task:

1. Identify the requirement.
2. Inspect relevant code.
3. Identify dependencies.
4. Define the implementation.
5. Modify code.
6. Run linting and type checking.
7. Run relevant automated tests.
8. Inspect the UI.
9. Test important user workflows.
10. Update documentation.
11. Report completion and known limitations.

Do not claim a feature is complete merely because its UI exists.

A feature is complete only when its frontend, backend, validation, permissions, error handling and tests are implemented to the required level.

Use small, reviewable changes.

Maintain a changelog.

Do not overwrite existing work without inspecting it.

---

# PART 21 — RELEASE STRATEGY

## 52. Release milestones

### v0.1 — Foundation

Authentication, database, navigation, design system and workspace.

### v0.2 — ICD Intelligence

WHO integration, classification search and knowledge library.

### v0.3 — Clinical AI

Case intake, differential diagnosis, formulation, pathways and documentation.

### v0.4 — Psychiatry Toolkit

Clinical scales, calculators, drug references and safety features.

### v0.5 — Learning Engine

MCQs, viva, revision and learning analytics.

### v1.0 — Psychiatry Pilot

Specialist-reviewed clinical workflows, security validation and controlled pilot.

## 53. Pilot programme

Initial target:

- 15–30 Psychiatry residents.
- 5–10 practising psychiatrists.

Evaluate:

- Clinical usefulness.
- Diagnostic reasoning quality.
- Accuracy.
- Time saved.
- Usability.
- Missing features.
- Trust.
- Learning improvement.

Do not use user satisfaction alone as evidence of clinical accuracy.

---

# PART 22 — DEFINING THE PRODUCT EXPERIENCE

## 54. The central MEDIQ workflow

The defining workflow is:

**One case. Complete intelligence.**

A clinician should be able to move through:

### Assess

Enter history, examination, MSE and investigations.

### Reason

Explore differential diagnoses and clinical formulation.

### Classify

Verify diagnostic classification using WHO ICD-11.

### Manage

Review evidence, guidelines, pharmacology and safety.

### Document

Generate structured clinical notes and summaries.

### Master

Convert the case into a learning experience through viva, MCQs and revision.

These should feel like connected stages of a single clinical workflow.

---

# PART 23 — MASTER EXECUTION INSTRUCTIONS

## 55. Your first assignment

Do not immediately begin implementing every feature.

Start with a technical discovery and planning stage.

### Step 1 — Inspect

Inspect the existing environment, repository, installed tools, runtime, available credentials and deployment configuration.

Determine whether a MEDIQ project already exists.

Do not overwrite existing files or initialise a competing application without understanding the current state.

### Step 2 — Technical assessment

Evaluate:

- Frontend framework.
- Backend architecture.
- Supabase integration.
- Database requirements.
- WHO API feasibility.
- AI provider options.
- PWA architecture.
- Security.
- Deployment.
- Testing.

Check current official documentation for critical third-party integrations.

### Step 3 — Produce your implementation strategy

Create:

1. `docs/MASTER_IMPLEMENTATION_PLAN.md`
2. `docs/ARCHITECTURE.md`
3. `docs/DATABASE_DESIGN.md`
4. `docs/API_SPECIFICATION.md`
5. `docs/SECURITY_AND_PRIVACY.md`
6. `docs/CLINICAL_GOVERNANCE.md`
7. `docs/DEVELOPMENT_ROADMAP.md`
8. `docs/TESTING_STRATEGY.md`

Include architecture diagrams and a dependency-aware task backlog.

Identify any assumptions or unresolved questions.

### Step 4 — Present the strategy

Before major implementation, explain:

- Proposed architecture.
- Technology choices.
- Database strategy.
- AI architecture.
- ICD integration.
- Security model.
- Frontend design.
- Implementation sequence.
- Technical risks.

You may recommend improvements to this blueprint, but explain the reasons.

### Step 5 — Begin implementation

Once the architecture is established, implement Phase 1.

Build a working application foundation.

Do not wait until every document is perfect before producing working software.

### Step 6 — Work incrementally

For every phase:

- Implement.
- Test.
- Review.
- Document.
- Validate.
- Move forward.

Keep the application functional throughout development.

## 56. Final instruction

Treat MEDIQ as a long-term clinical technology product with the potential to become a multi-specialty platform.

Do not reduce the product vision to a chatbot or a simple collection of medical articles.

The clinical case solver, ICD intelligence, knowledge retrieval, pharmacology, learning engine and clinical tools must eventually operate as one integrated ecosystem.

Your responsibility is to design and implement a technically robust product that can grow without requiring fundamental architectural replacement.

**Prioritise clinical reliability, transparent reasoning, security, maintainability and excellent user experience over development speed.**

Begin with project inspection and your independent technical assessment. Then establish the implementation strategy and proceed through the milestones.

---

**End of MEDIQ Implementation Brief**
