const allowlists = {
  hermetic: new Set(),
  integration: new Set(),
};

export function goSkipKey(packageName, testName, reason) {
  return JSON.stringify([packageName, testName, reason]);
}

function register(modes, packageName, reason, testNames) {
  for (const mode of modes) {
    for (const testName of testNames) {
      allowlists[mode].add(goSkipKey(packageName, testName, reason));
    }
  }
}

const hermetic = ['hermetic'];
const both = ['hermetic', 'integration'];

// The Pad -> ERP bridge tests book into the seeded LinearBits tenant: they need
// the ERP seed (backend/erp/cmd/seed) on top of the migrated database.
register(
  ['integration'],
  'github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge',
  'TEST_DATABASE_URL holds no seeded LINEARBITS bundle; seed it with backend/erp/cmd/seed',
  [
    'TestLearnCatchUpCompletesAssignedTrainingAfterADroppedEvent',
    'TestRevenuePosterBooksBillingPurchasesInThePlatformCompany',
  ],
);
register(
  ['integration'],
  'github.com/LinearBits/linear-bits/internal/app',
  'the database holds no seeded LinearBits tenant (run the ERP seed): no rows in result set',
  ['TestPeopleAndHiringAcrossLearnJobsAndERP'],
);

register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio',
  'maintainer Studio fixture is unavailable: data/editorial-scripts.json',
  ['TestYouTubeEditorialManifestMatchesBaselineSeed'],
);
register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio',
  'maintainer Studio fixture is unavailable: js/data/linear-video-imports.js',
  ['TestYouTubeStudioReal511CorpusLoading', 'TestYouTubeStudioPostgresEndToEndPersistence'],
);

