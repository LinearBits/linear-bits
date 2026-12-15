import { readFile } from 'node:fs/promises';
import WebSocket from 'ws';
import { BOARD_MODES } from '../../src/surfaces/career/interview/board/boardModeRegistry.ts';
import {
  addIdeaNote,
  readIdeaBoard,
} from '../../src/surfaces/career/interview/board/ideaBoardDocument.ts';
import {
  addStudyAgendaItem,
  readStudyBoard,
} from '../../src/surfaces/career/interview/study/studyBoardDocument.ts';
import { collabSession, defaultInterviewRuntime } from '../../src/lib/session/types.ts';
import { buildSessionRoomState } from '../../src/surfaces/collaboration/realtime/roomState.ts';
import {
  boardSharePolicyOf,
  boardShareWithMode,
} from '../../src/surfaces/career/interview/board/boardSharePolicy.ts';
import {
  collabClient,
  destroyCollab,
  waitForProviderSync,
  waitForValue,
} from './workflow-audit/collabClient.mjs';

const appUrl = new URL(process.env.QA_APP_URL || 'http://127.0.0.1:8185');
const apiUrl = new URL(process.env.QA_API_URL || 'http://127.0.0.1:8186');
const hocuspocusUrl = new URL(process.env.QA_HOCUSPOCUS_URL || 'ws://127.0.0.1:8187');
if (
  !['127.0.0.1', 'localhost'].includes(appUrl.hostname) ||
  !['127.0.0.1', 'localhost'].includes(apiUrl.hostname) ||
  !['127.0.0.1', 'localhost'].includes(hocuspocusUrl.hostname)
) {
  throw new Error('Ten-person QA is restricted to an isolated local stack');
}

const envPath = process.env.QA_BACKEND_ENV_FILE;
if (!envPath) throw new Error('Set QA_BACKEND_ENV_FILE to the isolated audit backend.env');
const envText = await readFile(envPath, 'utf8');
const passwordLine = envText
  .split(/\r?\n/)
  .find((line) => line.startsWith('SEED_TEST_USER_PASSWORD='));
const password = passwordLine?.slice('SEED_TEST_USER_PASSWORD='.length);
if (!password) throw new Error('The isolated audit has no seeded QA password');

const config = { appUrl, hocuspocusUrl, timeoutMs: 30_000 };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const modes = BOARD_MODES.map((mode) => mode.id);
if (modes.join(',') !== 'interview,retro,study,workshop,freeform') {
  throw new Error('Canvas mode registry changed; review the QA matrix');
}

