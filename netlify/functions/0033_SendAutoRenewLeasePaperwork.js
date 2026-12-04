/**
 * File : 0033_SendAutoRenewLeasePaperwork.js
 *
 * This file is used to send lease paperwork via email using Automatic Payment Reminder System (ARPS). Uses admin rights and privilidges.
 *
 * Must have feature flags enabled for this feature.
 */
import dayjs from "dayjs";

import { Constants } from "./utils/constants";
import { getLeaseEndDateWithParams } from "./utils/getLeaseEndDateWithParams";
import {
  ARPSReminderSettings,
  initializeFirebase,
  populateCorsHeaders,
} from "./utils/utils";

let db;
const isDevEnv = process.env.DEV_ENV === "true";
const AdminAuthorizedKey = process.env.ADMIN_KEY;
const IntegrationKey = process.env.INTEGRATION_KEY;

export const handler = async (event) => {
  // ARPS validation occurs differently
  const { adminKey, integrationKey } = JSON.parse(event?.body || "{}");

  if (
    !isDevEnv &&
    (adminKey !== AdminAuthorizedKey || integrationKey !== IntegrationKey)
  ) {
    console.debug(Constants.MethodNotAuthorized);
    return { statusCode: 401, body: Constants.MethodNotAuthorized };
  }

  try {
    const today = dayjs();
    const emailPromises = [];

    db = initializeFirebase(isDevEnv);

    const activeTenantSnapshots = await db
      .collection("tenants")
      .where("isActive", "==", true)
      .get();

    const totalActiveTenants = activeTenantSnapshots.size;
    console.debug(
      `Processing ${totalActiveTenants} at ${dayjs()} for email notification via ARPS handler`,
    );

    for (const activeTenant of activeTenantSnapshots.docs) {
      const tenant = activeTenant.data();
      const { propertyId, startDate, email } = tenant;

      if (!propertyId || !startDate || !email) {
        console.debug(Constants.ARPSMissingRequiredFields);
        break;
      }

      // prevent ARPS if tenant is in proration period
      if (dayjs(startDate).isAfter(dayjs())) {
        console.debug(Constants.ARPSTenantProrationPeriodMsg);
        break;
      }

      const propertyDetails = await fetchPropertyDetails(propertyId, email);

      if (tenant?.isAutoRenewPolicySet) {
        console.debug(Constants.ARPSTenantAutoRenewPolicyDetected);

        const { leaseEndDate, diffFromToday } = getLeaseEndDateWithParams(
          tenant?.term || "12m",
          tenant?.startDate,
        );

        const shouldProcessLeasePaperwork = [
          ...ARPSReminderSettings.AutoRenewLeaseReminderDays,
        ].includes(diffFromToday);

        if (shouldProcessLeasePaperwork) {
          const savedLeasePaperwork = await fetchLeaseDocumentByCreatorId(
            propertyDetails?.createdBy,
          ).catch((err) =>
            console.debug(Constants.InvalidEsignDocumentFound, err),
          );

          const savedLeasePdfDocument = await fetchLeasePdfDocument(
            savedLeasePaperwork?.fileId,
          ).catch((err) =>
            console.debug("unable to find associated lease document.", err),
          );

          console.debug(Constants.ARPSAutoRenewProcessPaperwork);
          await processEmailSvcForLeaseRenewal({
            tenantDetails: tenant,
            propertyDetails: propertyDetails,
            esignDetails: savedLeasePaperwork,
            pdfDocument: savedLeasePdfDocument,
          }).catch((err) => console.debug(Constants.EmailFailedResponse, err));

          console.debug(Constants.ARPSAutoRenewPaperworkSubmitted);
        }
      }
    }

    const results = await Promise.allSettled(emailPromises);

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        console.debug(`Email ${index} sent successfully`, result.value);
      } else {
        console.debug(`Email ${index} failed`, result.reason);
      }
    });

    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: `Processed ${totalActiveTenants} tenants, sent ${emailPromises.length} reminders.\n`,
    };
  } catch (error) {
    console.debug("Error sending reminders:", error);
    return {
      statusCode: 500,
      headers: populateCorsHeaders(),
      body: `Error: ${error.message}`,
    };
  }
};

