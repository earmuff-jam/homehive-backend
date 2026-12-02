/**
 * File : 0007_CreateStripeCheckoutSession.js
 *
 * This file is used to allow tenants to perform checkout session.
 *
 * Must have feature flags enabled for this feature.
 */
import { Constants, RENT_SETTINGS_BASE_URI } from "./utils/constants";
import { getStripeConfig } from "./utils/getStripeConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { validateRequest } from "./utils/validateRequest";

const stripe = getStripeConfig();

export const handler = async (event) => {
  const isValidRequest = validateRequest(event.headers["x-api-key"]);
  if (!isValidRequest) {
    console.debug(Constants.MethodNotAuthorized);
    return {
      statusCode: 401,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ error: Constants.MethodNotAuthorized }),
    };
  }

  if (event.httpMethod !== "POST") {
    console.debug(Constants.MethodNotAllowed);
    return {
      statusCode: 405,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ error: Constants.MethodNotAllowed }),
    };
  }

  try {
    const {
      rentAmount,
      additionalCharges,
      initialLateFee,
      dailyLateFee,
      stripeOwnerAccountId,
      propertyId,
      propertyOwnerId,
      tenantId,
      rentMonth,
      tenantEmail,
    } = JSON.parse(event.body);

    if (
      rentAmount == null ||
      additionalCharges == null ||
      initialLateFee == null ||
      dailyLateFee == null ||
      !stripeOwnerAccountId ||
      !propertyId ||
      !propertyOwnerId ||
      !tenantId ||
      !rentMonth ||
      !tenantEmail
    ) {
      console.debug(Constants.MissingRequiredFields);
      return {
        statusCode: 401,
        headers: populateCorsHeaders(),
        body: JSON.stringify({ error: Constants.MissingRequiredFields }),
      };
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card", "us_bank_account"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Monthly Rent",
            },
            unit_amount: rentAmount,
          },
          quantity: 1,
        },
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Additional Charges",
            },
            unit_amount: additionalCharges,
          },
          quantity: 1,
        },
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Initial late fee",
            },
            unit_amount: initialLateFee,
          },
          quantity: 1,
        },
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Daily late fee",
            },
            unit_amount: dailyLateFee,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      customer_email: tenantEmail,
      metadata: {
        tenantId,
        propertyId,
        propertyOwnerId,
        rentMonth,
        rentAmount,
        additionalCharges,
        initialLateFee,
        dailyLateFee,
        customer_email: tenantEmail,
      },
      success_url:
        process.env.BASE_SERVICE_URL +
        RENT_SETTINGS_BASE_URI.Success +
        "&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: process.env.BASE_SERVICE_URL + RENT_SETTINGS_BASE_URI.Refresh,
      payment_intent_data: {
        transfer_data: {
          // transfer payment to correct owner
          destination: stripeOwnerAccountId,
        },
      },
    });

    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ id: session.id, url: session.url }),
    };
  } catch (err) {
    console.debug(Constants.StripeFailedToCreateCheckoutSession, err);
    return {
      statusCode: 400,
      headers: populateCorsHeaders(),
      body: JSON.stringify({
        error: Constants.StripeFailedToCreateCheckoutSession,
        errorDetails: err.message,
      }),
    };
  }
};
