/**
 * File : 0001_SendCustomEmail.js
 * This file is used to send email using MailerSend
 */
import { Constants } from "./utils/constants";
import { getEmailConfig, getSenderEmail } from "./utils/getEmailConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { validateRequest } from "./utils/validateRequest";
import { EmailParams, Recipient } from "mailersend";

const mailerSend = getEmailConfig();
const senderEmail = getSenderEmail();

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

  if (event.httpMethod !== "POST" && event.httpMethod !== "OPTIONS") {
    console.debug(Constants.MethodNotAllowed);
    return {
      statusCode: 405,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ error: Constants.MethodNotAllowed }),
    };
  }

  // for prefetch
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: "OK",
    };
  }

  try {
    const {
      to,
      subject,
      text,
      html,
      ccEmailIds = [],
      bccEmailIds = [],
    } = JSON.parse(event.body);

    if (!to || !subject || !text) {
      console.debug(Constants.MissingRequiredFields);
      return {
        statusCode: 400,
        headers: populateCorsHeaders(),
        body: JSON.stringify({
          error: Constants.MissingRequiredFields,
        }),
      };
    }

    const recipients = [new Recipient(to)];

    let ccRecipients = [];
    ccEmailIds.forEach((ccEmailId) => {
      if (ccEmailId) {
        ccRecipients.push(new Recipient(ccEmailId));
      }
    });

    let bccRecipients = [];
    bccEmailIds.forEach((bccEmailId) => {
      if (bccEmailId) {
        bccRecipients.push(new Recipient(bccEmailId));
      }
    });

    const emailParams = new EmailParams()
      .setFrom(senderEmail)
      .setTo(recipients)
      .setCc(ccRecipients)
      .setBcc(bccRecipients)
      .setSubject(subject);

    if (text) emailParams.setText(text);
    if (html) emailParams.setHtml(html);

    await mailerSend.email.send(emailParams);
    console.debug(Constants.EmailSuccessResponse);
    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ message: Constants.EmailSuccessResponse }),
    };
  } catch (error) {
    console.debug(Constants.EmailFailedResponse, error);
    return {
      statusCode: 500,
      headers: populateCorsHeaders(),
      body: JSON.stringify({
        error: Constants.EmailFailedResponse,
        errorDetails: error,
      }),
    };
  }
};
