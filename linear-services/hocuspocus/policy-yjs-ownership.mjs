/**
 * Per-document Yjs client-ID ownership enforcement and awareness meta pruning.
 */
import { awarenessClientsOf, refusal } from './policy-yjs-frames.mjs';
import { adoptable, insertedClients } from './policy-yjs-roots.mjs';

/**
 * Which user each Yjs client id of a document belongs to, so a restricted
 * connection (one whose token denies root types) inserts structs only under
 * client ids of its own.
 *
 * Yjs takes a struct's id on trust. A guest sent structs under the host's
 * client id at or past the host's next clock, parented to a root the guest may
 * write; writtenDeniedRoots passed them, and the host's real item at that clock
 * then arrived as one the document already held and was dropped — an edit to
 * the canvas graph included.
 *
 * - Claiming: the user whose live update (isLiveUpdate) first inserts under an
 *   unowned client id owns it. Every writable connection claims, so a host's id
 *   is the host's from its first edit. A sync step 2 never claims: it replays
 *   the sender's whole view of the document, other clients' structs included,
 *   and says nothing about who wrote them. Ids are random, so nobody can know
 *   one before its writer's first edit reaches the relay.
 * - Enforcing, for restricted users only: every client id an update inserts
 *   under must be the user's own, or unowned and adoptable (new to the
 *   document, or with history only in roots the user may write). Anything else
 *   refuses the whole update. A sync step 2 in which an honest guest replays
 *   the host's structs the relay lost is refused too; holding the connection
 *   costs it a resync, and the step goes through once the host has restored
 *   them (or the guest reloads).
 * - Unloads and restarts: owners outlive a document's unload for `retainMs`,
 *   within `maxRetainedClients` ids, so a reconnect that reloads the document
 *   keeps them. A restart loses them. An honest guest keeps its client id
 *   across one, and its history lies in roots it may write, so it adopts its id
 *   again on its next edit; a host's id that has written the canvas graph cannot
 *   be adopted by a guest denied it.
 */
