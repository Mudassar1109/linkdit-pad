-- Additive TypoDocs Pro entitlements. Existing plans, subscriptions and grants are preserved.
insert into public.entitlements (key, description) values
  ('history.enabled', 'Document version history, snapshots, preview and restore'),
  ('documents.compare', 'Side-by-side document comparison and change highlighting'),
  ('templates.premium', 'Access to the complete professional template library'),
  ('workspace.multiple', 'Create and manage multiple workspaces'),
  ('batch.enabled', 'Batch document operations and processing'),
  ('analytics.advanced', 'Advanced writing and document analytics'),
  ('knowledge_graph.enabled', 'Visual document relationships and backlinks'),
  ('export.advanced', 'Advanced document export and layout controls'),
  ('editor.advanced_search', 'Advanced search and replace controls'),
  ('themes.vip', 'Access to premium TypoDocs workspace themes')
on conflict (key) do update set description = excluded.description;

insert into public.plan_entitlements (plan_key, entitlement_key)
select 'pro', e.key
from public.entitlements e
where e.key in (
  'history.enabled',
  'documents.compare',
  'templates.premium',
  'workspace.multiple',
  'batch.enabled',
  'analytics.advanced',
  'knowledge_graph.enabled',
  'export.advanced',
  'editor.advanced_search',
  'themes.vip'
)
on conflict (plan_key, entitlement_key) do nothing;
