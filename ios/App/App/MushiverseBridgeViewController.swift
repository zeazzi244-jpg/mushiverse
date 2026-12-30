import Capacitor
import SwiftUI
import UIKit
import WebKit
import Security
import AVFAudio

final class MushiverseBridgeViewController: CAPBridgeViewController {
    private weak var viewportScrollView: UIScrollView?
    private var viewportResetButton: UIButton?
    private var viewportZoomObservation: NSKeyValueObservation?

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        // Keep Capacitor's existing permanent WebKit data store across binary updates.
        // Do not clear website data or switch to a non-persistent store.
        if !configuration.websiteDataStore.isPersistent {
            configuration.websiteDataStore = WKWebsiteDataStore.default()
        }
        return configuration
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(MushiverseCoinPlugin())
        bridge?.registerPluginInstance(MushiverseHapticsPlugin())
        bridge?.registerPluginInstance(MushiverseBattleMusicPlugin())
        bridge?.registerPluginInstance(MushiverseScreenMusicPlugin())
        bridge?.registerPluginInstance(MushiverseKuromuVoicePlugin())
        bridge?.registerPluginInstance(MushiverseAuthStoragePlugin())
        if let scrollView = webView?.scrollView {
            installViewportRecovery(on: scrollView)
        }
    }

    // Capacitor normally disables WKWebView's pinch recognizer when
    // ios.zoomEnabled is absent. Keep pinch accessible in both directions.
    // A native control outside WebKit's scrolling content also stays on-screen
    // when the scaled HTML viewport or a modal no longer fits the device.
    private func installViewportRecovery(on scrollView: UIScrollView) {
        guard viewportResetButton == nil else { return }
        viewportScrollView = scrollView
        let button = UIButton(type: .system)
        button.translatesAutoresizingMaskIntoConstraints = false
        button.setTitle("1×", for: .normal)
        button.setTitleColor(.white, for: .normal)
        button.titleLabel?.font = .boldSystemFont(ofSize: 16)
        button.backgroundColor = UIColor(red: 0.08, green: 0.20, blue: 0.15, alpha: 0.96)
        button.layer.cornerRadius = 12
        button.layer.borderWidth = 1
        button.layer.borderColor = UIColor(red: 0.84, green: 0.72, blue: 0.39, alpha: 1).cgColor
        button.accessibilityIdentifier = "mvViewportReset"
        let lang = String((Locale.preferredLanguages.first ?? "en").prefix(2))
        let labels = ["ja":"画面の拡大を戻す", "en":"Reset page zoom", "ko":"화면 확대 초기화",
                      "zh":"还原页面大小", "es":"Restablecer zoom de página", "fr":"Réinitialiser le zoom", "de":"Seitenzoom zurücksetzen"]
        button.accessibilityLabel = labels[lang] ?? labels["en"]
        button.isHidden = true
        button.addTarget(self, action: #selector(resetPageZoom), for: .touchUpInside)
        view.addSubview(button)
        NSLayoutConstraint.activate([
            button.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            button.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -8),
            button.widthAnchor.constraint(equalToConstant: 48),
            button.heightAnchor.constraint(equalToConstant: 48)
        ])
        viewportResetButton = button

        // Observe, but never replace WebKit's UIScrollView delegate or disable
        // its built-in pinch recognizer. The gesture callback also covers the
        // end of a pinch when WKWebView may settle its scale after a callback.
        viewportZoomObservation = scrollView.observe(\.zoomScale, options: [.initial, .new]) { [weak self] _, _ in
            DispatchQueue.main.async { self?.refreshViewportRecovery() }
        }
        scrollView.pinchGestureRecognizer?.addTarget(self, action: #selector(viewportPinchChanged(_:)))
    }

    @objc private func viewportPinchChanged(_ recognizer: UIPinchGestureRecognizer) {
        refreshViewportRecovery()
        if recognizer.state == .ended || recognizer.state == .cancelled {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in self?.refreshViewportRecovery() }
        }
    }

    private func refreshViewportRecovery() {
        guard let scrollView = viewportScrollView, let button = viewportResetButton else { return }
        let visible = scrollView.zoomScale > scrollView.minimumZoomScale + 0.02
        if visible && button.isHidden { view.bringSubviewToFront(button) }
        button.isHidden = !visible
    }

    @objc private func resetPageZoom() {
        guard let scrollView = viewportScrollView else { return }
        scrollView.setZoomScale(scrollView.minimumZoomScale, animated: false)
        refreshViewportRecovery()
        DispatchQueue.main.async { [weak self] in self?.refreshViewportRecovery() }
    }
}