export function createClientOwnership({
  retainMs = 24 * 60 * 60 * 1000,
  maxRetainedClients = 100_000,
  maxClientsPerOwner = 32,
  maxAwarenessEntries = 32,
  maxRetainedPerDocument = 256,
  releaseIdleMs = 60_000,
  now = Date.now,
} = {}) {
  /**
   * Loaded documents: name → { owners: Map<clientID, owner>, byOwner: Map<owner, Map<clientID, lastSeen>> }.
   * Each owner's map is in least-recently-used order: a claim past
   * `maxClientsPerOwner` releases that owner's stalest id rather than refusing,
   * since every page load brings a fresh random id and a hard cap locked users
   * out of a document after enough reloads. Only an id unseen for
   * `releaseIdleMs` is released — an open tab renews its awareness every 15s —
   * so a tab still in use never loses its id to a guest who adopts it; with
   * none idle, the claim is refused as before. A released id is unowned, as
   * after a restart, and `adoptable` still keeps a guest off one with denied history.
   */
  /** @type {Map<string, { owners: Map<number, string>, byOwner: Map<string, Map<number, number>> }>} */
  const live = new Map();
  /** Unloaded documents, oldest unload first. */
  /** @type {Map<string, { owners: Map<number, string>, at: number }>} */
  const retained = new Map();
  /** Bounded awareness-only clientIDs tracked for read-only spectators (never ownership claims). */
  /** @type {Map<string, Map<string, Map<number, number>>>} */
  const readOnlyAwareness = new Map();
  let retainedClients = 0;

  const buildByOwner = (owners) => {
    const byOwner = new Map();
    for (const [client, owner] of owners) {
      let clients = byOwner.get(owner);
      if (!clients) byOwner.set(owner, (clients = new Map()));
      // Reloaded from an unload: no connection was holding it.
      clients.set(client, 0);
    }
    return byOwner;
  };
  const prune = () => {
    const t = now();
    for (const [name, entry] of retained) {
      if (t - entry.at < retainMs && retainedClients <= maxRetainedClients) break;
      retained.delete(name);
      retainedClients -= entry.owners.size;
    }
  };
  /** A document's state, back among the loaded ones; undefined when it has none. */
  const docStateOf = (name) => {
    const existing = live.get(name);
    if (existing) return existing;
    const entry = retained.get(name);
    if (!entry) return undefined;
    retained.delete(name);
    retainedClients -= entry.owners.size;
    const state = { owners: entry.owners, byOwner: buildByOwner(entry.owners) };
    live.set(name, state);
    return state;
  };
  const ensureDocState = (name) => {
    const existing = docStateOf(name);
    if (existing) return existing;
    const state = { owners: new Map(), byOwner: new Map() };
    live.set(name, state);
    return state;
  };
  const claimForOwner = (state, client, owner) => {
    state.owners.set(client, owner);
    let clients = state.byOwner.get(owner);
    if (!clients) state.byOwner.set(owner, (clients = new Map()));
    clients.set(client, now());
    for (const stale of clients.keys()) {
      if (clients.size <= maxClientsPerOwner) break;
      clients.delete(stale);
      state.owners.delete(stale);
    }
  };
  const touch = (state, client, owner) => {
    const clients = state?.byOwner.get(owner);
    if (!clients?.delete(client)) return;
    clients.set(client, now());
  };
  /** How many new ids `owner` may claim: free slots plus its ids idle long enough to release. */
  const room = (state, owner) => {
    const clients = state?.byOwner.get(owner);
    if (!clients) return maxClientsPerOwner;
    let free = maxClientsPerOwner - clients.size;
    const t = now();
    for (const seen of clients.values()) {
      if (t - seen < releaseIdleMs) break;
      free += 1;
    }
    return free;
  };
  const trimForRetention = (state) => {
    const cap = Math.min(maxRetainedPerDocument, maxRetainedClients);
    if (cap <= 0) return new Map();
    if (state.owners.size <= cap) return state.owners;
    // Keep the most recently active client IDs rather than oldest insertion order.
    const ranked = [];
    for (const [client, owner] of state.owners) {
      const seen = state.byOwner.get(owner)?.get(client) ?? 0;
      ranked.push([client, owner, seen]);
    }
    ranked.sort((a, b) => b[2] - a[2]);
    const trimmed = new Map();
    for (let i = 0; i < cap && i < ranked.length; i += 1) {
      trimmed.set(ranked[i][0], ranked[i][1]);
    }
    return trimmed;
  };

  return {
    /**
     * Judges an update a writable connection sent, before it is applied, and
     * records the client ids it claims. Returns the scope violation to hold the
     * connection for (holdConnectionForScope): `'*'` when a restricted user
     * inserts under a client id it may not write, nothing otherwise.
     *
     * @param {Y.Doc & { name: string }} document
     * @param {Uint8Array} update
     * @param {{ owner?: string, deny: ReadonlySet<string>, claim: boolean }} writer
     *   `claim`: the update is a live one (isLiveUpdate).
     * @returns {Set<string>}
     */
    admit(document, update, { owner, deny, claim, decoded = null }) {
      const violated = new Set();
      const restricted = deny.size > 0;
      const claiming = claim && Boolean(owner);
      if (!restricted && !claiming) return violated;
      prune();
      const clients = insertedClients(document, update, decoded);
      if (clients === null) {
        if (restricted) violated.add('*');
        return violated;
      }
      let state = docStateOf(document.name);
      const owners = state?.owners;
      const claims = [];
      for (const client of clients) {
        const current = owners?.get(client);
        if (current !== undefined && current === owner) {
          touch(state, client, owner);
          continue;
        }
        if (restricted && (current !== undefined || !adoptable(document, client, deny))) {
          violated.add('*');
          return violated;
        }
        if (current === undefined && claiming) claims.push(client);
      }
      if (claims.length === 0) return violated;
      const allowed = room(state, owner);
      if (claims.length > allowed) {
        if (restricted) {
          violated.add('*');
          return violated;
        }
        claims.length = allowed;
        if (allowed === 0) return violated;
      }
      if (!state) state = ensureDocState(document.name);
      for (const client of claims) claimForOwner(state, client, owner);
      return violated;
    },
    /**
     * Binds unowned non-null Awareness clientIDs to `owner` before any Yjs edit
     * lands, blocks peers (including read-only spectators) from spoofing
     * another owner's clientID or poisoning clocks, and caps clientIDs claimed
     * per owner so `document.awareness.meta` cannot grow unboundedly.
     */
    recordAwareness(document, frame, { owner, deny = new Set(), readOnly = false } = {}) {
      const clients = awarenessClientsOf(frame, maxAwarenessEntries);
      if (clients === undefined) return;
      if (clients === 'too-many') throw refusal('awareness-too-many-clients');
      const restricted = Boolean(readOnly || deny.size > 0);
      if (clients === null) {
        if (restricted || owner) throw refusal('invalid-awareness');
        return;
      }
      const MAX_AWARENESS_CLOCK = 1_000_000_000;
      prune();
      let state = docStateOf(document.name);
      const owners = state?.owners;
      const claims = new Set();
      for (const { clientID, clock, nonNull } of clients) {
        if (clock > MAX_AWARENESS_CLOCK) {
          throw refusal('invalid-awareness-clock');
        }
        const current = owners?.get(clientID);
        if (current !== undefined && current !== owner) {
          if (restricted || owner) throw refusal('awareness-client-mismatch');
          continue;
        }
        if (current !== undefined) {
          touch(state, clientID, owner);
          continue;
        }
        // Read-only peers may only emit non-null presence under bounded
        // per-owner clientIDs (tracked separately so ownerOf stays undefined)
        // and may not emit null tombstones for unowned IDs.
        if (readOnly) {
          let byOwner = readOnlyAwareness.get(document.name);
          let seen = owner ? byOwner?.get(owner) : undefined;
          if (!nonNull) {
            if (!seen?.has(clientID)) throw refusal('awareness-client-mismatch');
            seen.delete(clientID);
            if (seen.size === 0) byOwner.delete(owner);
            continue;
          }
          if (owner) {
            if (!byOwner) readOnlyAwareness.set(document.name, (byOwner = new Map()));
            if (!seen) byOwner.set(owner, (seen = new Map()));
            if (seen.has(clientID)) {
              seen.delete(clientID);
              seen.set(clientID, now());
            } else {
              const t = now();
              for (const [id, last] of seen) {
                if (seen.size < maxClientsPerOwner || t - last < releaseIdleMs) break;
                seen.delete(id);
              }
              if (seen.size >= maxClientsPerOwner) throw refusal('awareness-client-limit');
              seen.set(clientID, t);
            }
          }
          continue;
        }
        if (nonNull && owner) {
          if (deny.size > 0 && !adoptable(document, clientID, deny)) {
            throw refusal('awareness-client-mismatch');
          }
          claims.add(clientID);
        }
      }
      if (claims.size === 0) return;
      if (claims.size > room(state, owner)) throw refusal('awareness-client-limit');
      if (!state) state = ensureDocState(document.name);
      for (const clientID of claims) claimForOwner(state, clientID, owner);
    },
    /** The document was unloaded: keep a bounded slice of its owners for a reload. */
    unloaded(name) {
      const state = docStateOf(name);
      live.delete(name);
      readOnlyAwareness.delete(name);
      if (state?.owners.size) {
        const kept = trimForRetention(state);
        if (kept.size) {
          retained.set(name, { owners: kept, at: now() });
          retainedClients += kept.size;
        }
      }
      prune();
    },
    /** The user owning `client` in document `name`, if any (for tests). */
    ownerOf(name, client) {
      return (live.get(name)?.owners ?? retained.get(name)?.owners)?.get(client);
    },
  };
}


/**
 * Removes expired entries from Yjs Awareness's `meta` map (Yjs deletes stale
 * clients from `states` after 30s, never from `meta`), preventing unbounded
 * memory growth on long-lived rooms.
 */
export function pruneAwarenessMeta(document, { maxEntries = 256, maxIdleMs = 5 * 60_000, now = Date.now } = {}) {
  const awareness = document?.awareness;
  if (!awareness?.meta || !awareness?.states || awareness.meta.size <= maxEntries) return 0;
  const cutoff = now() - maxIdleMs;
  let removed = 0;
  for (const [clientID, meta] of awareness.meta) {
    if (awareness.states.has(clientID)) continue;
    if ((meta?.lastUpdated ?? 0) < cutoff) {
      awareness.meta.delete(clientID);
      removed += 1;
    }
  }
  return removed;
}
