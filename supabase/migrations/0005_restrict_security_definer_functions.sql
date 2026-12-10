-- Keep internal SECURITY DEFINER helpers and the scheduled notification job
-- out of reach of anonymous and authenticated PostgREST callers.
REVOKE ALL ON FUNCTION public.write_audit_log(TEXT, TEXT, TEXT, JSONB, JSONB)
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.generate_term_notifications()
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.generate_term_notifications() TO service_role;