async function request(path, cookie, body, method = 'POST') {
  const response = await fetch(new URL(path, apiUrl), {
    method,
    headers: {
      'Content-Type': 'application/json',
      Origin: appUrl.origin,
      ...(cookie ? { Cookie: `linear_pad_session=${cookie}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`QA API request returned HTTP ${response.status}`);
  return response;
}

async function qaCookie(number) {
  const response = await request('/api/auth/login', null, {
    identifier: `test${number}@linearbits.com`,
    password,
  });
  const raw = response.headers
    .getSetCookie()
    .find((entry) => entry.startsWith('linear_pad_session='));
  const cookie = raw?.match(/^linear_pad_session=([^;]+)/)?.[1];
  if (!cookie) throw new Error(`QA person ${number} did not receive a session`);
  const meResponse = await fetch(new URL('/api/auth/me', apiUrl), {
    headers: { Cookie: `linear_pad_session=${cookie}`, Origin: appUrl.origin },
  });
  if (!meResponse.ok) throw new Error(`QA person ${number} could not verify their profile`);
  const me = await meResponse.json();
  if (typeof me.id !== 'string' || !me.id) throw new Error(`QA person ${number} has no profile id`);
  return { cookie, profileId: me.id, name: me.display_name || `Test ${number}` };
}

async function qaToken(cookie, documentName, guestToken) {
  const response = await request('/api/collab/token', cookie, {
    documentName,
    ...(guestToken ? { guestToken } : {}),
  });
  const payload = await response.json();
  if (typeof payload.token !== 'string' || !payload.token) {
    throw new Error('The collaboration token endpoint returned no live token');
  }
  return payload.token;
}

async function newRoomCode(cookie) {
  const response = await fetch(new URL('/new', apiUrl), {
    headers: {
      Origin: appUrl.origin,
      ...(cookie ? { Cookie: `linear_pad_session=${cookie}` } : {}),
    },
  });
  if (!response.ok) throw new Error(`Room mint returned HTTP ${response.status}`);
  const body = await response.json();
  if (typeof body.code !== 'string' || !/^[A-Z2-9]{4,12}$/.test(body.code)) {
    throw new Error('Room mint returned no valid code');
  }
  return body.code;
}

async function joinRelay(person, documentName) {
  const url = new URL('/ws', apiUrl);
  url.protocol = 'ws:';
  url.searchParams.set('room', documentName);
  url.searchParams.set('name', person.name);
  url.searchParams.set('pid', person.profileId);
  url.searchParams.set('members', '1');
  url.searchParams.set('cap', '10');
  const socket = new WebSocket(url, {
    headers: { Cookie: `linear_pad_session=${person.cookie}`, Origin: appUrl.origin },
  });
  const peer = { socket, self: null, players: [], spectators: [], state: null };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Room relay did not welcome a QA person')),
      config.timeoutMs,
    );
    socket.on('message', (raw) => {
      let frame;
      try {
        frame = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (frame.t === 'error') {
        clearTimeout(timer);
        reject(new Error(`Room relay rejected a QA person: ${frame.msg || 'unknown'}`));
      } else if (frame.t === 'welcome') {
        peer.self = frame.self;
        peer.players = frame.players;
        peer.spectators = frame.spectators;
        peer.state = frame.state;
        clearTimeout(timer);
        resolve();
      } else if (frame.t === 'state') {
        peer.state = frame.d;
      } else if (frame.t === 'peer-join') {
        if (frame.peer.role === 'spectator') peer.spectators = [...peer.spectators, frame.peer];
        else peer.players = [...peer.players, frame.peer];
      } else if (frame.t === 'peer-leave') {
        peer.players = peer.players.filter((entry) => entry.id !== frame.peer.id);
        peer.spectators = peer.spectators.filter((entry) => entry.id !== frame.peer.id);
      }
    });
    socket.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.on('close', () => {
      if (!peer.self) {
        clearTimeout(timer);
        reject(new Error('Room relay closed before welcome'));
      }
    });
  });
  return peer;
}

const people = [];
for (let number = 1; number <= 10; number++) people.push(await qaCookie(number));
if (new Set(people.map((person) => person.profileId)).size !== 10) {
  throw new Error('The QA logins did not resolve to ten distinct profiles');
}
const documentName = await newRoomCode();
const relays = [];
let clients = [];
let expectedCards = 0;

function assertEditorSeats(relaySet, label) {
  const editorRoles = new Set(['host', 'guest', 'player']);
  const selfIds = new Set(relaySet.map((relay) => relay.self?.id));
  if (selfIds.size !== 10 || selfIds.has(undefined)) {
    throw new Error(`${label}: ten distinct people did not receive seats`);
  }
  for (const relay of relaySet) {
    const rosterIds = new Set(relay.players.map((player) => player.id));
    if (
      relay.players.length !== 10 ||
      rosterIds.size !== 10 ||
      [...selfIds].some((id) => !rosterIds.has(id)) ||
      relay.spectators.length !== 0 ||
      !editorRoles.has(relay.self?.role) ||
      relay.players.some((player) => !editorRoles.has(player.role))
    ) {
      throw new Error(`${label}: a QA person is absent or has a watch-only role`);
    }
  }
}

try {
  for (const person of people) relays.push(await joinRelay(person, documentName));
  await waitForValue(
    () => relays.every((relay) => relay.players.length === 10),
    true,
    'ten-person live room roster',
    { config, delay },
  );
  assertEditorSeats(relays, 'initial roster');
  console.log('[ok] live relay: ten distinct signed-in people occupy ten editor seats');

  const tokens = await Promise.all(people.map((person) => qaToken(person.cookie, documentName)));
  clients = tokens.map((token) => collabClient(documentName, token, config));
  const synced = clients.map((client, index) =>
    waitForProviderSync(client.provider, `person ${index + 1}`, config),
  );
  await Promise.all([...clients.map((client) => client.socket.connect()), ...synced]);

  for (const [phase, mode] of modes.entries()) {
    const session = {
      ...collabSession(),
      interviewRuntime: {
        ...defaultInterviewRuntime(),
        boardShare: boardShareWithMode(
          relays[0].state?.session?.interviewRuntime?.boardShare,
          mode,
        ),
      },
    };
    relays[0].socket.send(JSON.stringify({ t: 'state', d: buildSessionRoomState(session) }));
    await waitForValue(
      () => relays.every((relay) => boardSharePolicyOf(relay.state?.session).mode === mode),
      true,
      `${mode} published room mode`,
      { config, delay },
    );
    assertEditorSeats(relays, `${mode} roster`);

    clients.forEach((client, index) => {
      const id = addIdeaNote(
        client.doc,
        { x: index * 240, y: phase * 360 },
        `test${index + 1}`,
        null,
        { title: `${mode} person ${index + 1}`, body: `QA ${mode} edit ${index + 1}` },
        `qa-${mode}-${index + 1}`,
      );
      if (!id) throw new Error(`Person ${index + 1} could not add a ${mode} card`);
    });
    expectedCards += 10;
    await waitForValue(
      () => clients.every((client) => readIdeaBoard(client.doc).notes.length === expectedCards),
      true,
      `${mode} ten-person card convergence`,
      { config, delay },
    );

    const sharedId = `qa-${mode}-shared`;
    addIdeaNote(
      clients[0].doc,
      { x: 0, y: phase * 360 + 180 },
      'test1',
      null,
      { title: `${mode} shared edit`, body: '' },
      sharedId,
    );
    expectedCards++;
    await waitForValue(
      () => clients.every((client) => client.doc.getMap('idea-board-notes-v1').has(sharedId)),
      true,
      `${mode} shared card admission`,
      { config, delay },
    );
    clients.forEach((client, index) => {
      client.doc
        .getMap('idea-board-notes-v1')
        .get(sharedId)
        .get('body')
        .insert(0, `[${mode}:${index + 1}]`);
    });
    await waitForValue(
      () =>
        clients.every((client) => {
          const body = client.doc
            .getMap('idea-board-notes-v1')
            .get(sharedId)
            .get('body')
            .toString();
          return clients.every((_, index) => body.includes(`[${mode}:${index + 1}]`));
        }),
      true,
      `${mode} shared-card text convergence`,
      { config, delay },
    );
    console.log(
      `[ok] ${mode}: published to ten live seats; ten Yjs clients added cards and edited one shared card`,
    );
  }
  await waitForValue(
    () => clients.every((client) => !client.provider.hasUnsyncedChanges),
    true,
    'all collaboration updates acknowledged',
    { config, delay },
  );
} finally {
  clients.forEach(destroyCollab);
  relays.forEach((relay) => relay.socket.close());
}

await delay(3_000);
const restored = collabClient(documentName, await qaToken(people[0].cookie, documentName), config);
try {
  const synced = waitForProviderSync(restored.provider, 'reconnected person 1', config);
  await Promise.all([restored.socket.connect(), synced]);
  await waitForValue(
    () => readIdeaBoard(restored.doc).notes.length === expectedCards,
    true,
    'persisted ten-person board',
    { config, delay },
  );
  console.log(
    `[ok] persistence: ${expectedCards} shared cards recovered after all ten peers disconnected`,
  );
} finally {
  destroyCollab(restored);
}

const studyHost = people[1]; // the isolated audit seeds test2 as Pro
const studyGuests = people.filter((person) => person.profileId !== studyHost.profileId);
const studyRoomCode = await newRoomCode(studyHost.cookie);
const studyCreated = await request('/api/interviews', studyHost.cookie, {
  title: 'Ten-person study admission QA',
  purpose: 'study',
});
const studySession = await studyCreated.json();
if (!studySession.id || !studySession.guestToken || studySession.purpose !== 'study') {
  throw new Error('The persisted study session response is incomplete');
}
const studyRelays = [];
let studyClients = [];
try {
  const bound = await request(
    `/api/interviews/${studySession.id}`,
    studyHost.cookie,
    {
      roomCode: studyRoomCode,
    },
    'PATCH',
  );
  if ((await bound.json()).roomCode !== studyRoomCode) {
    throw new Error('The persisted study room code did not bind');
  }
  for (const [index, guest] of studyGuests.entries()) {
    const joined = await request(
      `/api/interviews/token/${studySession.guestToken}/join-request`,
      guest.cookie,
      { displayName: guest.name },
    );
    if ((await joined.json()).admissionStatus !== 'pending') {
      throw new Error(`Study guest ${index + 1} did not enter the waiting room`);
    }
    const approved = await request(
      `/api/interviews/sessions/${studySession.id}/participants/${guest.profileId}/approve`,
      studyHost.cookie,
      {},
    );
    if ((await approved.json()).admissionStatus !== 'approved') {
      throw new Error(`Study guest ${index + 1} was not approved`);
    }
  }
  const rosterResponse = await fetch(
    new URL(`/api/interviews/sessions/${studySession.id}/participants`, apiUrl),
    { headers: { Cookie: `linear_pad_session=${studyHost.cookie}`, Origin: appUrl.origin } },
  );
  if (!rosterResponse.ok) throw new Error('The persisted study roster was unavailable');
  const admitted = (await rosterResponse.json()).items.filter(
    (entry) => entry.admissionStatus === 'approved' && entry.role !== 'host',
  );
  const guestIds = new Set(studyGuests.map((guest) => guest.profileId));
  if (admitted.length !== 9 || admitted.some((entry) => !guestIds.has(entry.profileId))) {
    throw new Error('The persisted study roster did not approve nine distinct guests');
  }
  for (const person of [studyHost, ...studyGuests]) {
    studyRelays.push(await joinRelay(person, studyRoomCode));
  }
  await waitForValue(
    () => studyRelays.every((relay) => relay.players.length === 10),
    true,
    'ten-person admitted study roster',
    { config, delay },
  );
  assertEditorSeats(studyRelays, 'admitted study roster');

  const studyDocument = `interview:${studySession.id}`;
  const studyTokens = await Promise.all([
    qaToken(studyHost.cookie, studyDocument),
    ...studyGuests.map((guest) => qaToken(guest.cookie, studyDocument, studySession.guestToken)),
  ]);
  studyClients = studyTokens.map((token) => collabClient(studyDocument, token, config));
  const synced = studyClients.map((client, index) =>
    waitForProviderSync(client.provider, `study person ${index + 1}`, config),
  );
  await Promise.all([...studyClients.map((client) => client.socket.connect()), ...synced]);
  studyClients.forEach((client, index) => {
    if (
      !addStudyAgendaItem(client.doc, `Study contribution ${index + 1}`, `QA person ${index + 1}`)
    ) {
      throw new Error(`Study person ${index + 1} could not add an agenda item`);
    }
  });
  await waitForValue(
    () => studyClients.every((client) => readStudyBoard(client.doc).agenda.length === 10),
    true,
    'ten-person persisted study content',
    { config, delay },
  );
  await waitForValue(
    () => studyClients.every((client) => !client.provider.hasUnsyncedChanges),
    true,
    'study collaboration updates acknowledged',
    { config, delay },
  );
  console.log(
    '[ok] study admission: Pro host plus nine approved guests occupy ten editor seats and share ten agenda edits',
  );
} finally {
  studyClients.forEach(destroyCollab);
  studyRelays.forEach((relay) => relay.socket.close());
  await request(`/api/interviews/${studySession.id}/end`, studyHost.cookie, {});
  const removed = await fetch(new URL(`/api/interviews/${studySession.id}`, apiUrl), {
    method: 'DELETE',
    headers: { Cookie: `linear_pad_session=${studyHost.cookie}`, Origin: appUrl.origin },
  });
  if (!removed.ok) {
    console.error(`Study QA cleanup returned HTTP ${removed.status}`);
    process.exitCode = 1;
  }
}