register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/admin/admin', 'TEST_DATABASE_URL not set', [
  'TestResolvedFreeSetCountUsesPublicProblemVisibility',
  'TestClientErrorListAndDetail',
  'TestMetricsReportsMigrationAndSeedState',
  'TestBillingOverridesAndAuditCommitTogether',
  'TestResourceUpdateRenamingTheKeyReturnsTheRenamedRow',
]);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio',
  'TEST_DATABASE_URL is not configured',
  ['TestStudioScriptMetadataSurvivesTheDatabasePostgres'],
);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/admin/admin', 'DATABASE_URL not set', [
  'TestRoomsResourceListAgainstDB',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/app', 'TEST_DATABASE_URL not set', [
  'TestEnterpriseContinuityEndToEnd',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/app', 'DATABASE_URL not set', [
  'TestCalendlyBookingFlow',
  'TestCalendlyRejectsDetachedJobLink',
  'TestLearningProgressFlow',
  'TestArcadePrepPlanFlow',
  'TestArcadeGuestFlow',
  'TestArcadeCanvasFlow',
  'TestArcadeInterviewFlow',
  'TestContentCatalogSeed',
  'TestEveryRegisteredDomainAnswersItsContract',
  'TestReminderUnsubscribePageAndPostAreReachable',
  'TestClientErrorBeaconAcceptsLoggedOutReport',
  'TestProblemStatsReadIsAnonymous',
  'TestLearnerRoutesAreMountedAndRequireASession',
  'TestDripUnsubscribePageAndPostAreReachable',
  'TestCalendlyBookingLinkLimit',
  'TestSyncedRecordsRequireProAndFollowTheAccount',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/commerce/billing', 'TEST_DATABASE_URL not set', [
  'TestWebhookClaimLeaseRejectsStaleOwnerPostgres',
  'TestSubscriptionEventTransactionRejectsOlderConcurrentSnapshotPostgres',
  'TestSubscriptionEventAllowsEntitlementChildWritesPostgres',
  'TestRefundedOneTimeOfferIsFullyRevokedPostgres',
  'TestSubscriptionEventWatermarkIsPerSubscriptionPostgres',
  'TestListBillableAddonSubscriptionIDsPostgres',
  'TestBillingCycleMeterUpgradeTopsUpOncePostgres',
  'TestJobsCreditOffersStayOutOfCatalogAndCheckoutPostgres',
  'TestExistingStandaloneAddonUpdatesWithoutSecondCheckoutPostgres',
  'TestAddonCheckoutRequiresItsPurchasedOfferPostgres',
  'TestPlanDeletionKeepsSeparatelyBilledAddonPostgres',
  'TestAddonCheckoutForEndedSubscriptionIsAcknowledgedPostgres',
  'TestRefundOrDisputeOfAddonChargeEndsThatAddonPostgres/dispute',
  'TestRefundOrDisputeOfAddonChargeEndsThatAddonPostgres/full_refund',
  'TestRefundOrDisputeOfAddonChargeEndsThatAddonPostgres/partial_refund',
  'TestAddonOnlySubscriptionKeepsPlanTrialPostgres',
  'TestAddonAttachToTrialingPlanGoesToCheckoutPostgres',
  'TestAddonCheckoutLeavesPlanCycleMetersAlonePostgres',
  'TestRemoveAddonEndsWithPaidPeriodAndResolvesLegacyRowsPostgres',
  'TestRefundSummarySumsUSDAndCountsTheRestPostgres',
]);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/credential',
  'TEST_DATABASE_URL is not configured',
  [
    'TestIssueReusesPersistedIdentityAfterSlugRotationPostgres',
    'TestEvidenceAcceptsRunUnderEitherIDPostgres',
  ],
);
register(both, 'github.com/LinearBits/linear-bits/internal/platform/itemalias', 'catalogBoot.ts is not generated in backend-only builds', [
  'TestFoundationMatchesCatalog',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/platform/database', 'TEST_DATABASE_URL not set', [
  'TestEnterpriseFreshInstallAndTenancy',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/platform/database', 'DATABASE_URL not set', [
  'TestSeedContentReconcilesPopulatedCatalog',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement', 'TEST_DATABASE_URL not set', [
  'TestMeteredAllowanceKeepsSpendReferenceWhenLimitChanges',
  'TestBalancesMatchesPerMeterBalance',
  'TestRolloverGrantClaimsOncePerPeriodAndStopsAtTheCap',
  'TestSpendForUnlockDebitsAndOpensTheContentItPaidFor',
  'TestSpendForUnlockChargesOnceForTheSameTarget',
  'TestSpendForUnlockLeavesNothingBehindWhenItCannotAfford',
  'TestConcurrentReadsClaimTheAllowanceExactlyOnce',
  'TestConcurrentSpendsOnOneTargetChargeOnce',
  'TestTokenPricesAllKeepsADeactivatedRowRecoverable',
  'TestTokenUsageSummarisesOnlyThePeriodsPricedDebits',
  'TestSpendForUnlockConfirmedPriceRejectsRepriceWithoutDebit',
  'TestSpendForUnlockConfirmedPriceExistingGrantUsesZero',
  'TestSpendForUnlockConfirmedPriceConcurrentRequestsChargeOnce',
  'TestUnlockSeesAGrantMadeWhileItWaited/same_period',
  'TestUnlockSeesAGrantMadeWhileItWaited/next_period',
  'TestRefundedOneTimePurchaseLosesOfferAccessPostgres',
  'TestRecurringAddonPurchaseRowNeverGrantsAccessPostgres',
  'TestPeriodClaimTrimsAllowanceCarryoverButNotPaidCreditsPostgres',
  'TestReverseMeterGrantSurvivesConcurrentSpendsPostgres',
  'TestRecurringAddonKeepsAccessThroughDunningPostgres',
  'TestMigrationRetiresLearningTokenPrices',
  'TestReverseMeterGrantsByRefReversesEveryCreditedMeterPostgres',
  'TestSpendAllowanceAgainstSeededCatalog',
  'TestBookingLinksAndHostedAIAllowanceSeeds',
  'TestGuestCapAndCertificateClaimSeeds',
  'TestAllowanceClaimsMoveByTheDifferencePostgres',
  'TestZeroAllowanceSpendsPurchasedCreditPostgres',
  'TestRecurringAddonAccessRequiresFiniteLivePeriodPostgres',
  'TestCatalogReadCannotMixOfferAndGrantRevisions',
  'TestResolveBulkSubscriptionItemPostgres',
  'TestDisputeAfterRefundDoesNotClawBackTwicePostgres',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/learning/learning', 'TEST_DATABASE_URL not set', [
  'TestRunDailyAllowanceClaimsOncePerDayPostgres',
  'TestCourseCompletionIgnoresRequiredItemsOutsideVisibleTopics',
  'TestCourseCompletionAcceptsCurrentRecallWithoutVerifiedRun',
  'TestCourseCompletionAcceptsRunLatchedUnderItemID',
  'TestDojoLevelProgressKeepsBestResultsFromDifferentDevices',
  'TestUpsertProgressAllowsDojoCorrectAboveAttempts',
  'TestRewardAwardsLockProfileBeforeLedgerAndSurviveConcurrentRecompute',
  'TestRewardEvidenceCountsOnlyDueMemoryHouseAttempts',
  'TestRewardEvidenceIgnoresTimedMockResults',
  'TestMemoryRoomOverridesInsertOnFirstWriteThenCASConflict',
  'TestMemoryRoomOverridesOneDefaultPerItemIsEnforcedByTheDatabase',
  'TestMemoryRoomOverridesDeleteForItemRemovesAllRowsAndAudits',
  'TestMemoryRoomPublishStatusTransitionDropsTheDefaultAndAuditsByAction',
  'TestMemoryRoomAnnotationsCASAndPerPlateRevisionIsolation',
  'TestMemoryRoomAnnotationsClearRemovesEveryRevisionAndAudits',
  'TestMemoryRoomAnnotationsConstraintsAreEnforcedByTheDatabase',
  'TestMemoryRoomStudyNotesLastWriteWinsAndTombstonesStick',
  'TestMemoryRoomStudyIsIsolatedPerOwner',
  'TestMemoryRoomRecallAttemptsAmendWithdrawAndPrunePerRoom',
  'TestMemoryRoomDrillScoresAreIdempotentAndPrunedPerRoom',
  'TestMemoryRoomStudyTablesEnforceTheirOwnCaps',
  'TestMemoryRoomChoicesUpsertKeepsTheNewestPick',
  'TestMemoryRoomChoicesAreOwnerScopedAndCascade',
  'TestMemoryRoomChoicesRejectUnsluggedRoomIDsInTheDatabase',
  'TestMemorySceneDisplayReorderCreatesRowsAndEnforcesCAS',
  'TestMemorySceneSetDefaultClearsPreviousDefaultAtomically',
  'TestEmbeddingPassPreservesEditedContentAndModelSpaces',
  'TestEmbeddingWorkerCanUseSingleConnection',
  'TestCheckpointGradeCanCompleteWithOneConnection',
  'TestMemoryRoomPullReturnsOneCommittedPush',
  'TestMemorySceneRetirementConcurrentDeletesAllowEmptyAndAuditAtomically',
  'TestMemorySceneAuthoringPersistsVersionsAndTransactionalAudit',
  'TestMemorySceneImagesAreContentAddressedAndAuditedOnce',
  'TestMemorySceneDraftCreationLandsUnpublishedAtomically',
  'TestListProgressByIDsReturnsOnlyRequestedRows',
  'TestListItemsNeedingEmbeddingSetsAsideEmptyTextRows',
  'TestMarkItemsEmbeddingSkippedLocksInIDOrder',
  'TestContentReactionsRepositoryAggregatesSceneBook',
  'TestContentReactionsRepositoryConcurrentFirstVote',
  'TestMemoryScenePreferencesRepositoryPostgresLWWAndSingleDefault',
  'TestListReviewsByIDsReturnsOnlyRequestedRows',
  'TestListTypeAlongProgressByIDsReturnsOnlyRequestedRows',
  'TestUpsertTypeAlongProgressBatchSkipsUnknownIDsWithoutAbortingTheRest',
  'TestUpsertTypeAlongProgressBatchMonotonicMergeAndMultipleItems',
  'TestUpsertTypeAlongProgressBatchEmptyPushIsANoOp',
  'TestUpsertProgressKeepsDojoStarsAboveAttemptsOnUpdate',
  'TestCountDojoProgressCountsOnlyThisAccountsDojoRows',
  'TestLearnerSnapshotListsCatalogAssessmentsOnly',
  'TestLearnerSnapshotLeavesDojoAggregatesOutOfPracticeEvidence',
  'TestRecallDojoPersistsOrderedCompletionWithoutProblemMastery',
  'TestTypeAlongSurfacePrefixesDoNotShadowCatalogIDs',
  'TestUpsertTypeAlongProgressKeepsItemsNamedLikeSurfaceKeys',
  'TestWithCheckpointGradeLockDoesNotDeadlockASmallPoolOnOneKey',
  'TestWithCheckpointGradeLockDoesNotDeadlockASmallPoolOnManyKeys',
  'TestWithCheckpointGradeLockQueuedCallerHonoursCancellation',
  'TestHostedRunAndDebugAllowancesByPlanPostgres',
  'TestSetDefaultMemoryRoomKeepsOnePublishedDefaultAndAudits',
  'TestMemorySceneReorderSurvivesAFrontIllustrationDefault',
  'TestProblemVerificationRepositoryKeepsReviewerAndAudits',
]);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/learning',
  'set LINEAR_ML_PAD_LIVE=1 to embed against a running pad ML + DATABASE_URL',
  ['TestLivePadMLContentEmbedPass'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/learning',
  'set LINEAR_ML_PAD_LIVE=1',
  ['TestLiveSimilarItems'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/shared/padml',
  'set LINEAR_ML_PAD_LIVE=1 to hit a running pad ML on LINEAR_ML_PAD_BASE_URL',
  ['TestTextEmbedLive'],
);
register(
  both,
  'github.com/LinearBits/linear-bits/internal/app',
  'set LINEAR_MCP_CLI=/path/to/linear-mcp/bin/linearbits-mcp.js to run cross-repo CLI E2E',
  ['TestLiveCLIInteropAgainstGoServer'],
);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/app', 'DATABASE_URL not set', [
  'TestLiveCLIInteropAgainstGoServer',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/identity/profile', 'TEST_DATABASE_URL not set', [
  'TestAnonymizeProfileScrubsEveryHandWrittenStatementAgainstTheRealSchema',
  'TestAnonymizeProfileErasesOnePopulatedAccountCompletely',
  'TestErasureNullAssignmentsTargetNullableColumns',
  'TestEveryProfileForeignKeyInTheCatalogIsClassified',
  'TestExportProfileDataCarriesAIApplySettingsWithoutPasswords',
  'TestAIModelUpdateKeepsTheKeyThatWasVerified',
  'TestIsAIPlatformEligibleMatchesStaffEntitlements',
  'TestExportProfileDataFailsWhenTheJobsServiceIsConfiguredButDown',
]);
// Creates and drops its own database, so it needs a role with CREATEDB. The integration lane
// supplies one from TEST_DATABASE_URL and expects this test to run rather than skip.
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/identity/auth',
  'NATIVE_AUTH_TEST_DATABASE_URL is not configured (requires disposable database creation rights)',
  ['TestNativeOAuthDatabaseSingleUseAndExpiry'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/transport/http',
  'DATABASE_URL not set',
  [
    'TestGuestSessionCookieSameSiteProd',
    'TestGuestSessionCookieCrossSite',
    'TestInternalAPIBypassesBrowserOriginAndPreservesRequestID',
  ],
);

