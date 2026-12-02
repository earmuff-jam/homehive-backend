/**
 * File : 0033_AutoRenewPdfForm.js
 *
 * This file is used to perform auto renew for EsignX documents. Auto renew is a feature
 * enabled in RentX, and if the address matches the selected property, property owners 
 * are able to auto renew with their rental tenants automatically.
 *
 * Must have feature flags enabled
 */

import dayjs from "dayjs";

import { Constants } from "./utils/constants";
import {
  ARPSReminderSettings,
  initializeFirebase,
  initializeFirebaseStorage,
  populateCorsHeaders,
} from "./utils/utils";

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
            const reminders = ARPSReminderSettings.AutoRenewLeaseReminderDays;
        
            db = initializeFirebase(isDevEnv);

          // fetch all active tenants
          const tenantSnapshots = await db.collection("tenants").where("isActive", "==", true)
          .get();

          const totalTenants = tenantSnapshots?.size;
          console.debug(
            `Processing ${totalTenants} at ${dayjs()} for email notification via ARPS handler`,
          )

          for (const tenantDocs of tenantSnapshots.docs) {
            const tenant = tenantDocs.data();
            const { propertyId, startDate, email} = tenant;

             if (!propertyId || !startDate || !email) {
        console.debug(Constants.ARPSMissingRequiredFields);
        break; // eat the exception; does not send notification
             }

             // prevent ARPS if tenant is in proration period
                   if (dayjs(startDate).isAfter(dayjs())) {
                     console.debug(Constants.ARPSTenantProrationPeriodMsg);
                     break;
                   }

          }

      } catch (error) { 
    console.debug("Error sending reminders:", error);
    return {
      statusCode: 500,
      headers: populateCorsHeaders(),
      body: `Error: ${error.message}`,
    };
  }
}