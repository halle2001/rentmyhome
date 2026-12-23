// Settings for the Rent My Home backend (Neon). See docs/neon-setup.md.
// Leave NEON_DATA_API_URL empty to run in demo mode: homes are then saved only on this device and guest links only open here.
// Only public addresses go here. The database password and storage keys are secrets set in Cloudflare (the Worker), never here.

// Neon → your project → Data API → the "REST API" address, e.g. https://ep-xxx.apirest.eu-central-1.aws.neon.tech/neondb/rest/v1
export const NEON_DATA_API_URL = "https://ep-raspy-morning-bh0qwntp.apirest.c-10.eu-central-1.aws.neon.tech/neondb/rest/v1";

// Show "Continue with Google" on the sign-in page for hosts. Neon Auth handles Google; before real users, replace
// Neon's shared Google keys with your own (docs/neon-setup.md, "Google sign-in").
export const GOOGLE_SIGNIN = true;

// Shown in the privacy text as the contact for questions about personal data. Leave empty to hide.
export const PRIVACY_CONTACT = "";
