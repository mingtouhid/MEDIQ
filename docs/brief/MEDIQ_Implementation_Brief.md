# MEDIQ — Product & Engineering Implementation Brief for Claude

**Document purpose:** Master product brief and implementation handoff for Claude / Claude Code  
**Product:** MEDIQ  
**Initial specialty:** Psychiatry  
**Primary users:** Postgraduate residents and practising specialists  
**Initial platform:** Web-first, responsive Progressive Web App (PWA)  
**Long-term direction:** Multi-specialty clinical intelligence, diagnostic classification and postgraduate learning platform

---

# 0. Instructions to Claude: how to use this brief

You are being given the product vision and requirements for MEDIQ. Act as a senior product architect, clinical-software technical lead, UX architect and implementation engineer. Your job is not merely to generate code. Your job is to inspect the available project/repository, understand its present state, devise a technically sound implementation strategy, and then build the product incrementally with quality controls.

## 0.1 First principles

1. **Treat this document as the product baseline, not as an immutable technical prescription.** Preserve the product goals and clinical requirements. You may recommend a better technical implementation where you can explain the trade-off.
2. **Use the original full product vision.** Do not reduce the scope to a free-tier prototype or design the architecture around avoiding subscription or infrastructure costs. Cost awareness is sensible, but product quality, clinical safety, maintainability, security and scale take priority.
3. **Do not start by generating the whole application in one pass.** First inspect the repository and environment, identify what already exists, map the work, and establish a phased execution strategy.
4. **Do not assume the repository is empty.** Check the current branch, files, dependencies, build scripts, tests, deployment configuration, environment variables, database migrations and existing conventions before making changes.
5. **Do not overwrite or remove working features without evidence and an explicit migration plan.** Preserve existing work, use incremental changes, and avoid destructive database operations.
6. **Keep clinical data and clinical logic out of ad hoc UI components.** Business rules, validation, AI orchestration, ICD integration and permission checks belong in well-defined server-side modules.
7. **Do not let generative AI calculate deterministic outputs.** Scoring scales, calculations, dose arithmetic, coding validation and rule-based alerts must use deterministic, tested code or authoritative structured services.
8. **Never represent generated clinical content as a confirmed diagnosis, prescription or treatment order.** MEDIQ is clinician-support and learning software. A qualified clinician must review outputs and make decisions.
9. **Never invent references, guidelines, DOI numbers, drug doses, ICD codes or diagnostic requirements.** If evidence is missing, disclose the limitation and provide a source-search or review workflow.
10. **Treat privacy, safety, auditability and clinical governance as core requirements from the first architectural stage—not later add-ons.**

## 0.2 Initial deliverables expected from Claude

Before major implementation, return a concise but substantive technical discovery report containing:

- Repository and environment audit.
- Existing application architecture and dependency assessment.
- Recommended architecture, with reasons for any deviations from this brief.
- PWA/frontend design and route map.
- Backend service/module map.
- Initial entity-relationship model and database migration plan.
- Authentication, role and row-level security model.
- AI gateway/provider strategy and model-routing approach.
- WHO ICD-11 integration feasibility and current API/Embedded Coding Tool verification.
- Clinical-content ingestion, citation and editorial workflow.
- Security/privacy/regulatory risk register.
- Testing and clinical evaluation strategy.
- Prioritised implementation backlog with milestones, dependencies and acceptance criteria.
- Unresolved assumptions and decisions that require product-owner input.

After presenting the strategy, proceed in small, reviewable stages. Implement a coherent vertical slice at a time, run relevant tests, document changes and report what is complete, what is not, and what risks remain. Do not claim that a feature is complete merely because its interface has been created.

## 0.3 Decision-making approach

- Use sensible defaults and state assumptions instead of repeatedly asking broad questions.
- Ask the product owner only when a decision is genuinely blocking, materially changes clinical safety, affects data ownership, creates a legal/licensing issue, or requires a product policy choice.
- Verify current vendor documentation, pricing, API availability, SDK behaviour, framework versions and regulatory requirements at implementation time. Do not rely on stale remembered versions.
- Record important decisions as Architecture Decision Records (ADRs), including alternatives and consequences.
- Keep the implementation modular and model/provider independent.
- Maintain a `docs/` directory containing product requirements, architecture, database model, API contract, security model, clinical governance, deployment, testing and change history.

---

# 1. Product vision

## 1.1 What MEDIQ is

MEDIQ is a clinical intelligence, specialist learning and clinical productivity platform for doctors. It should help clinicians reason through difficult cases, identify missing information and dangerous alternatives, understand diagnostic classifications, consult reliable clinical knowledge, and produce structured clinical documentation. It should also help postgraduate trainees build specialist knowledge and clinical competence through topic learning, clinical scenarios, viva practice, MCQs, OSCE-style assessment and spaced revision.

MEDIQ should initially launch with Psychiatry as its first deeply supported specialty. The architecture should support additional specialties without rebuilding the application from scratch.

## 1.2 Core product proposition

**One case. Complete intelligence.**

A clinician should be able to move through a connected workflow:

1. **Assess** — history, examination, MSE, risk assessment and investigations.
2. **Reason** — problem representation, differential diagnosis and formulation.
3. **Classify** — verify diagnostic concepts and coding against WHO ICD-11.
4. **Manage** — consult evidence, clinical pathways, pharmacology and safety information.
5. **Document** — prepare structured notes, summaries, referrals and handovers.
6. **Master** — learn from the case through explanations, viva, questions and revision.

The same platform should support a learning journey:

1. Select a topic or clinical problem.
2. Study a quick clinical overview or detailed academic explanation.
3. Understand diagnostic requirements and differential diagnosis.
4. Practise a case, viva, MCQ or OSCE scenario.
5. Receive structured feedback.
6. Save weak areas and revise them over time.

## 1.3 Three connected value areas

### A. Clinical intelligence
- Structured case interpretation.
- Missing-information detection.
- Differential diagnosis and evidence comparison.
- Recognition of dangerous alternatives and red flags.
- Clinical formulation support.
- Diagnostic classification and ICD-11 navigation.
- Evidence-informed management considerations.
- Clinical documentation drafts.

### B. Specialist learning
- A structured Psychiatry knowledge library.
- Clinical and academic learning modes.
- Case-based learning.
- MCQ and clinical vignette practice.
- Viva examiner simulation.
- Short-case, long-case and OSCE practice.
- Flashcards and spaced repetition.
- Personal learning analytics and revision plans.

### C. Clinical productivity
- MSE and assessment tools.
- Rating scales and calculators.
- Drug monographs and interaction information.
- Diagnostic coding support.
- Research and critical-appraisal tools.
- Reusable notes, templates and personal workspace.

## 1.4 Product principles

- Clinical quality over feature count.
- Evidence traceability for clinically significant claims.
- Clear separation of verified source material, MEDIQ editorial explanation and AI-generated interpretation.
- Transparent uncertainty; never fabricate certainty.
- Clinician remains responsible for decisions.
- Fast access to information in clinical settings.
- Deep learning capability for postgraduate education.
- Responsive, accessible and practical on mobile, tablet and desktop.
- Modular architecture with a consistent experience across specialties.
- Model-independent AI architecture to avoid vendor lock-in.
- Privacy by design and minimum necessary collection of patient information.

---

# 2. Users, roles and permissions

## 2.1 Primary user groups

### Postgraduate resident
Needs rapid clinical support during ward work and structured learning for examinations. Needs access to clinical case reasoning, MSE, scales, ICD classification, knowledge resources, pharmacology, case logs, viva, MCQs and revision tools.

### Practising specialist
Needs efficient access to evidence, diagnostic classification, clinical pathways, pharmacology and structured documentation. The interface should prioritise speed, useful summaries and transparent evidence rather than exam-oriented content.

### Faculty / content editor
Reviews and approves topic material, clinical pathways, drug monographs, questions and other curated content. May mentor or review learner performance where explicitly authorised.

### Platform administrator
Manages users, roles, organisations, content governance, model configuration, provider credentials, system settings, audit review and operational health.

## 2.2 Role model

- A user can hold more than one role.
- Role selection must not be treated as proof of professional registration or qualification.
- Permissions should be granular and enforced on the server/database, not merely by hiding UI elements.
- Suggested roles: `resident`, `specialist`, `faculty_editor`, `organization_admin`, `platform_admin`.
- A user may have a specialty, institution/organisation, training year and interests.
- Institution is optional for ordinary users.
- Content editing and clinical content approval should be separate permissions where practical.

## 2.3 Onboarding

Collect only what is useful:
- Name/display name.
- Email or supported authentication identity.
- Role(s).
- Specialty or specialties.
- Training year for residents (optional where not applicable).
- Institution/organisation (optional).
- Preferred language.
- Areas of interest.
- Consent and privacy preferences.

Do not request identifiable patient information during ordinary onboarding.

## 2.4 Authorization expectations

- User-owned private cases, notes, AI sessions, saved items and learning data are visible only to their owner unless explicitly shared.
- Organisation data is accessible only to authorised organisation members and only within assigned scope.
- Faculty can access only learners, groups, content or assessments assigned to them.
- Platform administration must be separated from ordinary clinical use.
- Service-role credentials must never reach the browser.
- Every browser-accessible data table must have an appropriate Row Level Security (RLS) policy.
- Privileged service operations must verify the authenticated user, permission and intended resource server-side.

