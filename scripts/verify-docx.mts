import { mkdir, writeFile } from 'node:fs/promises';
import { Packer } from 'docx';
import { buildLessonPlannerDocx } from '../app/docx-export.ts';

const plan = {
  week: '9', date: '22-08-26', developedBy: 'Mizna', taughtBy: 'Mizna',
  classLevel: '7', subject: 'Geography', period: '1P', topic: 'Bar graph and line graph', subTopic: '', lessonFocus: '', teacherNote: '',
  slos: ['Students will differentiate between bar and line graphs.'],
  skills: 'Observing, Organizing, Critical thinking, Reasoning, Communicating, Using ICT',
  resources: 'Whiteboard, markers, graph paper, student handouts',
  methodology: 'Brainstorming, Discussion, Explanation, Group Work, Hands-on Activity',
  vocabulary: ['Bar graph', 'line graph', 'axis', 'data', 'frequency', 'trend', 'interpretation', 'construction'],
  questions: ['What kind of graphs have we seen before?', 'Can you think of where data is shown visually?', 'When do we use graphs?'],
  digitalResource: '', activity1Title: 'Reading a graph', activity1: 'Students will compare a bar graph and a line graph and identify what each one communicates.',
  activity2Title: 'Data to Graph', activity2: 'Students will plot simple temperature data for a Pakistani city on a line graph.',
  differentiated: 'Provide partially completed graphs for students needing more support.', extension: 'Students will research a geographical phenomenon in Pakistan and present its data using a suitable graph.', values: '',
  successCriteria: ['Correctly identify bar versus line graphs.', 'Accurately read data points from graphs.', 'Successfully draw basic graphs.'],
  afl: 'Brainstorming, group work, class discussions, KWL chart', classwork: '',
  homework: 'Find a newspaper or magazine article with a graph; identify its type and what it shows.',
  onlineAssignment: 'Create a simple bar graph using an online tool based on provided population data.',
  plenary: 'Quick quiz: bar graph for categories, line graph for trends.',
  evaluation: ['Students actively participated in identifying graph types.', 'Most students could interpret data accurately from given graphs.', 'Graph construction activity showed developing understanding.'],
};

await mkdir('docx-qa', { recursive: true });
await writeFile('docx-qa/lesson-planner-export.docx', await Packer.toBuffer(buildLessonPlannerDocx(plan)));
