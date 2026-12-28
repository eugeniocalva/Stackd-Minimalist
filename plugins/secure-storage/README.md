# stackd-secure-storage

Stack'd's own Keychain plugin for the iPhone app (PRD 1.7.0, decision 144).
`src/secure.js` reaches it as `Capacitor.Plugins.SecureStorage` with
`get({ key })`, `set({ key, value })` and `remove({ key })`.

It holds the account's session token and the app lock's PIN check, as
generic-password items under the service `com.eugeniocalva.stackd.secure`:
this app only, after the first unlock, this device only, never in iCloud
Keychain. No outside code touches the token.

It is a `file:` dependency in the root `package.json`; `npx cap sync ios`
adds it to the Podfile, and `.github/workflows/ios-testflight.yml` stops the
build if it is missing. There is no web or Android part: on the web the
session is a cookie the page cannot read, and the Windows app keeps its token
in Windows Credential Manager.
