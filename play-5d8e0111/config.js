// PIXL DROP — landing page settings.
// Change these values; you don't need to touch the rest of the code.
window.PIXL_CONFIG = {
  // Launch moment (your local time). Format: YYYY-MM-DDTHH:MM:SS
  launchDate: "2027-01-25T18:00:00",

  // The day the daily reveals start (one new sprite unlocks each day).
  revealsStart: "2026-12-01T00:00:00",

  // Supabase project (Project Settings → API Keys). Use the PUBLISHABLE key (starts with
  // "sb_publishable_"); it is designed to be public and the database only lets it call
  // join_waitlist(). NEVER put a secret key ("sb_secret_…" or service_role) here.
  // While these are empty the form runs in PREVIEW MODE and tells visitors nothing is saved.
  supabaseUrl: "https://zhvwlrmtaaqaapbqcinm.supabase.co",   // pixldrop-test (DEVELOPMENT project)
  supabasePublishableKey: "sb_publishable_ISHgRmnlAyynPe8vTI1GMg_NKCARHvb",

  // Founding Artist Pass (Experiment 1). A Stripe Payment Link.
  // "test" = Stripe test mode (no real money). Switch to a LIVE link + "live" only after Danny approves.
  // The button stays OFF unless foundingPassEnabled is true AND the link type matches the mode
  // (test mode needs a test_ link). A LIVE link additionally needs the foundingPassLiveApproved switch set to true,
  // which only Danny may set. The published website build (make_site.py) always forces all of this off.
  foundingPassEnabled: false,
  foundingPassMode: "disabled",          // "disabled" | "test" | "live"
  foundingPassLiveApproved: false,
  foundingPassLink: "",

  // Social links — paste your real profile URLs once the accounts exist.
  socials: {
    tiktok: "",
    youtube: "",
    instagram: "",
    x: "",
    discord: ""
  }
};
