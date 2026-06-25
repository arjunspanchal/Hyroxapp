// Centralized feature flags.

// Strava API moved behind a paid subscription (June 2026). The integration is
// fully built (server OAuth + import + post, client connect UI). This flag
// gates the client surfaces. ON while testing via the pre-cutover app (230152,
// which retains API access). Flip to false to fully park the Strava UI.
export const STRAVA_ENABLED = true;
