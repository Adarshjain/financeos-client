import type { components, paths } from './schema';

export type { components, paths };
export type Schemas = components['schemas'];

// Auth & User
export type SignupRequest = Schemas['SignupRequest'];
export type LoginRequest = Schemas['LoginRequest'];
export type GoogleAuthStartResponse = Schemas['GoogleAuthStartResponse'];
export type UserResponse = Schemas['UserResponse'];
export type AppLockStatus = Schemas['AppLockStatusResponse'];
/** GET /shell/counts: every part is null when it failed server-side. */
export type ShellCounts = Schemas['ShellCountsResponse'];
export type DeleteAccountRequest = Schemas['DeleteAccountRequest'];
export type DeletionSummaryResponse = Schemas['DeletionSummaryResponse'];

// Accounts & Cards
export type AccountResponse = Schemas['AccountResponse'];
export type BankAccountResponse = Schemas['BankAccountResponse'];
export type CreditCardAccountResponse = Schemas['CreditCardAccountResponse'];
export type BrokerAccountResponse = Schemas['BrokerAccountResponse'];
export type { Account } from '@/lib/account.types';
export type CreateAccountRequest = Schemas['CreateAccountRequest'];
export type CardholderResponse = Schemas['CardholderResponse'];
export type CardResponse = Schemas['CardResponse'];
export type CreateCardholderRequest = Schemas['CreateCardholderRequest'];
export type UpdateCardholderRequest = Schemas['UpdateCardholderRequest'];
export type CreateCardRequest = Schemas['CreateCardRequest'];
export type ReplaceCardRequest = Schemas['ReplaceCardRequest'];
export type CardCycleSummaryResponse = Schemas['CardCycleSummaryResponse'];
export type CardCycleHistoryItemResponse = Schemas['CardCycleHistoryItemResponse'];
export type AccountIdentifierResponse = Schemas['AccountIdentifierResponse'];
export type CreateAccountIdentifierRequest = Schemas['CreateAccountIdentifierRequest'];
export type AccountIdentifierKind = NonNullable<Schemas['AccountIdentifierResponse']['kind']>;
export type AssignAttentionRequest = Schemas['AssignAttentionRequest'];
export type AttentionBulkRequest = Schemas['AttentionBulkRequest'];
export type AssignAttentionResponse = Schemas['AssignAttentionResponse'];
export type AttentionGroupsResponse = Schemas['AttentionGroupsResponse'];
export type UnknownNumberGroup = Schemas['UnknownNumberGroup'];
export type ImportOffGroup = Schemas['ImportOffGroup'];
export type IgnoredNumber = Schemas['IgnoredNumberResponse'];
export type PastCardRequest = Schemas['PastCardRequest'];
export type PastCardResponse = Schemas['PastCardResponse'];
/** A mail's content read live from Gmail for "View email" (sanitized HTML or plain text, attachment names). */
export type GmailMessageContent = Schemas['GmailMessageContentResponse'];
export type AssignNumberGroupRequest = Schemas['AssignNumberGroupRequest'];
export type AssignNumberGroupResponse = Schemas['AssignNumberGroupResponse'];
export type NumberGroupRequest = Schemas['NumberGroupRequest'];
export type CardSeenDates = Schemas['CardSeenDatesResponse'];

// Transactions
export type TransactionResponse = Schemas['TransactionResponse'];
export type Transaction = TransactionResponse;
export type TransactionSearchRequest = Schemas['TransactionSearchRequest'];
export type CreateTransactionRequest = Schemas['CreateTransactionRequest'];
export type UpdateTransactionRequest = Schemas['UpdateTransactionRequest'];
export type BatchReviewRequest = Schemas['BatchReviewRequest'];
export type BatchReviewResponse = Schemas['BatchReviewResponse'];
export type BatchDeleteRequest = Schemas['BatchDeleteRequest'];
export type BatchDeleteResponse = Schemas['BatchDeleteResponse'];
export type MergeTransactionsRequest = Schemas['MergeTransactionsRequest'];
export type MergeTransactionsResponse = Schemas['MergeTransactionsResponse'];
export type TransactionLinkResponse = Schemas['TransactionLinkResponse'];
export type TransactionLinkSummary = Schemas['TransactionLinkSummary'];
export type CreateTransactionLinkRequest = Schemas['CreateTransactionLinkRequest'];