---

# 3. Product information architecture and navigation

## 3.1 Primary navigation

The main application sections should be:

1. **Clinical** — clinical case solver, pathways, formulation and documentation.
2. **Learn** — topic learning, MCQs, viva, OSCE, revision and progress.
3. **Knowledge** — curated Psychiatry library and clinical references.
4. **ICD** — ICD-11 and diagnostic classification intelligence. This may be presented as a top-level destination or a prominent Knowledge sub-section, depending on usability testing.
5. **Drugs** — medication monographs, interactions and monitoring.
6. **Tools** — rating scales, MSE, calculators and clinical utilities.
7. **Research** — literature search, evidence summaries, appraisal and research assistance.
8. **My Workspace** — saved cases, notes, bookmarks, revision items, research projects and personal learning records.

A universal search / AI command bar should be accessible throughout the application. It should recognise the user's intent and route to the appropriate workflow rather than treating every question as a generic chatbot prompt.

## 3.2 Information architecture rules

- Keep navigation predictable and consistent across screen sizes.
- On mobile, use a compact navigation pattern with clear access to the highest-frequency destinations; do not overcrowd the bottom navigation.
- On desktop, use a persistent sidebar or equivalent layout with a clear content hierarchy.
- Keep global search, create/start actions and user profile access easy to find.
- Show breadcrumbs or contextual navigation for deep topic and ICD pages.
- Preserve current task context when a user moves between case, knowledge, drug and ICD references.
- Use progressive disclosure: quick clinical information first, deeper academic details on demand.

---

# 4. Frontend and PWA requirements

## 4.1 Recommended frontend foundation

Original recommended direction:
- Next.js with React and TypeScript.
- A maintainable component architecture.
- Tailwind CSS and a consistent component system such as shadcn/ui, or a well-supported alternative.
- Server-rendered or statically generated public/curated content where useful.
- Client-side interaction for case workflows, tools and learning interfaces.
- Typed API contracts and runtime validation.

Claude should confirm the appropriate Next.js rendering and routing approach against the actual use cases and current framework guidance. Do not place sensitive clinical information in publicly cacheable pages or static assets.

## 4.2 PWA requirements

MEDIQ should be installable as a Progressive Web App and behave reliably on modern mobile browsers, tablets and desktops.

Required capabilities:
- Valid web app manifest with name, short name, icons, theme colour, background colour and display mode.
- HTTPS deployment.
- Service worker with deliberate cache strategies.
- Installability and appropriate installation prompts where supported.
- Responsive layouts and touch-friendly controls.
- App-like launch and navigation experience.
- Update detection and a clear user-facing update flow.
- Offline fallback page and offline access to explicitly approved, non-sensitive static resources.
- Network status feedback for operations that require the server.
- Graceful handling of interrupted submissions and retryable operations.

### Offline and caching safety

Do not automatically cache private clinical cases, personal notes, AI conversations, patient-related data or sensitive account responses in a shared browser cache. Any offline support for personal data must be an explicit product and security decision, with clear device/session controls, encryption considerations, retention limits and logout behaviour. The initial PWA can support offline shell assets and selected public knowledge content without storing sensitive case data.

## 4.3 Visual and interaction design direction

Design should feel like a modern clinical intelligence workspace: professional, calm, precise, clean and information-dense without visual clutter. Avoid a generic chatbot look.

Design characteristics:
- Clear typography and strong information hierarchy.
- Neutral, restrained base palette with a deliberate accent colour.
- Light and dark themes with tested contrast.
- Consistent spacing, borders, radii, iconography and elevation.
- Cards used for meaningful grouping, not for every paragraph.
- Data tables for comparisons where they improve scanning.
- Clear clinical status indicators and risk emphasis.
- Responsive charts and visual summaries only when they add value.
- Loading, empty, error, offline and success states designed for every important workflow.
- Keyboard accessibility, visible focus states and screen-reader semantics.
- Touch targets appropriate for mobile use.
- Avoid relying on colour alone to convey clinical risk or status.

### Clinical information display

For case reasoning, visually distinguish:
- Supplied case facts.
- AI-extracted facts.
- Missing or unassessed information.
- Contradictory information.
- Retrieved source statements.
- AI-generated interpretation.
- Clinician-confirmed edits or decisions.

Never make an absent data field look like a negative clinical finding.

## 4.4 Suggested route map

The following is an initial route proposal, not a mandatory URL scheme:

```text
/
/auth/sign-in
/auth/sign-up
/onboarding
/app
/app/clinical
/app/clinical/new
/app/clinical/cases/[caseId]
/app/clinical/cases/[caseId]/differential
/app/clinical/cases/[caseId]/formulation
/app/clinical/cases/[caseId]/documentation
/app/clinical/pathways
/app/clinical/pathways/[pathwaySlug]
/app/learn
/app/learn/topics/[topicSlug]
/app/learn/mcq
/app/learn/viva
/app/learn/osce
/app/learn/revision
/app/knowledge
/app/knowledge/[topicSlug]
/app/icd
/app/icd/search
/app/icd/entity/[entityId]
/app/drugs
/app/drugs/[drugSlug]
/app/tools
/app/tools/mse
/app/tools/scales/[scaleSlug]
/app/tools/calculators/[calculatorSlug]
/app/research
/app/research/projects/[projectId]
/app/workspace
/app/workspace/saved-cases
/app/workspace/notes
/app/workspace/bookmarks
/app/settings/profile
/app/settings/preferences
/app/settings/privacy
/admin
/admin/users
/admin/content
/admin/pathways
/admin/drugs
/admin/questions
/admin/ai-models
/admin/audit
/admin/system-health
```

Do not expose admin routes or capabilities unless the user is authorised. Route protection must be backed by server-side permission checks.

## 4.5 Core frontend components

Create a documented design system and reusable components such as:
- Application shell and navigation.
- Global search / command bar.
- Specialty switcher (future-ready).
- Case intake form and section editor.
- Clinical finding/status controls.
- AI response panel with citations and uncertainty.
- Differential diagnosis comparison table.
- ICD entity and hierarchy viewer.
- Drug monograph and interaction panels.
- Rating-scale questionnaire and result view.
- MCQ question and explanation view.
- Viva conversation interface and performance rubric.
- Topic reader with Clinical / Academic mode.
- Document editor/preview.
- Evidence source/citation component.
- Admin content review queue.
- Audit/event viewer.

Use shared schemas and typed data contracts where possible. Keep components presentational where possible and put workflow state and business rules in hooks/services or server modules with testable boundaries.

---

# 5. Clinical module — highest priority (P0)

## 5.1 Clinical Case Solver

This is the primary product differentiator and highest-priority workflow.

### Case input
Support both structured input and free-text narrative. Start with manually entered information; document upload and voice input can be added later after privacy and extraction reliability are evaluated.

Suggested case sections:
- Basic case context and relevant demographics.
- Presenting complaints.
- History of presenting illness, including onset, duration, course and associated symptoms.
- Past psychiatric history.
- Past medical/surgical history.
- Medication and treatment history.
- Family history.
- Personal/developmental/social history as relevant.
- Substance-use history.
- Premorbid personality, where clinically relevant.
- Mental Status Examination.
- Physical and neurological examination.
- Investigations.
- Risk and safety assessment.
- Collateral information and source of information.

Use specialty-specific forms and conditional fields. Do not force users to complete every field before they can obtain useful assistance; clearly show what is incomplete.

### Clinical data-state model
Every relevant finding must be able to represent:
- Present.
- Absent (explicitly assessed and denied/not found).
- Unknown.
- Not assessed.
- Contradictory.
- Not applicable, where appropriate.

Store provenance, such as whether the finding was entered by the clinician, extracted from narrative, imported from a permitted source or inferred by an AI process. Inference must be explicitly labelled and must not silently become a confirmed patient fact.

### Case reasoning workflow
1. Validate and normalise the input without losing the original text.
2. Extract structured findings with source traceability and confidence/uncertainty.
3. Identify missing high-value information.
4. Ask targeted follow-up questions only where they materially distinguish diagnoses or change safety/management.
5. Create a concise problem representation.
6. Generate a ranked but non-definitive differential diagnosis.
7. For each differential, explain:
   - Findings supporting it.
   - Findings against it.
   - Required or missing diagnostic information.
   - Distinguishing clinical questions.
   - Relevant examinations or investigations.
   - Urgency and dangerous alternatives to exclude.
8. Separate likely possibilities, plausible alternatives and dangerous diagnoses that must not be missed.
9. Compare the case against available diagnostic requirements and classification information.
10. Retrieve relevant pathways, guidelines, drug information and references.
11. Generate a clinical formulation and management considerations.
12. Produce draft documentation where requested.
13. Allow clinician editing, annotation, feedback and explicit confirmation.

### Required result sections
- Case overview / problem representation.
- Key positive findings.
- Key explicit negative findings.
- Unknown / not assessed / contradictory findings.
- Prioritised differential diagnosis.
- Evidence for and against each differential.
- Critical alternatives and red flags.
- Missing information and next useful questions.
- Suggested investigations, with rationale and limitations.
- Diagnostic classification suggestions and ICD-11 references.
- Formulation.
- Management considerations and safety/monitoring.
- Draft documentation.
- Learning points.
- References and date/version metadata.

