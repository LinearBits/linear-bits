import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { CATALOG_SCAN_ROOTS } from './assets-publish.mjs';
import { destinationForLogicalPath, installVerifiedBytes } from './assets-pull.mjs';

describe('assets-pull helpers', () => {
  it('maps logical paths onto catalog scan roots', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-pull-roots-'));
    const logical = 'memory-scenes/algorithms-house/two-pointers.webp';
    const primary = path.join(directory, 'primary');
    const overlay = path.join(directory, 'overlay');
    const roots = [primary, overlay].map((root) => ({ root, logicalPrefix: 'memory-scenes' }));
    const primaryFile = path.join(primary, 'algorithms-house/two-pointers.webp');
    const overlayFile = path.join(overlay, 'algorithms-house/two-pointers.webp');
    try {
      fs.mkdirSync(path.dirname(primaryFile), { recursive: true });
      fs.writeFileSync(primaryFile, 'primary');
      assert.equal(destinationForLogicalPath(logical, roots), primaryFile);
      fs.mkdirSync(path.dirname(overlayFile), { recursive: true });
      fs.writeFileSync(overlayFile, 'overlay');
      assert.equal(destinationForLogicalPath(logical, roots), overlayFile);
      fs.unlinkSync(primaryFile);
      fs.unlinkSync(overlayFile);
      assert.equal(destinationForLogicalPath(logical, roots), overlayFile);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('maps learn-scenes plates and characters', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-pull-learn-'));
    const sceneRoot = path.join(directory, 'scenes');
    const characterRoot = path.join(directory, 'characters');
    const roots = [
      { root: sceneRoot, logicalPrefix: 'learn-scenes' },
      { root: characterRoot, logicalPrefix: 'learn-scenes/characters' },
    ];
    const plate = path.join(sceneRoot, 'hash-cubbies.webp');
    const character = path.join(characterRoot, 'professor-quest-guide.webp');
    try {
      fs.mkdirSync(sceneRoot, { recursive: true });
      fs.mkdirSync(characterRoot, { recursive: true });
      fs.writeFileSync(plate, 'plate');
      fs.writeFileSync(character, 'character');
      assert.equal(destinationForLogicalPath('learn-scenes/hash-cubbies.webp', roots), plate);
      assert.equal(destinationForLogicalPath('learn-scenes/characters/professor-quest-guide.webp', roots), character);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('returns null when no scan root matches', () => {
    assert.equal(destinationForLogicalPath('unknown-root/foo.webp', CATALOG_SCAN_ROOTS), null);
  });

  it('installs only hash-verified bytes with an atomic destination rename', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-pull-'));
    const destination = path.join(directory, 'nested', 'asset.webp');
    const bytes = Buffer.from('verified bytes');
    const entry = {
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
    try {
      installVerifiedBytes(destination, bytes, entry);
      assert.deepEqual(fs.readFileSync(destination), bytes);
      assert.throws(
        () => installVerifiedBytes(destination, Buffer.from('wrong'), entry),
        /byte mismatch|sha256 mismatch/,
      );
      assert.deepEqual(fs.readFileSync(destination), bytes);
      assert.deepEqual(fs.readdirSync(path.dirname(destination)), ['asset.webp']);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
