/**
 * Task 3.4 — Lab Result PDF Generation
 *
 * Generates a branded lab report PDF using jsPDF.
 * The PDF contains: lab organisation details, patient info,
 * sample ID, test results with reference ranges and flags,
 * scientist name and verification timestamp.
 */

import { jsPDF } from "jspdf";
import type { LabResult, ResultRow } from "./lab-data";

interface PdfOptions {
  labName: string;
  logo?: Uint8Array;
  labAddress?: string;
  labPhone?: string;
  scientistName?: string;
  verifiedAt?: string;
}

const MARGIN = 20;
const PAGE_WIDTH = 210; // A4 width in mm

function drawHeader(doc: jsPDF, options: PdfOptions, y: number): number {
  // Brand bar
  doc.setFillColor(16, 85, 60); // HealthProvida green
  doc.rect(0, 0, PAGE_WIDTH, 32, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  if (options.logo)
    doc.addImage(options.logo, options.logo[0] === 255 ? "JPEG" : "PNG", 5, 4, 12, 12);
  doc.text(options.labName, MARGIN, 14, { maxWidth: 110 });

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  if (options.labAddress) {
    doc.text(options.labAddress, MARGIN, 22);
  }
  if (options.labPhone) {
    doc.text(options.labPhone, MARGIN, 28);
  }

  // "LABORATORY REPORT" badge
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("LABORATORY REPORT", PAGE_WIDTH - MARGIN, 14, { align: "right" });

  doc.setTextColor(0, 0, 0);
  return y + 38;
}

function drawPatientInfo(doc: jsPDF, result: LabResult, y: number): number {
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Patient Information", MARGIN, y);
  y += 6;

  doc.setDrawColor(200, 200, 200);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  const col1 = MARGIN;
  const col2 = 90;

  const fields = [
    ["Patient Name:", result.patientName],
    ["Patient ID:", result.patientId],
    ["Sample ID:", result.sampleId],
    ["Test:", result.test],
    ["Report Date:", result.date],
    ["Order ID:", result.orderId],
  ];

  for (let i = 0; i < fields.length; i += 2) {
    const [label1, value1] = fields[i];
    doc.setFont("helvetica", "bold");
    doc.text(label1, col1, y);
    doc.setFont("helvetica", "normal");
    doc.text(value1, col1 + 28, y);

    if (i + 1 < fields.length) {
      const [label2, value2] = fields[i + 1];
      doc.setFont("helvetica", "bold");
      doc.text(label2, col2, y);
      doc.setFont("helvetica", "normal");
      doc.text(value2, col2 + 28, y);
    }

    y += 5.5;
  }

  return y + 4;
}

function drawResultsTable(doc: jsPDF, rows: ResultRow[], y: number): number {
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Test Results", MARGIN, y);
  y += 6;

  // Table header
  const colX = [MARGIN, 65, 110, 150];
  const headers = ["Analyte", "Result", "Reference Range", "Flag"];

  doc.setFillColor(240, 240, 240);
  doc.rect(MARGIN - 2, y - 4, PAGE_WIDTH - 2 * MARGIN + 4, 7, "F");

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  headers.forEach((h, i) => doc.text(h, colX[i], y));
  y += 7;

  doc.setDrawColor(200, 200, 200);
  doc.line(MARGIN - 2, y - 3, PAGE_WIDTH - MARGIN + 2, y - 3);

  // Table rows
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  for (const row of rows) {
    if (y > 267) {
      doc.addPage();
      y = MARGIN;
    }
    doc.text(row.analyte, colX[0], y);
    doc.text(row.value, colX[1], y);
    doc.text(row.range, colX[2], y);

    // Flag with color
    if (row.flag === "High" || row.flag === "Critical") {
      doc.setTextColor(220, 38, 38); // red
    } else if (row.flag === "Low") {
      doc.setTextColor(234, 179, 8); // amber
    } else {
      doc.setTextColor(22, 163, 74); // green
    }
    doc.setFont("helvetica", "bold");
    doc.text(row.flag, colX[3], y);
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");

    y += 6;
  }

  return y + 4;
}

function drawSummary(doc: jsPDF, result: LabResult, y: number): number {
  for (const [label, text] of [
    ["Summary", result.summary],
    ["Interpretation", result.comment],
  ]) {
    if (!text) continue;
    if (y > 255) {
      doc.addPage();
      y = MARGIN;
    }
    doc.setFont("helvetica", "bold");
    doc.text(label, MARGIN, y);
    doc.setFont("helvetica", "normal");
    y += 6;
    for (const line of doc.splitTextToSize(text, PAGE_WIDTH - 2 * MARGIN)) {
      if (y > 267) {
        doc.addPage();
        y = MARGIN;
      }
      doc.text(line, MARGIN, y);
      y += 5;
    }
    y += 4;
  }
  return y;
}

function drawFooter(doc: jsPDF, options: PdfOptions, y: number): void {
  if (y > 235) {
    doc.addPage();
    y = MARGIN;
  }
  y += 6;
  doc.setDrawColor(200, 200, 200);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 6;

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");

  if (options.scientistName) {
    doc.text(`Verified by: ${options.scientistName}`, MARGIN, y);
  }
  if (options.verifiedAt) {
    doc.text(`Verification date: ${options.verifiedAt}`, PAGE_WIDTH - MARGIN, y, {
      align: "right",
    });
  }

  y += 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(130, 130, 130);
  doc.text(
    "This report was generated by the HealthProvida Laboratory Information System. " +
      "Results should be interpreted in the context of the patient's clinical history.",
    MARGIN,
    y,
    { maxWidth: PAGE_WIDTH - 2 * MARGIN },
  );

  // Page number
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page);
    doc.text(`Page ${page} of ${doc.getNumberOfPages()}`, PAGE_WIDTH - MARGIN, 290, {
      align: "right",
    });
  }
}

/**
 * Generate a lab result PDF and return it as a Blob.
 */
export function generateLabResultPdf(result: LabResult, options: PdfOptions): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  let y = 0;
  y = drawHeader(doc, options, y);
  y = drawPatientInfo(doc, result, y);
  y = drawResultsTable(doc, result.rows, y);
  y = drawSummary(doc, result, y);
  drawFooter(doc, options, y);

  return doc.output("blob");
}

/**
 * Generate and trigger download of a lab result PDF.
 */
export function downloadLabResultPdf(result: LabResult, options: PdfOptions): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  let y = 0;
  y = drawHeader(doc, options, y);
  y = drawPatientInfo(doc, result, y);
  y = drawResultsTable(doc, result.rows, y);
  y = drawSummary(doc, result, y);
  drawFooter(doc, options, y);

  doc.save(`HealthProvida-${result.sampleId}-${result.test.replace(/\s+/g, "-")}.pdf`);
}
