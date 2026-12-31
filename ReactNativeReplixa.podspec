require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "ReactNativeReplixa"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = { :type => "MIT", :file => "LICENSE" }
  s.authors      = { "Replixa FZE" => "support@replixa.io" }

  s.platforms    = { :ios => "16.0" }
  s.source       = { :git => "https://github.com/replixaio/react-native-replixa.git", :tag => s.version.to_s }

  s.source_files = "ios/**/*.{h,m,mm,swift}"
  # The headers import C++; keeping them private keeps the Swift module clean.
  s.private_header_files = "ios/**/*.h"
  s.swift_version = "5.9"
  s.pod_target_xcconfig = { "DEFINES_MODULE" => "YES" }

  # The native SDK is not on the CocoaPods trunk (it is read-only), so the app's
  # Podfile must say where to get it. See "iOS setup" in the README.
  s.dependency "Replixa", "~> 1.0"

  install_modules_dependencies(s)
end
