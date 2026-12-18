// Records a meeting as text: the Mac's own microphone is "me", what the Mac
// plays is "them". macOS recognizes both on this Mac, and no audio is kept.
//
// It opens the built-in microphone by itself and listens to the sound of other
// apps with a tap, so it never changes the input or output device. Going through
// the default input, as AVAudioEngine does, would switch AirPods to their call
// mode, with a gap in the sound.
//
// Swift because SpeechAnalyzer has no Objective-C interface. meeting.rs calls it.

import AVFoundation
import CoreAudio
import CoreMedia
import Foundation
import IOKit
import Speech

public typealias Report = @convention(c) (UnsafePointer<CChar>) -> Void

/// Starts to record. Returns what went wrong, or null.
@_cdecl("mellon_meeting_start")
public func meetingStart(_ language: UnsafePointer<CChar>, _ report: @escaping Report) -> UnsafeMutablePointer<CChar>? {
    let language = String(cString: language)
    #if compiler(>=6.2)
    if #available(macOS 26, *) {
        do {
            try Recorder.shared.start(language: language) { event in
                guard let json = try? JSONSerialization.data(withJSONObject: event), let text = String(data: json, encoding: .utf8) else { return }
                text.withCString(report)
            }
            return nil
        } catch {
            return strdup(error.localizedDescription)
        }
    }
    #endif
    return strdup("Recording meetings needs macOS 26 or later.")
}

/// Changes the language while it records.
@_cdecl("mellon_meeting_language")
public func meetingLanguage(_ language: UnsafePointer<CChar>) {
    let language = String(cString: language)
    #if compiler(>=6.2)
    if #available(macOS 26, *) { Recorder.shared.change(language: language) }
    #endif
}

/// Stops hearing at once, then waits for the last words.
@_cdecl("mellon_meeting_stop")
public func meetingStop() {
    #if compiler(>=6.2)
    if #available(macOS 26, *) { Recorder.shared.stop() }
    #endif
}

@_cdecl("mellon_meeting_free")
public func meetingFree(_ text: UnsafeMutablePointer<CChar>?) {
    free(text)
}

#if compiler(>=6.2)

struct Problem: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

typealias Tell = ([String: Any]) -> Void

func now() -> Double { Double(clock_gettime_nsec_np(CLOCK_UPTIME_RAW)) / 1e9 }

// MARK: - The recorder

@available(macOS 26, *)
final class Recorder: @unchecked Sendable {
    static let shared = Recorder()

    private let lock = NSLock()
    private var sources: [(capture: Capture, ears: Ears)] = []
    private var began = 0.0
    private var tell: Tell = { _ in }

    func start(language: String, tell: @escaping Tell) throws {
        try allowMicrophone()
        lock.lock()
        defer { lock.unlock() }
        guard sources.isEmpty else { throw Problem("A meeting is being recorded already.") }
        self.tell = tell
        began = now()
        do {
            // It hears from here on; the transcriber catches up once it is ready.
            try add("me", Microphone(), language)
            try add("them", SystemSound(), language)
        } catch {
            sources.forEach { $0.capture.stop(); $0.ears.cancel() }
            set([])
            throw error
        }
    }

    private func add(_ who: String, _ capture: Capture, _ language: String) throws {
        let ears = Ears(who: who, language: language, began: began, tell: tell)
        set(sources + [(capture, ears)])
        let meter = Meter { [tell] in tell(["kind": "level", "who": who, "level": $0]) }
        try capture.start { [weak self] piece in
            meter.hear(piece)
            self?.ears(of: capture)?.hear(piece)
        }
    }

    // The sound arrives on other threads and asks which ears are in use.
    private let swap = NSLock()
    private func set(_ new: [(capture: Capture, ears: Ears)]) {
        swap.lock()
        sources = new
        swap.unlock()
    }
    private func ears(of capture: Capture) -> Ears? {
        swap.lock()
        defer { swap.unlock() }
        return sources.first { $0.capture === capture }?.ears
    }

    func change(language: String) {
        lock.lock()
        defer { lock.unlock() }
        let old = sources.map(\.ears)
        set(sources.map { ($0.capture, Ears(who: $0.ears.who, language: language, began: began, tell: tell)) })
        old.forEach { ears in Task { await ears.finish() } }
    }

    func stop() {
        lock.lock()
        defer { lock.unlock() }
        sources.forEach { $0.capture.stop() }
        let done = DispatchSemaphore(value: 0)
        let ears = sources.map(\.ears)
        Task {
            await withTaskGroup(of: Void.self) { all in ears.forEach { e in all.addTask { await e.finish() } } }
            done.signal()
        }
        if done.wait(timeout: .now() + 8) == .timedOut { ears.forEach { $0.cancel() } }
        set([])
    }

