import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('retired observation follow-feed is not shipped or initialized',()=>{
 assert.ok(!/<section id="mv110FollowFeed"|id="mv110Reload"|<script id="mv110-follow-feed"|<style id="mv110-follow-feed-style"/.test(html), 'Retired follow-feed remains');
 assert.ok(/<section id="home" class="hide" inert>/.test(html), 'Legacy observation home is exposed');
});

test('account change events and profile follower controls remain wired',()=>{
 assert.ok(/dispatchEvent\(new Event\('mushiverse:profile-account'\)\)/.test(html), 'Account change refresh missing');
 assert.ok(html.includes('src="js/follow-lists.js"'), 'Profile following module missing');
});