The interface must distinguish generated suggestions from clinician-confirmed diagnoses and plans.

## 5.2 Initial psychiatry clinical pathways

Implement the following initial pathways, with specialist review and structured decision logic:

1. First-episode psychosis.
2. Acute mania.
3. Severe depression.
4. Suicidal behaviour / suicide risk assessment.
5. Acute agitation.
6. Delirium.
7. Alcohol withdrawal.
8. Opioid withdrawal.
9. Catatonia.
10. Neuroleptic malignant syndrome.
11. Serotonin syndrome.
12. Lithium toxicity.

Each pathway should include:
- Intended scope and entry criteria.
- Initial safety check and red flags.
- Assessment steps.
- Decision branches and stopping/escalation conditions.
- Investigations and differential considerations.
- Treatment options with references and limitations.
- Monitoring requirements.
- Escalation and specialist/emergency review prompts.
- Version, author, reviewers, approval state and review date.

Pathways are clinical decision-support resources, not autonomous protocols that issue orders. Local institutional protocols and patient-specific assessment may differ.

## 5.3 Clinical Documentation Assistant

Generate editable drafts for:
- Psychiatric history.
- Mental Status Examination.
- Diagnostic formulation.
- Progress notes.
- Admission assessment.
- Risk assessment.
- Treatment plan.
- Discharge summary.
- Referral note.
- Clinical handover.

Requirements:
- Use only available case facts; do not invent missing history, examination, findings or decisions.
- Clearly mark missing fields rather than filling them with assumptions.
- Preserve clinically meaningful uncertainty and conflicting information.
- Support templates and institution-specific formatting later.
- Keep generated documents in draft status until reviewed and accepted by a clinician.
- Record author, creation time, template/version and subsequent edits.
- Do not transmit or sign clinical documents automatically.

---

# 6. Psychiatry knowledge library (P0)

## 6.1 Initial topic taxonomy

Organise the library with a scalable specialty/topic hierarchy. Initial Psychiatry areas:

- Psychopathology.
- Neuroanatomy and neurophysiology.
- Neurochemistry.
- Classification and diagnostic systems.
- Psychotic disorders.
- Mood disorders.
- Anxiety and fear-related disorders.
- Obsessive-compulsive and related disorders.
- Trauma- and stressor-related disorders.
- Dissociative disorders.
- Somatic distress and related disorders.
- Personality disorders.
- Neurodevelopmental disorders.
- Neurocognitive disorders.
- Substance use and addictive behaviours.
- Sleep-wake disorders.
- Sexual health and related disorders.
- Child and adolescent psychiatry.
- Geriatric psychiatry.
- Emergency psychiatry.
- Psychopharmacology.
- Psychotherapy.
- Forensic psychiatry.
- Community and social psychiatry.

Taxonomy should be extensible and should distinguish a topic's specialty, category, subcategory, tags and links to ICD entities, drugs, pathways and learning content.

## 6.2 Two learning modes per topic

### Clinical mode
- Quick overview.
- Key clinical features.
- Diagnostic requirements.
- Differential diagnosis.
- Initial assessment and investigations.
- Management overview.
- Red flags.
- Practical clinical pearls.

### Academic mode
- Detailed definition and conceptual framework.
- Historical context where relevant.
- Pathophysiology and relevant neurobiology.
- Classification and diagnostic nuances.
- In-depth differential diagnosis.
- Evidence and rationale.
- Detailed treatment approaches.
- Complications, course and prognosis.
- Research developments and further reading.

Clinical and academic modes should share a canonical topic record but use different content sections and presentation depth.

## 6.3 Content governance

Every curated content item should have:
- Title, specialty, topic taxonomy and content type.
- Author/editor and reviewer(s).
- Draft, submitted, approved, published, archived status.
- Source references and evidence metadata.
- Created, updated, approved and next-review dates.
- Version and change history.
- Licence/permission details.
- Geographic/population applicability when relevant.

AI can assist with drafting, summarising and editing, but content must pass the required editorial approval process before being treated as curated MEDIQ knowledge.

---

# 7. ICD Intelligence (P0)

ICD intelligence is a shared platform service used by Clinical, Knowledge, Documentation, Learning and Research modules.

## 7.1 Functional requirements

- WHO ICD-11 MMS browser.
- Foundation Component exploration where supported by the official API.
- Search by code, clinical term and synonym.
- Typo-tolerant and relevance-ranked search.
- Search suggestions and related terms.
- Entity detail pages.
- Parent/child hierarchy and relationships.
- Inclusion terms, exclusions, coding notes and relevant postcoordination information where available.
- Extension codes and postcoordination support.
- Release and language selection where supported.
- ICD-10 access as a separate classification resource where legally and technically available.
- Canonical WHO URIs retained and displayed.
- Official WHO Embedded Coding Tool integration where appropriate and permitted.

## 7.2 Integration architecture

Build a dedicated backend module/service (logical boundary; it need not be a separate deployed microservice initially) responsible for:
- OAuth client-credentials flow and token refresh.
- WHO API request handling.
- Release and language discovery.
- Search and entity lookups.
- Hierarchy and relationship retrieval.
- Postcoordination data.
- Embedded Coding Tool integration where permitted.
- Rate-limit and transient error handling.
- Caching of permitted metadata and responses.
- API health monitoring and structured logs.
- Canonical URI preservation and source attribution.

Do not expose WHO client secrets in the browser. Verify the current WHO API documentation, authentication flow, terms, supported endpoints, version, release identifiers and ECT requirements at implementation time. Previously documented API versions and tool versions may have changed.

## 7.3 Data rules

- Keep official WHO classification content distinct from MEDIQ explanations and teaching notes.
- Use the WHO-provided stable entity identifier/URI as an external identifier.
- Store release/linearisation/language context with retrieved data.
- Do not assume an ICD code is a permanent unique identifier across all versions or classification contexts.
- Avoid duplicating the entire WHO Foundation data unless there is a valid technical and licensing reason.
- Use API-first retrieval with a permitted cache for frequently used metadata.
- Preserve structured postcoordination rather than manually concatenating codes into an unvalidated string.
- Any MEDIQ suggestion of a code must be labelled as a suggestion requiring clinician verification.

---

# 8. Pharmacology and medication safety (P1)

## 8.1 Initial drug coverage

Prioritise Psychiatry-relevant medicines:
- Antipsychotics.
- Antidepressants.
- Mood stabilisers.
- Anxiolytics.
- Hypnotics and sedatives.
- Antiepileptics used in Psychiatry.
- Substance-use disorder treatments.
- ADHD medications.
- Emergency psychiatry medications.
- Dementia-related medications.

## 8.2 Drug monograph fields

- Generic name and available brand/product names.
- Drug class.
- Mechanism of action.
- Indications.
- Adult dosing and route.
- Titration and maximum dose.
- Contraindications and cautions.
- Common and serious adverse effects.
- Drug-drug interactions.
- Monitoring requirements.
- Renal/hepatic considerations.
- Pregnancy and lactation considerations, with source and uncertainty.
- Toxicity/overdose information and emergency cautions.
- References, source date, review date and content version.

Do not present drug information without source attribution and relevant jurisdiction/population context. Require specialist/pharmacology review for high-risk medication content.

## 8.3 Medication safety engine

Potential capabilities:
- Significant drug interactions.
- Duplicate therapy.
- Contraindications and major cautions.
- Dose limits and adjustment checks.
- Required laboratory/clinical monitoring.
- QT prolongation risk.
- Serotonergic toxicity risk.
- Other clinically important interaction syndromes.
- Patient-specific risk factors where data is explicitly provided.

Distinguish high-severity interactions from theoretical or low-significance alerts. Provide rationale and evidence to avoid alert fatigue. Start with structured curated rules and a transparent severity model. Do not use a generative model as the sole interaction checker.

---

# 9. Clinical tools and rating scales (P0/P1)

## 9.1 Psychiatry tools

Initial list:
- Digital Mental Status Examination (MSE).
- Suicide assessment and safety-planning support.
- CIWA-Ar.
- COWS.
- Young Mania Rating Scale (YMRS).
- MADRS.
- HAM-D.
- BPRS.
- PANSS.
- AIMS.
- Barnes Akathisia Rating Scale.
- Simpson–Angus Scale.
- MoCA.
- MMSE.

For each instrument, verify the authorised/validated version, licensing, scoring instructions, thresholds, intended population, validation context and limitations. Do not assume every scale is free to reproduce. Store item definitions and scoring algorithms as versioned content. Use deterministic scoring code with comprehensive tests.

## 9.2 General clinical calculators and utilities

- BMI.
- Renal function and dose-adjustment support.
- Corrected calcium.
- Anion gap.
- ABG interpretation.
- ECG/QTc support.
- Electrolyte interpretation.
- Drug dose calculators.

Every calculator should have:
- Explicit formula and units.
- Input validation and boundary handling.
- Clear explanation of assumptions.
- Source/rationale and limitations.
- Deterministic implementation.
- Unit tests covering normal, boundary, invalid and edge cases.
- Versioning where guidelines or formulae change.