// Categories & Rules
export type TagResponse = Schemas['TagResponse'];
export type TagRequest = Schemas['TagRequest'];
export type CategorizeRequest = Schemas['CategorizeRequest'];
export type CategorizeResponse = Schemas['CategorizeResponse'];
export type CategoryRule = Schemas['RuleResponse'];
export type CreateRuleRequest = Schemas['CreateRuleRequest'];
export type UpdateRuleRequest = Schemas['UpdateRuleRequest'];
export type ApplyRuleRequest = Schemas['ApplyRuleRequest'];
export type PreviewMatchesRequest = Schemas['PreviewMatchesRequest'];
export type RuleMatchTransactionResponse = Schemas['RuleMatchTransactionResponse'];

// Dashboards
export type DashboardResponse = Schemas['DashboardResponse'];
export type WidgetResponse = Schemas['WidgetResponse'];
export type CreateDashboardRequest = Schemas['CreateDashboardRequest'];
export type UpdateDashboardRequest = Schemas['UpdateDashboardRequest'];
export type DashboardWidgetRequest = Schemas['DashboardWidget'];
export type BuiltinWidgetResponse = Schemas['BuiltinWidgetResponse'];
export type BuiltinParamResponse = Schemas['BuiltinParamResponse'];
export type BuiltinRefResponse = Schemas['BuiltinRefResponse'];
export type BuiltinDataRequest = Schemas['BuiltinDataRequest'];

// Inbox
export type InboxResponse = Schemas['InboxResponse'];
export type InboxItemResponse = Schemas['InboxItemResponse'];
export type InboxActionResponse = Schemas['InboxActionResponse'];
export type InboxActionPayloadResponse = Schemas['InboxActionPayloadResponse'];
export type InboxRefsResponse = Schemas['InboxRefsResponse'];
export type InboxSummaryResponse = Schemas['InboxSummaryResponse'];
export type InboxSnoozeRequest = Schemas['InboxSnoozeRequest'];

// Bills & notifications
/** `payments` is always sent by the server; optional here so bill fixtures that predate it still type-check. */
export type CardBillResponse = Omit<Schemas['CardBillResponse'], 'payments'> & {
  payments?: Schemas['CardBillResponse']['payments'];
};
export type BillStatus = CardBillResponse['status'];
export type BillSpendSummaryResponse = Schemas['BillSpendSummaryResponse'];
export type BillSpendCategoryResponse = Schemas['BillSpendCategoryResponse'];
export type BillSpendTransactionResponse = Schemas['BillSpendTransactionResponse'];
export type BillSpendStatementTransactionsResponse = Schemas['BillSpendStatementTransactionsResponse'];
export type StatementSkipsResponse = Schemas['StatementSkipsResponse'];
export type MarkBillPaidRequest = Schemas['MarkBillPaidRequest'];
export type PaymentCandidateResponse = Schemas['PaymentCandidateResponse'];
export type UpdateBillDetailsRequest = Schemas['UpdateBillDetailsRequest'];
export type NotificationSettingsResponse = Schemas['NotificationSettingsResponse'];
export type PushDeviceResponse = Schemas['PushDeviceResponse'];
export type UpdateNotificationSettingsRequest = Schemas['UpdateNotificationSettingsRequest'];
export type PushSubscriptionRequest = Schemas['PushSubscriptionRequest'];
export type PushPublicKeyResponse = Schemas['PushPublicKeyResponse'];

// Jobs
export type JobResponse = Schemas['JobResponse'];
export type EnqueueResponse = Schemas['EnqueueResponse'];

// Imports (the Data sources list)
export type ImportRecordResponse = Schemas['ImportRecordResponse'];
export type ImportKind = 'statement' | 'nps_statement' | 'epf_passbook' | 'broker';

// Lending & Obligations
export type LendingResponse = Schemas['LendingResponse'];
export type CreateLendingRequest = Schemas['CreateLendingRequest'];
export type UpdateLendingRequest = Schemas['UpdateLendingRequest'];
export type CounterpartyResponse = Schemas['CounterpartyResponse'];
export type CounterpartyLedgerResponse = Schemas['CounterpartyLedgerResponse'];
export type LedgerEntryResponse = Schemas['LedgerEntryResponse'];
export type CreateCounterpartyRequest = Schemas['CreateCounterpartyRequest'];
export type UpdateCounterpartyRequest = Schemas['UpdateCounterpartyRequest'];
export type ObligationsResponse = Schemas['ObligationsResponse'];
export type ObligationItemDto = Schemas['ObligationItemDto'];
export type RecurringSeriesDto = Schemas['RecurringSeriesDto'];

