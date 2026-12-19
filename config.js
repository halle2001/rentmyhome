// Settings for the Rent My Home backend (Supabase).
// Leave SUPABASE_URL empty to run in demo mode: homes are then saved only on this device and guest links only open here.
// The app shares the Embla Labs Supabase project with Embla Golf: its tables are in the schema `rentmyhome`
// and its files in the bucket `rentmyhome-media` (see docs/supabase-setup.md).
// The publishable key is meant to be public: access is controlled by the row-level security rules in supabase/schema.sql.
// Never put the secret key (sb_secret_... / service_role) here.
export const SUPABASE_URL = "https://jnwfjbwffucicleocejk.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_lIKWcQthOVn_ez49JEUXtg_6m8IjRjb";
export const DB_SCHEMA = "rentmyhome";
export const MEDIA_BUCKET = "rentmyhome-media";

// Show "Continue with Google" on the sign-in page. Google is set up in the shared project, but its consent screen
// shows the Embla Golf name; turn on when that is fine (see docs/supabase-setup.md).
export const GOOGLE_SIGNIN = false;

// Shown in the privacy text as the contact for questions about personal data. Leave empty to hide.
export const PRIVACY_CONTACT = "egginfo@emblalabs.com";
