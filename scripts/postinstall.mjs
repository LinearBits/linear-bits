#!/usr/bin/env node
// Animation packages live in this repo (`packages/anim-*`). npm links them
// from linear-learn's file: dependencies. Keep build-time animation/plugin-meta
// artifacts synchronized on install so fresh clones and source exports can run
// typecheck/tests without committing generated registries.
import { ensureContentSync } from './ensure-content-sync.mjs';

if (process.env.LINEARBITS_DEFER_CONTENT_SYNC !== '1') {
  console.log('postinstall: animation packages come from packages/anim-*');
  ensureContentSync();
}
