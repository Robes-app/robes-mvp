Pod::Spec.new do |s|
  s.name           = 'RobesStorefront'
  s.version        = '1.0.0'
  s.summary        = 'Reads the country of her App Store account.'
  s.description    = 'Wraps StoreKit 2 Storefront.current so her home country can start from her App Store.'
  s.license        = 'UNLICENSED'
  s.author         = 'Robes'
  s.homepage       = 'https://www.byrobes.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,swift}'
end