    private func allowMicrophone() throws {
        let app = AVAudioApplication.shared
        if app.recordPermission == .undetermined {
            let answered = DispatchSemaphore(value: 0)
            AVAudioApplication.requestRecordPermission { _ in answered.signal() }
            _ = answered.wait(timeout: .now() + 120)
        }
        guard app.recordPermission == .granted else {
            throw Problem("The microphone is off for Mellon. Turn it on in System Settings, Privacy & Security, Microphone.")
        }
    }
}

// MARK: - From sound to text

/// A little sound, in one channel, and when it was heard.
struct Piece: @unchecked Sendable {
    let sound: AVAudioPCMBuffer
    let at: Double
}

@available(macOS 26, *)
final class Ears: @unchecked Sendable {
    let who: String
    private let feed: AsyncStream<Piece>.Continuation
    private var work: Task<Void, Never>!

    init(who: String, language: String, began: Double, tell: @escaping Tell) {
        self.who = who
        let (pieces, feed) = AsyncStream<Piece>.makeStream()
        self.feed = feed
        work = Task(priority: .userInitiated) {
            do {
                try await Ears.listen(to: pieces, who: who, language: language, began: began, tell: tell)
            } catch is CancellationError {
            } catch {
                tell(["kind": "error", "who": who, "text": error.localizedDescription])
            }
        }
    }

    func hear(_ piece: Piece) { feed.yield(piece) }
    func finish() async {
        feed.finish()
        await work.value
    }
    func cancel() {
        feed.finish()
        work.cancel()
    }

    private static func listen(to pieces: AsyncStream<Piece>, who: String, language: String, began: Double, tell: @escaping Tell) async throws {
        guard SpeechTranscriber.isAvailable, let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: language)) else {
            throw Problem("macOS can't transcribe this language on this Mac.")
        }
        let transcriber = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults], attributeOptions: [.audioTimeRange])
        if let download = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
            tell(["kind": "preparing", "on": true])
            defer { tell(["kind": "preparing", "on": false]) }
            try await download.downloadAndInstall()
        }
        guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
            throw Problem("macOS isn't ready to transcribe yet. Try again in a moment.")
        }
        let analyzer = SpeechAnalyzer(modules: [transcriber], options: .init(priority: .userInitiated, modelRetention: .lingering))
        let (input, send) = AsyncStream<AnalyzerInput>.makeStream()

        let results = Task {
            for try await r in transcriber.results {
                let text = String(r.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
                guard !text.isEmpty || !r.isFinal else { continue }
                tell(["kind": "text", "who": who, "text": text, "final": r.isFinal, "from": r.range.start.seconds, "to": r.range.end.seconds])
            }
        }
        defer { results.cancel() }
        try await analyzer.start(inputSequence: input)

        let convert = Converter(to: format)
        var end = -1.0
        for await piece in pieces {
            guard let sound = convert(piece.sound) else { continue }
            // Nothing comes while no app plays sound, so a pause needs its time.
            // Small differences are only the clock's.
            let at = max(0, piece.at - began)
            let gap = end < 0 || at - end > 0.25
            let from = gap ? max(at, end) : end
            send.yield(AnalyzerInput(buffer: sound, bufferStartTime: gap ? CMTime(seconds: from, preferredTimescale: CMTimeScale(format.sampleRate)) : nil))
            end = from + Double(sound.frameLength) / format.sampleRate
        }
        send.finish()
        try Task.checkCancellation()
        try await analyzer.finalizeAndFinishThroughEndOfInput()
        try await results.value
    }
}

/// Puts the sound in the format the transcriber takes. The source's may change
/// in the middle of a call, for example when headphones connect.
final class Converter {
    private let format: AVAudioFormat
    private var converter: AVAudioConverter?

    init(to format: AVAudioFormat) { self.format = format }

    func callAsFunction(_ sound: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        if converter?.inputFormat != sound.format {
            converter = AVAudioConverter(from: sound.format, to: format)
            converter?.primeMethod = .none
        }
        let room = AVAudioFrameCount(Double(sound.frameLength) * format.sampleRate / sound.format.sampleRate) + 64
        guard let converter, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: room) else { return nil }
        var given = false
        let status = converter.convert(to: out, error: nil) { _, state in
            state.pointee = given ? .noDataNow : .haveData
            defer { given = true }
            return given ? nil : sound
        }
        return status != .error && out.frameLength > 0 ? out : nil
    }
}

