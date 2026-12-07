Pod::Spec.new do |s|
  s.name           = 'ReceiptOcr'
  s.version        = '1.0.0'
  s.summary        = 'Reads a receipt photo on the phone with Apple Vision'
  s.license        = 'MIT'
  s.author         = 'wya'
  s.homepage       = 'https://wya.expo.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'Vision'
  s.source_files   = '**/*.{h,m,swift}'
end
