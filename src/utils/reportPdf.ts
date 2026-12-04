import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AttemptDetail } from '../shared/types';
import { formatDuration } from '../shared/scoring';

/**
 * Generates a structured, print-ready White/Black/Gold GateArena Examination Report Card PDF.
 * Built programmatically using jsPDF + autoTable (never a DOM screenshot).
 */
export function downloadReportCardPdf(attempt: AttemptDetail): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // Color palette: Black (#111111), Gold (#D4AF37), Muted Grey (#525252), Light Grey (#F5F5F5)
  const BLACK: [number, number, number] = [17, 17, 17];
  const GOLD: [number, number, number] = [212, 175, 55];
  const DARK_GOLD: [number, number, number] = [138, 109, 20];
  const MUTED: [number, number, number] = [82, 82, 82];
  const LIGHT_BG: [number, number, number] = [245, 245, 245];
  const BORDER: [number, number, number] = [229, 229, 229];

  // Top Header Band
  doc.setFillColor(...BLACK);
  doc.rect(0, 0, pageWidth, 30, 'F');

  // Gold accent hairline under header
  doc.setFillColor(...GOLD);
  doc.rect(0, 30, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('GateArena', margin, 15);

  doc.setTextColor(...GOLD);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('PREPARE. COMPETE. CONQUER.', margin, 22);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('EXAMINATION REPORT CARD', pageWidth - margin, 15, { align: 'right' });

  doc.setTextColor(200, 200, 200);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('GATE Computer Science & Information Technology', pageWidth - margin, 22, {
    align: 'right',
  });

  // Candidate & Examination Metadata Grid
  let y = 40;
  doc.setDrawColor(...BORDER);
  doc.setFillColor(...LIGHT_BG);
  doc.roundedRect(margin, y, contentWidth, 30, 2, 2, 'FD');

  const submittedDate = new Date(attempt.submittedAt);
  const formattedDate = submittedDate.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const modeLabel =
    attempt.testCategory === 'mock_full'
      ? 'Full-Length Mock Test'
      : attempt.testCategory === 'pyq_full'
      ? 'Full Previous Year Paper'
      : `Subject-wise Mock (${attempt.subject})`;

  const col1X = margin + 5;
  const col2X = margin + contentWidth / 2 + 4;

  const drawMetaRow = (label: string, value: string, x: number, rowY: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), x, rowY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...BLACK);
    doc.text(value, x, rowY + 4.5, { maxWidth: contentWidth / 2 - 10 });
  };

  drawMetaRow('Candidate Name', `${attempt.studentName} (@${attempt.studentUsername})`, col1X, y + 7);
  drawMetaRow('Examination Date & Time', formattedDate, col2X, y + 7);
  drawMetaRow('Examination Title', attempt.testTitle, col1X, y + 19);
  drawMetaRow('Mode & Difficulty', `${modeLabel} · ${attempt.difficulty}`, col2X, y + 19);

  // Score Summary Cards (4 boxes)
  y += 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BLACK);
  doc.text('Performance Summary', margin, y);
  y += 4;

  const boxGap = 4;
  const boxW = (contentWidth - boxGap * 3) / 4;
  const boxH = 22;

  const avgTimePerQ =
    attempt.totalQuestions > 0
      ? Math.round(attempt.timeTakenSec / attempt.totalQuestions)
      : 0;

  const summaryBoxes = [
    {
      label: 'MARKS OBTAINED',
      value: `${attempt.marksObtained} / ${attempt.maxMarks}`,
      sub: `${Math.round((attempt.marksObtained / Math.max(1, attempt.maxMarks)) * 1000) / 10}% Score`,
      highlight: true,
    },
    {
      label: 'ACCURACY',
      value: `${attempt.accuracy}%`,
      sub: `${attempt.correctCount}C · ${attempt.incorrectCount}W · ${attempt.unattemptedCount}U`,
      highlight: false,
    },
    {
      label: 'TIME TAKEN',
      value: formatDuration(attempt.timeTakenSec),
      sub: `Avg ${avgTimePerQ}s / question`,
      highlight: false,
    },
    {
      label: attempt.rankEstimation.projectedGateAir ? 'EST. GATE AIR' : 'PLATFORM RANK',
      value: attempt.rankEstimation.projectedGateAir
        ? `#${attempt.rankEstimation.projectedGateAir.toLocaleString('en-IN')}`
        : `#${attempt.rankEstimation.platformRank} / ${attempt.rankEstimation.platformTotalParticipants}`,
      sub: attempt.rankEstimation.projectedGatePercentile
        ? `${attempt.rankEstimation.projectedGatePercentile}%ile (Model)`
        : `${attempt.rankEstimation.platformPercentile}%ile (Cohort)`,
      highlight: false,
    },
  ];

  summaryBoxes.forEach((b, i) => {
    const bx = margin + i * (boxW + boxGap);
    if (b.highlight) {
      doc.setFillColor(...BLACK);
      doc.setDrawColor(...GOLD);
      doc.setLineWidth(0.5);
      doc.roundedRect(bx, y, boxW, boxH, 2, 2, 'FD');
      doc.setTextColor(...GOLD);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(b.label, bx + 4, y + 6);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13);
      doc.text(b.value, bx + 4, y + 13.5);
      doc.setTextColor(210, 210, 210);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(b.sub, bx + 4, y + 19);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.3);
      doc.roundedRect(bx, y, boxW, boxH, 2, 2, 'FD');
      doc.setTextColor(...MUTED);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(b.label, bx + 4, y + 6);
      doc.setTextColor(...BLACK);
      doc.setFontSize(13);
      doc.text(b.value, bx + 4, y + 13.5);
      doc.setTextColor(...DARK_GOLD);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(b.sub, bx + 4, y + 19);
    }
  });

  // Subject-wise Performance Breakdown Table
  y += boxH + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BLACK);
  doc.text('Subject-wise Performance Analysis', margin, y);

  autoTable(doc, {
    startY: y + 3,
    margin: { left: margin, right: margin },
    head: [['Subject', 'Qs', 'Correct', 'Wrong', 'Skipped', 'Marks', 'Accuracy', 'Avg Time']],
    body: attempt.subjectBreakdown.map((s) => [
      s.subject,
      String(s.totalQuestions),
      String(s.correct),
      String(s.incorrect),
      String(s.unattempted),
      `${s.marksObtained} / ${s.maxMarks}`,
      `${s.accuracy}%`,
      `${s.avgTimeSec}s`,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: BLACK,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: BLACK,
      lineColor: BORDER,
      lineWidth: 0.2,
      cellPadding: 2.5,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || y + 40;
  let nextY = finalY + 9;

  // Diagnostic Feedback & Rank Disclosure Box
  if (nextY > 235) {
    doc.addPage();
    nextY = 20;
  }

  doc.setDrawColor(...BORDER);
  doc.setFillColor(...LIGHT_BG);
  doc.roundedRect(margin, nextY, contentWidth, 38, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...BLACK);
  doc.text('Diagnostic Assessment & Recommendations', margin + 5, nextY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  const wrappedFeedback = doc.splitTextToSize(attempt.feedbackSummary, contentWidth - 10);
  doc.text(wrappedFeedback, margin + 5, nextY + 13);

  const strengthText = `Strong Areas: ${attempt.strengths.length ? attempt.strengths.join(', ') : 'Build momentum by attempting more questions'}`;
  const weakText = `Focus Areas: ${attempt.weaknesses.length ? attempt.weaknesses.join(', ') : 'Balanced performance across tested units'}`;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...BLACK);
  doc.text(strengthText, margin + 5, nextY + 25, { maxWidth: contentWidth - 10 });
  doc.setTextColor(...DARK_GOLD);
  doc.text(weakText, margin + 5, nextY + 31, { maxWidth: contentWidth - 10 });

  nextY += 44;
  if (nextY < 275) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    const noteLines = doc.splitTextToSize(
      `Ranking Note: ${attempt.rankEstimation.methodologyNote}`,
      contentWidth
    );
    doc.text(noteLines, margin, nextY);
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    const h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...BORDER);
    doc.line(margin, h - 13, pageWidth - margin, h - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('GateArena · Official-Pattern GATE CS & IT Examination Portal', margin, h - 8);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, h - 8, { align: 'right' });
  }

  const safeSlug = attempt.testTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
  doc.save(`GateArena-Report-${safeSlug}.pdf`);
}