@objc(MushiverseCoinPlugin)
final class MushiverseCoinPlugin: CAPPlugin, CAPBridgedPlugin, UIAdaptivePresentationControllerDelegate {
    let identifier = "MushiverseCoinPlugin"
    let jsName = "MushiverseCoins"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openShop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "closeShop", returnType: CAPPluginReturnPromise)
    ]
    private weak var shop: UIViewController?
    private var store: MushiverseCoinStore?

    @objc func openShop(_ call: CAPPluginCall) {
        guard call.getBool("kidMode") == false else {
            call.reject("キッズモードではショップを利用できません")
            return
        }
        guard let token = call.getString("accessToken"), !token.isEmpty,
              let account = call.getString("userID"), let uuid = UUID(uuidString: account) else {
            call.reject("ログインが必要です")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self, let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil else {
                call.reject("ショップを開けませんでした")
                return
            }
            let store = MushiverseCoinStore(
                creditEndpoint: URL(string: "https://jhowxtdemlsmetcwhekr.supabase.co/functions/v1/credit-apple-gacha-coins")!,
                accessToken: { token }, appAccountToken: { uuid }
            )
            self.store = store
            let content = NavigationView {
                ScrollView { MushiverseCoinShopView(store: store, purchasesEnabled: MushiverseCoinStore.purchasesEnabled) }
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button(MushiverseCoinShopView.localized("戻る", "Back")) { self.dismissShop() }
                        }
                    }
            }
            let controller = UIHostingController(rootView: content.navigationViewStyle(.stack))
            self.shop = controller
            controller.presentationController?.delegate = self
            presenter.present(controller, animated: true) {
                controller.presentationController?.delegate = self
                call.resolve()
            }
        }
    }

    @MainActor private func dismissShop() {
        guard store != nil else { return }
        store?.stop()
        store = nil
        let presented = shop
        shop = nil
        if let presented, presented.presentingViewController != nil {
            presented.dismiss(animated: true) { [weak self] in
                self?.notifyListeners("shopClosed", data: [:])
            }
        } else {
            notifyListeners("shopClosed", data: [:])
        }
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        DispatchQueue.main.async { [weak self] in self?.dismissShop() }
    }

    @objc func closeShop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.dismissShop()
            call.resolve()
        }
    }
}


@objc(MushiverseHapticsPlugin)
final class MushiverseHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MushiverseHapticsPlugin"
    let jsName = "MushiverseHaptics"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "impact", returnType: CAPPluginReturnPromise)
    ]
    private var lastImpact: TimeInterval = 0

    @objc func impact(_ call: CAPPluginCall) {
        let style: UIImpactFeedbackGenerator.FeedbackStyle
        switch call.getString("kind") {
        case "light": style = .light
        case "medium": style = .medium
        case "heavy": style = .heavy
        default: call.reject("Unknown feedback kind"); return
        }
        DispatchQueue.main.async {
            let now = ProcessInfo.processInfo.systemUptime
            if !UIAccessibility.isReduceMotionEnabled,
               !ProcessInfo.processInfo.isLowPowerModeEnabled,
               UIApplication.shared.applicationState == .active,
               now - self.lastImpact >= 0.18 {
                self.lastImpact = now
                UIImpactFeedbackGenerator(style: style).impactOccurred()
            }
            call.resolve()
        }
    }
}




// Main-queue-only handoff between native music owners. Battle has priority;
// it cannot overlap a stale asynchronous screen-music request.
private enum MushiverseNativeMusicGate {
    static var battleActive = false
    static var stopScreen: (() -> Void)?
    // Independent voice attenuation: short janken/impact ducks must not cancel it.
    static var battleVoiceActive = false
    static var updateBattleVoiceMix: (() -> Void)?
}

