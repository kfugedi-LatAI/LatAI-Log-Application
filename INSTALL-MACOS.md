# macOS installation

1. Download `LatAI-Log-Application-macOS.zip` from the GitHub release.
2. Open Finder and extract the ZIP.
3. Drag `Launch application.app` to your Applications folder or Desktop.
4. Open it from Finder.

If macOS reports that the downloaded app is damaged or cannot be verified, remove the download quarantine attribute:

```bash
xattr -dr com.apple.quarantine "/Applications/Launch application.app"
```

Or, if it is on the Desktop:

```bash
xattr -dr com.apple.quarantine "$HOME/Desktop/Launch application.app"
```

Then open the app again. Quarantine removal is for the downloaded app after verifying the GitHub release source.
