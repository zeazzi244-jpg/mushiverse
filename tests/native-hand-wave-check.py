"""Compile and render the exact production Swift waveform method in isolation.
No device/audio output or credentials required; verify PCM headroom and distinct sounds."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
s=Path('ios/App/App/MushiverseBridgeViewController.swift').read_text()
start=s.index('    private func handWave(_ kind: String) -> Data? {')
end=s.index('    private func duckPlayer(',start)
method=s[start:end]
program='''import Foundation
final class WaveProof {
    private var handWaveCache: [String: Data] = [:]
'''+method+'''
    func check() {
        let names = ["rps-rock", "rps-scissors", "rps-paper"]
        var previous: [Data] = []
        for name in names {
            guard let wav = handWave(name) else { fatalError("missing waveform") }
            precondition(wav.count == 44 + 8379*2)
            precondition(String(data: wav.prefix(4), encoding: .utf8) == "RIFF")
            precondition(String(data: wav.subdata(in: 8..<12), encoding: .utf8) == "WAVE")
            precondition(!previous.contains(wav))
            let bytes = [UInt8](wav)
            var peak = 0
            var squareSum = 0.0
            for i in stride(from: 44, to: bytes.count, by: 2) {
                let raw = UInt16(bytes[i]) | (UInt16(bytes[i+1]) << 8)
                let sample = Int(Int16(bitPattern: raw))
                peak = max(peak,abs(sample))
                squareSum += Double(sample)*Double(sample)
            }
            let normalized = Double(peak)/32767
            precondition(normalized >= 0.919 && normalized <= 0.921)
            let rms = sqrt(squareSum / Double((bytes.count-44)/2)) / 32767
            precondition(rms >= 0.145 && rms <= 0.18)
            precondition(bytes[44] == 0 && bytes[45] == 0)
            precondition(handWave(name) == wav)
            print("PASS native waveform \\(name) peak=\\(normalized) rms=\\(rms) duration=0.19s")
            previous.append(wav)
        }
        precondition(handWave("other") == nil)
    }
}
WaveProof().check()
'''
with TemporaryDirectory() as tmp:
    file=Path(tmp,'main.swift')
    file.write_text(program)
    run(['swift',str(file)],check=True)
