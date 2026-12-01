# Apple signing and notarization

Ad-hoc signing does not allow macOS to recognize the app as a known developer. It may still show an “damaged” or “cannot be verified” warning.

Add these GitHub Actions repository secrets:

- `MACOS_CERTIFICATE_BASE64` — Developer ID Application `.p12` certificate, base64 encoded
- `MACOS_CERTIFICATE_PASSWORD` — password used for the `.p12`
- `MACOS_SIGNING_IDENTITY` — for example `Developer ID Application: Company Name (TEAMID)`
- `APPLE_ID` — Apple developer account email
- `APPLE_APP_PASSWORD` — app-specific password
- `APPLE_TEAM_ID` — Apple developer team ID

The workflow will then:

1. Import the Developer ID certificate.
2. Sign the app and embedded executable.
3. Submit the ZIP to Apple notary service.
4. Publish the notarized ZIP as the GitHub release asset.

Until notarization is configured, users can explicitly allow the downloaded app in **System Settings → Privacy & Security** or remove quarantine as documented in `INSTALL-MACOS.md`. These actions do not make the app malware-free; they only authorize a downloaded local app.