// Only the four owner-approved bundled battle tracks are allowed. AVAudioPlayer
// avoids WKWebView local-scheme fetch/decode and autoplay restrictions, and
// uses the same exact bytes as the browser path. No changes to user data.
@objc(MushiverseBattleMusicPlugin)
final class MushiverseBattleMusicPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MushiverseBattleMusicPlugin"
    let jsName = "MushiverseBattleMusic"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "duck", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "voiceMix", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "playHand", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopHand", returnType: CAPPluginReturnPromise)
    ]
    private struct Track {
        let file: String
        let bytes: Int
        let duration: TimeInterval
        let level: Float
    }
    private let tracks: [String: Track] = [
        "intro": Track(file: "mushiverse-iron-vault.mp3", bytes: 1281546, duration: 53.333333, level: 0.34),
        "selection": Track(file: "mushiverse_dark_metal_edm_preview.wav", bytes: 1209644, duration: 27.428571, level: 0.46),
        "normal": Track(file: "mushiverse_battle_dark_metal_edm_v1.wav", bytes: 1323044, duration: 30, level: 0.46),
        "crisis": Track(file: "mushiverse_last_stand_metal_edm_preview.wav", bytes: 996184, duration: 22.588209, level: 0.46),
        "boss": Track(file: "mushiverse-dread-arena.mp3", bytes: 848918, duration: 35.343673, level: 0.32)
    ]
    // These fields are confined to the main queue. A superseded command can
    // never start again after a later mute, route close or mode transition.
    private var lastCommand: Double = 0
    private var player: AVAudioPlayer?
    private var handPlayer: AVAudioPlayer?
    private var lastHandCommand: Double = 0
    private var handWaveCache: [String: Data] = [:]
    private var playingMode: String?
    private var baseVolume: Float = 0
    private var duckDepth: Float = 1
    private var restoreTask: DispatchWorkItem?
    private var observers: [NSObjectProtocol] = []
    private var fallbackVoiceActive = false
    private var lastVoiceMixCommand: Double = 0
    private var voiceDepth: Float { (MushiverseNativeMusicGate.battleVoiceActive || fallbackVoiceActive) ? 0.15 : 1 }
    private var mixedVolume: Float { baseVolume * min(duckDepth, voiceDepth) }

    override func load() {
        MushiverseNativeMusicGate.updateBattleVoiceMix = { [weak self] in
            guard let self else { return }
            self.player?.setVolume(self.mixedVolume, fadeDuration: 0.035)
        }
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: UIApplication.willResignActiveNotification,
            object: nil, queue: .main) { [weak self] _ in self?.fallbackVoiceActive = false; self?.stopPlayer(); self?.stopHandPlayer() })
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification,
            object: nil, queue: .main) { [weak self] event in
            guard let raw = event.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  raw == AVAudioSession.InterruptionType.began.rawValue else { return }
            self?.stopPlayer()
            self?.stopHandPlayer()
        })
        observers.append(center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil, queue: .main) { [weak self] _ in self?.stopPlayer(); self?.stopHandPlayer() })
    }

    deinit {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        restoreTask?.cancel()
        player?.stop()
        handPlayer?.stop()
    }

    private func stopPlayer() {
        restoreTask?.cancel()
        restoreTask = nil
        player?.stop()
        player = nil
        playingMode = nil
        MushiverseNativeMusicGate.battleActive = false
        baseVolume = 0
        duckDepth = 1
        // Do not deactivate the shared AVAudioSession. Home, gacha, other
        // battle effects and KO narration may still be using it.
    }


    private func stopHandPlayer() {
        handPlayer?.stop()
        handPlayer = nil
    }

    // Original short impact transient, no sampled music or external media.
    // Normalize the PCM peak to 0.92, with a fast attack and clean tail.
    // Different pitches distinguish each button without layering three sounds.
    private func handWave(_ kind: String) -> Data? {
        if let cached = handWaveCache[kind] { return cached }
        let pitch: Double
        switch kind {
        case "rps-rock": pitch = 390
        case "rps-scissors": pitch = 820
        case "rps-paper": pitch = 560
        default: return nil
        }
        let rate = 44100, count = 8379
        let duration = Double(count) / Double(rate)
        var seed = UInt32(15485863 + Int(pitch))
        var low = 0.0
        var samples: [Double] = []
        samples.reserveCapacity(count)
        var peak = 0.0
        for i in 0..<count {
            let t = Double(i) / Double(rate)
            seed = seed &* 1664525 &+ 1013904223
            let white = Double(seed >> 8) / 8388607.5 - 1
            low = 0.66 * low + 0.34 * white
            let attack = min(1.0, t / 0.0018)
            let fade = min(1.0, (duration - t) / 0.012)
            let fall = exp(-t / 0.049)
            let metal = sin(2 * Double.pi * (pitch * t - 0.34 * pitch * t * t / duration))
            let body = sin(2 * Double.pi * (162 * t - 310 * t * t))
            let hit = (0.53 * metal + 0.48 * body + 0.62 * (white - low)) * fall
            let tailT = max(0.0, t - 0.036)
            let tail = t > 0.036 ? 0.44 * sin(2 * Double.pi * (pitch * 0.45 * tailT - 110 * tailT * tailT)) * exp(-tailT / 0.032) * min(1.0, tailT / 0.002) : 0
            let value = (hit + tail) * attack * fade
            samples.append(value)
            peak = max(peak, abs(value))
        }
        guard peak.isFinite, peak > 0 else { return nil }
        var wave = Data()
        func put<T: FixedWidthInteger>(_ value: T) {
            var little = value.littleEndian
            Swift.withUnsafeBytes(of: &little) { wave.append(contentsOf: $0) }
        }
        wave.append(contentsOf: "RIFF".utf8)
        put(UInt32(36 + count * 2))
        wave.append(contentsOf: "WAVEfmt ".utf8)
        put(UInt32(16)); put(UInt16(1)); put(UInt16(1))
        put(UInt32(rate)); put(UInt32(rate * 2)); put(UInt16(2)); put(UInt16(16))
        wave.append(contentsOf: "data".utf8)
        put(UInt32(count * 2))
        for sample in samples {
            put(Int16((sample / peak * 0.92 * 32767).rounded()))
        }
        handWaveCache[kind] = wave
        return wave
    }

    private func duckPlayer(seconds: Double, depth: Double) {
        guard let current = player, current.isPlaying else { return }
        restoreTask?.cancel()
        duckDepth = Float(depth)
        current.setVolume(mixedVolume, fadeDuration: 0.012)
        let task = DispatchWorkItem { [weak self, weak current] in
            guard let self, let current, self.player === current else { return }
            self.duckDepth = 1
            current.setVolume(self.mixedVolume, fadeDuration: 0.065)
            self.restoreTask = nil
        }
        restoreTask = task
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: task)
    }

    @objc func playHand(_ call: CAPPluginCall) {
        guard let kind = call.getString("kind"), ["rps-rock", "rps-scissors", "rps-paper"].contains(kind),
              let volume = call.getDouble("volume"), volume.isFinite, volume > 0, volume <= 1,
              let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid hand sound request")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self else { call.reject("Hand sound unavailable"); return }
            guard command > self.lastHandCommand else {
                call.resolve(["playing": false, "superseded": true]); return
            }
            self.lastHandCommand = command
            self.stopHandPlayer()
            guard UIApplication.shared.applicationState == .active else {
                call.resolve(["playing": false, "superseded": true]); return
            }
            do {
                guard let wave = self.handWave(kind) else { call.reject("Hand sound unavailable"); return }
                let session = AVAudioSession.sharedInstance()
                if session.category != .playback || session.mode != .default || !session.categoryOptions.contains(.mixWithOthers) {
                    try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
                }
                try session.setActive(true)
                let next = try AVAudioPlayer(data: wave)
                next.volume = Float(volume)
                next.numberOfLoops = 0
                guard next.prepareToPlay(), next.play(), next.isPlaying else {
                    next.stop()
                    call.reject("Hand sound could not start"); return
                }
                self.handPlayer = next
                self.duckPlayer(seconds: 0.24, depth: 0.15)
                call.resolve(["playing": true])
            } catch {
                self.stopHandPlayer()
                call.reject("Hand sound playback unavailable")
            }
        }
    }

    @objc func stopHand(_ call: CAPPluginCall) {
        guard let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid hand sound stop"); return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, command > self.lastHandCommand {
                self.lastHandCommand = command
                self.stopHandPlayer()
            }
            call.resolve()
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        guard let mode = call.getString("mode"), let track = tracks[mode],
              let volume = call.getDouble("volume"), volume.isFinite, volume > 0, volume <= 1,
              let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid battle music request")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self else { call.reject("Battle music unavailable"); return }
            guard command > self.lastCommand else {
                call.resolve(["playing": false])
                return
            }
            self.lastCommand = command
            guard UIApplication.shared.applicationState == .active else {
                self.stopPlayer()
                call.resolve(["playing": false])
                return
            }
            MushiverseNativeMusicGate.stopScreen?()
            let targetVolume = Float(volume) * track.level
            if let current = self.player, self.playingMode == mode, current.isPlaying {
                if abs(targetVolume - self.baseVolume) > 0.001 {
                    self.baseVolume = targetVolume
                    current.volume = self.mixedVolume
                }
                call.resolve(["playing": true, "mode": mode, "duration": current.duration])
                return
            }
            self.stopPlayer()
            do {
                guard let url = Bundle.main.url(forResource: track.file, withExtension: nil,
                    subdirectory: "public/assets/audio"),
                      let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                      size == track.bytes else {
                    call.reject("Approved bundled battle music unavailable")
                    return
                }
                let session = AVAudioSession.sharedInstance()
                if session.category != .playback || session.mode != .default || !session.categoryOptions.contains(.mixWithOthers) {
                    try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
                }
                try session.setActive(true)
                let next = try AVAudioPlayer(contentsOf: url)
                guard abs(next.duration - track.duration) < 0.15 else {
                    call.reject("Approved battle music duration mismatch")
                    return
                }
                next.numberOfLoops = -1
                next.volume = targetVolume * self.voiceDepth
                guard next.prepareToPlay(), next.play(), next.isPlaying else {
                    next.stop()
                    call.reject("Battle music could not start")
                    return
                }
                self.player = next
                self.playingMode = mode
                MushiverseNativeMusicGate.battleActive = true
                self.baseVolume = targetVolume
                call.resolve(["playing": true, "mode": mode, "duration": next.duration])
            } catch {
                self.stopPlayer()
                call.reject("Battle music playback unavailable")
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        guard let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid battle music stop")
            return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, command > self.lastCommand {
                self.lastCommand = command
                self.stopPlayer()
            }
            call.resolve()
        }
    }

    @objc func duck(_ call: CAPPluginCall) {
        guard let command = call.getDouble("command"), let seconds = call.getDouble("seconds"),
              let depth = call.getDouble("depth"), seconds.isFinite, seconds > 0, seconds <= 2,
              depth.isFinite, depth >= 0, depth <= 1 else {
            call.reject("Invalid battle music mix")
            return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, self.lastCommand == command, let current = self.player, current.isPlaying {
                self.restoreTask?.cancel()
                self.duckDepth = Float(depth)
                current.setVolume(self.mixedVolume, fadeDuration: 0.018)
                let task = DispatchWorkItem { [weak self, weak current] in
                    guard let self, let current, self.player === current else { return }
                    self.duckDepth = 1
                    current.setVolume(self.mixedVolume, fadeDuration: 0.065)
                    self.restoreTask = nil
                }
                self.restoreTask = task
                DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: task)
            }
            call.resolve()
        }
    }

    @objc func voiceMix(_ call: CAPPluginCall) {
        guard let active = call.getBool("active"), let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid voice mix"); return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, command > self.lastVoiceMixCommand {
                self.lastVoiceMixCommand = command
                self.fallbackVoiceActive = active
                self.player?.setVolume(self.mixedVolume, fadeDuration: 0.035)
            }
            call.resolve()
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        guard let command = call.getDouble("command") else {
            call.reject("Invalid battle music mix")
            return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, self.lastCommand == command {
                self.restoreTask?.cancel()
                self.restoreTask = nil
                self.duckDepth = 1
                self.player?.setVolume(self.mixedVolume, fadeDuration: 0.025)
            }
            call.resolve()
        }
    }
}

