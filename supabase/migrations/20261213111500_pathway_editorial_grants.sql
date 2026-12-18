-- Allow MFA-verified faculty editors (content.edit) to revise clinical pathway
-- protocol details, linked ICD-11 entities and citation metadata while a pathway
-- remains in 'draft' or 'submitted' state. Existing RLS policy
-- clinical_pathways_editor_update enforces content.edit (aal2) and blocks edits
-- once published/approved/archived; status, reviewer_id and timestamps stay locked.

grant update (
  red_flags,
  decision_branches,
  investigations,
  management_options,
  linked_icd_entities,
  references_meta
) on public.clinical_pathways to authenticated;
