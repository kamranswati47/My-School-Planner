import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  WidthType,
} from 'docx';
import type { LessonPlan } from './page';

const pageWidth = 10_800;
const border = { style: BorderStyle.SINGLE, size: 4, color: 'A6A6A6' };
const noBorder = { style: BorderStyle.NIL, size: 0, color: 'FFFFFF' };
const allBorders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder };

function label(text: string) {
  return new TextRun({ text, bold: true, font: 'Times New Roman', size: 22 });
}

function body(text: string, options: { italics?: boolean; bold?: boolean } = {}) {
  return new TextRun({ text, font: 'Calibri', size: 20, italics: options.italics, bold: options.bold });
}

function planTitle() {
  return new TextRun({ text: 'DAILY LESSON PLAN', bold: true, underline: { type: UnderlineType.SINGLE }, font: 'Times New Roman', size: 23 });
}

function line(children: TextRun[], options: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; tabStops?: { type: (typeof TabStopType)[keyof typeof TabStopType]; position: number }[]; bullet?: boolean } = {}) {
  return new Paragraph({
    children,
    alignment: options.align,
    tabStops: options.tabStops,
    bullet: options.bullet ? { level: 0 } : undefined,
    spacing: { before: 0, after: 0, line: 200 },
  });
}

function cell(children: Paragraph[], options: { span?: number; borders?: typeof allBorders | typeof noBorders } = {}) {
  return new TableCell({
    children,
    columnSpan: options.span,
    borders: options.borders ?? allBorders,
    margins: { top: 10, bottom: 10, left: 60, right: 60 },
  });
}

function fullRow(children: Paragraph[]) {
  return new TableRow({ children: [cell(children, { span: 3 })] });
}

function splitRow(leftLabel: string, leftValue: string, rightLabel: string, rightValue: string) {
  return fullRow([
    line([
      label(leftLabel),
      body(leftValue),
      body('\t'),
      label(rightLabel),
      body(` ${rightValue}`),
    ], { tabStops: [{ type: TabStopType.LEFT, position: 5_400 }] }),
  ]);
}

function listLine(text: string) {
  return line([body(text)], { bullet: true });
}

function displayTopic(plan: LessonPlan) {
  return plan.subTopic.trim() ? `${plan.topic} - ${plan.subTopic}` : plan.topic;
}

function safeFilePart(value: string) {
  return value.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'lesson';
}

function sloParagraphs(slos: string[]) {
  const items = slos.map((item) => item.trim()).filter(Boolean);
  if (items.length <= 1) {
    return [line([label('SLO (s):'), body(` ${items[0] ?? ''}`)])];
  }
  return [
    line([label('SLO (s):')]),
    ...items.map(listLine),
  ];
}

/** Builds a Word document using the exact 17-row lesson-plan order. */
export function buildLessonPlannerDocx(plan: LessonPlan) {
  const vocabularyItems = plan.vocabulary.map((item) => item.trim()).filter(Boolean);
  const vocabularyText = vocabularyItems.length > 0 ? ` ${vocabularyItems.join(', ')}.` : '';

  const lessonFlow = [
    listLine('The topic will be introduced, and the SLOs will be shared with students.'),
    listLine('Students will be introduced to key vocabulary words before the lesson begins.'),
    line([label('Vocabulary Words:'), body(vocabularyText)]),
    line([label('Brainstorming will be done by asking questions:')]),
    ...plan.questions.filter((item) => item.trim()).map(listLine),
    line([body("Students' responses will be written on the board.")]),
    line([label('Digital Resource'), body(` ${plan.digitalResource}`)]),
    line([label('Activity 1'), body(` ${plan.activity1Title}`)]),
    listLine(plan.activity1),
    line([label('Activity 2'), body(` ${plan.activity2Title}`)]),
    listLine(plan.activity2),
    line([label('Differentiated Instructions')]),
    listLine(plan.differentiated),
    line([label('Extension Activity')]),
    listLine(plan.extension),
  ];

  const table = new Table({
    width: { size: pageWidth, type: WidthType.DXA },
    columnWidths: [2_590, 3_890, 4_320],
    borders: allBorders,
    rows: [
      new TableRow({ children: [
        cell([line([label('Week:'), body(` ${plan.week}`)])], { borders: noBorders }),
        cell([line([planTitle()], { align: AlignmentType.CENTER })], { borders: noBorders }),
        cell([line([label('Developed by:'), body(` ${plan.developedBy}`)])], { borders: noBorders }),
      ] }),
      new TableRow({ children: [
        cell([line([label('Date:'), body(` ${plan.date}`)])], { borders: noBorders }),
        cell([line([])], { borders: noBorders }),
        cell([line([label('Taught by:'), body(` ${plan.taughtBy}`)])], { borders: noBorders }),
      ] }),
      splitRow('Class:', ` ${plan.classLevel}`, 'Subject:', plan.subject),
      splitRow('Period:', ` ${plan.period}`, 'Topic:', displayTopic(plan)),
      fullRow(sloParagraphs(plan.slos)),
      fullRow([line([label('Skills focused on:'), body(` ${plan.skills}`)])]),
      fullRow([line([label('Resources:'), body(` ${plan.resources}`, { italics: true })])]),
      fullRow([line([label('Methodology:'), body(` ${plan.methodology}`)])]),
      fullRow(lessonFlow),
      fullRow([line([label('◎ Values:'), body(` ${plan.values}`)])]),
      fullRow([
        line([label('Success Criteria: Remember to')]),
        ...plan.successCriteria.filter((item) => item.trim()).map(listLine),
      ]),
      fullRow([line([label('AFL Strategies:'), body(` ${plan.afl}`)])]),
      fullRow([line([label('C.W:'), body(` ${plan.classwork}`)])]),
      fullRow([line([label('H.W:'), body(` ${plan.homework}`)])]),
      fullRow([line([label('Online Assignment:'), body(` ${plan.onlineAssignment}`)])]),
      fullRow([
        line([label('Plenary/wrap-up:')]),
        listLine(plan.plenary),
      ]),
      fullRow([
        line([label('Lesson Evaluation:')]),
        ...plan.evaluation.filter((item) => item.trim()).map(listLine),
      ]),
    ],
  });

  return new Document({
    creator: 'My School Planner',
    title: `Daily Lesson Plan - ${displayTopic(plan)}`,
    sections: [{
      properties: {
        page: {
          size: { width: 11_906, height: 16_838 },
          margin: { top: 280, right: 500, bottom: 240, left: 500 },
        },
      },
      children: [
        table,
        new Paragraph({ children: [label('Sign / Name & Date: Subject Coordinator'), body(' __________________________________')], spacing: { before: 200, after: 110 } }),
        new Paragraph({ children: [label('Sign / Name & Date: Section Head'), body(' __________________________________')], spacing: { before: 0, after: 0 } }),
      ],
    }],
  });
}

export async function downloadLessonPlannerDocx(plan: LessonPlan) {
  const blob = await Packer.toBlob(buildLessonPlannerDocx(plan));
  const url = window.URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = `Lesson Planner_${safeFilePart(plan.subject)}_Class-${safeFilePart(plan.classLevel)}_Week-${safeFilePart(plan.week)}_${safeFilePart(plan.date)}.docx`;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