const fetchPropertyDetails = async (propertyId, activeTenantEmail) => {
  const propertySnapshots = await db
    .collection("properties")
    .where("isDeleted", "==", false)
    .where("id", "==", propertyId)
    .where("rentees", "array-contains", activeTenantEmail)
    .limit(1)
    .get();

  const propertyDoc = propertySnapshots.docs[0];
  if (!propertyDoc) {
    console.debug(Constants.ARPSEmailServiceInvalidPropertyFound);
    throw new Error(Constants.ARPSEmailServiceInvalidPropertyFound);
  }
  return propertyDoc.data();
};

const fetchLeaseDocumentByCreatorId = async (creatorId) => {
  const esignSnapshots = await db
    .collection("esign")
    .where("createdBy", "==", creatorId)
    .orderBy("createdAt", "desc")
    .limit(1)
    .get();

  const esignDoc = esignSnapshots.docs[0];
  if (!esignDoc) {
    console.debug(Constants.InvalidEsignDocumentFound);
    throw new Error(Constants.InvalidEsignDocumentFound);
  }
  return esignDoc.data();
};

const fetchLeasePdfDocument = async (fileId) => {};

const processEmailSvcForLeaseRenewal = async ({
  tenantDetails,
  propertyDetails,
  esignDetails,
  pdfDocument,
}) => {
  const {
    propertyAddress,
    leaseExpiryDate,
    rent,
    rentIncrement,
    emergencyContactNumber,
    ownerEmail,
  } = propertyDetails;

  const tenantEmail = tenantDetails?.email;
  const generatedLease = generateLeaseDocument({
    esignDetails: esignDetails,
    pdfDocument: pdfDocument,
  });

  const generatedMsg = generateMsgForLeaseRenewal({
    propertyAddress,
    leaseExpiryDate,
    rent,
    rentIncrement,
    emergencyContactNumber,
    ownerEmail,
  });

  try {
    await fetch(
      `${process.env.SITE_URL}/.netlify/functions/0001_SendCustomEmail`,
      {
        method: "POST",
        headers: {
          ...populateCorsHeaders(),
          "x-api-key": IntegrationKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: tenantEmail,
          subject: `Request of lease signature for property at ${propertyAddress}`,
          text: generatedMsg,
        }),
      },
    );
  } catch (err) {
    console.debug("unable to process email notification.", err);
    return;
  }

  try {
    const leaseNotificationResp = await fetch(
      `${process.env.SITE_URL}/.netlify/functions/0029_SendPreparedEsignDocument`,
      {
        method: "POST",
        headers: {
          ...populateCorsHeaders(),
          "x-api-key": IntegrationKey,
        },
        body: generatedLease,
      },
    );

    return {
      statusCode: leaseNotificationResp.status,
      body: "200 Ok",
    };
  } catch (err) {
    console.debug("unable to process requested lease paperwork.", err);
    return;
  }
};

const generateLeaseDocument = ({ esignDetails }) => {
  console.log(esignDetails);
};

const generateMsgForLeaseRenewal = ({
  propertyAddress,
  leaseExpiryDate,
  rent,
  rentIncrement,
  emergencyContactNumber,
  ownerEmail,
}) => {
  const draftMessage = `
To the current tenants residing at property ${propertyAddress},

This letter is to inform you that your present rental residence at ${propertyAddress} is, as you may be aware, 
subject to a lease that is set to expire on ${leaseExpiryDate}.

Please review the changes in the lease option, as stipulated in your existing lease agreement.

● One-Year Lease Renewal:

Opting for a one-year lease renewal will result in change of rent to ${Number(rent) + Number(rentIncrement)}. 
This fixed-term option offers stability and predictability for the upcoming year.

Please contact the landlord at ${emergencyContactNumber} or via email ${ownerEmail} for any further queries.

Please be advised that all other terms of your original rental agreement remain in effect.

We value your tenancy and look forward to continuing our positive landlord-tenant relationship.

Regards,
ARPS Admin on behalf of ${ownerEmail}

This is an auto-generated email. Please do not reply to this email.

`;

  return draftMessage;
};
