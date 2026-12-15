// src/services/sitrepPdfService.js
// PDF generation service using pdf-lib for SitRep documents
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const FONT_SIZE = {
  TITLE: 10,
  SUBTITLE: 9,
  SECTION: 9,
  BODY: 8,
  TABLE_HEADER: 7,
  TABLE_CELL: 7,
  FOOTER: 7,
  SMALL: 6
};

const COLORS = {
  BLACK: rgb(0, 0, 0),
  DARK_GRAY: rgb(0.2, 0.2, 0.2),
  MEDIUM_GRAY: rgb(0.5, 0.5, 0.5),
  LIGHT_GRAY: rgb(0.9, 0.9, 0.9),
  WHITE: rgb(1, 1, 1),
  TABLE_HEADER_BG: rgb(0.95, 0.95, 0.95),
  TABLE_TOTAL_BG: rgb(0.9, 0.9, 0.9)
};

const MARGIN = 40;
const PAGE_WIDTH = 612; // Letter width in points
const PAGE_HEIGHT = 792; // Letter height in points
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const LINE_HEIGHT = 1.3;

export async function generateSitRepPdf(sitrep, entries = {}, currentUser = {}) {
  const pdfDoc = await PDFDocument.create();
  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const { height } = page.getSize();
  
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helveticaOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  let y = height - MARGIN;

  // Helper functions
  const drawText = (text, x, y, options = {}) => {
    const {
      font = helvetica,
      size = FONT_SIZE.BODY,
      color = COLORS.BLACK,
      maxWidth,
      lineHeight = LINE_HEIGHT
    } = options;

    if (maxWidth) {
      const lines = wrapText(text, font, size, maxWidth);
      let cursorY = y;
      lines.forEach((line) => {
        // Keep wrapped text on the page instead of drawing past the margin.
        if (cursorY - size * lineHeight < MARGIN) {
          page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
          cursorY = PAGE_HEIGHT - MARGIN;
        }
        page.drawText(line, { x, y: cursorY, font, size, color });
        cursorY -= size * lineHeight;
      });
      return cursorY;
    } else {
      page.drawText(text, { x, y, font, size, color });
      return y - size * lineHeight;
    }
  };

  const wrapText = (text, font, size, maxWidth) => {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const width = font.widthOfTextAtSize(testLine, size);
      if (width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  };

  const drawTable = (headers, rows, x, y, colWidths, options = {}) => {
    const {
      headerFont = helveticaBold,
      cellFont = helvetica,
      headerSize = FONT_SIZE.TABLE_HEADER,
      cellSize = FONT_SIZE.TABLE_CELL,
      rowHeight = 14,
      headerBg = COLORS.TABLE_HEADER_BG,
      totalBg = COLORS.TABLE_TOTAL_BG,
      borderColor = COLORS.BLACK,
      isTotalRow = []
    } = options;

    let currentY = y;
    const numCols = headers.length;
    const tableWidth = colWidths.reduce((a, b) => a + b, 0);

    // Rows that would fall below the printable area start a new page instead
    // of being clipped. The header is repeated on every continuation page.
    const ensureRowFits = () => {
      if (currentY - rowHeight >= MARGIN) return false;
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      currentY = PAGE_HEIGHT - MARGIN;
      return true;
    };

    const drawHeaderRow = () => {
      page.drawRectangle({
        x,
        y: currentY - rowHeight,
        width: tableWidth,
        height: rowHeight,
        color: headerBg,
        borderColor,
        borderWidth: 1
      });

      let colX = x;
      headers.forEach((header, i) => {
        page.drawText(header, {
          x: colX + 2,
          y: currentY - rowHeight + 2,
          font: headerFont,
          size: headerSize,
          color: COLORS.BLACK
        });
        // Vertical lines
        if (i < numCols - 1) {
          page.drawLine({
            start: { x: colX + colWidths[i], y: currentY },
            end: { x: colX + colWidths[i], y: currentY - rowHeight },
            thickness: 1,
            color: borderColor
          });
        }
        colX += colWidths[i];
      });

      currentY -= rowHeight;
    };

    ensureRowFits();
    drawHeaderRow();

    // Draw data rows
    rows.forEach((row, rowIdx) => {
      if (ensureRowFits()) drawHeaderRow();

      const isTotal = isTotalRow[rowIdx];
      const bgColor = isTotal ? totalBg : COLORS.WHITE;
      const font = isTotal ? helveticaBold : cellFont;
      const size = isTotal ? cellSize : cellSize;

      page.drawRectangle({
        x,
        y: currentY - rowHeight,
        width: tableWidth,
        height: rowHeight,
        color: bgColor,
        borderColor,
        borderWidth: 1
      });

      let colX = x;
      row.forEach((cell, i) => {
        page.drawText(String(cell), {
          x: colX + 2,
          y: currentY - rowHeight + 2,
          font,
          size,
          color: COLORS.BLACK
        });
        if (i < numCols - 1) {
          page.drawLine({
            start: { x: colX + colWidths[i], y: currentY },
            end: { x: colX + colWidths[i], y: currentY - rowHeight },
            thickness: 1,
            color: borderColor
          });
        }
        colX += colWidths[i];
      });

      currentY -= rowHeight;
    });

    return currentY;
  };

  const checkPageBreak = (requiredSpace) => {
    if (y - requiredSpace < MARGIN) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = height - MARGIN;
    }
  };

  // ===== PREPARE DATA =====
  const incident = sitrep?.incidents || {};
  const unifiedData = entries?.CDRRMD?.data || {};
  const barangayData = entries?.BARANGAY?.data || {};
  const cswdData = entries?.CSWD?.data || {};
  const cgsdData = entries?.CGSD?.data || {};
  const cavdData = entries?.CAVD?.data || {};
  const bcwdData = entries?.BCWD?.data || {};
  const data = { ...barangayData, ...cswdData, ...cgsdData, ...cavdData, ...bcwdData, ...unifiedData };

  const reportDate = new Date(sitrep?.updated_at || Date.now());
  const formattedDate = reportDate.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  const formattedTime = reportDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  // Affected Population
  const affectedPop = Array.isArray(data.affected_population) ? data.affected_population : [];
  const totalAffectedFamilies = affectedPop.reduce((sum, r) => sum + (Number(r.families) || 0), 0);
  const totalAffectedPersons = affectedPop.reduce((sum, r) => sum + (Number(r.persons) || 0), 0);

  // Displaced - Inside EC
  const insideEcs = Array.isArray(data.inside_ecs) ? data.inside_ecs : [];
  const totalEcFamCum = insideEcs.reduce((s, r) => s + (Number(r.families_cum) || 0), 0);
  const totalEcFamNow = insideEcs.reduce((s, r) => s + (Number(r.families_now) || 0), 0);
  const totalEcPerCum = insideEcs.reduce((s, r) => s + (Number(r.persons_cum) || 0), 0);
  const totalEcPerNow = insideEcs.reduce((s, r) => s + (Number(r.persons_now) || 0), 0);

  // Displaced - Outside EC
  const outsideEcs = Array.isArray(data.outside_ecs) ? data.outside_ecs : [];
  const totalOutFamCum = outsideEcs.reduce((s, r) => s + (Number(r.families_cum) || 0), 0);
  const totalOutFamNow = outsideEcs.reduce((s, r) => s + (Number(r.families_now) || 0), 0);
  const totalOutPerCum = outsideEcs.reduce((s, r) => s + (Number(r.persons_cum) || 0), 0);
  const totalOutPerNow = outsideEcs.reduce((s, r) => s + (Number(r.persons_now) || 0), 0);

  const grandDisplacedFam = totalEcFamNow + totalOutFamNow;
  const grandDisplacedPer = totalEcPerNow + totalOutPerNow;

  // Age Distribution
  const age = data.age_distribution || {};
  const ageRows = [
    { label: 'Infants (0-6 months old)', m: age.infants_m || 0, f: age.infants_f || 0 },
    { label: 'Toddlers (7 months old- 2 yrs old)', m: age.toddlers_m || 0, f: age.toddlers_f || 0 },
    { label: 'Pre-schoolers (3- 5 yrs old)', m: age.preschoolers_m || 0, f: age.preschoolers_f || 0 },
    { label: 'School Age (6-12 yrs old)', m: age.children_m || 0, f: age.children_f || 0 },
    { label: 'Teenagers (13-17 yrs old)', m: age.teenagers_m || 0, f: age.teenagers_f || 0 },
    { label: 'Adults (18-59 yrs old)', m: age.adults_m || 0, f: age.adults_f || 0 },
    { label: 'Senior Citizens (60 yrs old and above)', m: age.seniors_m || 0, f: age.seniors_f || 0 }
  ];
  const totalAgeM = ageRows.reduce((s, r) => s + Number(r.m), 0);
  const totalAgeF = ageRows.reduce((s, r) => s + Number(r.f), 0);

  // Sector Breakdown
  const sec = data.sector_breakdown || {};
  const sectorRows = [
    { label: 'Pregnant', m: 0, f: sec.pregnant || 0 },
    { label: 'Unaccompanied Minors', m: sec.unaccompanied_m || 0, f: sec.unaccompanied_f || 0 },
    { label: 'Persons with Disabilities (PWDs)', m: sec.pwds_m || 0, f: sec.pwds_f || 0 },
    { label: 'Solo Parents', m: sec.solo_m || 0, f: sec.solo_f || 0 },
    { label: 'Indigenous Peoples (IPs)', m: sec.indigenous_m || 0, f: sec.indigenous_f || 0 }
  ];
  const totalSecM = sectorRows.reduce((s, r) => s + Number(r.m), 0);
  const totalSecF = sectorRows.reduce((s, r) => s + Number(r.f), 0);

  // Damaged Houses
  const damagedHouses = Array.isArray(data.damaged_houses) ? data.damaged_houses : [];
  const totalTotally = damagedHouses.reduce((s, r) => s + (Number(r.totally) || 0), 0);
  const totalPartially = damagedHouses.reduce((s, r) => s + (Number(r.partially) || 0), 0);
  const grandTotalDamaged = totalTotally + totalPartially;

  // Infrastructure
  const floodedAreas = Array.isArray(data.flooded_areas) ? data.flooded_areas : [];
  const roads = Array.isArray(data.roads) ? data.roads : [];
  const power = Array.isArray(data.power) ? data.power : [];
  const waterOutages = Array.isArray(data.water_interruptions) ? data.water_interruptions : [];

  const preparedByName = currentUser?.full_name || currentUser?.email?.split('@')[0] || '';

  // ===== HEADER =====
  checkPageBreak(80);
  y = drawText(`LGU DROMIC/Situational Report #${sitrep?.report_number || '1'} on the ${incident.title || '[Incident Name]'}`,
    MARGIN, y, { font: helveticaBold, size: FONT_SIZE.TITLE, maxWidth: CONTENT_WIDTH });
  y -= 4;
  y = drawText('Butuan City, Agusan del Norte', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SUBTITLE });
  y -= 2;
  y = drawText(`as of ${formattedDate}, ${formattedTime}`, MARGIN, y, { font: helveticaOblique, size: FONT_SIZE.BODY });
  y -= 10;

  // ===== 1. SITUATION OVERVIEW =====
  checkPageBreak(60);
  y = drawText('Situation Overview', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SECTION });
  y -= 4;
  const summary = sitrep?.summary || 'Please narrate the current situation of the city/municipality relative to the disaster incident.';
  y = drawText(summary, MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 10;

  // ===== 2. STATUS OF AFFECTED AREAS AND POPULATION =====
  checkPageBreak(120);
  y = drawText('Status of Affected Areas and Population', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SECTION });
  y -= 4;
  y = drawText(`A total of ${totalAffectedFamilies.toLocaleString()} families or ${totalAffectedPersons.toLocaleString()} persons are/have been/were affected in ${affectedPop.length} barangays.`,
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 6;

  // Affected Population Table
  const apHeaders = ['Barangays', 'Families', 'Persons'];
  const apColWidths = [CONTENT_WIDTH - 120, 60, 60];
  const apRows = affectedPop.length === 0
    ? [['No affected population records entered.', '', '']]
    : affectedPop.map(r => [r.barangay, Number(r.families || 0).toLocaleString(), Number(r.persons || 0).toLocaleString()]);

  y = drawTable(apHeaders, apRows, MARGIN, y, apColWidths, { rowHeight: 16 });

  // Total row
  y = drawTable(
    ['TOTAL', totalAffectedFamilies.toLocaleString(), totalAffectedPersons.toLocaleString()],
    [],
    MARGIN, y, apColWidths,
    { rowHeight: 18, isTotalRow: [true] }
  );
  y -= 10;

  // ===== 3. STATUS OF DISPLACED POPULATION =====
  checkPageBreak(150);
  y = drawText('Status of Displaced Population', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SECTION });
  y -= 4;
  y = drawText(`A total of ${grandDisplacedFam.toLocaleString()} families or ${grandDisplacedPer.toLocaleString()} persons are displaced inside and outside ECs, below is the breakdown:`,
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 6;

  // 3.1 Inside Evacuation Center
  y = drawText('Inside Evacuation Center', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.BODY });
  y -= 2;
  y = drawText(`A total of ${totalEcFamNow.toLocaleString()} families or ${totalEcPerNow.toLocaleString()} persons have evacuated in ${insideEcs.length} evacuation centers, to wit:`,
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 4;

  const iecHeaders = ['Name of EC', 'Location/Brgy', 'Fam\nCum', 'Fam\nNow', 'Per\nCum', 'Per\nNow', 'Origin/Brgy', 'Remarks*'];
  const iecColWidths = [100, 80, 40, 40, 40, 40, 80, 100];

  const iecRows = insideEcs.length === 0
    ? [['No active evacuation centers reported.', '', '', '', '', '', '', '']]
    : insideEcs.map(ec => [
      ec.ec_name || '-',
      ec.location_barangay || '-',
      Number(ec.families_cum || 0).toLocaleString(),
      Number(ec.families_now || 0).toLocaleString(),
      Number(ec.persons_cum || 0).toLocaleString(),
      Number(ec.persons_now || 0).toLocaleString(),
      ec.origin_barangay || '-',
      ec.remarks || '-'
    ]);

  y = drawTable(iecHeaders, iecRows, MARGIN, y, iecColWidths, { rowHeight: 18 });

  // Total row for Inside EC
  y = drawTable(
    ['TOTAL', '', totalEcFamCum.toLocaleString(), totalEcFamNow.toLocaleString(), totalEcPerCum.toLocaleString(), totalEcPerNow.toLocaleString(), '', ''],
    [],
    MARGIN, y, iecColWidths,
    { rowHeight: 18, isTotalRow: [true] }
  );

  y = drawText('*Only for Schools used as ECs', MARGIN, y, { font: helveticaOblique, size: FONT_SIZE.SMALL, color: COLORS.MEDIUM_GRAY });
  y -= 10;

  // 3.2 Age Distribution & Sector (side by side simulation - we'll stack them)
  checkPageBreak(200);

  // Age Distribution
  y = drawText('Following is the breakdown of the individuals inside evacuation centers according to age distribution:',
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 4;

  const ageHeaders = ['Age Range/Distribution', 'Male', 'Female'];
  const ageColWidths = [CONTENT_WIDTH - 80, 40, 40];
  const ageTableRows = ageRows.map(r => [r.label, Number(r.m).toLocaleString(), Number(r.f).toLocaleString()]);

  y = drawTable(ageHeaders, ageTableRows, MARGIN, y, ageColWidths, { rowHeight: 16 });
  y = drawTable(
    ['TOTAL', totalAgeM.toLocaleString(), totalAgeF.toLocaleString()],
    [],
    MARGIN, y, ageColWidths,
    { rowHeight: 18, isTotalRow: [true] }
  );
  y -= 10;

  // Sector Breakdown
  y = drawText('Further, below is the breakdown of individuals inside ECs according to their sector:',
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 4;

  const sectorHeaders = ['Sector', 'Male', 'Female'];
  const sectorColWidths = [CONTENT_WIDTH - 80, 40, 40];
  const sectorTableRows = sectorRows.map(r => [r.label, Number(r.m).toLocaleString(), Number(r.f).toLocaleString()]);

  y = drawTable(sectorHeaders, sectorTableRows, MARGIN, y, sectorColWidths, { rowHeight: 16 });
  y = drawTable(
    ['TOTAL', totalSecM.toLocaleString(), totalSecF.toLocaleString()],
    [],
    MARGIN, y, sectorColWidths,
    { rowHeight: 18, isTotalRow: [true] }
  );
  y -= 10;

  // 3.3 Outside Evacuation Center
  checkPageBreak(150);
  y = drawText('Outside Evacuation Center', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.BODY });
  y -= 2;
  y = drawText(`There are ${totalOutFamNow.toLocaleString()} families or ${totalOutPerNow.toLocaleString()} persons temporarily staying with their relatives and/or friends' houses, to wit:`,
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 4;

  const oecHeaders = ['Barangay/Host Residence', 'Fam\nCum', 'Fam\nNow', 'Per\nCum', 'Per\nNow', 'Origin/Brgy'];
  const oecColWidths = [CONTENT_WIDTH - 140, 40, 40, 40, 40, 60];
  const oecRows = outsideEcs.length === 0
    ? [['No outside EC displacements reported.', '', '', '', '', '']]
    : outsideEcs.map(o => [
      o.host_residence || '-',
      Number(o.families_cum || 0).toLocaleString(),
      Number(o.families_now || 0).toLocaleString(),
      Number(o.persons_cum || 0).toLocaleString(),
      Number(o.persons_now || 0).toLocaleString(),
      o.origin_barangay || '-'
    ]);

  y = drawTable(oecHeaders, oecRows, MARGIN, y, oecColWidths, { rowHeight: 18 });
  y = drawTable(
    ['TOTAL', totalOutFamCum.toLocaleString(), totalOutFamNow.toLocaleString(), totalOutPerCum.toLocaleString(), totalOutPerNow.toLocaleString(), ''],
    [],
    MARGIN, y, oecColWidths,
    { rowHeight: 18, isTotalRow: [true] }
  );
  y -= 10;

  // ===== 4. DAMAGED HOUSES =====
  checkPageBreak(150);
  y = drawText('Damaged Houses', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SECTION });
  y -= 4;
  y = drawText(`A total of ${grandTotalDamaged.toLocaleString()} houses were damaged; of which, ${totalTotally.toLocaleString()} are totally damaged and ${totalPartially.toLocaleString()} are partially damaged.`,
    MARGIN, y, { font: helvetica, size: FONT_SIZE.BODY, maxWidth: CONTENT_WIDTH });
  y -= 6;

  const dhHeaders = ['Location/Barangay', 'Totally', 'Partially', 'Total'];
  const dhColWidths = [CONTENT_WIDTH - 120, 60, 60, 60];
  const dhRows = damagedHouses.length === 0
    ? [['No damaged houses reported.', '', '', '']]
    : damagedHouses.map(d => [
      d.barangay,
      Number(d.totally || 0).toLocaleString(),
      Number(d.partially || 0).toLocaleString(),
      (Number(d.totally || 0) + Number(d.partially || 0)).toLocaleString()
    ]);

  y = drawTable(dhHeaders, dhRows, MARGIN, y, dhColWidths, { rowHeight: 16 });
  y = drawTable(
    ['TOTAL', totalTotally.toLocaleString(), totalPartially.toLocaleString(), grandTotalDamaged.toLocaleString()],
    [],
    MARGIN, y, dhColWidths,
    { rowHeight: 18, isTotalRow: [true] }
  );
  y -= 10;

  // ===== 5. FLOODED / LANDSLIDE AREAS =====
  checkPageBreak(120);
  y = drawText('Flooded / Landslide Areas', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SECTION });
  y -= 4;

  const flHeaders = ['City/Municipality', 'Areas', 'Situation'];
  const flColWidths = [120, CONTENT_WIDTH - 240, 120];
  const flRows = floodedAreas.length === 0
    ? [['Butuan City', 'None reported', 'Normal water levels']]
    : floodedAreas.map(f => [
      'Butuan City',
      `Brgy. ${f.barangay}${f.sitio && ` (${f.sitio})`}`,
      `${f.water_level}${f.remarks && ` — ${f.remarks}`}`
    ]);

  y = drawTable(flHeaders, flRows, MARGIN, y, flColWidths, { rowHeight: 18 });
  y -= 10;

  // ===== 6. STATUS OF LIFELINES =====
  checkPageBreak(100);
  y = drawText('Status of Lifelines', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.SECTION });
  y -= 6;

  // Roads & Bridges
  y = drawText('Roads and Bridges', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.BODY });
  y -= 4;

  const rbHeaders = ['Affected Area', 'Description', 'Actions Taken', 'Status', 'Remarks'];
  const rbColWidths = [100, 120, 100, 80, 100];
  const rbRows = roads.length === 0
    ? [['All roads and bridges passable.', '', '', '', '']]
    : roads.map(r => [
      r.affected_area,
      r.description,
      r.actions_taken || '-',
      r.status,
      r.remarks || '-'
    ]);

  y = drawTable(rbHeaders, rbRows, MARGIN, y, rbColWidths, { rowHeight: 18 });
  y -= 8;

  // Power
  y = drawText('Power', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.BODY });
  y -= 4;

  const pwHeaders = ['Province/City/Mun', 'Barangay', 'Date/Time Interrupted', 'Date/Time Restored', 'Remarks'];
  const pwColWidths = [100, 100, 120, 120, 80];
  const pwRows = power.length === 0
    ? [['Butuan City', '', 'Power transmission stable.', '', '']]
    : power.map(p => [
      'Butuan City',
      p.barangay,
      p.time_interrupted || '-',
      p.time_restored || '-',
      `${p.status}: ${p.remarks || ''}`
    ]);

  y = drawTable(pwHeaders, pwRows, MARGIN, y, pwColWidths, { rowHeight: 18 });
  y -= 8;

  // Water
  y = drawText('Water', MARGIN, y, { font: helveticaBold, size: FONT_SIZE.BODY });
  y -= 4;

  const wtHeaders = ['Province/City/Mun', 'Barangay', 'Date/Time Interrupted', 'Date/Time Restored', 'Remarks'];
  const wtColWidths = [100, 100, 120, 120, 80];
  const wtRows = waterOutages.length === 0
    ? [['Butuan City', '', 'Water service operational across all sectors.', '', '']]
    : waterOutages.map(w => [
      'Butuan City',
      w.barangay,
      w.time_interrupted || '-',
      w.time_restored || '-',
      `${w.status}: ${w.remarks || ''}`
    ]);

  y = drawTable(wtHeaders, wtRows, MARGIN, y, wtColWidths, { rowHeight: 18 });
  y -= 15;

  // ===== 7. OFFICIAL SIGN-OFF =====
  checkPageBreak(120);

  // Draw sign-off box
  const boxHeight = 100;
  const boxWidth = CONTENT_WIDTH;
  const boxX = MARGIN;
  const boxY = y - boxHeight;

  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxWidth,
    height: boxHeight,
    borderColor: COLORS.BLACK,
    borderWidth: 1
  });

  // Vertical divider
  page.drawLine({
    start: { x: boxX + boxWidth / 2, y: boxY + boxHeight },
    end: { x: boxX + boxWidth / 2, y: boxY },
    thickness: 1,
    color: COLORS.BLACK
  });

  // Horizontal dividers in left column
  const leftX = boxX;
  const leftWidth = boxWidth / 2;
  const leftMidY = boxY + boxHeight - 40;

  page.drawLine({
    start: { x: leftX, y: leftMidY },
    end: { x: leftX + leftWidth, y: leftMidY },
    thickness: 1,
    color: COLORS.BLACK
  });

  page.drawLine({
    start: { x: leftX, y: boxY + 40 },
    end: { x: leftX + leftWidth, y: boxY + 40 },
    thickness: 1,
    color: COLORS.BLACK
  });

  // Left column - Prepared by
  let leftY = boxY + boxHeight - 10;
  leftY = drawText('Prepared by:', leftX + 10, leftY, { font: helveticaBold, size: FONT_SIZE.SUBTITLE });
  leftY -= 15;

  // LSWDO line
  drawText(preparedByName.toUpperCase() || '[NAME & SIGNATURE]', leftX + 10, leftY, { font: helveticaBold, size: FONT_SIZE.BODY });
  drawText('________________________________________', leftX + 10, leftY - 2, { font: helvetica, size: FONT_SIZE.BODY, color: COLORS.MEDIUM_GRAY });
  leftY -= 15;
  drawText('LSWDO', leftX + 10, leftY, { font: helvetica, size: FONT_SIZE.SMALL });
  leftY -= 20;

  // LDRRMO
  drawText('MARK JULY P. YAP, RN, MPA', leftX + 10, leftY, { font: helveticaBold, size: FONT_SIZE.BODY });
  leftY -= 15;
  drawText('LDRRMO', leftX + 10, leftY, { font: helvetica, size: FONT_SIZE.SMALL });

  // Right column - Approved by
  const rightX = boxX + boxWidth / 2;
  let rightY = boxY + boxHeight - 10;
  rightY = drawText('Approved by:', rightX + 10, rightY, { font: helveticaBold, size: FONT_SIZE.SUBTITLE });
  rightY -= 30;
  drawText('ATTY. LAWRENCE LEMUEL H. FORTUN', rightX + 10, rightY, { font: helveticaBold, size: FONT_SIZE.BODY });
  rightY -= 15;
  drawText('City/Municipal Mayor', rightX + 10, rightY, { font: helvetica, size: FONT_SIZE.SMALL });

  // Save PDF
  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
}