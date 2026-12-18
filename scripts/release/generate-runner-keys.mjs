#!/usr/bin/env node
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function generateSigner(role) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return {
    id: `${role}-${randomBytes(8).toString('hex')}`,
    seed: privateKey.export({ type: 'pkcs8', format: 'der' }).subarray(-32).toString('base64'),
    publicKey: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64'),
  };
}

function writeEnvironment(directory, filename, values) {
  const lines = Object.entries(values).map(([name, value]) => `${name}=${value}\n`);
  writeFileSync(path.join(directory, filename), lines.join(''), { mode: 0o600, flag: 'wx' });
}

if (process.argv.length !== 3 || !process.argv[2]) {
  console.error('Usage: node scripts/generate-runner-keys.mjs <new-directory>');
  process.exit(2);
}

const directory = path.resolve(process.argv[2]);
try {
  mkdirSync(directory, { mode: 0o700 });
  const api = generateSigner('pad-api');
  const judge = generateSigner('learn-judge');
  const sessionSecret = randomBytes(32).toString('hex');

  writeEnvironment(directory, 'pad-api.env', {
    RUN_CHALLENGE_SIGNING_KEY: api.seed,
    RUN_CHALLENGE_SIGNING_KID: api.id,
    RUN_RESULT_VERIFY_KEYS: `${judge.id}:${judge.publicKey}`,
    RUNNER_SESSION_SECRET: sessionSecret,
  });
  writeEnvironment(directory, 'learn-hub.env', {
    RUN_CHALLENGE_VERIFY_KEYS: `${api.id}:${api.publicKey}`,
    RUN_RESULT_SIGNING_KEY: judge.seed,
    RUN_RESULT_SIGNING_KID: judge.id,
    RUNNER_SESSION_SECRET: sessionSecret,
  });
  console.log('Created pad-api.env and learn-hub.env.');
} catch (error) {
  console.error(`Could not create a new private runner configuration (${error.code ?? 'error'}).`);
  process.exitCode = 1;
}