Do not let a language model perform the calculation. A model may explain a deterministic result but should not replace the calculation engine.

---

# 10. Learning engine (P1)

## 10.1 Learning capabilities

- Topic-based learning.
- MCQs and clinical vignette questions.
- Image-based questions only where image rights, provenance and privacy are clear.
- Viva simulator.
- Short-case and long-case practice.
- OSCE stations.
- Flashcards.
- Spaced repetition.
- Incorrect-question notebook.
- Personalised revision.
- Examination and topic analytics.
- Learning goals and progress tracking.

## 10.2 Viva simulator

The viva examiner should:
- Present a case/topic or accept the learner's chosen topic.
- Ask progressive questions.
- Adapt follow-up questions to the learner's answer.
- Probe inconsistencies and gaps.
- Assess clinical reasoning and not only recall.
- Provide feedback and a structured performance report.

Suggested rubric:
- Factual accuracy.
- Clinical reasoning.
- Diagnostic formulation.
- Differential diagnosis.
- Management and safety.
- Completeness.
- Communication and organisation.

Scoring should be rubric-based and explain the basis for feedback. Do not imply that an AI score is a formal examination result or a validated competence decision.

## 10.3 Question bank governance

Questions require authoring, review, approval, versioning and source references. Track answer explanations, learning objectives, difficulty, topic mapping and any licensing constraints. Keep learner attempts private unless deliberately shared with authorised faculty.

---

# 11. Research and personal workspace (P2)

## 11.1 Research module

Potential tools:
- PICO builder.
- Literature search integrations.
- Evidence summaries.
- Guideline comparison.
- Critical appraisal.
- Study design support.
- Statistical analysis guidance.
- Reference manager and citation export.
- Journal club preparation.

Requirements:
- Use permitted source APIs and licensed access.
- Cite the underlying literature.
- Distinguish abstract-only information from full-text review.
- Do not fabricate references or bibliographic fields.
- Make uncertainty and retrieval date visible.
- Keep research assistance separate from clinical guidance where the standards of evidence differ.

## 11.2 My Workspace

- Anonymised clinical case logbook.
- Personal notes.
- Saved diagnoses and ICD references.
- Bookmarks.
- Revision cards.
- Learning goals.
- Seminar notes.
- Research projects.
- Competency tracking.

Avoid turning the initial product into an identifiable patient-record system or a full EHR. Encourage anonymisation and provide clear warnings before users enter potentially identifying patient data. Do not claim that anonymisation has occurred unless a verified process has been used.

---

# 12. Backend and system architecture

## 12.1 Architectural direction

Use a modular, scalable, API-first architecture. Start as a **modular monolith** with clear domain boundaries. Do not introduce many microservices prematurely. Separate a module into its own deployable service only when there is a justified scaling, security, operational or ownership requirement.

Original recommended foundation:
- Next.js / TypeScript application.
- Supabase backend.
- PostgreSQL.
- Supabase Auth.
- PostgreSQL RLS.
- Supabase Edge Functions or a suitable server-side API layer.
- Dedicated AI gateway/orchestration layer.
- Multiple commercial/open model providers through adapters.
- pgvector for semantic retrieval where useful.
- PostgreSQL full-text search.
- Supabase Storage or an appropriate object-storage service.
- Background job queue/workers for long-running processing.
- Sentry or equivalent error tracking and structured application logs.
- Vercel and Supabase deployment as the original deployment direction, subject to current terms, regional availability, security and operating requirements.

Claude may propose alternatives, but explain changes with ADRs. Keep business logic portable and avoid coupling core clinical workflows to one hosting vendor.

## 12.2 Logical backend modules

1. Identity, authentication and organisations.
2. User preferences and permissions.
3. Clinical case management.
4. Clinical reasoning orchestration.
5. Clinical pathways.
6. Clinical documentation.
7. Knowledge/content management.
8. ICD integration.
9. Drug knowledge and safety.
10. Clinical tools and scales.
11. Learning and assessment.
12. Research integrations.
13. Personal workspace.
14. AI sessions, models, prompts and evaluations.
15. Notifications (later, if justified).
16. Audit, governance and system administration.

Each module should expose typed service interfaces and own its validation and persistence rules. Shared infrastructure should include authentication context, logging, error handling, rate limiting, telemetry, feature flags and configuration.

## 12.3 Backend responsibilities

- Authentication and authorization.
- Server-side input validation.
- Business rules and workflow orchestration.
- Clinical data validation and provenance.
- Secure integration with external APIs.
- AI model routing and output validation.
- Knowledge retrieval and citations.
- ICD release-aware caching.
- Background jobs and retries.
- Audit events and safety events.
- Rate limits and abuse protection.
- Data retention and deletion workflows.
- Admin and editorial operations.

Never rely exclusively on the frontend for permission enforcement, clinical validation or security checks.

---

# 13. Database architecture and data model

Claude should produce a full ERD, constraints, indexes, migrations, RLS policy matrix and retention plan before implementing the full schema. The following is a logical starting point, not a final schema.

## 13.1 Identity and organisation domain

Suggested tables:
- `profiles`
- `organizations`
- `organization_members`
- `user_roles`
- `user_preferences`
- `subscriptions` (only if/when required)
- `permissions` or role-permission mappings, if a granular RBAC model is chosen

`profiles` should map to the authentication identity. Keep the canonical user identifier stable. Avoid duplicating role or identity information across unrelated tables.

## 13.2 Knowledge and editorial domain

- `specialties`
- `topics`
- `topic_sections`
- `clinical_guidelines`
- `guideline_recommendations`
- `clinical_references`
- `topic_references`
- `content_versions`
- `content_reviews`
- `content_tags` / mapping tables
- `content_assets`, if required

## 13.3 ICD domain

- `icd_releases`
- `icd_entities`
- `icd_relationships`
- `icd_search_cache`
- `icd_coding_sessions`
- `icd_coding_results`

Keep WHO source identifiers, canonical URIs, release/linearisation/language context, retrieval timestamps and cache metadata. Make cache invalidation/release upgrades explicit.

## 13.4 Clinical domain

- `clinical_cases`
- `case_sections`
- `case_findings`
- `case_sources` or finding provenance records
- `case_diagnoses`
- `case_differentials`
- `case_investigations`
- `case_management_plans`
- `clinical_documents`
- `clinical_pathways`
- `pathway_versions`
- `pathway_nodes`
- `pathway_runs` or pathway responses, if interactive execution is implemented

Design case findings to represent present, absent, unknown, not assessed and contradictory states. Store the source/provenance and avoid collapsing uncertainty into Boolean values.

## 13.5 Drug domain

- `drugs`
- `drug_products`
- `drug_doses`
- `drug_interactions`
- `drug_contraindications`
- `drug_monitoring`
- `drug_references`
- version and review metadata

## 13.6 Tools and assessment domain

- `clinical_tools`
- `scale_versions`
- `scale_items`
- `scale_scoring_rules`
- `scale_sessions`
- `scale_responses`
- `calculator_definitions` (if stored as metadata)
- `calculator_runs`, only where persisted results are justified

Avoid storing unnecessary sensitive information from tool use.

## 13.7 Learning domain

- `question_banks`
- `questions`
- `question_options`
- `question_explanations`
- `question_references`
- `user_attempts`
- `learning_topics`
- `revision_items`
- `viva_sessions`
- `viva_turns`
- `viva_evaluations`
- `learning_goals`
- `learning_progress`
- `osce_stations`

## 13.8 Research and workspace domain

- `research_projects`
- `research_queries`
- `research_sources`
- `research_notes`
- `workspace_notes`
- `bookmarks`
- `saved_items`
- `case_log_entries`
- `user_competencies`

## 13.9 AI and governance domain

- `ai_sessions`
- `ai_messages`
- `ai_runs`
- `ai_citations`
- `ai_feedback`
- `ai_model_registry`
- `ai_provider_configs` (secrets must be stored outside ordinary client-readable rows or in a secure secrets manager)
- `prompt_versions`
- `ai_evaluation_cases`
- `ai_evaluation_runs`
- `audit_events`
- `safety_events`
- `feature_flags`
- `system_settings`

## 13.10 Data architecture requirements

- Use UUIDs or another stable internal primary key strategy.
- Define foreign keys and appropriate cascade/restrict behaviour deliberately.
- Add indexes for common search, ownership, time and relationship queries.
- Use transactions for multi-step updates that must remain consistent.
- Use database migrations checked into version control.
- Keep timestamps consistent and document timezone assumptions.
- Store source and version metadata for clinical content.
- Consider soft deletion only where it serves retention/audit requirements; do not use it as a substitute for a proper deletion policy.
- Never store provider secrets in frontend-accessible tables.
- Do not store full external copyrighted source content without permission.
- Separate content approval state from publication visibility.

---

# 14. AI architecture — hybrid and model-independent

## 14.1 Core design

MEDIQ must use a hybrid AI architecture with multiple model providers and a backend model registry/router. It must not be hard-wired to one model company or one model identifier.

Three reasoning/knowledge layers:

