export const APP_SUBSCRIPTION_TYPES = {
  Monthly: {
    Starter: "Monthly Starter Plan",
    Professional: "Monthly Professional Plan",
    Enterprise: "Monthly Enterprise Plan",
  },
};

export const APP_ROLES = {
  User: "USER",
  Admin: "ADMIN",
  Owner: "OWNER",
  Tenant: "TENANT",
};

export const ARPS_CONFIG = {
  RentReminderDays: [7, 3, 1, 0],
  AutoRenewLeaseReminderDays: [60, 30, 15],
  AutoImageCleanupDays: 90,
};

export const ESIGN_TOKEN_CONFIG = {
  EsignTokenPriceMap: {
    BASIC: 4.99,
    PREMIUM: 6.99,
    ULTRA: 9.99,
  },
  EsignCreditLabel: {
    BASIC: 1,
    PREMIUM: 2,
    ULTRA: 5,
  },
};

export const ETSS_EVENT_TYPE = "esign-token";
export const STRIPE_ONETIME_PAYMENT_TYPE = "onetime.payment";

export const RENT_SETTINGS_BASE_URI = {
  Success: "/rent/settings?success=1",
  Refresh: "/rent/settings?refresh=1",
};

export const Constants = {
  // Stripe log messages
  StripePaymentNotificationSuccess: "Payment successful. Processing email svc",
  StripeWebhookHandlerError:
    "Failed to update database with details from webhook",

  // Esign log messages

  // ARPS log messages
  ARPSAdminSystemUpdator: "ARPS: System Updator",
  ARPSMissingRequiredFields:
    "ARPS: Missing fields for selected tenant. Skipping",
  ARPSRentRecordExists: "ARPS: Found a matching rent record. Skipping",
  ARPSEmailServiceInvalidPropertyFound:
    "ARPS: Invalid property details detected",
  ARPSProcessingEmailSvc: "ARPS: Processing email service",
  ARPSRentDueDetected: "ARPS: Found rent due for selected tenant",
  ARPSRentOverDueDetected: "ARPS: Found overdue rent for selected tenant",
  ARPSTenantProrationPeriod:
    "ARPS: Tenant is under proration period, start date begins at a later date. Skipping",
  ARPSAutoRenewPolicyDetected:
    "ARPS: Found auto renew policy for selected tenant",
  ARPSAutoEmailLeaseOptions: "ARPS: Emailing lease options to selected tenant",
  ARPSAutoRenewProcessPaperwork:
    "ARPS: Found match for auto renew lease paperwork. Processing lease paperwork",
  ARPSInvalidEsignMetadataFound: "ARPS: Invalid esign metadata found",
  ARPSEsignDocumentNotFound: "ARPS: Esign document cannot be found",
  ARPSEsignLeaseDocError: "ARPS: Esign Lease document cannot be sent",

  // Common log messages
  EmailSuccessResponse: "Successfully sent email",
  EmailFailedResponse: "Failed to send email",

  // ARPS releted messages

  // TODO: we are here
  ARPSAutoRenewPaperworkSubmitted:
    "Auto renew policy in effect. All required documents are sent",

  // Esign related messages
  EsignParsingDataErrorMessage: "Error during parsing of signing request",
  EsignWebhookReceivedMessage: "Received payload from Esign provider ",
  EsignWebhookErrorMessage:
    "Error during webhook response from Esign provider ",
  EsignMissingPayloadFromWebhookMessage:
    "Invalid webhook request. Missing payload from provided request",
  EsignCreateSigingRequestMessage: "Esign signing request created",
  EsignReadingFileDataWithMessage: "Reading filedata for ",
  PaymentRecievedYetToProcess:
    "Payment recieved, but has not been completed yet from stripe",

  // Stripe payment services related messages
  StripeEventHandlerInit: "Starting event handler to process request",
  StripeEventHandlerComplete: "Completed event handler processing request",
  StripeEventHandlerErrorMsg:
    "Unable to process webhook signature request, error: ",
  StripePaymentIntentCreatedMsg:
    "Processing stripe payment services for payment intent with created stamp.",
  StripePaymentIntentProcessingMsg:
    "Processing stripe payment services for payment intent with processing stamp.",
  StripePaymentIntentSucceededMsg:
    "Processing stripe payment services for payment intent with successed stamp.",
  StripeCheckoutSessionCompleted:
    "Processing stripe payment services for checkout session intent with complete stamp.",
  StripeCheckoutSessionRedirectForACHPayments:
    "Checkout session was created, awaiting async payment completion if bank payment was made",
  StripeCheckoutSessionSubscriptionMode:
    "Detected subscription mode, registering as a subscription service",
  StripeCheckoutSessionRentOrOneTimePaymentMode:
    "Detected rental payment or one time payment mode, registering as a rent payment service",
  StripeCheckoutSessionETSSPaymentMode:
    "Detected ETSS token purchase, registering as a ETSS token payment service",
  StripeCheckoutSessionAsyncPaymentSucceeded:
    "Processing stripe payment services for checkout async session intent with payments succeeded stamp.",
  StripeCheckoutSessionAsyncPaymentFailed:
    "Processing stripe payment services for checkout async session intent with payments failed stamp.",
  StripeChargeFailed:
    "Processing stripe payment services for charge intent with failed stamp.",
  StripeChargePending:
    "Processing stripe payment services for charge intent with pending stamp.",
  StripeChargeSucceeded:
    "Processing stripe payment services for charge intent with success stamp.",
  StripeChargeUpdated:
    "Processing stripe payment services for charge intent with update stamp.",
  StripeNoMatchingWebhookValue:
    "No matching webhook value found for event type:",
  StripeSelectedCollectionInit:
    "No Metadata detected. Using collection for rental payment services",
  StripeETSSCollectionInit:
    "ETSS token system detected. Using collection for etss payment services",
  StripeETSSValidateTokenInit:
    "Validating ETSS Token for electronic payment services",
  StripeETSSConsumeTokenInit:
    "Consuming ETSS Token for electronic payment services",
  StripeUpdateSelectedCollection:
    "Metadata detected. Using collection for rent services",
  StripePaymentStatusError:
    "Unable to process stripe payment services without correct payment status",
  StripeFailedToCreateCheckoutSession:
    "Failed to create stripe checkout session.",
  StripeFailedToCreateETSSSession: "Failed to create stripe ETSS session.",
  StripeInvalidTokensForETSSSession:
    "Unable to send Esign document, invalid tokens",
  StripeFailedToCreateAccount: "Failed to create stripe account",
  StripeFailedToLinkAccount: "Failed to link stripe account",
  StripeFailedToFetchAccountStatus: "Failed to fetch stripe account status",
  StripeFailedToFetchBankLoginLink:
    "Failed to fetch bank login link for stripe account",
  StripeFailedToProcessPaymentConfirmation:
    "Failed to process stripe payment confirmation",
  StripeFetchRecentTransactionsInit: "Retrieving list of recent transactions",
  StripeFailedToFetchRecentTransactions:
    "Failed to fetch recent transactions from stripe",

  // Stripe payment status related messages
  StripePaymentStatusCompleted: "paid",
  StripePaymentStatusManualStatus: "manual",
  StripePaymentIntentStatusCompleted: "succeeded",

  // Stripe customer link related messages
  StripeCreateCustomerLinkSession: "Create session for selected customer",
  StripeCreateCustomerLinkIdSuccess:
    "Created new customer under stripe with id ",
  StripeCreateCustomerLinkIdFailed:
    "Missing customer id, creating new stripe account link",
  StripeCreateCustomerLinkMissingEmail:
    "Failed to create customer link, missing email address",
  StripeCreateCustomerLinkFailed: "Failed to create stripe customer link",

  // Stripe One Time Payment Related Messages
  StripeCreateCustomerId:
    "Successfully created new customer id for one time payment",
  StripeOneTimePaymentInit: "Creating new session for one time payment",
  StripeOneTimePaymentUpdateDbMsg:
    "Updating database for one time payment event",
  StripeRegularRentPaymentUpdateDbMsg:
    "Updating database for rental payments event",
  StripeOneTimePaymentFailed: "Failed to process one time payment",
  StripeOneTimePaymentAllowedMethodMsg:
    "Executing one time payment request with allowed payment method ",
  StripeOneTimePaymentMsgSuccess:
    "Successfully created new session for one time payment",
  StripeUpdateDbWithOneTimePaymentEvent:
    "Updating database with handler for one time payment",
  StripeUpdateDbWithRentPaymentEvent:
    "Updating database with handler for rental payment services",

  // Stripe Rental Payments Related Messages
  StripeRentalPaymentsInit:
    "Creating new session for rental payments from tenant",
  StripeRentalPaymentsFailed: "Failed to process rental payments from tenant",

  // Subscription Related Messages
  SubscriptionListInit: "Fetching list of authorized subscriptions",
  SubscriptionListError: "Failed to retrieve list of authorized subscriptions ",
  SubscriptionDetailsUpdatedSuccessMsg:
    "Successfully updated customer subscription details",
  SubscriptionCreatedSuccessMsg:
    "Successfully created new customer for subscription",
  SubscriptionUpdatedSuccessMsg:
    "Successfully updated customer billing for subscription",
  SubscriptionPaymentSuccessMsg:
    "Invoice payment completed successfully. Activating Subscription",
  SubscriptionCheckoutSuccessMsg:
    "Successfully completed checkout session for subscription",
  SubscriptionPaymentErrorMsg: "Payment failed for selected subscription.",
  SubscriptionNotificationSuccessMsg: "Unable to send email notification",
  SubscriptionFailureMessage: "Unable to update user subscription",
  FailedToSendEmailNotification: "Failed to send email notification ",
  FailedToCreateOnetimePaymentSession:
    "Failed to create one time payment session ",

  // Esign Form Related Messages
  ProcessingEsignRequest: "Starting processing handler for Esign request",
  CompletedScanMessage: "Completed full scan of pdf document.",
  FailedToProcessDocument: "Failed to process provided document.",
  FailedToReceievePdf: "Unable to fetch selected pdf",
  EsignSentSuccessfully: "Signature request was sent successfully",
  ETSSTokenConsumedSuccessfully: "One token was consumed successfully",

  // ARPS Image Archieve Messages
  ARPSArchivedMaintenanceRecordsFound:
    "Found maintenance records with already archived images.",
  ARPSArchiedMaintenanceRecordsNotFound:
    "No maintenance records found to archive",
  ARPSArchiveEligibleMaintenanceRecordFound:
    "Found maintenance records with images ready to be archived.",
  ARPSArchivedMaintenanceRecordImages:
    "Successfully archived images for selected maintenance record",

  // Common Messages
  SuccessResponse: "Success",
  MethodNotAllowed: "Method not allowed",
  FailedToProcessDataError: "Failed to process data",
  InvalidRequest: "Invalid request detected",
  MethodNotAuthorized: "Method not authorized",
  MissingRequiredFields: "Missing required fields",
  MissingPaymentIntentFromStripe: "Invalid payment intent from stripe",
  MissingOrInvalidPaymentIntentFromStripe:
    "Missing payment intent or invalid payment intent status from stripe",
  UnknownErrorOccured: "An error occured while processing this request",
};
