import { platformFetchStatus, type FetchResult } from '@linearbits/shared/api/client';

export type EngagementPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export type EngagementReport = {
  window: {
    period: EngagementPeriod;
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    problemId?: string;
    pattern?: string;
    planId?: string;
  };
  overview: {
    registeredUsers: number;
    newUsers: number;
    previousNewUsers: number;
    activeUsers: number;
    consentedActiveUsers: number;
    previousActiveUsers: number;
    returningUsers: number;
    dau: number;
    wau: number;
    mau: number;
    sessions: number;
    observedSessionMinutes: number;
    logins: number;
    retainedUsers: number;
    inactiveUsers30d: number;
    consistentPracticeUsers: number;
    signupReturners: number;
    sessionsPerConsentedUser: number;
    loginsPerConsentedUser: number;
  };
  trends: {
    codeRuns: number;
    previousCodeRuns: number;
    roomVisits: number;
    previousRoomVisits: number;
    featureActivations: number;
    previousActivations: number;
    verifiedSolves: number;
    previousVerifiedSolves: number;
  };
  events: {
    name: string;
    feature: string;
    action: string;
    outcome: string;
    uses: number;
    users: number;
    sessions: number;
  }[];
  features: {
    name: string;
    action: string;
    uses: number;
    users: number;
    eligibleUsers: number;
    eligibleAdopters: number;
  }[];
  featureJourneys: {
    name: string;
    contexts: number;
    problemLinked: number;
    laterAttempts: number;
    laterVerifiedSolves: number;
    completedContexts: number;
    returningUsers: number;
  }[];
  featureResources: {
    name: string;
    context: string;
    action: string;
    contentId: string;
    uses: number;
    users: number;
    laterProblemUsers: number;
    laterRunUsers: number;
  }[];
  coding: {
    executions: number;
    successfulExecutions: number;
    failedExecutions: number;
    runnerErrors: number;
    ungradedExecutions: number;
    uniqueRunners: number;
    executionsPerActiveUser: number;
    averageReportedAttemptsBeforeFirstSolve: number;
    repeatWithoutProgressUsers: number;
  };
  problems: {
    id: string;
    opens: number;
    uniqueVisitors: number;
    attempts: number;
    reportedPasses: number;
    failedAttempts: number;
    verifiedSolves: number;
    revisitUsers: number;
    completedOpeners: number;
    maturedOpeners: number;
    abandonedOpeners: number;
  }[];
  rooms: {
    id: string;
    sceneId: string;
    visits: number;
    uniqueVisitors: number;
    repeatVisits: number;
    interactions: number;
    codingAfterRoomUsers: number;
    verifiedSolvesAfterRoom: number;
  }[];
  plans: {
    id: string;
    title: string;
    views: number;
    viewers: number;
    detailViews: number;
    starts: number;
    activeFollowers: number;
    completions: number;
    completedItems: number;
    verifiedPlanProblems: number;
    averageProgressPct: number;
    abandonedFollowers: number;
    users: number;
    runStarts: number;
    runFinishes: number;
    itemCompletionsInPeriod: number;
    returningFollowers: number;
  }[];
  patterns: { id: string; users: number; opens: number; attempts: number }[];
  navigation: { from: string; to: string; users: number; moves: number }[];
  sections: {
    id: string;
    visitors: number;
    views: number;
    entrances: number;
    firstObserved: number;
    lastObserved: number;
    codingAfter: number;
  }[];
  navigationPaths: { first: string; second: string; third: string; users: number; paths: number }[];
  scheduling: {
    bookingsCreated: number;
    bookingsCompleted: number;
    bookingsDue: number;
    bookingsCanceled: number;
    noShows: number;
    upcomingConfirmed: number;
    uniqueKnownBookers: number;
    returningKnownBookers: number;
  };
  collaboration: {
    created: number;
    ended: number;
    sessionsJoined: number;
    uniqueParticipants: number;
    sessionsWithTwoOrMore: number;
    repeatParticipants: number;
    averageEndedMinutes: number;
  };
  interviews: {
    created: number;
    ended: number;
    sessionsJoined: number;
    uniqueParticipants: number;
    sessionsWithTwoOrMore: number;
    repeatParticipants: number;
    averageEndedMinutes: number;
  };
  email: {
    eligibleAccounts: number;
    categories: {
      category: string;
      subscribers: number;
      optIns: number;
      optOuts: number;
      unsubscribes: number;
      delivered: number;
      failed: number;
      suppressed: number;
    }[];
  };
  feedback: {
    total: number;
    previousTotal: number;
    critical: number;
    unresolved: number;
    kinds: { label: string; count: number }[];
    themes: { label: string; count: number }[];
    signals: {
      topic: string;
      feature: string;
      kind: string;
      count: number;
      previousCount: number;
      unresolvedCount: number;
      severity: string;
      potentiallyCritical: boolean;
      references: { id: string; reference: string }[];
    }[];
    issues: {
      id: string;
      reference: string;
      kind: string;
      severity: string;
      status: string;
      target: string;
      reports: number;
    }[];
    actions: {
      issue: string;
      category: string;
      frequency: number;
      impact: string;
      priority: string;
      recommendation: string;
      evidence: string;
      references: { id: string; reference: string }[];
      rootCause: string;
    }[];
    method: string;
  };
  monetization?: {
    paywallViews: number;
    lockViews: number;
    upgradeDialogViews: number;
    checkoutStarts: number;
    purchases: number;
    quotaWalls: number;
    quotaExhausted: number;
    portalOpens: number;
    byReason: { key: string; events: number; users: number }[];
    byFeature: { key: string; events: number; users: number }[];
    byPlan: { key: string; events: number; users: number }[];
  };
  telemetry?: {
    eventsIngested: number;
    distinctEventNames: number;
    bySection: { key: string; events: number; users: number }[];
    topMonetizationSteps: { key: string; events: number; users: number }[];
  };
  daily: {
    day: string;
    activeUsers: number;
    newUsers: number;
    verifiedSolves: number;
    feedback: number;
  }[];
  funnel: { step: string; users: number }[];
  cohorts: {
    week: string;
    users: number;
    firstRun7d: number | null;
    firstSolve7d: number | null;
    week1: number | null;
    week2: number | null;
    week3: number | null;
  }[];
  definitions: Record<string, string>;
};

export async function fetchEngagementReport(
  filters: URLSearchParams,
  signal?: AbortSignal,
): Promise<FetchResult<EngagementReport>> {
  const params = new URLSearchParams();
  for (const key of ['period', 'from', 'to', 'problem', 'pattern', 'plan']) {
    const value = filters.get(key);
    if (value) params.set(key, value);
  }
  return platformFetchStatus<EngagementReport>(
    `/api/admin/engagement?${params}`,
    signal ? { signal } : {},
  );
}
