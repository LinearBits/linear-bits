// First-party MIT-clean Hocuspocus cross-replica sync extension using ioredis
// (replaces @hocuspocus/extension-redis, which transitively pulls UNLICENSED
// @sesamecare-oss/redlock).
//
// Broadcasts:
//   - Yjs incremental document updates on `<prefix>:doc:<documentName>`
//   - Control events (`evict`, `recheck`) on `<prefix>:control`
//
// Every message carries `origin` (this replica's random ID) so a replica ignores
// its own echoes while every sibling replica applies remote updates and runs
// eviction/revocation checks immediately.
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import * as Y from 'yjs';

const REMOTE_ORIGIN = Symbol('linearbits-redis-sync-remote');

export function createRedisClientFactory(redisUrl) {
  return () =>
    new Redis(redisUrl, {
      lazyConnect: false,
      maxRetriesPerRequest: 2,
      enableReadyCheck: false,
      retryStrategy: (attempt) => Math.min(2000, attempt * 100),
    });
}

export class RedisSyncExtension {
  constructor({
    redisUrl,
    prefix = 'lb:hocuspocus',
    instanceId = randomUUID(),
    clientFactory = createRedisClientFactory(redisUrl),
    documentSize = null,
    maxDocumentBytes = documentSize?.maxDocumentBytes ?? 0,
    onEvict = () => {},
    onRecheck = () => {},
    log = console,
  } = {}) {
    if (!redisUrl && !clientFactory) {
      throw new Error('RedisSyncExtension requires redisUrl or clientFactory');
    }
    this.prefix = prefix;
    this.instanceId = instanceId;
    this.controlChannel = `${prefix}:control`;
    this.docChannelPrefix = `${prefix}:doc:`;
    this.clientFactory = clientFactory;
    this.documentSize = documentSize;
    this.maxDocumentBytes = maxDocumentBytes;
    this.onEvict = onEvict;
    this.onRecheck = onRecheck;
    this.log = log;
    this.pub = null;
    this.sub = null;
    this.documents = new Map();
    this.updateHandlers = new Map();
    this.closed = false;
  }

  docChannel(documentName) {
    return `${this.docChannelPrefix}${documentName}`;
  }

  async onConfigure() {
    if (this.pub && this.sub) return;
    this.pub = this.clientFactory();
    this.sub = this.clientFactory();
    this.pub.on('error', (err) => this.log.error?.('redis-sync pub error', err?.message || err));
    this.sub.on('error', (err) => this.log.error?.('redis-sync sub error', err?.message || err));
    this.sub.on('message', (channel, payload) => {
      void this.#handleMessage(channel, payload).catch((err) => {
        this.log.error?.('redis-sync message handler failed', err?.message || err);
      });
    });
    await this.sub.subscribe(this.controlChannel);
  }

  async #handleMessage(channel, raw) {
    if (this.closed) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || msg.origin === this.instanceId) return;

    if (channel === this.controlChannel) {
      try {
        if (msg.type === 'evict' && typeof msg.documentName === 'string') {
          await this.onEvict(msg.documentName, { remote: true });
        } else if (msg.type === 'recheck' && typeof msg.documentName === 'string') {
          await this.onRecheck(msg.documentName, { remote: true });
        }
      } catch (err) {
        this.log.error?.('redis-sync control handler failed', err?.message || err);
      }
      return;
    }

    if (!channel.startsWith(this.docChannelPrefix)) return;
    const documentName = channel.slice(this.docChannelPrefix.length);
    const doc = this.documents.get(documentName);
    if (!doc || typeof msg.update !== 'string') return;
    try {
      if (
        this.maxDocumentBytes > 0 &&
        Math.floor((msg.update.length * 3) / 4) > this.maxDocumentBytes + 3
      ) {
        throw new Error('document-too-large');
      }
      const update = new Uint8Array(Buffer.from(msg.update, 'base64'));
      if (this.documentSize) {
        if (typeof this.documentSize.admitUpdate === 'function') {
          this.documentSize.admitUpdate(doc, update.byteLength, documentName);
        } else {
          this.documentSize.admit(doc, update);
        }
      } else if (this.maxDocumentBytes > 0 && update.byteLength > this.maxDocumentBytes) {
        throw new Error('document-too-large');
      }
      Y.applyUpdate(doc, update, REMOTE_ORIGIN);
    } catch (err) {
      this.log.error?.('redis-sync applyUpdate failed', err?.message || err);
    }
  }

  async publishControl(type, documentName) {
    if (this.closed || !this.pub || !documentName) return;
    const payload = JSON.stringify({ origin: this.instanceId, type, documentName });
    try {
      await this.pub.publish(this.controlChannel, payload);
    } catch (err) {
      this.log.error?.(`redis-sync publish ${type} failed`, err?.message || err);
    }
  }

  async onLoadDocument({ documentName, document }) {
    if (this.closed) return;
    this.documents.set(documentName, document);
    if (this.sub) {
      try {
        await this.sub.subscribe(this.docChannel(documentName));
      } catch (err) {
        this.log.error?.('redis-sync subscribe failed', err?.message || err);
      }
    }
    if (this.closed || this.documents.get(documentName) !== document) {
      if (this.sub && !this.closed && !this.documents.has(documentName)) {
        try {
          await this.sub.unsubscribe(this.docChannel(documentName));
        } catch {
          // Ignore teardown unsubscribe errors.
        }
      }
      return;
    }
    if (!this.updateHandlers.has(documentName)) {
      const handler = (update, origin) => {
        if (origin === REMOTE_ORIGIN || this.closed || !this.pub) return;
        const payload = JSON.stringify({
          origin: this.instanceId,
          update: Buffer.from(update).toString('base64'),
        });
        void this.pub.publish(this.docChannel(documentName), payload).catch((err) => {
          this.log.error?.('redis-sync publish update failed', err?.message || err);
        });
      };
      this.updateHandlers.set(documentName, handler);
      document.on('update', handler);
    }
  }

  async afterUnloadDocument({ documentName }) {
    const doc = this.documents.get(documentName);
    const handler = this.updateHandlers.get(documentName);
    if (doc && handler) {
      doc.off('update', handler);
    }
    this.updateHandlers.delete(documentName);
    this.documents.delete(documentName);
    if (this.sub && !this.closed) {
      try {
        await this.sub.unsubscribe(this.docChannel(documentName));
      } catch {
        // Ignore teardown unsubscribe errors.
      }
    }
  }

  async onDestroy() {
    this.closed = true;
    for (const [documentName, handler] of this.updateHandlers.entries()) {
      this.documents.get(documentName)?.off('update', handler);
    }
    this.updateHandlers.clear();
    this.documents.clear();
    await Promise.allSettled([this.sub?.quit?.(), this.pub?.quit?.()]);
  }
}
