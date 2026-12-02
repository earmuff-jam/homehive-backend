/**
 * File : 0032_PreviewEsignDocument.js
 *
 * This file is used to allow the users to preview the document
 * before the users send to turbo docx
 *
 * Must have feature flags enabled
 */
import { Constants } from "./utils/constants";
import { populateCorsHeaders, validateRequest } from "./utils/utils";
import { TurboSign } from "@turbodocx/sdk";
import Busboy from "busboy";
import fs from "fs";
import path from "path";

const CompanyName = "EarmuffJam LLC";
const EsignOrgId = process.env.ESIGN_ORG_ID;
const EsignApiKey = process.env.ESIGN_API_KEY;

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

  let tempFilePath = null;

  try {
    console.debug(Constants.ProcessingPreviewEsignRequest);

    let fields = {};
    let pdfBuffer = null;
    let filename = "document.pdf";

    const body = event.isBase64Encoded
      ? Buffer.from(event.body, "base64")
      : event.body;

    const busboy = Busboy({
      headers: {
        "content-type": event.headers["content-type"],
      },
    });

    await new Promise((resolve, reject) => {
      busboy.on("file", (_, file, info) => {
        const chunks = [];

        filename = info?.filename || "document.pdf";
        console.debug(Constants.EsignReadingFileDataWithMessage, filename);

        file.on("data", (data) => chunks.push(data));

        file.on("end", () => {
          pdfBuffer = Buffer.concat(chunks);
        });

        file.on("error", reject);
      });

      busboy.on("field", (name, value) => {
        fields[name] = value;
      });

      busboy.on("finish", resolve);
      busboy.on("error", reject);

      busboy.end(body);
    });

    if (!pdfBuffer || pdfBuffer.length === 0) {
      console.debug(Constants.FailedToReceievePdf);
      throw new Error(Constants.FailedToReceievePdf);
    }

    tempFilePath = path.join("/tmp", `esign-${Date.now()}.pdf`);
    await fs.promises.writeFile(tempFilePath, pdfBuffer);

    let signers = null;
    let formFieldsPerDocument = null;

    if (fields.formFieldsPerDocument) {
      try {
        formFieldsPerDocument = JSON.parse(fields.formFieldsPerDocument);
      } catch (err) {
        console.debug(Constants.FailedToProcessDocument, err);
        throw new Error(Constants.FailedToProcessDocument);
      }
    }

    if (fields.signers) {
      try {
        signers = JSON.parse(fields.signers);
      } catch (err) {
        console.debug(Constants.FailedToProcessDocument, err);
        throw new Error(Constants.FailedToProcessDocument);
      }
    }

    TurboSign.configure({
      apiKey: EsignApiKey,
      orgId: EsignOrgId,
      senderEmail: fields?.stripeCustomerEmail,
      senderName: CompanyName,
    });

    const recipients =
      Array.isArray(signers) &&
      signers.map((s, i) => ({
        name: s?.name || s?.email_address,
        email: s?.email_address,
        signingOrder: i + 1, // always the index so creator signs first; starting with 1
      }));

    let documentFields = [];

    if (Array.isArray(formFieldsPerDocument)) {
      documentFields = formFieldsPerDocument.map((field) => {
        const recipientIndex = field.signer ?? 0;

        const signerEmail = signers?.[recipientIndex]?.email_address;

        return {
          type: field.type || "signature",
          page: field.page || 1,
          x: Number(field.x),
          y: Number(field.y),
          width: Number(field.width || 200),
          height: Number(field.height || 80),
          recipientEmail: signerEmail,
        };
      });
    }

    const result = await TurboSign.createSignatureReviewLink({
      file: pdfBuffer,
      documentName: fields.title || "Document for Signature in preview",
      recipients,
      fields: documentFields,
    });

    console.debug(Constants.EsignForPreviewSentSuccessfully);

    return {
      statusCode: 200,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        code: 200,
        message: "Signature request sent",
        consumedTokens: 0,
        previewUrl: result?.previewUrl,
        documentId: result?.documentId,
        signatureRequestId: result?.documentId,
      }),
    };
  } catch (err) {
    console.debug(Constants.FailedToProcessDocument, err);

    return {
      statusCode: 500,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        error: err.message,
        details: err.body ? JSON.stringify(err.body) : undefined,
      }),
    };
  } finally {
    if (tempFilePath) {
      try {
        await fs.promises.unlink(tempFilePath);
      } catch (err) {
        console.debug(Constants.FailedToProcessDocument, err);
      }
    }
  }
};