// Dedicated screen BGM. Unlike WKWebView fetch/decode, this path is not
// subject to iOS autoplay restrictions. It has exactly one native player and
// does not change the battle plugin, StoreKit, auth or any saved game data.
@objc(MushiverseScreenMusicPlugin)
final class MushiverseScreenMusicPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MushiverseScreenMusicPlugin"
    let jsName = "MushiverseScreenMusic"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]
    private struct Track {
        let file: String
        let bytes: Int
        let duration: TimeInterval
    }
    private let tracks: [String: Track] = [
        "gacha": Track(file: "mushiverse-gacha-guitar-edm-fusion-v4.mp3", bytes: 1317932, duration: 82.344),
        "card": Track(file: "mushiverse-shadow-archive.mp3", bytes: 1383746, duration: 57.6)
    ]
    private struct Request {
        let mode: String
        let volume: Float
    }
    // Confined to the main queue. A stale stop/play must not affect a newer
    // command; lifecycle events cannot restart a cleared route.
    private var lastCommand: Double = 0
    private var desired: Request?
    private var playingMode: String?
    private var player: AVAudioPlayer?
    private var interrupted = false
    private var observers: [NSObjectProtocol] = []

    override func load() {
        MushiverseNativeMusicGate.stopScreen = { [weak self] in
            self?.desired = nil
            self?.stopPlayer()
        }
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: UIApplication.willResignActiveNotification,
            object: nil, queue: .main) { [weak self] _ in self?.stopPlayer() })
        observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification,
            object: nil, queue: .main) { [weak self] _ in self?.resumeDesired() })
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification,
            object: nil, queue: .main) { [weak self] event in
            guard let self, let raw = event.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else { return }
            if raw == AVAudioSession.InterruptionType.began.rawValue {
                self.interrupted = true
                self.stopPlayer()
            } else if raw == AVAudioSession.InterruptionType.ended.rawValue {
                self.interrupted = false
                let options = AVAudioSession.InterruptionOptions(rawValue: event.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
                if options.contains(.shouldResume) { self.resumeDesired() }
            }
        })
        observers.append(center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil, queue: .main) { [weak self] _ in
            self?.stopPlayer()
            self?.resumeDesired()
        })
    }

    deinit {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        player?.stop()
    }

    private func stopPlayer() {
        player?.stop()
        player = nil
        playingMode = nil
        // Do not deactivate the shared AVAudioSession; battle and one-shot SE
        // may also use it.
    }

    private func resumeDesired() {
        guard let desired, !interrupted, !MushiverseNativeMusicGate.battleActive, UIApplication.shared.applicationState == .active else { return }
        do { _ = try playRequested(desired) } catch { stopPlayer() }
    }

    private func playRequested(_ request: Request) throws -> TimeInterval {
        if let current = player, current.isPlaying, playingMode == request.mode {
            current.setVolume(request.volume, fadeDuration: request.volume == 0 || current.volume == 0 ? 0 : 0.10)
            return current.duration
        }
        stopPlayer()
        guard let track = tracks[request.mode],
              let url = Bundle.main.url(forResource: track.file, withExtension: nil,
                subdirectory: "public/assets/audio"),
              let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
              size == track.bytes else {
            throw NSError(domain: "MushiverseScreenMusic", code: 1)
        }
        let session = AVAudioSession.sharedInstance()
        if session.category != .playback || session.mode != .default || !session.categoryOptions.contains(.mixWithOthers) {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try session.setActive(true)
        let next = try AVAudioPlayer(contentsOf: url)
        guard abs(next.duration - track.duration) < 0.20 else {
            throw NSError(domain: "MushiverseScreenMusic", code: 2)
        }
        next.numberOfLoops = -1
        next.volume = 0
        guard next.prepareToPlay(), next.play(), next.isPlaying else {
            next.stop()
            throw NSError(domain: "MushiverseScreenMusic", code: 3)
        }
        player = next
        playingMode = request.mode
        next.setVolume(request.volume, fadeDuration: 0.24)
        return next.duration
    }

    @objc func play(_ call: CAPPluginCall) {
        guard let mode = call.getString("mode"), tracks[mode] != nil,
              let volume = call.getDouble("volume"), volume.isFinite, volume >= 0, volume <= 1,
              let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid screen music request")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self else { call.reject("Screen music unavailable"); return }
            guard command > self.lastCommand else { call.resolve(["playing": false, "deferred": true]); return }
            self.lastCommand = command
            let request = Request(mode: mode, volume: Float(volume))
            self.desired = request
            guard !MushiverseNativeMusicGate.battleActive else {
                self.desired = nil
                self.stopPlayer()
                call.resolve(["playing": false, "deferred": true])
                return
            }
            guard UIApplication.shared.applicationState == .active, !self.interrupted else {
                self.stopPlayer()
                call.resolve(["playing": false, "deferred": true])
                return
            }
            do {
                let duration = try self.playRequested(request)
                call.resolve(["playing": true, "mode": mode, "duration": duration])
            } catch {
                self.desired = nil
                self.stopPlayer()
                call.reject("Approved screen music unavailable")
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        guard let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid screen music stop")
            return
        }
        let immediate = call.getBool("immediate") ?? true
        DispatchQueue.main.async { [weak self] in
            guard let self, command > self.lastCommand else { call.resolve(); return }
            self.lastCommand = command
            self.desired = nil
            guard !immediate, let current = self.player, current.isPlaying else {
                self.stopPlayer()
                call.resolve()
                return
            }
            current.setVolume(0, fadeDuration: 0.14)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.14) { [weak self, weak current] in
                if let self, let current, self.lastCommand == command, self.player === current {
                    self.stopPlayer()
                }
                call.resolve()
            }
        }
    }
}

