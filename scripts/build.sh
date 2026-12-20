#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
(cd frontend && npm ci && npm run build)
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
xcodegen generate
mkdir -p out
args=(-project AppleseumLab.xcodeproj -scheme AppleseumLab -configuration Release -derivedDataPath .build)
xcodebuild "${args[@]}" -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
xcodebuild "${args[@]}" -destination 'generic/platform=iOS Simulator' ONLY_ACTIVE_ARCH=NO build
app=AppleseumLab.app
products=.build/Build/Products
for platform in iphoneos iphonesimulator; do
  path="$products/Release-$platform/$app"
  test -x "$path/AppleseumLab"
  test -f "$path/dist/index.html"
  plutil -lint "$path/Info.plist"
done
mkdir -p .build/Payload
ditto "$products/Release-iphoneos/$app" ".build/Payload/$app"
ditto -c -k --keepParent --norsrc .build/Payload out/AppleseumLab-unsigned.ipa
ditto -c -k --keepParent --norsrc "$products/Release-iphonesimulator/$app" out/AppleseumLab-simulator.zip
cp App/AppleseumLab.entitlements out/
(cd out && unzip -tq AppleseumLab-unsigned.ipa && unzip -tq AppleseumLab-simulator.zip && shasum -a 256 *.zip *.ipa > SHA256SUMS)
