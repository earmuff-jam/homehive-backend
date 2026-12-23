
import { PDFDocument, rgb } from "pdf-lib";

const drawRectangle = (page, isChecked, x, y) => {
  page.drawRectangle({
    x,
    y,
    width: 10,
    height: 10,
    borderColor: rgb(0, 0, 0),
    borderWidth: 1,
    color: rgb(0, 0, 0),
  });

  if (isChecked) {
    page.drawLine({
      start: { x: x + 2, y: y + 2 },
      end: { x: x + 8, y: y + 8 },
      thickness: 1,
      color: rgb(0, 0, 0),
    });

    page.drawLine({
      start: { x: x + 8, y: y + 2 },
      end: { x: x + 2, y: y + 8 },
      thickness: 1,
      color: rgb(0, 0, 0),
    });
  }
};

const populateCheckboxUsingAcroForm = (form, field) => {
  try {
    const checkboxField = form.getCheckBox(field.name);

    if (["Yes", "On"].includes(field.value)) {
      checkboxField.check();
    } else {
      checkboxField.uncheck();
    }
  } catch (error) {
    console.debug("Failed to process checkbox using acro form:", error);
  }
};

const populateTextFields = (form, textFields = []) => {
  if (!form) return;

  textFields.forEach((field) => {
    try {
      const textField = form.getTextField(field.name);
      textField.setText(field.value || "");
    } catch (error) {
      console.debug("Failed to set text field:", field.name, error);
    }
  });
};

const populateCheckboxFields = (
  form,
  pages,
  checkboxFields = [],
  shouldDrawCheckboxes,
) => {
  if (!form) return;

  for (const field of checkboxFields) {
    try {
      const pageIdx = field.pageNum - 1;

      if (pageIdx < 0 || pageIdx >= pages.length) continue;

      const page = pages[pageIdx];
      const [x, y] = field.rect;
      const isChecked = ["Yes", "On"].includes(field.value);

      if (shouldDrawCheckboxes) {
        drawRectangle(page, isChecked, x, y);
      }

      try {
        const checkbox = form.getCheckBox(field.name);
        form.remove(checkbox);
      } catch (error) {
        console.debug("Failed to remove checkbox field:", error);
      }
    } catch (error) {
      console.debug("Failed to process checkbox:", field.name, error);
      populateCheckboxUsingAcroForm(form, field);
    }
  }
};

export const getEditablePDFData = async (
  fileBuffer,
  fields = [],
  shouldDrawCheckboxes = true,
) => {
  if (!fileBuffer) return null;

  const pdfDoc = await PDFDocument.load(fileBuffer);
  const form = pdfDoc.getForm();
  const pages = pdfDoc.getPages();

  populateTextFields(
    form,
    fields.filter((field) => field.type === "text"),
  );

  populateCheckboxFields(
    form,
    pages,
    fields.filter((field) => field.type === "checkbox"),
    shouldDrawCheckboxes,
  );

  return {
    pdfDoc,
    form,
    formBytes: await pdfDoc.save(),
  };
};