register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/career/voiceclone',
  'ffprobe not installed',
  [
    'TestProbeNonWAVAudioAcceptsWebMOnInstalledFFprobe',
    'TestEstimateDurationDecodesOnlyPastTheSampleLimit',
  ],
);
register(both, 'github.com/LinearBits/linear-bits/internal/domains/career/voiceclone', 'ffmpeg not installed', [
  'TestProbeNonWAVAudioAcceptsWebMOnInstalledFFprobe',
  'TestEstimateDurationDecodesOnlyPastTheSampleLimit',
]);
register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/career/voiceclone',
  'running as root bypasses the permission failure this test relies on',
  ['TestRecoverInterruptedWorkMarksPendingOnTransientCleanupFailure'],
);
register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/admin/admin',
  'problem_stats gained a PK; the PK tiebreaker now covers it',
  ['TestSortExprKeylessResourceHasTotalOrder'],
);
register(both, 'github.com/LinearBits/linear-bits/internal/domains/career/calendly', 'tz database unavailable', [
  'TestComputeFreeSlotsDSTWallClock',
]);
register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/career/calendly',
  'too close to UTC midnight for a slot to fit before it',
  ['TestSlotsFromAnInviteeDateAheadOfUTCKeepThatMorning'],
);
register(
  both,
  'github.com/LinearBits/linear-bits/internal/domains/learning/learning',
  'collision on this pool size is legal; the invariant under test is stability',
  ['TestPickDailyItemIsStablePerUTCDayAndSharedByEveryLearner'],
);

