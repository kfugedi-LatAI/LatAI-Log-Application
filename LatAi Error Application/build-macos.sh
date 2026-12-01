#!/bin/bash
set -euo pipefail

APP_NAME="Launch application"
APP_DIR="$APP_NAME.app"
EXECUTABLE_NAME="LaunchApplication"
BUNDLE_IDENTIFIER="com.latai.launchapplication"
SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SOURCE_DIR/.." && pwd)"
BUILD_DIR="$PROJECT_ROOT/dist"
STAGING_DIR="$PROJECT_ROOT/.build/macos"
APP_BUNDLE="$STAGING_DIR/$APP_DIR"
APP_VERSION="${APP_VERSION:-1.0.7}"

mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources/app"
mkdir -p "$BUILD_DIR"
rm -rf "$STAGING_DIR"
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources/app"

cp -f "$SOURCE_DIR/index.html" "$APP_BUNDLE/Contents/Resources/app/index.html"
cp -f "$SOURCE_DIR/styles.css" "$APP_BUNDLE/Contents/Resources/app/styles.css"
cp -f "$SOURCE_DIR/app.js" "$APP_BUNDLE/Contents/Resources/app/app.js"
cp -f "$SOURCE_DIR/server.py" "$APP_BUNDLE/Contents/Resources/app/server.py"
cp -f "$PROJECT_ROOT/CHANGELOG.md" "$APP_BUNDLE/Contents/Resources/app/CHANGELOG.md"
cp -f "$SOURCE_DIR/AppIcon.png" "$APP_BUNDLE/Contents/Resources/app/AppIcon.png"
cp -f "$SOURCE_DIR/AppIcon.png" "$APP_BUNDLE/Contents/Resources/AppIcon.png"

cat > "$APP_BUNDLE/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleDisplayName</key><string>$APP_NAME</string>
<key>CFBundleExecutable</key><string>$EXECUTABLE_NAME</string>
<key>CFBundleIdentifier</key><string>$BUNDLE_IDENTIFIER</string>
<key>CFBundleName</key><string>$APP_NAME</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$APP_VERSION</string>
<key>CFBundleVersion</key><string>${APP_VERSION//[^0-9]/}</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>CFBundleIconFile</key><string>AppIcon.png</string>
</dict></plist>
EOF

swiftc "$SOURCE_DIR/NativeLauncher.swift" -o "$APP_BUNDLE/Contents/MacOS/$EXECUTABLE_NAME"

cd "$BUILD_DIR"
rm -f "LatAI-Log-Application-macOS.zip"
zip -qry "LatAI-Log-Application-macOS.zip" -r "$APP_BUNDLE"

echo "Built $APP_NAME v$APP_VERSION"
echo "$BUILD_DIR/LatAI-Log-Application-macOS.zip"
