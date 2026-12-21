/**
 * File : 0005_FetchStripeBankLoginLink.js
 * Allows connected Stripe Custom accounts to manage bank info, payouts, etc.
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
      body: JSON.stringify({
        error: Constants.MethodNotAllowed,
      }),
    };
  }

  try {
    const { accountId } = JSON.parse(event.body);
    if (!accountId) {
      console.debug(Constants.MissingRequiredFields);
      return {
        statusCode: 400,
        headers: populateCorsHeaders(),
        body: JSON.stringify({
          error: Constants.MissingRequiredFields,
        }),
      };
    }

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url:
        process.env.BASE_SERVICE_URL + RENT_SETTINGS_BASE_URI.Refresh,
      return_url: process.env.BASE_SERVICE_URL + RENT_SETTINGS_BASE_URI.Success,
      type: "account_update",
    });

    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ url: accountLink.url }),
    };
  } catch (err) {
    console.debug(Constants.StripeFailedToFetchBankLoginLink, err);
    return {
      statusCode: 400,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ error: err.message }),
    };
  }
};