/// How loud it is, from 0 to 1, about 20 times a second.
final class Meter {
    private let tell: (Double) -> Void
    private var next = 0.0
    private var peak: Float = 0

    init(_ tell: @escaping (Double) -> Void) { self.tell = tell }

    func hear(_ piece: Piece) {
        let n = Int(piece.sound.frameLength)
        guard n > 0, let samples = piece.sound.floatChannelData?[0] else { return }
        var sum: Float = 0
        for i in 0..<n { sum += samples[i] * samples[i] }
        peak = max(peak, (sum / Float(n)).squareRoot())
        guard piece.at >= next else { return }
        next = piece.at + 0.05
        // From -50 dB, a quiet room, to -10 dB, a loud voice. Below zero: no
        // sound at all, not even noise.
        tell(peak == 0 ? -1 : Double(min(1, max(0, (20 * log10(max(peak, 1e-6)) + 50) / 40))))
        peak = 0
    }
}

// MARK: - Where the sound comes from

protocol Capture: AnyObject {
    func start(_ hear: @escaping (Piece) -> Void) throws
    func stop()
}

func check(_ status: OSStatus, _ what: String) throws {
    if status != noErr { throw Problem("\(what) (\(status))") }
}

func address(_ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}

func property<T>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ empty: T, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> T? {
    var (a, size, value) = (address(selector, scope), UInt32(MemoryLayout<T>.size), empty)
    let status = withUnsafeMutablePointer(to: &value) { AudioObjectGetPropertyData(object, &a, 0, nil, &size, $0) }
    return status == noErr ? value : nil
}

/// Reads one device, without making it the one in use.
final class Reader {
    private let device: AudioObjectID
    private var proc: AudioDeviceIOProcID?

    init(_ device: AudioObjectID, queue: DispatchQueue, format: AudioStreamBasicDescription, hear: @escaping (Piece) -> Void) throws {
        self.device = device
        guard format.mSampleRate > 0, let mono = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: format.mSampleRate, channels: 1, interleaved: false) else {
            throw Problem("The sound has an unknown format.")
        }
        try check(AudioDeviceCreateIOProcIDWithBlock(&proc, device, queue) { _, input, time, _, _ in
            let host = time.pointee.mFlags.contains(.hostTimeValid) ? Double(AudioConvertHostTimeToNanos(time.pointee.mHostTime)) / 1e9 : now()
            if let sound = Reader.mix(input, mono) { hear(Piece(sound: sound, at: host)) }
        }, "The sound could not be read")
        let status = AudioDeviceStart(device, proc)
        if status != noErr {
            stop()
            try check(status, "The sound did not start")
        }
    }

    func stop() {
        guard let proc else { return }
        AudioDeviceStop(device, proc)
        AudioDeviceDestroyIOProcID(device, proc)
        self.proc = nil
    }

    /// All channels in one. Devices give 32-bit floats here.
    private static func mix(_ list: UnsafePointer<AudioBufferList>, _ format: AVAudioFormat) -> AVAudioPCMBuffer? {
        let buffers = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: list))
        let channels = buffers.reduce(0) { $0 + Int($1.mNumberChannels) }
        guard channels > 0, let first = buffers.first, first.mNumberChannels > 0 else { return nil }
        let frames = Int(first.mDataByteSize) / 4 / Int(first.mNumberChannels)
        guard frames > 0, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)), let to = out.floatChannelData?[0] else { return nil }
        out.frameLength = AVAudioFrameCount(frames)
        to.update(repeating: 0, count: frames)
        for b in buffers {
            guard let from = b.mData?.assumingMemoryBound(to: Float.self) else { continue }
            let n = Int(b.mNumberChannels)
            for i in 0..<min(frames, Int(b.mDataByteSize) / 4 / max(n, 1)) {
                for c in 0..<n { to[i] += from[i * n + c] / Float(channels) }
            }
        }
        return out
    }
}

final class Microphone: Capture {
    private let queue = DispatchQueue(label: "run.mellon.meeting.microphone", qos: .userInitiated)
    private var reader: Reader?

    func start(_ hear: @escaping (Piece) -> Void) throws {
        let device = try Microphone.pick()
        guard let format = property(device, kAudioDevicePropertyStreamFormat, AudioStreamBasicDescription(), kAudioObjectPropertyScopeInput) else {
            throw Problem("No microphone was found.")
        }
        reader = try Reader(device, queue: queue, format: format, hear: hear)
    }

