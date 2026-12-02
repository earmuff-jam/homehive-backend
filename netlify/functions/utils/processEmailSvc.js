import { Constants } from "./constants";
import { populateCorsHeaders } from "./populateCorsHeaders";

const IntegrationKey = process.env.INTEGRATION_KEY;

const validateReq = (toEmail, subject) => {
  if (
    !toEmail ||
    toEmail?.trim() === "" ||
    !subject ||
    subject?.trim() === ""
  ) {
    return false;
  }
  return true;
};

export const processEmailSvc = async ({ toEmail, subject, bodyMsgText }) => {
  if (!validateReq(toEmail, subject)) {
    console.debug(Constants.InvalidRequest);
    throw new Error(Constants.InvalidRequest);
  }

  const response = await fetch(
    `${process.env.SITE_URL}/.netlify/functions/0001_SendCustomEmail`,
    {
      method: "POST",
      headers: {
        ...populateCorsHeaders(),
        "x-api-key": IntegrationKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: toEmail,
        subject: subject,
        text: bodyMsgText,
      }),
    },
  );

  if (!response.ok) {
    console.debug(Constants.EmailFailedResponse);
    throw new Error(Constants.EmailFailedResponse);
  }

  console.debug(Constants.EmailSuccessResponse);
};
