/**
 * File : 0013_fetch_docusign_status.js
 *
 * This file is used to retrieve docusign status
 *
 * Must have feature flags enabled for this feature.
 */
import { populateCorsHeaders } from "./utils/utils";

/**
 * handler fn ...
 *
 * @param {Object} event - the event payload to be processed.
 */
export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: populateCorsHeaders(),
      body: "Method Not Allowed",
    };
  }

  try {
    const data = JSON.parse(event.body);

    return {
      statusCode: 200,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ success: true, id: docRef.id }),
    };
  } catch (err) {
    console.error("unable to fetch docusign status. Details: ", err);
    throw err;
  }
};