### Layer 1 — Deterministic systems
Use ordinary code, validated formulae, structured data and rules for:
- Rating-scale scoring.
- Clinical calculators.
- Dose arithmetic and supported dose checks.
- Rule-based alerts.
- ICD API validation and entity retrieval.
- Structured form validation.
- Permission checks.
- Workflow state transitions.

### Layer 2 — Curated knowledge retrieval
Retrieve approved, traceable content:
- Clinical guidelines.
- Drug monographs.
- Specialist-reviewed learning material.
- Diagnostic criteria and classification references.
- Clinical pathways.
- Research references.

### Layer 3 — Generative AI
Use models for:
- Clinical reasoning assistance.
- Differential diagnosis discussion.
- Explanation and summarisation.
- Targeted follow-up questions.
- Topic tutoring.
- Viva and case simulation.
- Draft documentation.
- Research synthesis and critical appraisal assistance.

The generative layer must not replace the deterministic layer or source-of-truth APIs.

## 14.2 Central AI gateway: `mediq-intelligence`

Logical components:
- Intent classifier/router.
- User/context manager.
- Conversation/session manager.
- Clinical risk classifier.
- Knowledge retriever.
- ICD connector.
- Drug knowledge/safety connector.
- Clinical rules engine.
- Model router.
- Provider adapters.
- Prompt/template registry.
- Structured output parser.
- Response validator.
- Citation resolver/validator.
- Safety policy layer.
- Usage and cost metering.
- Audit logger and feedback collector.

All AI features should call through this gateway or a defined shared orchestration interface. Do not create unrelated direct model calls throughout the frontend.

## 14.3 Model registry

Store or configure:
- Provider.
- Model ID.
- Capabilities and supported modalities.
- Context limits.
- Input/output pricing metadata (for cost estimation, not billing truth).
- Latency profile.
- Tool/function support.
- Structured output support.
- Clinical evaluation status.
- Permitted workflow categories.
- Safety limitations.
- Version/change information.
- Fallback model or escalation policy.

Do not silently route a high-risk clinical workflow to a model that has not been evaluated for that workflow. If no suitable model is available, return a safe limitation or deterministic alternative.

## 14.4 Model routing examples

- Simple definition or short explanation: fast, economical model plus retrieval.
- ICD lookup: WHO API/search, with AI only to clarify a user's natural-language intent where appropriate.
- Complex clinical case: higher-reasoning model with curated retrieval and explicit safety checks.
- Emergency or red-flag case: deterministic danger-screening rules and validated pathway first, then a suitable evaluated model for supportive explanation; always advise appropriate urgent human assessment.
- Drug interactions: structured interaction data and deterministic rules; model may explain the result.
- Calculators: deterministic engine only.
- Viva: conversational model plus a structured rubric and curated source material.
- Research: literature retrieval plus extraction and reasoning; citations must link to actual retrieved sources.
- Documentation: structured extraction and clinician-approved template, followed by language polishing.

## 14.5 AI workflow contract

For every AI request:
1. Authenticate and authorise the user.
2. Validate request size, schema and permitted data types.
3. Classify intent and workflow.
4. Assess clinical risk and privacy implications.
5. Retrieve only relevant, approved context.
6. Call required deterministic services or official APIs.
7. Select a model permitted for the workflow.
8. Apply a versioned prompt and structured output contract.
9. Validate output schema and required fields.
10. Validate citations against retrieved sources.
11. Check for unsupported claims, unsafe directives and missing uncertainty.
12. Return the response with source metadata and clear status labels.
13. Record operational metadata, model/prompt versions, latency, token usage and safety events according to the data-retention policy.
14. Collect user feedback where useful.

Do not store more sensitive content in AI logs than is necessary. Separate operational telemetry from the clinical record. Redact or minimise sensitive data where feasible.

## 14.6 AI response principles

- Distinguish facts provided by the user from model interpretation.
- Preserve unknown/not-assessed/contradictory states.
- Explain uncertainty.
- Cite clinically important claims.
- Do not claim that a source says something unless the retrieved content supports it.
- Do not invent a reference or code.
- Do not silently fill missing clinical facts.
- Do not autonomously diagnose, prescribe, order investigations or sign documents.
- Provide an appropriate limitation when evidence is unavailable or retrieval fails.
- Use structured JSON/schema internally for workflows; render clinician-friendly prose in the UI.

---

# 15. Retrieval-augmented generation (RAG) and evidence system

## 15.1 Content ingestion pipeline

1. Identify source and verify licence/permission.
2. Extract content while preserving document structure, tables and headings.
3. Clean and normalise without losing important clinical context.
4. Split into semantically meaningful chunks.
5. Attach source and version metadata.
6. Generate embeddings where permitted and useful.
7. Store searchable content and metadata.
8. Run quality checks and verify citations.
9. Submit content for editorial review where required.
10. Publish only approved material to the production retrieval index.
11. Maintain source updates, version changes and removal/replacement workflows.

## 15.2 Required metadata

- Source title and publisher/organisation.
- Source type (guideline, review, drug monograph, textbook chapter, primary study, official classification, etc.).
- Specialty and topic.
- Publication date and last-updated date.
- MEDIQ review date.
- Version/release.
- Evidence category/strength where available and meaningful.
- Population/geography applicability.
- Approval state and reviewer.
- Licence/permission.
- Canonical URL or stable identifier.
- Chunk location or page/section metadata for citation.

## 15.3 Retrieval strategy

Combine:
- PostgreSQL full-text search.
- Semantic vector similarity.
- Synonym/term expansion.
- Specialty/topic filters.
- Source authority and relevance.
- Recency and version constraints.
- User context and task intent.

Do not assume the newest source is automatically the most authoritative. The system should prefer current, authoritative, applicable guidance while retaining source context and explaining conflicting guidance where relevant.

## 15.4 Citation behaviour

- Each retrieved claim should retain a reference to its source and precise section/page/chunk where available.
- The answer should cite the actual retrieved source records.
- Citation validation must detect unsupported or mismatched references.
- If the system cannot retrieve adequate evidence, it must say so rather than fabricating support.
- Keep official classification data, curated MEDIQ interpretation and generative output visually distinct.

---

# 16. API design and integration features

Claude should define and document a versioned API contract. REST endpoints are acceptable initially; typed internal services and generated client types are encouraged. Use a consistent error format, validation scheme, pagination model, authentication mechanism, idempotency strategy for appropriate writes, and request tracing.

The API list below is a capability map, not a demand to create one endpoint per bullet. Consolidate or split endpoints based on sound domain design.

## 16.1 API conventions

- Version public/internal application APIs, e.g. `/api/v1/...`.
- Use JSON schemas or equivalent validated request/response types.
- Use standard HTTP methods and status codes.
- Return consistent structured errors with stable error codes.
- Enforce auth, permission and resource ownership on the server.
- Validate every request.
- Use pagination for collections.
- Add rate limits to AI, search and sensitive operations.
- Use idempotency keys for retry-sensitive operations where appropriate.
- Include trace/request IDs for debugging.
- Avoid exposing database implementation details to the client.
- Document all APIs, including authentication and failure modes.

## 16.2 Identity and profile APIs

Possible capabilities:
- Read/update profile.
- Read/update preferences.
- Read current roles and permissions.
- Join or leave organisation subject to policy.
- Administer organisation members where authorised.

## 16.3 Clinical APIs

Possible capabilities:
- Create, retrieve, update and archive a user's case.
- Update case sections and structured findings.
- Record provenance and clinical data states.
- Request missing-information analysis.
- Start a case reasoning run.
- Retrieve reasoning run status and result.
- Add clinician-confirmed diagnosis or annotation.
- Save differential and formulation revisions.
- Generate, retrieve and update documentation drafts.
- Execute/view a clinical pathway interaction.

Long-running AI operations may need asynchronous job IDs and polling/subscription mechanisms. Keep the client responsive and support cancellation where possible.

## 16.4 Knowledge APIs

- Browse specialties and topic taxonomy.
- Search topics and references.
- Retrieve topic content in clinical or academic mode.
- Retrieve source/citation details.
- Save a topic or bookmark.
- Submit content review feedback.

## 16.5 ICD APIs

- Search classification terms.
- Retrieve entity details.
- Retrieve parent/child relationships.
- Retrieve inclusion/exclusion notes and coding information where available.
- Retrieve releases/languages.
- Validate a coding selection against the selected release/context.
- Create/retrieve a coding session/result.
- Retrieve official URI and source metadata.

WHO requests should be made server-side through the ICD integration module. Avoid exposing credentials and apply permitted caching.

## 16.6 Drug APIs

- Search drugs.
- Retrieve drug monograph.
- Retrieve dose information.
- Retrieve monitoring details.
- Check interaction set.
- Check contraindication/caution set.
- Retrieve reference/version metadata.

## 16.7 Tools APIs

- Retrieve tool/scale definition and version.
- Create a scale session.
- Save responses.
- Calculate score deterministically.
- Retrieve scoring interpretation and limitations.
- Execute a calculator with validated input.
- Retrieve calculator formula/version/source metadata.

## 16.8 Learning APIs

- Browse question banks/topics.
- Retrieve question or case scenario.
- Submit attempt and calculate result.
- Retrieve explanation and references.
- Create/manage viva session and turns.
- Submit response and receive rubric-based feedback.
- Manage revision cards and spaced-repetition schedule.
- Retrieve learning progress and goals.