    func stop() {
        reader?.stop()
        reader = nil
    }

    /// The Mac's own microphone. With the lid closed macOS turns it off, and some
    /// Macs have none: then one on a cable, and only then whatever is in use.
    private static func pick() throws -> AudioObjectID {
        var (a, size) = (address(kAudioHardwarePropertyDevices), UInt32(0))
        let system = AudioObjectID(kAudioObjectSystemObject)
        AudioObjectGetPropertyDataSize(system, &a, 0, nil, &size)
        var all = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
        AudioObjectGetPropertyData(system, &a, 0, nil, &size, &all)
        let inputs = all.filter {
            var (a, size) = (address(kAudioDevicePropertyStreams, kAudioObjectPropertyScopeInput), UInt32(0))
            return AudioObjectGetPropertyDataSize($0, &a, 0, nil, &size) == noErr && size > 0
        }
        func first(_ transports: [UInt32]) -> AudioObjectID? {
            inputs.first { transports.contains(property($0, kAudioDevicePropertyTransportType, UInt32(0)) ?? 0) }
        }
        if !lidClosed(), let own = first([kAudioDeviceTransportTypeBuiltIn]) { return own }
        if let wired = first([kAudioDeviceTransportTypeUSB, kAudioDeviceTransportTypeThunderbolt, kAudioDeviceTransportTypeDisplayPort, kAudioDeviceTransportTypeHDMI]) { return wired }
        if let used = property(system, kAudioHardwarePropertyDefaultInputDevice, AudioObjectID(0)), used != 0 { return used }
        throw Problem("No microphone was found.")
    }

    private static func lidClosed() -> Bool {
        let root = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("IOPMrootDomain"))
        defer { IOObjectRelease(root) }
        return IORegistryEntryCreateCFProperty(root, "AppleClamshellState" as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? Bool ?? false
    }
}

/// What every app plays, on whichever output, which goes on as it was.
@available(macOS 14.2, *)
final class SystemSound: Capture {
    private let queue = DispatchQueue(label: "run.mellon.meeting.system", qos: .userInitiated)
    private var tap = AudioObjectID(0)
    private var device = AudioObjectID(0)
    private var reader: Reader?
    private var changed: AudioObjectPropertyListenerBlock?

    func start(_ hear: @escaping (Piece) -> Void) throws {
        let what = CATapDescription(stereoGlobalTapButExcludeProcesses: [])
        what.name = "Mellon meeting"
        what.isPrivate = true
        what.muteBehavior = .unmuted
        do {
            try check(AudioHardwareCreateProcessTap(what, &tap), "macOS did not share the sound of other apps")
            // Private to Mellon and with the tap alone: no output device is in it,
            // so none of them is opened or changed.
            let parts: [String: Any] = [
                kAudioAggregateDeviceNameKey: "Mellon meeting",
                kAudioAggregateDeviceUIDKey: "run.mellon.meeting.\(UUID().uuidString)",
                kAudioAggregateDeviceIsPrivateKey: true,
                kAudioAggregateDeviceTapListKey: [[kAudioSubTapUIDKey: what.uuid.uuidString, kAudioSubTapDriftCompensationKey: true]],
            ]
            try check(AudioHardwareCreateAggregateDevice(parts as CFDictionary, &device), "The sound of other apps could not be read")
            try open(hear)
        } catch {
            stop()
            throw error
        }
        let changed: AudioObjectPropertyListenerBlock = { [weak self] _, _ in
            guard let self, self.tap != 0 else { return }
            self.reader?.stop()
            self.reader = nil
            try? self.open(hear)
        }
        var a = address(kAudioTapPropertyFormat)
        AudioObjectAddPropertyListenerBlock(tap, &a, queue, changed)
        self.changed = changed
    }

    private func open(_ hear: @escaping (Piece) -> Void) throws {
        guard let format = property(tap, kAudioTapPropertyFormat, AudioStreamBasicDescription()) else { throw Problem("The sound of other apps could not be read") }
        reader = try Reader(device, queue: queue, format: format, hear: hear)
    }

    func stop() {
        if let changed {
            var a = address(kAudioTapPropertyFormat)
            AudioObjectRemovePropertyListenerBlock(tap, &a, queue, changed)
        }
        changed = nil
        reader?.stop()
        reader = nil
        if device != 0 { AudioHardwareDestroyAggregateDevice(device) }
        if tap != 0 { AudioHardwareDestroyProcessTap(tap) }
        (device, tap) = (0, 0)
    }
}

#endif
