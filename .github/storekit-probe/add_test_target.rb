# Adds the purchase tests to THIS CHECKOUT's Xcode project, on the runner only.
# The committed project, the one that is signed, carries no test target.
# Usage: ruby add_test_target.rb <App.xcodeproj> <probe dir>
require 'xcodeproj'

project = Xcodeproj::Project.open(ARGV[0])
probe = File.expand_path(ARGV[1])
app = project.targets.find { |t| t.name == 'App' } or abort 'no App target'

tests = project.new_target(:unit_test_bundle, 'StoreKitProbe', :ios, '17.0')
group = project.main_group.new_group('StoreKitProbe', probe, :absolute)
tests.add_file_references([group.new_file('StoreKitPluginTests.swift')])
tests.add_resources([group.new_file('Pro.storekit')])
tests.add_system_framework('StoreKitTest')
tests.add_dependency(app)
tests.build_configurations.each do |config|
  config.build_settings.merge!(
    'PRODUCT_NAME' => '$(TARGET_NAME)',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.scanaction.app.storekitprobe',
    'SWIFT_VERSION' => '5.0',
    'TEST_HOST' => '$(BUILT_PRODUCTS_DIR)/App.app/App',
    'BUNDLE_LOADER' => '$(TEST_HOST)'
  )
end
project.save

scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(app, tests, launch_target: true)
scheme.save_as(ARGV[0], 'StoreKitProbe', true)
puts "targets: #{project.targets.map(&:name).join(', ')}"
