/**
 * File : 0033_SendAutoRenewLeasePaperwork.js
 *
 * This file is used to send lease paperwork via email using Automatic Payment Reminder System (ARPS). Sends email notification for lease renewal at intervals and sends the acutal lease paperwork according to what the property owner has set during the tenant onboarding.
 *
 *  Uses admin rights and privilidges.
 *
 */
import dayjs from "dayjs";

import { ARPS_CONFIG, Constants } from "./utils/constants";
import { getEditablePDFData } from "./utils/getEditablePdfData";
import getFinalFormData from "./utils/getFinalFormData";
import { getFirebaseConfig } from "./utils/getFirebaseConfig";
import { initializeFirebaseStorage } from "./utils/getFirebaseStorage";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { processEmailSvc } from "./utils/processEmailSvc";

let db;
let storageBucket;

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

    db = getFirebaseConfig(isDevEnv);

    const activeTenantSnapshots = await db
      .collection("tenants")
      .where("isActive", "==", true)
      .get();

    const totalActiveTenants = activeTenantSnapshots.size;
    console.debug(
      `Processing ${totalActiveTenants} at ${dayjs()} for lease auto renew via ARPS handler`,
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
        console.debug(Constants.ARPSTenantProrationPeriod);
        break;
      }

      if (tenant?.isAutoRenewPolicySet) {
        console.debug(Constants.ARPSAutoRenewPolicyDetected);

        const propertyDetails = await fetchPropertyDetails(propertyId, email);

        const tenantLeaseTermUnit = tenant?.term?.endsWith("y")
          ? "year"
          : "month";

        const leaseExpirationDate = dayjs(tenant?.startDate)
          .add(parseInt(tenant?.term, 10), tenantLeaseTermUnit)
          .startOf("day");

        const diffDays = leaseExpirationDate.diff(today.startOf("day"), "day");

        const shouldEmailLeaseOptions =
          ARPS_CONFIG.AutoRenewLeaseReminderDays.includes(diffDays);

        if (shouldEmailLeaseOptions) {
          // email lease options before sending actual lease
          console.debug(Constants.ARPSAutoEmailLeaseOptions);
          await processEmailSvc({
            toEmail: email,
            subject: "Notice of Lease Renewal",
            bodyMsgText: populateEmailMessageForLeaseOptions({
              rentalTerm: propertyDetails?.term,
              rentalStartDate: startDate,
              propertyAddress: propertyDetails?.propertyAddress,
              rent: propertyDetails?.rent,
              rentIncrement: propertyDetails?.rentIncrement,
              emergencyContactNumber: propertyDetails?.emergencyContactNumber,
              ownerEmail: propertyDetails?.ownerEmail,
            }),
          });
        }

        if (tenant?.autoRenewDays === diffDays) {
          const esignMetadata = await fetchEsignMetadata(
            propertyDetails?.createdBy,
            propertyDetails?.id,
          ).catch((err) =>
            console.debug(Constants.ARPSInvalidEsignMetadataFound, err),
          );

          if (!esignMetadata?.fileId) {
            throw new Error(Constants.ARPSEsignDocumentNotFound);
          }

          // only get firebase storage if everything is correct
          storageBucket = initializeFirebaseStorage();
          const pdfDoc = await fetchEsignPdfDoc(
            esignMetadata?.fileId,
            propertyDetails?.createdBy,
            storageBucket,
          ).catch((err) =>
            console.debug(Constants.ARPSEsignDocumentNotFound, err),
          );

          console.debug(Constants.ARPSAutoRenewProcessPaperwork);

          await processLeasePdfRenewal({
            tenantDetails: tenant,
            propertyDetails: propertyDetails,
            esignDetails: esignMetadata,
            pdfDoc: pdfDoc,
          }).catch((err) =>
            console.debug(Constants.ARPSEsignLeaseDocError, err),
          );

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
      body: `Processed ${totalActiveTenants} tenants, sent ${emailPromises.length} auto renew reminders.\n`,
    };
  } catch (error) {
    console.debug("Error sending email for auto renew. details: ", error);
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

const fetchEsignMetadata = async (creatorId, propertyId) => {
  const esignSnapshots = await db
    .collection("esign")
    .where("createdBy", "==", creatorId)
    .where("propertyId", "==", propertyId)
    .orderBy("createdAt", "desc")
    .limit(1)
    .get();

  const esignDoc = esignSnapshots.docs[0];
  if (!esignDoc) {
    console.debug(Constants.ARPSInvalidEsignMetadataFound);
    throw new Error(Constants.ARPSInvalidEsignMetadataFound);
  }
  return esignDoc.data();
};

const fetchEsignPdfDoc = async (fileId, creatorId, storageBucket) => {
  const filePath = `esign/${creatorId}/documents/${fileId}`;
  const [fileBuffer] = await storageBucket.file(filePath).download();

  return fileBuffer;
};

const processLeasePdfRenewal = async ({
  esignDetails,
  pdfDoc,
  propertyDetails,
}) => {
  try {
    const formData = await populateLeasePdfDoc({
      esignDetails,
      pdfDoc,
      propertyDetails,
    });

    if (!formData) return;

    const leaseNotificationResp = await fetch(
      `${process.env.SITE_URL}/.netlify/functions/0029_SendPreparedEsignDocument`,
      {
        method: "POST",
        headers: {
          "x-api-key": IntegrationKey,
        },
        body: formData,
      },
    );

    if (!leaseNotificationResp.ok) {
      throw new Error(
        `Unable to send lease paperwork: ${leaseNotificationResp.status}`,
      );
    }

    return leaseNotificationResp;
  } catch (err) {
    console.debug("Unable to process lease renewal.", err);
    throw err;
  }
};

const populateLeasePdfDoc = async ({
  esignDetails,
  pdfDoc: originalPdf,
  propertyDetails,
}) => {
  const {
    pdfDoc,
    form,
    formBytes: populatedEsignDocument,
  } = await getEditablePDFData(originalPdf, esignDetails.pdfFormFields);

  if (!populatedEsignDocument || !form) return null;

  try {
    form.flatten();
  } catch (err) {
    console.debug("Unable to flatten form.", err);
    throw new Error(err);
  }

  const finalBytes = await pdfDoc.save();

  return getFinalFormData(
    finalBytes,
    esignDetails.signatureBoxes,
    esignDetails.signers,
    {
      uid: esignDetails.userId,
      email: propertyDetails.ownerEmail,
    },
  );
};

const populateEmailMessageForLeaseOptions = ({
  rentalTerm,
  rentalStartDate,
  propertyAddress,
  rent,
  rentIncrement,
  emergencyContactNumber,
  ownerEmail,
}) => {
  const unit = rentalTerm.endsWith("y") ? "year" : "month";
  const leaseEndDate = dayjs(rentalStartDate).add(parseInt(rentalTerm), unit);
  const responseDeadline = leaseEndDate.add(1, "month").format("MM-DD-YYYY");

  const draftMessage = `
To the current tenants residing at property ${propertyAddress},

This letter is to inform you that your present rental residence at ${propertyAddress} is, as you may be aware, subject to a lease that is set to expire on ${leaseEndDate}.

Please review the following renewal options, as stipulated in your existing lease agreement.

● Semi-Annual Lease:

If you choose to switch to a semi-annual lease, please be advised that the monthly rent will increase by ${Number(rentIncrement)}. This option provides flexibility but comes with a higher monthly cost.

● One-Year Lease Renewal:

Opting for a one-year lease renewal will result in change of rent to ${Number(rent) + Number(rentIncrement)}. This fixed-term option offers stability and predictability for the upcoming year.

Please carefully consider the above-mentioned terms and inform us of your decision by ${responseDeadline}. Please contact the landlord at ${emergencyContactNumber} or via email ${ownerEmail} for any further queries.

Please be advised that all other terms of your original rental agreement remain in effect.

We value your tenancy and look forward to continuing our positive landlord-tenant relationship.

Regards,
ARPS Admin on behalf of ${ownerEmail}

This is an auto-generated email. Please do not reply to this email.

`;

  return draftMessage;
};