// BEGIN AUTH_INSTALL_CONTINUITY (also compiled by the real filesystem regression)
// Neither installation proof stores an account ID, password or token.
// The original proof is preserved across versions. A missing file is distinct
// from a corrupt or inaccessible protected file. No backups are restored.
enum MushiverseAuthInstallContinuity {
    private enum MarkerError: Error { case invalid }
    private static func markerExists(_ marker: URL) throws -> Bool {
        do {
            guard try Data(contentsOf: marker) == Data([1]) else { throw MarkerError.invalid }
            return true
        } catch let error as NSError where error.domain == NSCocoaErrorDomain &&
            error.code == NSFileReadNoSuchFileError {
            return false
        }
    }
    private static func maintain(_ location: URL, exists: Bool) throws {
        if !exists {
            try Data([1]).write(to: location, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        var marker = location
        var resourceValues = URLResourceValues()
        resourceValues.isExcludedFromBackup = true
        try marker.setResourceValues(resourceValues)
    }
    static func prepare(marker: URL, continuity: URL, clearRemnants: () throws -> Void) throws {
        let originalExists = try markerExists(marker)
        let continuityExists = try markerExists(continuity)
        if !originalExists && !continuityExists { try clearRemnants() }
        try maintain(marker, exists: originalExists)
        try maintain(continuity, exists: continuityExists)
    }
}
// END AUTH_INSTALL_CONTINUITY

// Dedicated app-local Keychain service. Never saves passwords or logs auth payloads.
@objc(MushiverseAuthStoragePlugin)
final class MushiverseAuthStoragePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MushiverseAuthStoragePlugin"
    let jsName = "MushiverseAuthStorage"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "readSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forgetSession", returnType: CAPPluginReturnPromise)
    ]
    private let queue = DispatchQueue(label: "com.rikuto.mushiverse.auth-storage")
    private let service = "com.rikuto.mushiverse.supabase-session-v1"
    private let storageKey = "sb-jhowxtdemlsmetcwhekr-auth-token"
    private func isAllowed(_ key: String) -> Bool {
        if [storageKey, storageKey + "-code-verifier", storageKey + "-user",
            storageKey + "-flows-code-verifier"].contains(key) { return true }
        let prefix = storageKey + "-flow-"
        let suffix = "-code-verifier"
        guard key.hasPrefix(prefix), key.hasSuffix(suffix),
              key.count > prefix.count + suffix.count else { return false }
        let flowID = key.dropFirst(prefix.count).dropLast(suffix.count)
        let bytes = flowID.utf8
        return (8...64).contains(bytes.count) && bytes.allSatisfy {
            (65...90).contains($0) || (97...122).contains($0) ||
            (48...57).contains($0) || $0 == 45 || $0 == 95
        }
    }
    private enum StorageError: Error { case keychain, invalid }
    private var prepared = false

    private func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service, kSecAttrAccount as String: key,
         kSecAttrSynchronizable as String: false]
    }
    private func prepareInstall() throws {
        guard !prepared else { return }
        let directory = try FileManager.default.url(for: .applicationSupportDirectory,
            in: .userDomainMask, appropriateFor: nil, create: true)
        let marker = directory.appendingPathComponent("mushiverse-auth-install-v1")
        let library = try FileManager.default.url(for: .libraryDirectory,
            in: .userDomainMask, appropriateFor: nil, create: true)
        let continuity = library.appendingPathComponent("mushiverse-auth-install-continuity-v1")
        try MushiverseAuthInstallContinuity.prepare(marker: marker, continuity: continuity) {
            let status = SecItemDelete([kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: service, kSecAttrSynchronizable as String: false] as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw StorageError.keychain }
        }
        prepared = true
    }
    private func write(_ data: Data, key: String) throws {
        let base = query(key)
        let status = SecItemUpdate(base as CFDictionary,
            [kSecValueData as String: data] as CFDictionary)
        if status == errSecSuccess { return }
        guard status == errSecItemNotFound else { throw StorageError.keychain }
        var item = base
        item[kSecValueData as String] = data
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { throw StorageError.keychain }
    }
    private func perform(_ call: CAPPluginCall, operation: @escaping (String) throws -> [String: Any]) {
        guard let key = call.getString("key"), isAllowed(key) else {
            call.reject("Invalid auth storage key"); return
        }
        // A reboot/locked device can temporarily hide protected files. Do not
        // decide that this is a fresh install, or wipe an existing Keychain.
        DispatchQueue.main.async { [weak self] in
            guard let self, UIApplication.shared.isProtectedDataAvailable else {
                call.reject("Auth storage temporarily unavailable"); return
            }
            self.queue.async { [weak self] in
                guard let self else { call.reject("Auth storage unavailable"); return }
                do {
                    try self.prepareInstall()
                    call.resolve(try operation(key))
                } catch {
                    call.reject("Auth storage unavailable")
                }
            }
        }
    }
    @objc func readSession(_ call: CAPPluginCall) {
        perform(call) { key in
            var request = self.query(key)
            request[kSecReturnData as String] = true
            request[kSecMatchLimit as String] = kSecMatchLimitOne
            var output: CFTypeRef?
            let status = SecItemCopyMatching(request as CFDictionary, &output)
            if status == errSecItemNotFound { return ["state": "missing"] }
            guard status == errSecSuccess, let data = output as? Data,
                  let flag = data.first else { throw StorageError.keychain }
            if flag == 0 && data.count == 1 { return ["state": "forgotten"] }
            guard flag == 1, let value = String(data: Data(data.dropFirst()), encoding: .utf8) else { throw StorageError.invalid }
            return ["state": "value", "value": value]
        }
    }
    @objc func storeSession(_ call: CAPPluginCall) {
        guard let value = call.getString("value"), value.utf8.count <= 524288 else {
            call.reject("Invalid auth storage value"); return
        }
        perform(call) { key in
            var record = Data([1])
            record.append(Data(value.utf8))
            try self.write(record, key: key)
            return [:]
        }
    }
    @objc func forgetSession(_ call: CAPPluginCall) {
        perform(call) { key in
            // Replace the credential atomically with a tombstone, not a recoverable backup.
            try self.write(Data([0]), key: key)
            return [:]
        }
    }
}