// Loans
export type LoanResponse = Schemas['LoanResponse'];
export type LoanDetailResponse = Schemas['LoanDetailResponse'];
export type LoanCloseEvidence = Schemas['LoanCloseEvidence'];
export type DuplicateReviewItem = Schemas['DuplicateReviewItem'];
export type DuplicateReviewTransaction = Schemas['DuplicateReviewTransaction'];
export type CreateLoanRequest = Schemas['CreateLoanRequest'];
export type UpdateLoanRequest = Schemas['UpdateLoanRequest'];
export type LoanPaymentResponse = Schemas['LoanPaymentResponse'];
export type CreateLoanPaymentRequest = Schemas['CreateLoanPaymentRequest'];
export type BatchLoanPaymentRequest = Schemas['BatchLoanPaymentRequest'];
export type LoanChargeResponse = Schemas['LoanChargeResponse'];
export type CreateLoanChargeRequest = Schemas['CreateLoanChargeRequest'];
export type LoanEventResponse = Schemas['LoanEventResponse'];
export type CreateLoanEventRequest = Schemas['CreateLoanEventRequest'];
export type LoansSummaryResponse = Schemas['LoansSummaryResponse'];
export type MatchSuggestionsResponse = Schemas['MatchSuggestionsResponse'];
export type InstallmentDto = Schemas['InstallmentDto'];

// Rewards
export type RewardRule = Schemas['RewardRuleResponse'];
export type RewardRuleRequest = Schemas['RewardRuleRequest'];
export type RewardAccountConfig = Schemas['RewardAccountConfigResponse'];
export type RewardAccountConfigRequest = Schemas['RewardAccountConfigRequest'];
export type RewardCapBucket = Schemas['RewardCapBucketResponse'];
export type RewardCapBucketRequest = Schemas['RewardCapBucketRequest'];
export type RewardMilestone = Schemas['RewardMilestoneResponse'];
export type RewardMilestoneRequest = Schemas['RewardMilestoneRequest'];
export type RewardReport = Schemas['RewardReportResponse'];
export type RewardRecommendationRequest = Schemas['RewardRecommendationRequest'];
export type RewardRecommendationResponse = Schemas['RewardRecommendationResponse'];
export type ReorderRewardRulesRequest = Schemas['ReorderRewardRulesRequest'];

// Investments & Instruments
export type Instrument = Schemas['InstrumentResponse'];
export type InstrumentRequest = Schemas['InstrumentRequest'];
export type CorporateAction = Schemas['CorporateActionResponse'];
export type CreateCorporateActionRequest = Schemas['CreateCorporateActionRequest'];
export type UpdateCorporateActionRequest = Schemas['UpdateCorporateActionRequest'];
export type CorporateActionSuggestion = Schemas['CorporateActionSuggestionResponse'];
export type CorporateActionChildCandidate = Schemas['CorporateActionChildCandidate'];
export type CorporateActionReviewItem = Schemas['CorporateActionReviewItemResponse'];
export type CorporateActionSchemeDetails = Schemas['CorporateActionSchemeDetails'];
export type CorporateActionSchemeChild = Schemas['CorporateActionSchemeChild'];
export type CorporateActionSchemeSource = Schemas['CorporateActionSchemeSource'];
export type CorporateActionSchemeHoldingsCheck = Schemas['CorporateActionSchemeHoldingsCheck'];
/** `details` is null until the company's notices have been read. */
export type NotTradingStock = Omit<Schemas['NotTradingStock'], 'details'> & { details?: CorporateActionSchemeDetails | null };
export type CorporateActionReviewResponse = Omit<Schemas['CorporateActionReviewResponse'], 'notTrading'> & { notTrading: NotTradingStock[] };
export type Dividend = Schemas['DividendResponse'];
export type CreateDividendRequest = Schemas['CreateDividendRequest'];
export type UpdateDividendRequest = Schemas['UpdateDividendRequest'];
export type DividendSummary = Schemas['DividendSummaryResponse'];
export type DividendSuggestionsResponse = Schemas['DividendSuggestionsResponse'];
export type AcceptSuggestionsRequest = Schemas['AcceptSuggestionsRequest'];
export type AcceptSuggestionsResponse = Schemas['AcceptSuggestionsResponse'];
export type FnoTradeResponse = Schemas['FnoTradeResponse'];
export type FnoTradeListResponse = Schemas['FnoTradeListResponse'];
export type CreateFnoTradeRequest = Schemas['CreateFnoTradeRequest'];
export type InvestmentPositionResponse = Schemas['PositionsResponse'];
export type PositionDto = Schemas['PositionDto'];
export type InvestmentSummary = Schemas['SummaryResponse'];
export type InvestmentTransactionResponse = Schemas['InvestmentTransactionResponse'];
export type CreateInvestmentTransactionRequest = Schemas['CreateInvestmentTransactionRequest'];
export type UpdateInvestmentTransactionRequest = Schemas['UpdateInvestmentTransactionRequest'];
export type ImportPreview = Schemas['ImportPreviewResponse'];
export type ImportCommitRequest = Schemas['ImportCommitRequest'];

