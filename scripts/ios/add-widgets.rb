# Adds the widgets (widgets/ios) to the iPhone project, which `npx cap add ios`
# makes afresh on every build: a second target, embedded in the app, and the
# App Group both share (PRD 1.7.0 §19.3). Run from the repository's root,
# after `npx cap sync ios`:  ruby scripts/ios/add-widgets.rb
require 'xcodeproj'

APP_ID = 'com.eugeniocalva.stackd'
GROUP = "group.#{APP_ID}"
MIN_IOS = '17.0' # buttons inside a widget

path = 'ios/App/App.xcodeproj'
project = Xcodeproj::Project.open(path)
app = project.targets.find { |t| t.name == 'App' } or abort '::error::the iPhone project has no App target'
abort '::error::the widgets are already in the project' if project.targets.any? { |t| t.name == 'Widgets' }

widgets = project.new_target(:app_extension, 'Widgets', :ios, MIN_IOS, nil, :swift)
folder = project.main_group.new_group('Widgets', '../../widgets/ios')
sources = Dir['widgets/ios/*.swift'].sort.map { |f| folder.new_file(File.basename(f)) }
abort '::error::widgets/ios has no Swift files' if sources.empty?
widgets.add_file_references(sources)

widgets.build_configurations.each do |c|
  c.build_settings.merge!(
    'PRODUCT_BUNDLE_IDENTIFIER' => "#{APP_ID}.widgets",
    'PRODUCT_NAME' => '$(TARGET_NAME)',
    'INFOPLIST_FILE' => '../../widgets/ios/Info.plist',
    'GENERATE_INFOPLIST_FILE' => 'NO',
    'CODE_SIGN_ENTITLEMENTS' => '../../widgets/ios/Widgets.entitlements',
    'CODE_SIGN_STYLE' => 'Automatic',
    'IPHONEOS_DEPLOYMENT_TARGET' => MIN_IOS,
    'TARGETED_DEVICE_FAMILY' => '1',
    'SWIFT_VERSION' => '5.0',
    'APPLICATION_EXTENSION_API_ONLY' => 'YES',
    'SKIP_INSTALL' => 'YES',
    'MARKETING_VERSION' => '1.0',
    'CURRENT_PROJECT_VERSION' => '1',
    'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  )
end

app.add_dependency(widgets)
embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
embed.add_file_reference(widgets.product_reference).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

# the app's half of the App Group
file = 'ios/App/App/App.entitlements'
rights = File.exist?(file) ? Xcodeproj::Plist.read_from_path(file) : {}
rights['com.apple.security.application-groups'] = [GROUP]
Xcodeproj::Plist.write_to_path(rights, file)
app.build_configurations.each { |c| c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements' }

project.save
puts "added the widgets: #{sources.map(&:path).join(', ')}"