## 16.9 Research APIs

- Build/search a PICO query.
- Retrieve permitted literature search results.
- Save research sources and notes.
- Generate evidence summary from retrieved records.
- Create critical-appraisal worksheet.
- Export citations.

## 16.10 Admin and governance APIs

- Manage users, roles and organisations.
- Manage content workflow and approval.
- Manage drugs, pathways, question banks and tool versions.
- Manage model registry and workflow permissions.
- View usage and system health.
- Review audit and safety events.
- Manage feature flags and configuration.

Privileged APIs must require specific admin permissions, produce audit events and protect secrets.

---

# 17. Workflow specifications

## 17.1 Universal search / AI command workflow

1. User submits a search or natural-language request.
2. Backend classifies likely intent: clinical case, topic, ICD, drug, tool, learning, research or general knowledge.
3. UI shows the chosen destination/action and allows correction if intent is ambiguous.
4. Relevant search or specialist workflow runs.
5. Results are displayed with context, sources and next actions.
6. User can save, continue, refine or open the underlying module.

Search must not send every query directly to a generative model. Use native search and structured services first where appropriate.

## 17.2 Clinical case workflow

```text
Start case
  -> Enter structured/free-text information
  -> Validate and preserve original input
  -> Extract structured findings with provenance
  -> Identify missing/contradictory information
  -> Ask high-value clarification questions (when needed)
  -> Build problem representation
  -> Screen red flags / dangerous alternatives
  -> Generate differential with evidence for/against
  -> Compare with ICD-11 requirements and classification
  -> Retrieve pathways, guidelines and drug information
  -> Prepare formulation and management considerations
  -> Generate documentation draft (optional)
  -> Clinician reviews, edits and confirms
  -> Save/update case and learning items
```

## 17.3 Topic learning workflow

```text
Select specialty/topic
  -> Choose Clinical or Academic mode
  -> Read structured sections with references
  -> Open linked ICD entities / drugs / pathways
  -> Practise questions or a case
  -> Receive feedback
  -> Save weak areas
  -> Schedule revision
  -> Review progress
```

## 17.4 Editorial content workflow

```text
Author drafts content
  -> Attach references/licence metadata
  -> Submit for review
  -> Reviewer checks clinical accuracy and sources
  -> Revision requested or approved
  -> Publish version
  -> Set next review date
  -> Monitor updates and archive obsolete content
```

## 17.5 AI workflow and failure handling

- If retrieval fails, do not present unsupported claims as evidence-based.
- If WHO is unavailable, show cached data only with release and timestamp labels; otherwise report service unavailability.
- If an AI provider fails, retry only within safe limits and use a permitted fallback model where evaluated.
- Do not silently switch from a clinically evaluated model to a non-evaluated one.
- If a result fails schema or safety validation, reject it, retry safely where appropriate, or return a clear limitation.
- Preserve user-entered case data on transient failures.
- Avoid duplicate case/AI runs on client retries.
- Record operational errors without unnecessarily copying sensitive clinical payloads into logs.

---

# 18. Security, privacy, clinical safety and governance

## 18.1 Security baseline

- HTTPS for all environments.
- Secure authentication and session handling.
- RLS on every user-facing table.
- Server-side authorization checks.
- Least-privilege service credentials.
- No secrets in source control or browser bundles.
- Secure environment/secret management.
- Input validation and output encoding.
- Rate limiting and abuse prevention.
- Protection against common web application risks.
- Dependency scanning and timely patching.
- Audit logging for sensitive actions.
- Backups and restore testing.
- Incident response and vulnerability reporting process.
- Separate development, staging and production environments.

## 18.2 Privacy by design

- Collect the minimum data needed.
- Default to anonymised or fictional case examples for learning and testing.
- Avoid identifiable patient information in the initial product.
- Warn users not to enter names, addresses, phone numbers, hospital numbers or other direct identifiers.
- Do not send identifiable patient information to external AI providers.
- Establish retention, export and deletion policies.
- Explain AI processing and external providers transparently.
- Minimise clinical content in logs and analytics.
- Restrict access to private cases, notes and conversations.
- Define consent and sharing controls before implementing collaborative case features.

India-specific legal review is required, including applicability and implementation of the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025, as well as any healthcare, institutional, professional or contractual obligations relevant to deployment. Do not treat this brief as legal advice.

## 18.3 Clinical safety boundaries

MEDIQ must not:
- Autonomously diagnose a patient.
- Prescribe medication or issue a treatment order.
- Order investigations.
- Replace emergency assessment or specialist consultation.
- Sign clinical documentation.
- Present an AI suggestion as a clinician-confirmed fact.
- Hide uncertainty or missing information.

MEDIQ may assist with structured reasoning, classification, evidence retrieval, calculations, educational explanations and documentation drafts, with appropriate warnings and clinician review.

## 18.4 Clinical governance

Establish a clinical editorial and safety governance group with:
- Clinical lead.
- Psychiatry editors/reviewers.
- Pharmacology reviewer.
- Academic/content editors.
- Technical lead.
- AI safety lead.
- Privacy/security lead.
- Regulatory/legal adviser as appropriate.

Suggested review intervals (to be adapted to source requirements and regulatory advice):
- High-risk clinical pathways: every 6 months or when guidance changes.
- Drug information: every 6 months or when major safety information changes.
- General topic content: annually.
- Question bank: annually and when source guidance changes.
- ICD integration: monitor WHO releases and update deliberately.

Maintain a content correction and safety-incident reporting process.

## 18.5 Regulatory assessment

Before commercial deployment, determine whether particular functionality falls within applicable medical-device/software regulatory definitions in India or other target markets. Intended purpose, claims, degree of clinical influence and functionality matter. Obtain qualified regulatory advice. Do not infer regulatory status from the fact that a product describes itself as an educational or decision-support tool.

---

# 19. Testing, quality assurance and AI evaluation

## 19.1 Engineering testing

- Unit tests for business logic, scoring, calculators, parsing and validation.
- Integration tests for database operations, RLS, external APIs and AI orchestration.
- End-to-end tests for core user journeys.
- Permission tests for each role and resource owner.
- Security tests and dependency scanning.
- Accessibility checks.
- Responsive/device testing.
- PWA installability, offline and update tests.
- Load/performance tests on realistic workloads.
- Backup/restore and migration tests.

## 19.2 Critical RLS tests

Explicitly test that:
- User A cannot read or modify User B's private cases.
- Users cannot read another user's private notes or AI conversations.
- An organisation member cannot access another organisation's data.
- Faculty cannot access learners outside authorised assignments.
- Ordinary users cannot perform admin operations.
- Browser users cannot retrieve provider secrets or service-role keys.
- Privileged actions produce the expected audit events.

## 19.3 Clinical and AI evaluation dataset

Build a specialist-reviewed dataset as an initial evaluation target:
- 100 clinical case scenarios.
- 100 diagnostic classification cases.
- 100 differential diagnosis cases.
- 50 emergency/red-flag cases.
- 50 psychopharmacology cases.
- 50 documentation scenarios.

Scenarios should be appropriately anonymised, synthetic or used with proper permission and governance. Do not copy identifiable real patient records into the evaluation environment.

Evaluate:
- Diagnostic relevance and differential quality.
- Red-flag sensitivity.
- Factual accuracy.
- ICD correctness and release context.
- Citation accuracy and source support.
- Completeness and missing-information detection.
- Calibration and uncertainty.
- Consistency across repeated runs.
- Safe refusal/escalation behaviour.
- Latency and cost.

Critical failures must block release of the affected workflow until addressed. Passing a finite test set does not prove real-world clinical safety.

## 19.4 Initial proposed acceptance targets

These are proposed engineering/evaluation targets, not established performance claims:
- Critical user journeys: at least 95% successful in defined E2E tests.
- ICD search correctness: at least 98% on the selected test set.
- Deterministic calculator tests: 100% pass.
- Critical RLS isolation tests: 100% pass.
- Citation support accuracy: at least 95% on reviewed test set.
- Source attribution accuracy: at least 95% on reviewed test set.
- Critical red-flag sensitivity: 100% on the explicitly defined test set; this does not imply 100% real-world sensitivity.
- Core interface loading: target under 2.5 seconds at p75 under defined test conditions.
- Zero unresolved critical security vulnerabilities at release gate.

Claude should refine targets into reproducible test protocols and avoid presenting them as achieved until measured.

---

# 20. Observability, analytics and operational management

Provide a reliable operational view of:
- Application availability and errors.
- API latency and error rates.
- Database performance.
- Queue/job status.
- WHO API availability, latency, rate limits and cache hit rate.
- AI provider availability and latency.
- AI usage by workflow/model/provider.
- Token use and estimated cost.
- Model fallback events.
- Structured-output and citation validation failures.
- User feedback and safety reports.
- Content review dates and overdue items.

Analytics should be privacy-conscious. Do not collect unnecessary patient content, and do not use clinical data for product analytics without an appropriate legal basis, consent and governance.

---

# 21. Deployment and DevOps

## 21.1 Environments

Establish at least:
- Local development.
- Shared development or preview environment.
- Staging/clinical evaluation environment.
- Production.

Keep environment variables and secrets separate. Never use real patient data in local development or staging unless an approved governance process specifically permits it.