// Reports
export type ReportResponse = Schemas['ReportResponse'];
export type ReportSummaryResponse = Schemas['ReportSummaryResponse'];
export type CreateReportRequest = Schemas['CreateReportRequest'];
export type UpdateReportRequest = Schemas['UpdateReportRequest'];
export type RunReportRequest = Schemas['RunReportRequest'];
// NOTE: ReportCatalog/ReportData/ReportRunOptions, the paged-list aliases, and
// several investment/gmail/job result shapes are deliberately NOT re-declared
// here. Each already has a precise hand-authored type in its owning
// `*.types.ts` file (or `@/lib/types`) — often carrying a decimal-as-string
// wire convention or richer client-side shape the generated schema doesn't
// capture — and that is the type apiClient.ts and every consumer actually
// use. Declaring placeholder `any` aliases here previously shadowed those
// real types for no benefit; see the owning files instead:
// reports.types.ts, transaction.types.ts, rules.types.ts, rewards.types.ts,
// loan.types.ts, jobs.types.ts, and `@/lib/types` (investments/gmail/ingestion).

// Gmail & Ingestion
export type GmailConnectionResponse = Schemas['GmailConnectionResponse'];
export type GmailOAuthStartResponse = Schemas['OAuthStartResponse'];
export type GmailSenderResponse = Schemas['GmailSenderResponse'];
export type GmailSenderRequest = Schemas['GmailSenderRequest'];
export type CleanupPreviewResponse = Schemas['CleanupPreviewResponse'];
export type CleanupResultResponse = Schemas['CleanupResultResponse'];

// LLM
export type LlmKeyDto = Schemas['LlmKeyDto'];
export type CreateLlmKeyRequest = Schemas['CreateLlmKeyRequest'];
export type UpdateLlmKeyPositionRequest = Schemas['UpdateLlmKeyPositionRequest'];
export type TestKeyRequest = Schemas['TestKeyRequest'];
export type TestKeyResponse = Schemas['TestKeyResponse'];
export type LlmBucketHealthDto = Schemas['LlmBucketHealthDto'];
export type LlmRoutingDto = Schemas['LlmRoutingDto'];
export type LlmRoutingGroupDto = Schemas['LlmRoutingGroupDto'];
export type LlmTaskGroupDto = Schemas['LlmTaskGroupDto'];
export type ProviderCatalogDto = Schemas['ProviderCatalogDto'];
export type RoutingOptionDto = Schemas['RoutingOptionDto'];
export type UpdateRoutingRequest = Schemas['UpdateRoutingRequest'];

// Errors
export type ErrorResponse = Schemas['ErrorResponse'];

// Diagnostics
export type DiagnosticsLookupResponse = Schemas['DiagnosticsLookupResponse'];
export type RawLogEntry = Schemas['RawLogEntry'];


// Notification feed (the bell and /inbox/updates)
export type AppNotification = Schemas['AppNotificationResponse'];
export type NotificationFeedPage = Schemas['PageAppNotificationResponse'];
export type NotificationFeedSummary = Schemas['AppNotificationSummaryResponse'];

// Statement files waiting for an account
export type HeldUpload = Schemas['HeldUploadResponse'];

// NPS and EPF decisions the app left to the user (the "Needs your review" cards)
export type NpsReviewResponse = Schemas['NpsReviewResponse'];
export type NpsReviewMatch = Schemas['NpsReviewMatch'];
export type NpsReviewUnrecorded = Schemas['NpsReviewUnrecorded'];
export type NpsReviewSetup = Schemas['NpsReviewSetup'];
export type NpsReviewPayment = Schemas['NpsReviewPayment'];
export type NpsReviewAccount = Schemas['NpsReviewAccount'];
export type EpfReviewResponse = Schemas['EpfReviewResponse'];
export type EpfReviewMatch = Schemas['EpfReviewMatch'];
