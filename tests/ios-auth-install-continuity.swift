// Runs the actual Foundation implementation extracted from the native app source.
// Uses temporary synthetic markers; never reads real device credentials.
import Foundation

enum FixtureError: Error { case assertion(String), clearFailed }
func expect(_ condition: @autoclosure () throws -> Bool, _ message: String) throws {
    if try !condition() { throw FixtureError.assertion(message) }
}
let work = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
defer { try? FileManager.default.removeItem(at: work) }
let primary = work.appendingPathComponent("primary")
let second = work.appendingPathComponent("continuity")
var clears = 0
func prepare() throws { try MushiverseAuthInstallContinuity.prepare(marker: primary, continuity: second) { clears += 1 } }
try prepare()
try expect(clears == 1, "fresh install must clear remnants once")
try expect(try Data(contentsOf: primary) == Data([1]), "primary created")
try expect(try Data(contentsOf: second) == Data([1]), "continuity created")
try prepare()
try expect(clears == 1, "ordinary restart must not clear credentials")
try FileManager.default.removeItem(at: primary)
try prepare()
try expect(clears == 1, "loss of primary only must not wipe the Keychain")
try expect(try Data(contentsOf: primary) == Data([1]), "primary repaired")
try FileManager.default.removeItem(at: second)
try prepare()
try expect(clears == 1, "v1 upgrade with only original proof must not clear")
try expect(try Data(contentsOf: second) == Data([1]), "secondary added")
try Data([2]).write(to: primary, options: .atomic)
var rejected = false
do { try prepare() } catch { rejected = true }
try expect(rejected && clears == 1, "corrupt marker must be rejected, not wipe credentials")
try FileManager.default.removeItem(at: primary)
try FileManager.default.removeItem(at: second)
rejected = false
do { try MushiverseAuthInstallContinuity.prepare(marker: primary, continuity: second) { throw FixtureError.clearFailed } }
catch { rejected = true }
try expect(rejected && !FileManager.default.fileExists(atPath: primary.path) && !FileManager.default.fileExists(atPath: second.path), "failed clearance must not mark installation initialized")
try prepare()
try expect(clears == 2, "fresh reinstall with no proof must clear remnants")
print("7 real filesystem continuity scenarios passed; no credential storage or Apple connection used.")
