# stackd-widgets

The app's side of the iPhone widgets (PRD 1.7.0, decisions 191 to 195).
`src/widgets.js` reaches it as `Capacitor.Plugins.Widgets`.

The widgets themselves are in `widgets/ios`: a separate small program that
cannot run the app's code. The two share an App Group,
`group.com.eugeniocalva.stackd`: the app writes one file with what the widgets
show, and a circle tapped in a widget waits there until the app opens.

It is a `file:` dependency in the root `package.json`; `npx cap sync ios` adds
it to the Podfile. `scripts/ios/add-widgets.rb` adds the widgets to the iPhone
project, which is made afresh on every build. Nothing is sent anywhere.
