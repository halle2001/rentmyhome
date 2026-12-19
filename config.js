// Settings for the Rent My Home backend (Supabase).
// Leave SUPABASE_URL empty to run in demo mode: homes are then saved only on this device and guest links only open here.
// The publishable (anon) key is meant to be public: access is controlled by the row-level security rules in supabase/schema.sql.
// Never put the secret key (sb_secret_... / service_role) here.
export const SUPABASE_URL = "";
export const SUPABASE_ANON_KEY = "";

// Show "Continue with Google" on the sign-in page (needs Google set up in Supabase, see docs/supabase-setup.md).
export const GOOGLE_SIGNIN = false;

// Shown in the privacy text as the contact for questions about personal data. Leave empty to hide.
export const PRIVACY_CONTACT = "";