register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/admin/admin', 'TEST_DATABASE_URL not set', [
  'TestRewardDueResumesWhereThePreviousPassStopped',
  'TestRewardDueHoldsClaimsOfADisabledCodeOrSuspendedReferrer',
  'TestPlanUpsertKeepsFieldsTheBodyOmits',
  'TestOfferUpsertRejectsMalformedStorefrontRows',
  'TestGrantRuleEditsKeepPaidPlansAtOrAboveFree',
  'TestBillingOverrideLogsASubscriptionEvent',
  'TestResourceBulkDeleteAuditsBeforeImages',
]);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio',
  'TEST_DATABASE_URL is not configured',
  [
    'TestYouTubeStudioPostgresEndToEndPersistence',
    'TestStudioScriptIntegrityPostgres',
    'TestStudioAIDailySpendLedgerPostgres',
    'TestStudioOperatorCategoryMoveSurvivesARestartPostgres',
    'TestStudioDeletedArticleSurvivesARestartPostgres',
    'TestStudioConcurrentSavesKeepEveryFieldPostgres',
    'TestStudioPreferencesSaveKeepsTheStoredRowPostgres',
    'TestYouTubeResourceArchiveRoundTripPostgres',
    'TestStudioAIKeyIsNeverStoredInPlainTextPostgres',
    'TestStudioAIKeyFollowsTheEncryptedIntegrationPostgres',
    'TestYouTubeResourceWritesAreAuditedPostgres',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/commerce/billing',
  'TEST_DATABASE_URL not set',
  [
    'TestPastDueAccessEndsFourteenDaysAfterDunningStartsPostgres',
    'TestWebhookFailureStaysOnRecordAndIsReclaimablePostgres',
    'TestWebhookFailingAgainClearsItsDismissalPostgres',
    'TestSubscriptionCancellationIsStoredAndClearedPostgres',
    'TestNeverStartedSubscriptionLeavesNoTrialHistoryPostgres',
    'TestBillingMeAndUsageReportThePeriodAllowancePostgres',
    'TestBillingShowsHostedResumeDraftsOnlyToEligibleAccounts',
    'TestOfferPurchaseRecordsCheckoutAmountPostgres',
    'TestEngineCatalogOmitsHiddenOffersPostgres',
    'TestClearSubscriptionResetsCycleAndCancellationPostgres',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement',
  'TEST_DATABASE_URL not set',
  [
    'TestAddonPastDueAccessEndsFourteenDaysAfterDunningStartsPostgres',
    'TestTokenStateWithoutAllowanceReportsTheBankedBalance',
    'TestAddonSyncKeepsLegacyRowsInsideTheirPaidPeriodPostgres',
    'TestSpendForUnlockAfterARevokedGrantIsNotReportedUnlocked',
    'TestFulfillOfferThatGrantsNothingFailsPostgres',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/credential',
  'TEST_DATABASE_URL is not configured',
  [
    'TestFindHeldMatchesOneSubjectAtOneVersionPostgres',
    'TestIssueRefusesARevokedCredentialPostgres',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/identity/profile',
  'TEST_DATABASE_URL not set',
  [
    'TestDeletingTheActiveAIProviderPromotesTheNewestRemaining',
    'TestExportProfileDataCarriesSignInsAndBillingHistory',
    'TestExportProfileDataIncludesOwnedPrepPlanItems',
  ],
);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/learning/learning', 'TEST_DATABASE_URL not set', [
  'TestContentReactionsRepositoryCapsVotesPerAccount',
  'TestContentReactionTargetLookupPostgres',
  'TestSceneReactionTallyCanUseTheTallyIndex',
  'TestMLGatewayRepositoryQueries',
  'TestReplaceBookmarksWaitsForTheDeltaLock',
  'TestRewardEvidenceStudyDaysSurviveARepass',
  'TestWalletMailRecipientAppliesTheDripGatesAgainstPostgres',
]);

// Jobs (jobhub) moved into the Pad API with its database suites; they run
// against a migrated database in integration mode. The live source checks call
// the real job boards and only run when LIVE_JOB_SOURCE_TEST is set.
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/admin/admin', 'TEST_DATABASE_URL not set', [
  'TestJobsDashboardMetricsAreNative',
]);
register(
  hermetic,
  'github.com/LinearBits/linear-job',
  'TEST_DATABASE_URL not set',
  [
    'TestExtensionTokensFollowTheirOwnersAudience',
    'TestAccountExportCoversJobsData',
    'TestRunAsLeaderBacksOffWhenWorkReturns',
    'TestRunAsLeaderRunsWorkOnOneReplicaAtATime',
    'TestLinkOwnershipReadsTheJobsPipeline',
    'TestCareerValueCountsOnlyTheMembersLivePipeline',
    'TestDashboardMetricsCountDirectEmployersAndPublishedRoles',
    'TestCareerSearchHidesPrivateExtensionAndJoblessCompanies',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL is not set',
  [
    'TestApplyCreditCapacity',
    'TestBoardCitizenshipFilterIntegration',
    'TestBoardEligibilityFilterIntegration',
    'TestBoardKeysetPagingMatchesOffsetOrderIntegration',
    'TestExtensionAIUsageKindsAndLimits',
    'TestExtensionTokenScopesRoundTripPostgres',
    'TestLegacyScoreRowsLabelledFromVectorIntegration',
    'TestLexiconScoreNeverOverwritesBlendedIntegration',
    'TestMatchCandidatesNewestCanonicalFirstIntegration',
    'TestMatchSortIsByScoreWithDismissPenaltyIntegration',
    'TestTitleSynonymSearchIntegration',
    'TestToUSDUsesFxRatesIntegration',
    'TestOperatorConsoleRepairsTheJobsCatalogAndMail',
    'TestSourceStatsCountJobsPerSource',
    'TestSourceAdminRoutes',
    'TestAdminCreditCorrectionsMoveTheJobsLedgerOnce',
    'TestEmailApplyRepositoryAtomicPrepareAndRecovery',
    'TestApplicationFollowUpCompletionSurvivesReload',
    'TestFollowUpContactUpdatesAreAtomic',
    'TestApplicationUpdateRejectsStaleVersion',
    'TestRepositoryFollowUpHistoryQueriesPostgres',
    'TestCreditsSnapshotAccountsForOpenRuns',
    'TestPriorityAlertSettingsRespectAccountAndDelivery',
    'TestPrioritySavedSearchAlertsShareHitsAndRetryDueChecks',
    'TestSavedSearchCapWithConcurrentCreates',
    'TestCompleteAIApplyRunKeepsApplicationAndRunConsistent',
    'TestAIApplyEndToEnd',
    'TestListApplicationsStatusFilterAcrossOlderPages',
    'TestEmailApplyResolutionRepositoryAuthorizationConcurrencyAndRecovery',
    'TestMonthlyCreditRepositoryTransitionAndConcurrency',
    'TestRoleCatalogReadsServeOnlyVisibleTechJobs',
    'TestCompanyDirectoryGroupsBoardsByEmployer',
    'TestAIApplyQueueReservesLastCreditOnce',
    'TestAIApplyEventStopsAfterApplicationStatusChange',
    'TestAIApplyHistoryPagination',
    'TestAIApplyActiveChangesReadsOnlyRecentRunsOfTheCaller',
    'TestAIApplySearchAcrossHistory',
    'TestAIApplyLearningRepository',
    'TestAnswersPageCategoryTotalsAndProfileIsolation',
    'TestListApplicationsByJobIDsReadsOnlyTheCallersRows',
    'TestEnableApplyInboxProvisionsOnceAndReusesAddress',
    'TestConnectedAppsOAuthAndMCP',
    'TestMCPDiscoveryToTrackerIntegration',
    'TestTelegramLinkSummaryAndButtons',
    'TestMailExportEscapesFormulas',
    'TestCoverLettersPageSearchAndProfileIsolation',
    'TestNewJobsFeaturesDatabaseIntegration',
    'TestInboxPagesAndCountsAcrossOlderRows',
    'TestPastedJobKitAndFollowUp',
    'TestMailThreadActions',
    'TestEmailThreadCorrelation',
    'TestMailInboxFlags',
    'TestAppendEmailMessageAnchors',
    'TestMailReviewFixes',
    'TestMailSendReceiveHardening',
    'TestCompanyDirectoryPagesEqualRankEmployersWithoutRepeating',
    'TestCompanyDirectoryKeepsMislinkedFeedBoardsApart',
    'TestCompanyListRetainsPausedBoardCoverage',
    'TestMockInterviewLifecycle',
    'TestOfferExpiryAndRoundDateCanBeCleared',
    'TestCreateCoverLetterOnlyLinksJobsTheMemberMaySee',
    'TestProfileAndPreferenceExtrasRoundTrip',
    'TestReviewHardeningRepository',
    'TestSearchRolesSplitPreferencesAndTagApplications',
    'TestCapturedJobDetailsReachTheApplicationPostgres',
    'TestListJobTargetsAgreesWithGetJob',
    'TestFollowUpCandidatesRankBeforeTheRowLimit',
    'TestFollowUpSnoozePreservesClosedApplication',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL not set',
  [
    'TestJobReportsAndLinkOutDetailIntegration',
    'TestEntityIntelRepositoryIntegration',
    'TestSalaryInsightsRepositoryIntegration',
    'TestSalaryInsightsRobustOutlierFilteringIntegration',
    'TestSalaryDimensionDerivationIntegration',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs/ingest',
  'TEST_DATABASE_URL not set',
  [
    'TestExpireClosesStrandedPostingsIntegration',
    'TestLinkOutAndCredibilityIntegration',
    'TestMergeKeepsIdentityIntegration',
    'TestMergeKeepsTheLivePostingsDatesIntegration',
    'TestPostingContentBackfillIntegration',
    'TestRepointJobIdentityConflictsAndReplay',
    'TestUnchangedListingRevivesUnverifiedRolesIntegration',
    'TestSweepITOnlyClassifiesHidesAndRestoresOnlyItsOwnRows',
    'TestIngestClassifiesRolesAndKeepsOperatorOverrides',
    'TestIngestSettingsRoundTrip',
    'TestDiscoverBoardsRegistersAndPausesFailingBoards',
    'TestSourceConfigRecordsYieldAndPacing',
    'TestExpireUnseenJobsOnlyWhileTheSourceIsAlive',
    'TestBoardSweepLockKeepsSweepsApart',
    'TestScheduledFeedPollStandsDownWhenAnotherPollJustRan',
    'TestBoardSweepSkipsPausedProvidersAndSinksFailingBoards',
    'TestCompanyAndFuzzyDedupeWorkflowIntegration',
    'TestDedupeClusteringAndGonePromotionIntegration',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/privacy',
  'TEST_DATABASE_URL is not set',
  [
    'TestMemberExportsCoverColumnsWithoutCredentials',
    'TestRetentionOnlyTrimsFinishedRecords',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/resume',
  'TEST_DATABASE_URL not set',
  [
    'TestResumeAICacheRoundTripOwnershipAndExpiry',
    'TestHostedDraftPilotReservesAndDeduplicatesJobDrafts',
    'TestUpdateResumeReindexesChunksForEveryMappingSave',
    'TestResumeShareLinkLifecycle',
    'TestResumeSnapshotPinCapListAndMalformedIDs',
    'TestExtensionResumeCatalogAndBatchMappingsIntegration',
  ],
);
// 2026-11-16 review fixes: Postgres-backed checks for migrations 418 (AI Apply
// credit key, private-clip parents) and 419 (referral claim marker), plus the
// billing/entitlement/admin repairs that shipped with them.
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/commerce/billing',
  'TEST_DATABASE_URL not set',
  ['TestClearPlanSubscriptionReportsOnlyTheWriterThatClearedItPostgres'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs/ingest',
  'TEST_DATABASE_URL not set',
  ['TestMergeCompaniesFoldsCollidingJobInsteadOfDeletingIt'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL is not set',
  [
    'TestAIApplyCreditChargedOnceWithSubmitIntegration',
    'TestPrivateClipNeverParentsPublicPostingIntegration',
    'TestPrivateClipsStayOutOfSharedMatchingIntegration',
    'TestUnresolvedCityLocationKeepsRemoteOutIntegration',
    'TestRetrackingAJobOnlyPromotesItsStageIntegration',
    'TestOwnClipsStillMatchForTheirOwnerIntegration',
    'TestAssistedApplyReleasesItsOwnRunReservationIntegration',
    'TestSearchLocationMergeAndExtensionPromotionIntegration',
  ],
);
register(
  both,
  'github.com/LinearBits/linear-job/jobs/ingest',
  'LIVE_JOB_SOURCE_TEST not enabled',
  [
    'TestLiveAggregatorSources',
    'TestLiveATSAdapters',
    'TestLiveEnterpriseATSAdapters',
    'TestLiveSuccessFactors',
    'TestLiveAggregatorPollPersistsEveryEnabledSource',
  ],
);

register(
  hermetic,
  'github.com/LinearBits/linear-job/internal/jobdb/postgres',
  'JOBTRACE_WRITE_COST_TEST_DATABASE_URL is required',
  ['TestGhostScoreBatchAvoidsUnchangedRowVersions'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL is not set',
  [
    'TestAIApplyPacedClaim',
    'TestAIApplyEmailPacing',
    'TestAIApplyConcurrentProviderCap',
    'TestAIApplyBlockedRunWaitsForSiteRest',
    'TestSavedSearchDrainsBurstWithTiedTimestampsAndDailyCap',
    'TestMailApplicationOutcomesNeverRegressOrReopenPipeline',
    'TestLegacyApplyInboxUpgradeKeepsRoutingAndSiteLogins',
    'TestNamedCareersUpgradePreservesSiteLoginAndOldInboundRouting',
    'TestCompanyDiscoveryAdminControls',
    'TestEmailApplySendGuardAndRefundPreserveLaterPipelineStages',
    'TestCapturePrefersExactURLAndLeavesAmbiguousRolesPrivate',
    'TestPipelineLifecycleAndForwardImport',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs/ingest',
  'TEST_DATABASE_URL not set',
  [
    'TestApplicationDiscoveryQueueAndLifecycle',
    'TestApplicationDiscoverySharesATSRegistrationWithFeeds',
    'TestIngestWritesFilterSafeDataIntegration',
    'TestCompanyEnrichmentPersistenceIntegration',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/mailinbound',
  'TEST_DATABASE_URL is not set',
  ['TestInboundRepliesAdvanceApplicationThroughOffer'],
);

register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL is not set',
  [
    'TestGetApplicantProfileByInboxLocalResolvesCurrentAndAliasLocals',
    'TestBoardSearchMatchesLegacyPredicateIntegration',
    'TestBoardSearchFunctionScopesItsPlannerSettingIntegration',
    'TestCatalogRecentFirstAndSharedMemoryRecovery',
    'TestLatestApplicationMailReadsOnlyTheNewestMessageIntegration',
    'TestRecentInboundMailAndExportStayOnTheProfilesThreads',
    'TestMailSearchMatchesWildcardCharactersLiterally',
    'TestThreadPreviewCollapsesALongNewestBody',
    'TestGlobalTrendsCountsEachSkillOncePerRole',
    'TestCompanyWatchesCountOnlyPublicRoles',
    'TestHiddenEmployerCoversItsBoards',
    'TestApplicationRemindersSurviveABusyTimeline',
    'TestUpsertMatchScoresBatchIntegration',
    'TestWorkSearchActivitiesRepository',
    'TestSavedSearchDispatchRunsWithOnePoolConnection',
    'TestWorkSearchUploadBatchesDeviceHistory',
    'TestCareerQueriesUseStoredApplicationDetails',
    'TestPostedHoursAndSalaryBenchmarkAgainstPostgres',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs/ingest',
  'TEST_DATABASE_URL not set',
  [
    'TestMergeCompaniesKeepsLogoContactsAndDiscoveryLinks',
    'TestMergeCompaniesRefusesAnEmployersCatalogCompany',
    'TestDedupeSweepLeavesPrivateClipsOutOfPublicClusters',
    'TestCompanyWatchNotificationsHonourTheWatchFilters',
    'TestCompanyWatchNotificationsCoverTheEmployersBoards',
    'TestUnchangedCareerPageIsRefilteredAfterTheMarketChanges',
    'TestPollCompanyStandsDownWhileTheBoardIsPolling',
    'TestTier1SelectionAgainstPostgres',
    'TestCompanyPollPersistsCoverageAcrossFailures',
    'TestFreshCollectionCanClearOldHTTPValidators',
    'TestDistinctAgencyRequisitionsNeverAutoMerge',
    'TestRepointingBoardClearsPreviousCoverage',
    'TestPublisherDiscoveryRotatesBoundedBatch',
    'TestPublisherDiscoveryDurableWithoutApplication',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs/ingest',
  'TEST_DATABASE_URL not configured',
  ['TestRepollHonorsCompanyLockAndCancellation'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL not set',
  ['TestSalaryHistoryIgnoresPrivateClipsIntegration'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/mailinbound',
  'TEST_DATABASE_URL is not set',
  ['TestTooLargeMailWithHostileTextIsStoredOnce'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/resume',
  'TEST_DATABASE_URL not set',
  ['TestResumeSnapshotPinCapHoldsUnderConcurrentPins'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/learning',
  'TEST_DATABASE_URL not set',
  ['TestStorableJSONBAgainstPostgres'],
);

register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/commerce/billing', 'TEST_DATABASE_URL not set', [
  'TestBillingValueStreakCountsDaysNotAnswers',
  'TestCompanyBuysSeatsAndItsPeopleGetProPostgres',
  'TestCompanyPaymentFailureRefundAndDisputePostgres',
  'TestCompanyJoinPathsPostgres',
  'TestCompanyWithNobodyLeftStopsBillingPostgres',
  'TestInvoicedCompanyPostgres',
  'TestCompanyDuplicateSubscriptionAlertsPostgres',
  'TestCompanyRebuysWithSeatsForEveryonePostgres',
  'TestCompanyCheckoutWaitsForAPaymentInFlightPostgres',
  'TestCompanyWhoseManagersAreSuspendedStopsBillingPostgres',
  'TestCompanyDisputeOfATopUpOnlyAlertsPostgres',
  'TestCompanyOwnerMovesOnAfterThePlanEndsPostgres',
  'TestStaffGivesACompanyAnOwnerPostgres',
]);
register(hermetic, 'github.com/LinearBits/linear-job/jobs', 'TEST_DATABASE_URL is not set', [
  'TestDatedApplicationCreationIsAtomicAndIdempotent',
  'TestManualApplicationPreservesHistoricalClosedStageDate',
  'TestApplicationListCost',
  'TestApplicationListViews',
  'TestSentDatesAreInstantsInTheWindow',
  'TestHomeFollowUpReadCosts',
  'TestKitDraftsLetterAndFollowUpTogether',
  'TestCancelledKitRequestStillFinishesTheKit',
  'TestDeleteApplicationPreservesUnfinishedDelivery',
  'TestApplicationResumeSelectionPersistence',
  'TestRetrackingPreservesConcurrentPipelineAdvancement',
  'TestExtensionEnrichmentIntegration',
  'TestFlaggedJobsFollowEligibleJobsBeforePagination',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/learning/learning', 'TEST_DATABASE_URL is not set', [
  'TestMistakeJournalConcurrentEditsPreserveReviews',
  'TestStreakFreezeMonthlyAllowanceConcurrent',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/admin/admin', 'TEST_DATABASE_URL not set', [
  'TestRewardDueReadsOnlyActivatedClaims',
  'TestTelemetryLogWriterAgainstPostgres',
]);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/app', 'DATABASE_URL not set', [
  'TestOpenUnwindsWhenAModuleFails',
]);
register(hermetic, 'github.com/LinearBits/linear-job/jobs', 'TEST_DATABASE_URL is not set', [
  'TestListInterviewLoopApplicationsReachesPastTheNewestPage',
  'TestListClusterMembersGroupsEveryClusterInOneRead',
  'TestAuthenticateExtensionTokenThrottlesLastUsedPostgres',
  'TestAuthenticateExtensionTokenRefusesSuspendedAccountPostgres',
]);
register(hermetic, 'github.com/LinearBits/linear-job/jobs/ingest', 'TEST_DATABASE_URL not set', [
  'TestEnqueueCompanyEnrichmentKeepsFailureBackoff',
  'TestDisabledATSProvidersSurvivesAnUnreadableDatabasePostgres',
]);
register(hermetic, 'github.com/LinearBits/linear-job/mailinbound', 'TEST_DATABASE_URL is not set', [
  'TestFloodMailIsNotForwardedToThePersonalInbox',
]);
register(hermetic, 'github.com/LinearBits/linear-job/resume', 'TEST_DATABASE_URL not set', [
  'TestResumeVariantTextDropsNUL',
]);
// Jobs database suites added since the last sweep; they run in the integration lane.
register(hermetic, 'github.com/LinearBits/linear-job', 'TEST_DATABASE_URL not set', [
  'TestCareerSearchOpensTheApplicationOnTheTracker',
  'TestCareerSearchFindsCompaniesByNameAndDomain',
  'TestCareerSearchReadsCompaniesThroughTheirTrigramIndexes',
  'TestPrivateTrackerPostgres',
]);
register(hermetic, 'github.com/LinearBits/linear-job/privacy', 'TEST_DATABASE_URL is not set', [
  'TestCandidateErasureScrubsTheirWordsFromEmployerRows',
  'TestEveryExportQueryRunsAgainstTheSchema',
]);
register(hermetic, 'github.com/LinearBits/linear-job/jobs', 'TEST_DATABASE_URL is not set', [
  'TestApplicationHistory',
  'TestATSReliabilityKeepsOtherMembersSitesPrivate',
  'TestZeroBalanceSubmitIsOwedAndSettledByTheNextGrant',
  'TestFirstCreditBalanceWritesItsInitialGrant',
  'TestBoardMissingEmbeddingCountIsScopedToTheBoard',
  'TestAcceptOfferIsOneTransactionThatNamesEachStageLeft',
  'TestPruneExpiredRecordsKeepsLiveRows',
  'TestConcurrentSearchRoleRenamesCannotShareAName',
]);
register(hermetic, 'github.com/LinearBits/linear-job/resume', 'TEST_DATABASE_URL not set', [
  'TestSnapshotRenameKeepsKindAndNote',
  'TestResumeVariantCapAndClampedFields',
  'TestStaleResumeSaveIsRefused',
  'TestCustomizeLinksOnlyJobsTheMemberMaySee',
]);

// The embedded ERP (backend/erp) runs inside this module. Its integration suite needs a database
// the ERP migrate command built (docs/TESTING.md); the frontend and edge fixtures below belong to
// the standalone ERP checkout and never exist here.
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/adapters/http',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestAllModulesModuleCatalogSyncedToDatabaseHTTPFlow',
    'TestAllModulesRuntimeManifestContractsHTTPFlow',
    'TestAllModulesTenantEnablementContractsHTTPFlow',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/adapters/seed',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestSeeder_PlatformOnlyBootstrap'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/erpschema',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestFreshInstallMigratesOnceIntoOneLedger',
    'TestPartyOpenBalanceFullyAllocatedFXPayments',
    'TestPlatformSeededLookupRowsVisibleUnderRLS',
    'TestUnifiedSuiteLayoutReconcilesCleanly',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/ai/service',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestPgQuotaStore_Integration', 'TestPredictionReader_Integration'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/auth/mfa',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestPostgresTOTPStepLedger'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/auth/repository',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestGetTenantMFAEnforcementPostgres',
    'TestMergeUserPreferencesPostgres',
    'TestRemoveSecurityListItemPostgres',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/collaboration/service',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestMembersAreReadByIDFromPostgres'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/inventory/service',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestConcurrentStockAccess/atomicStockUpdate_under_concurrent_load_preserves_correctness',
    'TestConcurrentStockAccess/concurrent_mixed_increments_and_decrements',
    'TestConcurrentStockCountApprovalsPostOneVariance',
    'TestConcurrentStockLedgerStaysExact',
    'TestOfflineSaleAfterApprovedStockCountIsOffset',
    'TestStockCountExpectsTheStockWhenTheSheetWasLoaded',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/pos_session/service',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestBindDeviceFingerprint_FirstFingerprintStaysBound',
    'TestBindDevice_IssuesDeviceTokenAndStoresRecord',
    'TestBindDevice_RejectsRegisterFromOtherCompany',
    'TestBindDevice_RejectsUnknownRegister',
    'TestBindDevice_TenantWideRequiresCompanyID',
    'TestBindDevice_UsesJWTCompanyNotBody',
    'TestCashierBundle_RequiresDeviceToken',
    'TestCashierBundle_WithBoundDeviceReturnsEnvelope',
    'TestCashierLogin_HappyPath',
    'TestCashierLogin_LocksOutAfterRepeatedFailures',
    'TestCashierLogin_PopulatesEffectivePermissionsFromRoleTier',
    'TestCashierLogin_QuickPinDisabledWithoutKey',
    'TestCashierLogin_QuickPinKeepsWorkingWhileTheKeyIsReplaced',
    'TestCashierLogin_QuickPinOnly',
    'TestCashierLogin_QuickPinSuccessKeepsEarlierWrongGuesses',
    'TestCashierLogin_QuickPinSuccessesDoNotLockTheTill',
    'TestCashierLogin_UsesSessionRolePermissionsForLinkedUser',
    'TestCashierLogin_WithoutPINIsNotAnAttempt',
    'TestCashierLogout_NoOpOnEmptyToken',
    'TestCashierLogout_RevokesToken',
    'TestClaimDeviceLink_DeviceTokenWorksForCashierLogin',
    'TestClaimDeviceLink_ExpiredLinkIsRejected',
    'TestClaimDeviceLink_GlobalLimitBlocksDistributedGuessing',
    'TestClaimDeviceLink_SingleClaimUnderConcurrency',
    'TestClaimDeviceLink_StripsNfcPrefix',
    'TestConfigurableDeviceTTL',
    'TestCreateDeviceWithLimitSerializesConcurrentBinds',
    'TestDeviceFingerprint_StoredOnBind',
    'TestFingerprintRequired_AppliesToCashierLogin',
    'TestFingerprintRequired_BlocksBindWithoutFingerprint',
    'TestGenerateAndClaimDeviceLink_NumericRoundTrip',
    'TestGenerateDeviceLink_NumericRequiresRegisterAndMethod',
    'TestGenerateDeviceLink_RejectsUnknownRegister',
    'TestGenerateDeviceLink_UsesJWTCompanyNotBody',
    'TestGetDeviceLinkStatus_PendingThenClaimedThenExpired',
    'TestGetTenantSecurity_UnsavedSettingsHaveNoUpdateTime',
    'TestIsClientIPAllowed_UsesPOSAllowlist',
    'TestListDevices_ReturnsClaimedDevicesAndFiltersByCompany',
    'TestMaxDevicesPerRegister',
    'TestNetworkRestriction_BlocksOutsideIP',
    'TestPairingMode_AdminOnly_BlocksCodeGeneration',
    'TestPairingMode_Any_AllowsBothPaths',
    'TestPairingMode_CodeOnly_BlocksDirectBind',
    'TestRevokeDeviceLink_InvalidatesPendingLink',
    'TestUnbindDevice_PreventsLogin',
    'TestUpdateTenantSecurity_RejectsInvalidCIDR',
    'TestUpdateTenantSecurity_RejectsInvalidMode',
    'TestVerifyDevice_ReturnsRotatedDeviceToken',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/knowledge',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestPurgeDeletedDocuments_Integration'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/templates/repository',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestSavedTemplateStore_Integration'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/workflow',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestPurgeWorkflowRunHistory_Integration',
    'TestSyncTriggersFromWorkflow_QueueWithoutTriggerRow',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/platform/app',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestBuildDatabaseInfraRejectsPrivilegedReadRole', 'TestCheckRoleEnforcesRLS'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/platform/docnumber',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestNextFrom_HonoursTheFloorAndStaysUnique',
    'TestNext_BurstAtRepeatableReadIsRetriedToGapFreeNumbers',
    'TestNext_ConcurrentTransactionsGetGapFreeUniqueNumbers',
    'TestPeekClaim_ConcurrentTransactionsRetryToGapFreeUniqueNumbers',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/platform/jobs',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestPurgeOldSoftDeletes_AppliesDecoupledKeys_Integration',
    'TestPurgeOldSoftDeletes_OneReferencedRowDoesNotBlockTheTable_Integration',
  ],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/testutil',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  ['TestRequireIntegrationDB_SkipsWithoutExplicitURL/unset'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/adapters/http',
  'OPENAPI_LIVE_BASE_URL not set; start backend with a seeded DB and re-run make test-openapi-contract-live',
  ['TestOpenAPIContractLive'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/adapters/http',
  'OPENAPI_LIVE_BASE_URL not set; start backend with seeded DB and re-run make test-openapi-live',
  ['TestOpenAPILiveSmoke'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/loyalty/repository',
  'LOYALTY_TEST_DATABASE_URL is not set',
  ['TestInactiveAccountRejectsFirstAwardPostgres'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/pos/repository',
  'POS_TEST_DATABASE_URL is not set',
  ['TestEligibleSessionSalesFollowBusinessDates', 'TestSessionCashMutationPostgres'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/purchasing',
  'PURCHASING_TEST_DATABASE_URL is not set',
  ['TestLockPurchaseOrderUsesApprovedLineTotalsPostgres'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/receiving',
  'PURCHASING_TEST_DATABASE_URL is not set',
  ['TestDefaultReceivingWarehouseSkipsUnavailableWarehouses'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/platform/app',
  'set OPENAPI_CONTRACT_DATABASE_URL to a dedicated throwaway Postgres database to run the openapi contract suite (see `make -C backend test-openapi-contract`); this suite writes/deletes data across every module and must never point at a dev database',
  ['TestOpenAPIContractInProcess'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/platform/changenotify',
  'DATABASE_URL not set; skipping live Postgres LISTEN/NOTIFY round-trip test',
  ['TestPostgresListenNotifyRoundTrip'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/modules/workflow',
  'standalone ERP frontend fixture not present in unified layout: frontend/apps/tenants/src/domains/workflow/support/workflow-logic-editor/data/logic-scenarios.json',
  ['TestLogicScenariosFrontendFixture'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/modules/workflow',
  'standalone ERP frontend trigger samples not present in unified layout: frontend/apps/tenants/src/domains/workflow/studio/data/trigger-samples.json',
  ['TestBuiltinTemplates_RunOnTheirSamples', 'TestTriggerSamples_CoverBuiltinTemplates'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/modules/workflow/logic/catalog',
  'the frontend sources are not part of this checkout',
  ['TestLogicCatalogContractFixture'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/modules/workflow/nodes/erp',
  'standalone ERP frontend trigger samples not present in unified layout: frontend/apps/tenants/src/domains/workflow/studio/data/trigger-samples.json',
  ['TestTriggerSamples_CoverEveryKnownEvent'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/modules/workflow/types',
  'standalone ERP frontend source not present in unified layout: frontend/apps/tenants/src/domains/workflow/lib/workflowTriggerEntity.ts',
  ['TestEventEntityTypesMatchFrontend'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/platform/authcore',
  'standalone ERP shared RBAC route matrix not present in unified layout: shared/rbac/role_whitelist_route_matrix.generated.json',
  ['TestRoleWhitelistRouteMatrix'],
);
register(
  both,
  'github.com/LinearBits/linear-erp/internal/platform/http',
  'standalone ERP nginx edge proxy template not present in unified linear-pad checkout',
  ['TestCORSAllowedHeadersMatchEdgeProxy'],
);

// The curated barrel is generated (and gitignored) by the animations package
// build, which the hermetic backend lane does not run.
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/authoring',
  'animations package not present',
  ['TestInsertIndexAcceptsTheCheckedInCuratedBarrel'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/learning/learning',
  'set LINEAR_ML_PAD_LIVE=1 to use a running Python gateway',
  ['TestLivePadSkillExtraction'],
);
register(hermetic, 'github.com/LinearBits/linear-bits/internal/domains/identity/profile', 'TEST_DATABASE_URL not set', [
  'TestJobsSchemaFallbackErasesTheJobsSchema',
  'TestJobsPlanDepartsFromTheSchemaOnlyWhereItSaysWhy',
]);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/identity/profile',
  'TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL not set',
  ['TestLegacyJobsPrivacyAcrossDatabases'],
);

// The LINEARBITS tenant bundle and development seed live in the private ops
// checkout (../linear-private), which CI and the source export do not carry.
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/adapters/seed',
  'LINEARBITS shared bundle omitted (e.g. OSS source export)',
  [
    'TestBuildStubSeedSteps_FromManifest',
    'TestDevelopmentProfileUserRoleSeedIntegrity',
    'TestRefreshRoundTripsTheLinearBitsBundle',
    'TestSeedCompleteness_DevelopmentLoyaltyLedgerIDsAreUniqueAcrossCompanies',
    'TestSeedCompleteness_DevelopmentLoyaltyStaysInCompanyAndAddsUp',
    'TestSeedCompleteness_DevelopmentProfile',
    'TestSeedCompleteness_ProductionCatalog',
    'TestSeedSteps_ReferenceParentsPrecedeDependents',
    'TestSharedBundleUsersAreReviewedStaff',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/workflow',
  'the development seed is not part of this checkout: open <workspace>/linear-private/linear-erp/backend/db/seed/data/tenants/LINEARBITS/companies: no such file or directory',
  ['TestDevelopmentSeedPublishesItsLogicRules'],
);

// The open-source profile (LINEARBITS_PROFILE=oss, no_jobs) links no Jobs: the
// tests of Pad's side of the Jobs privacy plan and retention skip, and
// linear-job/privacy tests its own plan.
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/admin/retention',
  'Jobs is not compiled into this test binary (-tags jobs_embedded)',
  ['TestResumeAICacheAgesOutWithItsTTL'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/domains/identity/profile',
  'Jobs is not compiled into this test binary (-tags jobs_embedded); linear-job/privacy tests its own plan',
  [
    'TestAIApplyExportOmitsPasswords',
    'TestEraseProfileDataDeletesClippedJobsWithoutHidingPublicDuplicates',
    'TestExportCarriesDeletedResumesMarkedDeleted',
    'TestExportProfileDataCarriesAIApplySettingsWithoutPasswords',
    'TestExportSkipsLinearJobTablesTheDatabaseDoesNotHave',
    'TestJobsPlanDepartsFromTheSchemaOnlyWhereItSaysWhy',
    'TestLegacyJobsPrivacyAcrossDatabases',
  ],
);

// The OSS checkout contains only the core migrations. The full workspace
// runs each of these contracts against the pinned sibling migration files.
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/platform/database',
  'sibling migration ../../../../../linear-erp/backend/db/migrations/erp/001_erp_schema.sql not present',
  ['TestEnterpriseSchemaContracts/erp_single_schema_and_workspace_identity'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/platform/database',
  'sibling migration ../../../../../linear-job/backend/db/migrations/jobs/001_jobs_schema.sql not present',
  ['TestEnterpriseSchemaContracts/jobs_schema_and_resume_ingestion'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-bits/internal/platform/notificationemail',
  'sibling linear-job checkout not present',
  ['TestNotificationEmailOutboxMigrationContract'],
);

register(
  hermetic,
  'github.com/LinearBits/linear-bits/shared/migrate',
  'sibling linear-erp checkout not present',
  ['TestERPBaselineObjectsParseFromTheBaseline'],
);

// Typst binary is installed in the production container image and developer
// workstations; minimal Go test runners without `typst` on PATH skip the
// live PDF compilation checks while still testing Typst markup escaping.
register(
  both,
  'github.com/LinearBits/linear-erp/internal/platform/documents',
  'typst CLI not installed on PATH',
  ['TestPDFWithTypstCompilesUnicodeAndArabicInvoice'],
);
register(
  both,
  'github.com/LinearBits/linear-job/resume',
  'typst CLI not installed on PATH',
  ['TestBuildResumePDFTypstCompilesUnicode'],
);

// Newly added ERP live-feed and DB-backed integration tests plus Jobs DB-backed
// reminder claim test skip hermetically when their external dependency is unset.
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/finance/service',
  'requires an explicit live feed check',
  ['TestExchangeRateJobLiveFeed'],
);
register(
  hermetic,
  'github.com/LinearBits/linear-erp/internal/modules/pos_session/service',
  'set INTEGRATION_DATABASE_URL to a dedicated disposable database',
  [
    'TestAuthInfraFailureMapsToServiceUnavailable',
    'TestIdentifyAtTill_TrimsPINAndUncountsWrongRegister',
    'TestClaimDeviceLink_RejectsEmptyNFCPrefix',
  ],
);
register(
  hermetic,
  'github.com/LinearBits/linear-job/jobs',
  'TEST_DATABASE_URL is not set',
  ['TestInProgressReminderReleaseOnlyOwnClaimPostgres'],
);

export function isAllowedGoSkip(mode, packageName, testName, reason) {
  const allowlist = allowlists[mode];
  if (!allowlist) throw new Error(`unknown Go test audit mode ${mode}`);
  return allowlist.has(goSkipKey(packageName, testName, reason));
}
