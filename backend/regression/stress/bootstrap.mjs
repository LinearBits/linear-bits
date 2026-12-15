import crypto from 'node:crypto';
import { mapWithConcurrency, requireResponse } from './http.mjs';

function setupIP(index, block = 22) {
  return `198.${block}.${Math.floor(index / 250)}.${(index % 250) + 1}`;
}

export async function bootstrapStressData(config, accountCount) {
  const runId = `${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;
  const admin = await requireResponse({
    ...config,
    path: '/api/auth/login',
    method: 'POST',
    ip: setupIP(1),
    body: { email: config.adminEmail, password: config.adminPassword }
  }, [200], 'admin login');
  if (!admin.cookie) throw new Error('admin login did not return a session cookie');

  const emails = Array.from({ length: accountCount }, (_, index) => `stress-${runId}-${index}@example.invalid`);

  // Account creation is fixture setup, not measured traffic. Keep password
  // hashing bounded so a busy developer workstation cannot invalidate the
  // actual HTTP/WebSocket profile before it starts.
  const accounts = await mapWithConcurrency(emails, 4, async (email, index) => {
    const username = `stress_${runId.slice(0, 10)}_${index}`;
    const signup = await requireResponse({
      ...config,
      path: '/api/auth/signup',
      method: 'POST',
      timeoutMs: 15000,
      ip: setupIP(index + 10),
      body: {
        email,
        username,
        password: config.learnerPassword,
        display_name: `Stress Learner ${index + 1}`,
        accept_terms: true,
      }
    }, [200], `stress signup ${index + 1}`);
    if (!signup.cookie || !signup.body?.profile_id) {
      throw new Error(`stress signup ${index + 1} omitted session identity`);
    }
    // Saved learner data is Pro; a Free account answers 402 on every write.
    await requireResponse({
      ...config,
      cookie: admin.cookie,
      path: '/api/admin/comps',
      method: 'POST',
      ip: setupIP(index + 10, 24),
      body: { email, duration: 'week', plan_id: 'pro', note: 'Disposable local stress fixture' }
    }, [200], `stress pro grant ${index + 1}`);
    return {
      index,
      cookie: signup.cookie,
      profileId: signup.body.profile_id,
      ip: setupIP(index + 1, 23),
      roomCode: crypto.randomBytes(3).toString('hex').toUpperCase()
    };
  });

  const ids = {
    courseId: `stress-course-${runId}`,
    topicId: `stress-topic-${runId}`,
    problemId: `stress-problem-${runId}`,
    itemId: `stress-item-${runId}`
  };
  await requireResponse({
    ...config,
    cookie: admin.cookie,
    path: '/api/content/courses',
    method: 'POST',
    ip: setupIP(3),
    body: { id: ids.courseId, title: `Stress Course ${runId}`, description: 'Disposable local stress fixture' }
  }, [200], 'stress course');
  await requireResponse({
    ...config,
    cookie: admin.cookie,
    path: '/api/content/topics',
    method: 'POST',
    ip: setupIP(3),
    body: { id: ids.topicId, courseId: ids.courseId, title: `Stress Topic ${runId}` }
  }, [200], 'stress topic');
  await requireResponse({
    ...config,
    cookie: admin.cookie,
    path: '/api/content/problems',
    method: 'POST',
    ip: setupIP(3),
    body: { id: ids.problemId, title: `Stress Problem ${runId}`, difficulty: 'Easy', tags: ['stress'], solutions: [] }
  }, [200], 'stress problem');
  await requireResponse({
    ...config,
    cookie: admin.cookie,
    path: '/api/content/items',
    method: 'POST',
    ip: setupIP(3),
    body: {
      id: ids.itemId,
      courseId: ids.courseId,
      topicId: ids.topicId,
      problemId: ids.problemId,
      kind: 'problem',
      title: `Stress Item ${runId}`,
      curriculumRole: 'core',
      requiredForCompletion: true,
      skillIds: ['stress.contract'],
      learningObjectives: ['Exercise the local stress contract.'],
      contentVersion: `stress-${runId}`,
      sortOrder: 1
    }
  }, [200], 'stress item');
  await requireResponse({
    ...config,
    cookie: admin.cookie,
    path: `/api/content/items/${ids.itemId}/publish`,
    method: 'POST',
    ip: setupIP(3),
    body: {}
  }, [200], 'publish stress item');

  const games = await requireResponse({ ...config, path: '/api/games', ip: setupIP(4) }, [200], 'game catalog');
  if (!Array.isArray(games.body) || !games.body[0]?.id) throw new Error('game catalog is empty');
  const gameId = games.body[0].id;

  await mapWithConcurrency(accounts, 12, async (account) => {
    await requireResponse({
      ...config,
      cookie: account.cookie,
      path: `/api/rooms/${account.roomCode}`,
      method: 'PUT',
      ip: account.ip,
      body: {
        title: `Stress Room ${account.index + 1}`,
        game_id: gameId,
        mode: 'duel',
        capacity: 2,
        is_public: true
      }
    }, [200], `stress room ${account.index + 1}`);
  });

  return {
    runId,
    adminCookie: admin.cookie,
    accounts,
    gameId,
    learningProblemId: 'two-sum-sorted',
    ...ids,
    startedAt: new Date().toISOString()
  };
}
