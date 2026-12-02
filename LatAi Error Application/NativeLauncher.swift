import Cocoa
import WebKit
import UniformTypeIdentifiers

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var serverProcess: Process?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let configuration = WKWebViewConfiguration()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = true
        configuration.userContentController.add(self, name: "saveFile")
        configuration.userContentController.add(self, name: "applyUpdate")
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1440, height: 920),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Launch Proto Errors"
        window.minSize = NSSize(width: 900, height: 620)
        window.isReleasedWhenClosed = false
        window.collectionBehavior = [.managed, .fullScreenPrimary]
        window.center()
        window.contentView = webView
        window.makeKeyAndOrderFront(nil)
        window.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)

        let contentURL = Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/app/index.html")
        if FileManager.default.fileExists(atPath: contentURL.path) {
            webView.loadFileURL(contentURL, allowingReadAccessTo: contentURL.deletingLastPathComponent())
        } else {
            webView.loadHTMLString("<h1>Launch Proto Errors</h1><p>Bundled interface files are missing.</p>", baseURL: nil)
        }

        startBundledPythonServer()
        loadBundledServerAfterStart(attempt: 0)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
            self?.showPendingUpdateChangelog()
        }
        checkForAutomaticUpdate()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        if url.scheme == "http" || url.scheme == "https" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = true
        panel.canChooseFiles = true
        panel.begin { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "applyUpdate" {
            checkForAutomaticUpdate()
            return
        }
        guard message.name == "saveFile", let payload = message.body as? [String: Any], let text = payload["text"] as? String else { return }
        let suggestedName = payload["filename"] as? String ?? "launch.textproto"
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedName
        panel.allowedContentTypes = [.plainText]
        panel.begin { response in
            guard response == .OK, let url = panel.url else { return }
            do {
                try text.write(to: url, atomically: true, encoding: .utf8)
                DispatchQueue.main.async { self.webView.evaluateJavaScript("document.querySelector('#footerStatus').textContent = 'File changes saved to disk';") }
            } catch {
                DispatchQueue.main.async { self.webView.evaluateJavaScript("document.querySelector('#footerStatus').textContent = 'Save failed: \\(error.localizedDescription.replacingOccurrences(of: \"'\", with: \"\\\\'\"))';") }
            }
        }
    }

    func applyNativeUpdate() {
        checkForAutomaticUpdate()
    }

    private func startBundledPythonServer() {
        let resources = Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/app")
        let serverURL = resources.appendingPathComponent("server.py")
        guard FileManager.default.fileExists(atPath: serverURL.path) else { return }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        process.arguments = [serverURL.path]
        process.currentDirectoryURL = resources
        let bundledVersion = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.0.0"
        process.environment = ProcessInfo.processInfo.environment.merging([
            "LATAI_REPO_ROOT": resources.path,
            "APP_VERSION": bundledVersion,
            "CURRENT_APP_PATH": Bundle.main.bundleURL.path,
            "APP_PID": String(ProcessInfo.processInfo.processIdentifier)
        ]) { _, new in new }
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        do {
            try process.run()
            serverProcess = process
        } catch {
            return
        }
    }

    private func loadBundledServerAfterStart(attempt: Int) {
        guard attempt < 8 else { return }
        let task = URLSession.shared.dataTask(with: URL(string: "http://127.0.0.1:8080/updates/status")!) { [weak self] _, response, _ in
            guard let http = response as? HTTPURLResponse else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self?.loadBundledServerAfterStart(attempt: attempt + 1)
                }
                return
            }
            guard http.statusCode == 200 else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self?.loadBundledServerAfterStart(attempt: attempt + 1)
                }
                return
            }
            DispatchQueue.main.async {
                if let serverURL = URL(string: "http://127.0.0.1:8080/index.html") {
                    self?.webView.load(URLRequest(url: serverURL))
                }
            }
        }
        task.resume()
    }

    private func checkForAutomaticUpdate() {
        let latestURL = URL(string: "https://github.com/kfugedi-LatAI/LatAI-Log-Application/releases/latest")!
        URLSession.shared.dataTask(with: latestURL) { [weak self] _, response, error in
            guard error == nil,
                  let httpResponse = response as? HTTPURLResponse,
                  (200...299).contains(httpResponse.statusCode),
                  let finalURL = httpResponse.url,
                  let latestTag = finalURL.pathComponents.last,
                  latestTag.hasPrefix("v") else { return }
            let latestVersion = String(latestTag.dropFirst())
            let currentVersion = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
            guard self?.compareVersions(latestVersion, currentVersion) == .orderedDescending else { return }
            let downloadURL = URL(string: "https://github.com/kfugedi-LatAI/LatAI-Log-Application/releases/download/\(latestTag)/LatAI-Log-Application-macOS.zip")!
            self?.downloadAndInstallUpdate(from: downloadURL, fromVersion: currentVersion, toVersion: latestVersion)
        }.resume()
    }

    private func compareVersions(_ first: String, _ second: String) -> ComparisonResult {
        let a = first.split(separator: ".").compactMap { Int($0) }
        let b = second.split(separator: ".").compactMap { Int($0) }
        for index in 0..<max(a.count, b.count) {
            let left = index < a.count ? a[index] : 0
            let right = index < b.count ? b[index] : 0
            if left != right { return left > right ? .orderedDescending : .orderedAscending }
        }
        return .orderedSame
    }

    private func downloadAndInstallUpdate(from downloadURL: URL, fromVersion: String, toVersion: String) {
        URLSession.shared.downloadTask(with: downloadURL) { [weak self] temporaryURL, _, error in
            guard error == nil, let temporaryURL = temporaryURL,
                  let self = self else { return }
            let tempDirectory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            do {
                try FileManager.default.createDirectory(at: tempDirectory, withIntermediateDirectories: true)
                let unzip = Process()
                unzip.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
                unzip.arguments = ["-x", "-k", temporaryURL.path, tempDirectory.path]
                try unzip.run()
                unzip.waitUntilExit()
                guard unzip.terminationStatus == 0 else { return }

                let enumerator = FileManager.default.enumerator(at: tempDirectory, includingPropertiesForKeys: nil)
                var newAppURL: URL?
                while let url = enumerator?.nextObject() as? URL {
                    if url.pathExtension == "app" { newAppURL = url; break }
                }
                guard let newAppURL = newAppURL else { return }

                let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                    .appendingPathComponent("Launch Proto Errors", isDirectory: true)
                try FileManager.default.createDirectory(at: support, withIntermediateDirectories: true)
                let changelogURL = newAppURL.appendingPathComponent("Contents/Resources/app/CHANGELOG.md")
                let changelog = (try? String(contentsOf: changelogURL, encoding: .utf8)) ?? "The application was updated successfully."
                let marker = try JSONSerialization.data(withJSONObject: ["from": fromVersion, "to": toVersion, "changelog": changelog], options: [.prettyPrinted])
                try marker.write(to: support.appendingPathComponent("pending-update.json"))

                let currentApp = Bundle.main.bundleURL
                let pid = ProcessInfo.processInfo.processIdentifier
                let scriptURL = tempDirectory.appendingPathComponent("replace-and-launch.sh")
                let backup = "\(currentApp.path).backup-\(UUID().uuidString)"
                let script = "#!/bin/bash\nwhile kill -0 \(pid) 2>/dev/null; do sleep 0.2; done\nrm -rf '\(backup)'\nmv '\(currentApp.path)' '\(backup)'\nmv '\(newAppURL.path)' '\(currentApp.path)'\nrm -rf '\(backup)'\nopen '\(currentApp.path)'\n"
                try script.write(to: scriptURL, atomically: true, encoding: .utf8)
                try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: scriptURL.path)
                let launcher = Process()
                launcher.executableURL = URL(fileURLWithPath: "/bin/bash")
                launcher.arguments = [scriptURL.path]
                try launcher.run()
                DispatchQueue.main.async { NSApp.terminate(nil) }
            } catch {
                return
            }
        }.resume()
    }

    private func showPendingUpdateChangelog() {
        let support = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("Launch Proto Errors", isDirectory: true)
        guard let markerURL = support?.appendingPathComponent("pending-update.json") else { return }
        guard let data = try? Data(contentsOf: markerURL),
              let pending = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        let changelog = pending["changelog"] as? String ?? "The application was updated successfully."
        let from = pending["from"] as? String ?? "unknown"
        let to = pending["to"] as? String ?? "unknown"
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = "Launch Proto Errors updated to v\(to)"
        alert.informativeText = "Updated from v\(from).\n\n\(changelog)"
        alert.addButton(withTitle: "View application")
        alert.runModal()
        try? FileManager.default.removeItem(at: markerURL)
    }
}

@main
struct NativeLauncher {
    static func main() {
        let application = NSApplication.shared
        let delegate = AppDelegate()
        application.delegate = delegate
        application.setActivationPolicy(.regular)
        application.run()
    }
}
