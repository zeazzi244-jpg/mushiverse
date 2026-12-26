import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Pinch-to-zoom is essential for readers with low vision.
// Reject viewport directives that disable or severely limit zoom.
function viewportIssues(html) {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => m[0]);
  const viewport = metas.filter(tag => /\bname\s*=\s*["']viewport["']/i.test(tag));
  const issues = [];
  for (const tag of viewport) {
    const match = tag.match(/\bcontent\s*=\s*(["'])(.*?)\1/i);
    if (!match) continue;
    const directives = Object.fromEntries(match[2].split(/[;,]/).map(s => s.trim().split(/\s*=\s*/, 2)).filter(x => x.length === 2).map(([k,v]) => [k.toLowerCase(),v.toLowerCase()]));
    if (directives['user-scalable'] === 'no' || directives['user-scalable'] === '0') issues.push('user-scalable disables zoom');
    if ('maximum-scale' in directives && Number(directives['maximum-scale']) < 2) issues.push('maximum-scale restricts zoom');
  }
  return issues;
}
test('viewport guard catches zoom restrictions', () => {
  assert.deepEqual(viewportIssues('<meta name="viewport" content="width=device-width, user-scalable=no">'), ['user-scalable disables zoom']);
  assert.deepEqual(viewportIssues('<meta name="viewport" content="maximum-scale=1.0">'), ['maximum-scale restricts zoom']);
  assert.deepEqual(viewportIssues('<meta name="viewport" content="width=device-width, initial-scale=1">'), []);
});
test('bundled app does not block accessibility pinch zoom', () => {
  const html = readFileSync('www/index.html', 'utf8');
  assert.deepEqual(viewportIssues(html), [], 'App Store build must not disable pinch-to-zoom');
});

test('iOS explicitly enables Capacitor pinch and only offers a native reset while enlarged', () => {
  const config=JSON.parse(readFileSync('capacitor.config.json','utf8'));
  assert.equal(config.ios.zoomEnabled,true,'Capacitor 8 otherwise disables the recognizer when zoom starts');
  const source=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
  assert.match(source,/button\.isHidden = true/);
  assert.match(source,/scrollView\.zoomScale > scrollView\.minimumZoomScale \+ 0\.02/);
  assert.match(source,/button\.isHidden = !visible/);
  assert.match(source,/button\.widthAnchor\.constraint\(equalToConstant: 48\)/);
  assert.match(source,/view\.safeAreaLayoutGuide\.topAnchor/);
  assert.match(source,/view\.addSubview\(button\)/);
  assert.match(source,/scrollView\.setZoomScale\(scrollView\.minimumZoomScale, animated: false\)/);
  // The fallback is an opt-in control; do not take over UIKit's gesture delegate
  // or disable/restrict pinch, and do not reload the WebView to reset zoom.
  const recovery=source.slice(source.indexOf('private func installViewportRecovery'),source.indexOf('@objc(MushiverseCoinPlugin)'));
  assert.doesNotMatch(recovery,/pinchGestureRecognizer\??\.isEnabled\s*=|scrollView\.delegate\s*=|maximumZoomScale\s*=|minimumZoomScale\s*=|\.reload\(/);
});