// One independent, optional character voice channel. Fixed, local and
// one-shot only. Never changes the active BGM or existing effects.
@objc(MushiverseKuromuVoicePlugin)
final class MushiverseKuromuVoicePlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    let identifier = "MushiverseKuromuVoicePlugin"
    let jsName = "MushiverseKuromuVoice"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]
    private struct Clip { let file: String; let bytes: Int; let duration: TimeInterval }
    private let clips: [String: Clip] = [
        "battle_start": Clip(file: "kuromu-battle_start.mp3", bytes: 29895, duration: 2.448),
        "special": Clip(file: "kuromu-special.mp3", bytes: 25282, duration: 2.064),
        "victory": Clip(file: "kuromu-victory.mp3", bytes: 23842, duration: 1.944),
        "gacha": Clip(file: "kuromu-gacha.mp3", bytes: 23840, duration: 1.944),
        "ssr": Clip(file: "kuromu-ssr.mp3", bytes: 26142, duration: 2.136),
        "lr": Clip(file: "kuromu-lr.mp3", bytes: 44285, duration: 3.648)
    ]
    private var player: AVAudioPlayer?
    private var lastCommand: Double = 0
    private var observers: [NSObjectProtocol] = []
    override func load() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: UIApplication.willResignActiveNotification,
            object: nil, queue: .main) { [weak self] _ in self?.stopPlayer() })
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification,
            object: nil, queue: .main) { [weak self] event in
            guard let self, let raw = event.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else { return }
            if raw == AVAudioSession.InterruptionType.began.rawValue { self.stopPlayer() }
        })
        observers.append(center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil, queue: .main) { [weak self] _ in self?.stopPlayer() })
    }
    deinit { observers.forEach { NotificationCenter.default.removeObserver($0) }; player?.stop() }
    private var ownsBattleMix = false
    private func setBattleMix(_ active: Bool) {
        guard ownsBattleMix != active else { return }
        ownsBattleMix = active
        MushiverseNativeMusicGate.battleVoiceActive = active
        MushiverseNativeMusicGate.updateBattleVoiceMix?()
    }
    private func stopPlayer() { player?.stop(); player = nil; setBattleMix(false) }
    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        DispatchQueue.main.async { [weak self, weak player] in
            guard let self, let player, self.player === player else { return }
            self.stopPlayer()
        }
    }
    func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        audioPlayerDidFinishPlaying(player, successfully: false)
    }
    @objc func play(_ call: CAPPluginCall) {
        guard let cue = call.getString("cue"), let clip = clips[cue],
              let scope = call.getString("scope"), ["home", "battle", "online", "gacha"].contains(scope),
              let volume = call.getDouble("volume"), volume.isFinite, volume > 0, volume <= 1,
              let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid Kuromu voice request"); return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self else { call.reject("Voice unavailable"); return }
            guard command > self.lastCommand else { call.resolve(["playing": false, "reason": "stale"]); return }
            self.lastCommand = command
            self.stopPlayer()
            // A missing/late interruption-ended notification must not latch
            // this channel off. Only a fresh cue on the active app may try
            // to acquire the audio session; iOS still decides whether to allow it.
            guard UIApplication.shared.applicationState == .active else {
                call.resolve(["playing": false, "reason": "inactive"]); return
            }
            do {
                guard let url = Bundle.main.url(forResource: clip.file, withExtension: nil,
                    subdirectory: "public/assets/audio/kuromu"),
                      let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                      size == clip.bytes else { call.reject("Bundled voice unavailable"); return }
                let session = AVAudioSession.sharedInstance()
                if session.category != .playback || session.mode != .default || !session.categoryOptions.contains(.mixWithOthers) {
                    try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
                }
                try session.setActive(true)
                let next = try AVAudioPlayer(contentsOf: url)
                guard abs(next.duration - clip.duration) < 0.15 else {
                    call.reject("Voice duration mismatch"); return
                }
                next.numberOfLoops = 0
                next.volume = Float(volume)
                next.delegate = self
                self.player = next
                self.setBattleMix(scope == "battle" || scope == "online")
                guard next.prepareToPlay(), next.play(), next.isPlaying else {
                    self.stopPlayer(); call.reject("Voice playback unavailable"); return
                }
                call.resolve(["playing": true, "duration": next.duration])
            } catch { self.stopPlayer(); call.reject("Voice playback unavailable") }
        }
    }
    @objc func stop(_ call: CAPPluginCall) {
        guard let command = call.getDouble("command"), command.isFinite, command > 0 else {
            call.reject("Invalid voice stop"); return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, command > self.lastCommand { self.lastCommand = command; self.stopPlayer() }
            call.resolve()
        }
    }
}
