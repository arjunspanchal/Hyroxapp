// Config plugin — removes the `aps-environment` entitlement.
//
// Arcus uses expo-notifications for LOCAL notifications only (on-device
// scheduled workout reminders). Local notifications do NOT require the
// push-notification entitlement — only *remote* push does.
//
// Left unstripped, the push entitlement forces the iOS build to need a
// push-enabled provisioning profile + an APNs key. Generating the APNs
// key requires interactive Apple-ID auth (which, on this team setup,
// can't resolve), so the build fails with:
//   "provisioning profile ... doesn't include the aps-environment entitlement".
//
// This plugin runs LAST (after expo-notifications) and deletes the
// entitlement, so the App Store build succeeds with a standard profile.
// Re-introduce proper remote push in a later release once an APNs key
// is in place.
const { withEntitlementsPlist } = require('@expo/config-plugins');

module.exports = function stripApsEntitlement(config) {
  return withEntitlementsPlist(config, (cfg) => {
    if (cfg.modResults && 'aps-environment' in cfg.modResults) {
      delete cfg.modResults['aps-environment'];
    }
    return cfg;
  });
};