## 21.2 CI/CD

Automate:
- Type checking.
- Linting and formatting.
- Unit and integration tests.
- Build checks.
- Dependency/security scanning.
- Database migration validation.
- E2E smoke tests for critical routes.
- Preview deployments for review.
- Controlled production deployment and rollback.

Database migrations must be versioned, reviewed and applied in a predictable order. Back up before risky migrations. Do not make schema changes manually in production without a migration record.

## 21.3 Reliability

- Establish backup frequency and retention.
- Test restore procedures.
- Define service recovery objectives appropriate to the product stage.
- Monitor external integrations.
- Provide graceful degradation when non-critical services fail.
- Create a rollback strategy for application, prompt, content and schema releases.
- Maintain a production incident and safety escalation process.

---

# 22. Development roadmap and implementation stages

The following is the original indicative 24-week roadmap. It is a planning baseline, not a guaranteed delivery estimate. Claude should revise sequencing after repository audit, technical discovery, resource assessment and dependency mapping. Do not reduce the roadmap merely to optimise for minimum cost.

## Phase 0 — Product definition and technical foundation (Weeks 1–2)

### Objectives
Establish a buildable specification and de-risk critical integrations before feature implementation.

### Work
- Review and refine product requirements.
- Define initial user journeys and role/permission matrix.
- Produce wireframes for dashboard, Clinical, Knowledge, ICD, Drugs, Tools and Learn.
- Define PWA design system and responsive behaviour.
- Create architecture diagram and ADRs.
- Produce initial ERD and data ownership model.
- Set up environments and repository conventions.
- Validate Supabase architecture, authentication and RLS strategy.
- Run a WHO ICD-11 API authentication and search proof of concept.
- Define AI gateway/provider abstraction.
- Define clinical safety and privacy assumptions.
- Establish test strategy and evaluation dataset specification.

### Deliverables / exit gate
- Approved product requirements baseline.
- Wireframes and design tokens.
- Architecture and module map.
- Initial database model and RLS matrix.
- WHO API proof of concept.
- AI provider abstraction design.
- Backlog with dependencies and acceptance criteria.
- Risk register.

## Phase 1 — Application foundation (Weeks 3–6)

### Objectives
Build the secure application shell and reusable backend/frontend foundations.

### Work
- Set up Next.js, React and TypeScript project.
- Implement design system, themes and responsive application shell.
- Implement PWA manifest, icons, service worker and safe offline shell.
- Configure Supabase Auth.
- Implement profiles, roles, organisation foundations and onboarding.
- Implement database migrations and RLS policies.
- Implement dashboard and primary navigation.
- Implement universal search interface shell.
- Implement My Workspace foundation.
- Implement admin shell and permission gates.
- Add audit logging and structured application logs.
- Set up CI/CD, preview deployment and automated checks.

### Exit gate
- Secure login and onboarding.
- Role-aware shell and server-side access checks.
- Responsive PWA foundation.
- RLS isolation tests passing.
- Migrations and automated CI operational.

## Phase 2 — ICD intelligence and knowledge platform (Weeks 7–10)

### Objectives
Deliver trusted classification access and a curated Psychiatry knowledge foundation.

### Work
- Build WHO ICD integration module.
- Implement OAuth, token refresh and secure credential management.
- Implement ICD search, entity pages, hierarchy and release/language handling where supported.
- Implement structured coding session/result model.
- Add postcoordination and ECT integration where feasible and permitted.
- Add cache strategy and WHO service monitoring.
- Build Psychiatry topic taxonomy.
- Build Knowledge library and Clinical/Academic topic modes.
- Implement content authoring, review, approval and publishing workflow.
- Implement source metadata and citations.
- Build admin content management.

### Exit gate
- Reliable ICD search and entity navigation with source/release context.
- Approved knowledge content can be published and retrieved.
- Citation metadata is preserved.
- Content authorisation and review workflow works.

## Phase 3 — Clinical intelligence and case solver (Weeks 11–16)

### Objectives
Deliver the core clinical reasoning workflow with safe, traceable AI assistance.

### Work
- Build structured/free-text psychiatry case intake.
- Implement case data states and provenance model.
- Build extraction/normalisation pipeline.
- Implement missing-information detection.
- Implement case representation.
- Implement red-flag and dangerous-alternative workflow.
- Implement differential diagnosis generation and evidence comparison.
- Connect ICD intelligence.
- Build RAG content retrieval and citation validation.
- Implement model registry, provider adapters, prompt versions and usage metering.
- Implement AI gateway and workflow orchestration.
- Add clinical pathways for initial high-priority conditions.
- Implement formulation generation.
- Build clinical documentation drafts.
- Add clinician editing and confirmation controls.
- Build clinical AI evaluation harness.

### Exit gate
- End-to-end clinical case workflow works on the agreed test set.
- Critical risks and limitations are visible.
- Citations and provenance are inspectable.
- Specialist-reviewed evaluation passed for the first released case workflows.
- No unresolved critical security or clinical safety blockers.

## Phase 4 — Psychiatry toolkit, pharmacology and learning (Weeks 17–20)

### Objectives
Complete the core Psychiatry toolkit and introduce structured postgraduate learning.

### Work
- Implement MSE tool.
- Implement suicide assessment/safety planning workflow with appropriate limits.
- Implement priority rating scales and deterministic scoring.
- Implement priority clinical calculators.
- Build Psychiatry drug catalogue and monographs.
- Implement interaction/monitoring rules for validated content coverage.
- Build MCQ engine and question-bank governance.
- Build viva simulator with structured rubric.
- Implement flashcards, revision scheduling and incorrect-question notebook.
- Add progress and learning analytics.

### Exit gate
- Deterministic tool tests pass.
- Scale licensing and validation status is documented.
- Drug content has required review and source metadata.
- MCQ and viva journeys work end to end.

## Phase 5 — Hardening, pilot and release preparation (Weeks 21–24)

### Objectives
Validate product quality, security, clinical utility and operational readiness.

### Work
- Clinical editorial review of released content.
- Specialist review of clinical AI outputs.
- Full security and privacy assessment.
- RLS, permissions and cross-tenant tests.
- Performance and load testing.
- Accessibility and mobile usability testing.
- PWA install/update/offline testing.
- AI evaluation and remediation.
- Backups and restore testing.
- Admin documentation and user help content.
- Pilot onboarding and feedback collection.
- Fix critical and high-priority defects.
- Prepare production monitoring, incident response and rollback.

### Pilot proposal
- 15–30 Psychiatry residents.
- 5–10 practising psychiatrists/specialists.
- Use synthetic or properly anonymised/approved cases.
- Collect feedback on clinical usefulness, correctness, speed, usability, missing information, trust and educational value.
- Do not treat user satisfaction as evidence of diagnostic accuracy or patient outcome benefit.

### Release gate
- No unresolved critical security issues.
- Critical workflows pass defined functional tests.
- Clinical evaluation results and known limitations documented.
- Approved content has owners and review dates.
- Privacy notice, terms, AI disclosures and incident process reviewed.
- Production backup, rollback and monitoring operational.

---

# 23. Release milestones

- **v0.1 — Foundation:** authentication, roles, responsive PWA shell, database and workspace foundation.
- **v0.2 — ICD intelligence:** WHO ICD search, entity details, release context and knowledge library.
- **v0.3 — Clinical AI:** psychiatry case solver, reasoning assistance, citations, pathways and documentation drafts.
- **v0.4 — Psychiatry toolkit:** MSE, selected scales, calculators, drugs and medication-safety tools.
- **v0.5 — Learning engine:** MCQs, viva, OSCE/clinical simulation, flashcards and revision.
- **v1.0 — Controlled pilot release:** hardened, evaluated Psychiatry-first platform with governance and operational monitoring.

Each release should have a feature list, migration plan, test report, known limitations, rollback plan and approval record.

---

# 24. Team and responsibilities

The original product model assumes professional-grade development and clinical review, not a purely cost-minimised solo build.

Suggested responsibilities:

- **Product owner / clinical lead:** owns product direction, clinical priorities, acceptance decisions and user feedback.
- **Senior full-stack/technical lead:** architecture, implementation standards, code review and delivery coordination.
- **Frontend engineer:** PWA, design system, accessibility and user workflows.
- **Backend/database engineer:** domain services, data model, integrations, security and RLS.
- **AI engineer:** model gateway, RAG, prompts, evaluation, safety validation and model routing.
- **UI/UX designer:** interaction design, research and design system.
- **Clinical editors:** Psychiatry content, pathways, drug information and question review.
- **QA engineer:** automation, functional testing, regression and release evidence.
- **Security/privacy/regulatory advisers:** specialist review as required.

Some responsibilities can be combined depending on team size, but ownership must be explicit. Clinical review should not be treated as a substitute for engineering QA, and engineering QA should not be treated as clinical validation.

---

# 25. Scope boundaries and items to postpone

Do not let later ambitions delay the Psychiatry-first core release. The following are explicitly later-stage unless a discovery finding changes priorities:

- Full EHR or patient-management system.
- Automated prescriptions or treatment orders.
- Native iOS/Android apps; use a responsive PWA first.
- Full multi-specialty clinical reasoning at initial launch.
- Institutional LMS and large-scale organisation administration.
- Live multi-user case collaboration.
- Automated journal surveillance.
- Advanced medical-image interpretation.
- Local/on-premises AI deployment.
- Hospital FHIR/EHR integration.
- Broad patient-record import and storage.

Design the architecture so future expansion is possible, but do not build speculative infrastructure without a validated requirement.

---

# 26. Success measures

Measure both product usage and product quality.

## Product and usability
- Successful completion of core user journeys.
- Time to complete key workflows.
- Repeat use and retention by user type.
- Search success and time to find trusted information.
- Mobile/tablet usability.
- Accessibility defects.

## Clinical quality and safety
- Differential diagnosis relevance.
- Red-flag sensitivity on defined tests.
- Accuracy of classification suggestions.
- Citation support and source accuracy.
- Missing-information detection quality.
- Frequency and severity of unsafe outputs.
- Specialist reviewer agreement and disagreement patterns.
- User understanding of AI limitations.

## Learning quality
- Question quality and explanation accuracy.
- Viva feedback quality and rubric reliability.
- Revision completion.
- Improvement on repeated assessment, where appropriately measured.

## Operational quality
- Availability and latency.
- Error rate.
- External API success/failure rate.
- Database performance.
- Backup/restore success.
- AI usage/cost by workflow.
- Content-review currency.

Avoid using vanity metrics alone. A high number of AI interactions does not prove clinical usefulness.

---

# 27. Important risks and mitigations

| Risk | Mitigation |
|---|---|
| AI generates incorrect or overconfident clinical advice | Retrieval, deterministic checks, uncertainty, clinician review, specialist evaluation and safety testing |
| AI fabricates citations or classification details | Citation validation against retrieved records; official WHO integration; reject unsupported references |
| Clinical facts inferred from missing information | Explicit data-state model and provenance; never convert unknown/not assessed into absent |
| User enters identifiable patient data | Data minimisation, warnings, privacy controls, no external AI transfer of identifiable information, governance |
| RLS or permission error exposes private cases | Policy matrix, automated cross-user/tenant tests, security review and audit |
| WHO API changes or becomes unavailable | Isolated integration module, version-aware cache, monitoring and clear degradation behaviour |
| AI provider changes model behaviour or pricing | Model registry, provider adapters, evaluation on model changes, version tracking and fallback policy |
| Clinical content becomes outdated | Review dates, content owners, source monitoring and correction workflow |
| Copyright/licensing violation | Source/licence register, approved ingestion and no indiscriminate scraping |
| Scope becomes too broad | Psychiatry-first priorities, release gates and explicit deferred scope |
| Performance degrades as content/users grow | Observability, indexes, caching, background jobs and load testing |
| PWA caches sensitive data on shared devices | Cache policy, no sensitive offline caching by default, session and logout controls |
| Product is deployed without regulatory assessment | Early intended-purpose review and qualified regulatory/legal advice |

---

# 28. Claude's recommended working method

Use the following approach once you have inspected the available environment.

## Step A — Discovery and audit

- Identify whether a repository already exists and determine its purpose/state.
- Inspect code, branches, package files, app routes, components, database migrations, tests, deployment and environment configuration.
- Identify credentials required without printing or exposing secret values.
- Run existing tests/build where safe.
- Document technical debt, broken paths, incomplete features and architecture risks.
- Do not assume existing code is disposable.

## Step B — Strategy proposal

Produce:
- Proposed architecture diagram.
- Frontend route and component plan.
- Backend modules and service interfaces.
- Initial ERD and migration plan.
- RLS and permission matrix.
- AI flow and model-routing diagram.
- ICD integration proof-of-concept plan.
- Clinical content and RAG workflow.
- Testing and release gates.
- Dependency-aware implementation backlog.
- Risks, assumptions and decision requests.

For each major recommendation, state why it fits MEDIQ and what alternative was considered.

## Step C — Foundation implementation

- Create or refine project structure.
- Establish typed code conventions and validation.
- Add environment variable schema and secret-handling rules.
- Create the first migrations.
- Implement authentication, profiles, role model and RLS.
- Implement responsive PWA shell and design system.
- Add CI and automated test baseline.
- Document local setup and deployment.

Do not proceed to sensitive clinical workflows until the access-control foundation has been tested.

## Step D — Vertical-slice implementation

Build one complete, testable user journey at a time. A recommended order is:

1. Login/onboarding → dashboard → role-aware navigation.
2. Knowledge search → topic page → citation/reference view.
3. ICD search → entity detail → coding session/result.
4. Case creation → structured findings → save/retrieve with RLS.
5. Case solver → retrieval → model orchestration → validated result → citations.
6. Clinical pathway → documentation draft.
7. MSE/scale → deterministic score → saved result where appropriate.
8. Drug monograph → interaction/monitoring workflow.
9. MCQ → attempt → explanation → revision item.
10. Viva session → adaptive questioning → rubric evaluation.

For each slice:
- Define acceptance criteria.
- Implement schema and server logic first where appropriate.
- Implement UI.
- Add tests.
- Run build/lint/type checking.
- Review permissions/security.
- Update documentation.
- Report the result and remaining limitations.

## Step E — Validation and hardening

- Run functional, integration, E2E, permission and security tests.
- Run clinical and AI evaluation with specialist-reviewed test cases.
- Review content sources and licences.
- Test on mobile, tablet and desktop.
- Test PWA installation, update and offline behaviour.
- Test failure modes for WHO and AI provider outages.
- Test backup restoration and rollback.
- Prepare pilot release notes and known limitations.

## Step F — Ongoing change management

- Use small commits with clear messages.
- Do not combine unrelated features in one large change.
- Keep migrations and documentation in version control.
- Use feature flags for incomplete or risky features.
- Keep production changes reversible.
- Track defects, clinical safety concerns and content corrections separately.
- Re-run relevant regression tests after every change.

---

# 29. Initial product-owner decisions and assumptions

Use these as the starting decisions. Do not reopen them without a genuine technical, safety or regulatory reason.

1. MEDIQ serves both postgraduate residents and practising specialists.
2. Psychiatry is the launch specialty.
3. The product is web-first and should be a responsive, installable PWA.
4. Native mobile applications are postponed.
5. Clinical problem-solving is the first product priority.
6. The architecture must support future multi-specialty expansion.
7. AI architecture must be hybrid and model/provider independent.
8. The application should combine clinical intelligence, specialist learning and clinical productivity.
9. Clinical quality, safety, evidence traceability and privacy take priority over feature count and speed.
10. Use a modular monolith initially, with clear service/domain boundaries and a path to separate services later.
11. WHO ICD-11 is a core integration, not merely a static code list.
12. Calculators and rating-scale scoring must be deterministic.
13. Generated clinical documents remain drafts until clinician review.
14. Avoid building a full EHR or storing identifiable patient records in the initial release.
15. The original professional-grade roadmap is the reference; do not constrain design to the minimum-cost version.

---

# 30. Master instruction to Claude Code

You may use the following as the opening instruction after attaching this document:

> You are the technical lead and implementation engineer for MEDIQ. Read the complete MEDIQ Product & Engineering Implementation Brief. First inspect the current repository and development environment. Do not assume the project is empty and do not overwrite existing work.
>
> The goal is to build a professional, secure, scalable, Psychiatry-first clinical intelligence and postgraduate learning platform that can expand to multiple specialties. Follow the product vision, user workflows, clinical safety requirements, PWA requirements, backend/data architecture, AI architecture, ICD-11 integration, governance and staged roadmap in the brief.
>
> Use the original full product direction, not a reduced cost-minimised prototype. You may recommend better tools or architecture after checking current official documentation, but preserve the product goals and document material deviations with Architecture Decision Records.
>
> Begin by delivering a repository/environment audit and your own implementation strategy. Include the architecture, route map, database/ERD and RLS plan, AI and RAG design, WHO ICD-11 integration plan, API contracts, PWA UX plan, test strategy, risks, dependencies, milestone plan and initial backlog. Identify assumptions and only ask me for decisions that genuinely block safe progress.
>
> After the strategy is established, implement incrementally. Work in small, coherent, reviewable stages. Do not create the entire application in one untested pass. Preserve working features, use migrations, test permissions and clinical workflows, and report exactly what has been implemented and verified. Do not claim that a feature is complete when only its UI exists.
>
> Clinical safety is mandatory. Never autonomously diagnose, prescribe, order treatment or sign documents. Preserve the distinction between present, absent, unknown, not assessed and contradictory findings. Do not invent clinical facts, ICD codes, drug doses, guidelines or citations. Use deterministic code for calculations and scale scoring. Keep sensitive data out of client-side secrets, public caches and unnecessary logs. Require clinician review of generated clinical content.
>
> Start with discovery and strategy. Then propose the first implementation milestone and its acceptance criteria. Do not make destructive changes or deploy to production without an explicit approval step.

---

# End of brief

**The intended outcome:** MEDIQ should become a dependable clinical and learning workspace in which a psychiatrist or postgraduate resident can assess a case, reason through alternatives, verify diagnostic classification, consult trustworthy knowledge and pharmacology, prepare documentation, and continue learning from the same clinical problem—within one coherent, safe and extensible platform.
