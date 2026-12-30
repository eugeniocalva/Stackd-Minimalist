# stackd-device-auth

The iPhone half of the app lock (PRD 1.7.0 decision 155). `src/deviceauth.js`
reaches it as `Capacitor.Plugins.DeviceAuth`:

- `status()` → `{ ready, kind }`: `ready` is false on a phone without a
  passcode; `kind` is `face`, `touch` or `passcode`.
- `ask({ reason })` → `{ result }`: `ok`, `cancelled`, or `unavailable` when
  the phone has no passcode.

iOS shows its own prompt and falls back to the passcode by itself. The plugin
never sees a face, a finger or a code, stores nothing and logs nothing.
`NSFaceIDUsageDescription` is written by `.github/workflows/ios-testflight.yml`:
without it iOS stops the app at the first Face ID prompt.
