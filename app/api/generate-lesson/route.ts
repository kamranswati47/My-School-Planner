import { NextResponse } from 'next/server';

type PlannerInput = {
  classLevel?: string;
  subject?: string;
  topic?: string;
  subTopic?: string;
  lessonFocus?: string;
  teacherNote?: string;
};

const stringFields = ['skills', 'resources', 'methodology', 'digitalResource', 'activity1Title', 'activity1', 'activity2Title', 'activity2', 'differentiated', 'extension', 'values', 'afl', 'classwork', 'homework', 'onlineAssignment', 'plenary'] as const;
const listFields = ['slos', 'vocabulary', 'questions', 'successCriteria', 'evaluation'] as const;

function cleanText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : fallback;
}

function limitWords(value: string, maximum: number) {
  const words = value.split(/\s+/).filter(Boolean);
  return words.length > maximum ? `${words.slice(0, maximum).join(' ')}…` : value;
}

function normalizeLesson(value: unknown) {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const lesson: Record<string, string | string[]> = {};
  const limits: Record<string, number> = { skills: 14, resources: 16, methodology: 16, activity1Title: 7, activity1: 28, activity2Title: 7, activity2: 28, differentiated: 22, extension: 22, afl: 18, classwork: 22, homework: 22, onlineAssignment: 22, plenary: 22 };
  for (const field of stringFields) lesson[field] = limitWords(cleanText(raw[field]), limits[field] ?? 24);
  const listLimits: Record<string, number> = { slos: 16, vocabulary: 4, questions: 12, successCriteria: 12, evaluation: 22 };
  for (const field of listFields) lesson[field] = Array.isArray(raw[field]) ? raw[field].map((item) => limitWords(cleanText(item), listLimits[field])).filter(Boolean) : [];
  return lesson;
}

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return error('Gemini is not configured yet.', 503);

  let plan: PlannerInput;
  try {
    plan = ((await request.json()) as { plan?: PlannerInput }).plan ?? {};
  } catch {
    return error('Please try again.', 400);
  }

  const classLevel = cleanText(plan.classLevel);
  const subject = cleanText(plan.subject);
  const topic = cleanText(plan.topic);
  if (!classLevel || !subject || !topic) return error('Class, subject and lesson topic are needed.', 400);

  const instructions = `You are an experienced school teacher creating a one-page daily lesson plan for a Pakistani school context. Create accurate, age-appropriate, practical content tailored specifically to the supplied class, subject, topic and optional focus. Do not use vague filler such as "the selected topic". Use correct subject vocabulary and realistic classroom activities. Keep every item short so the final A4 Word planner remains exactly one page: each SLO <= 16 words; skills/resources/methodology <= 12 concise items; vocabulary 5-8 short terms; each question <= 12 words; each activity <= 28 words; differentiation and extension <= 22 words; each success criterion <= 12 words; classwork, homework, online assignment, plenary and evaluation items <= 22 words. Questions and activities must be genuinely connected to this particular topic. Use Pakistan only where educationally natural; never force it. Leave digitalResource and values empty because the teacher selects those manually. Return only valid JSON with exactly these keys: slos (an array of exactly 3 strings), skills, resources, methodology, vocabulary (an array of 5 to 8 strings), questions (an array of exactly 3 strings), digitalResource, activity1Title, activity1, activity2Title, activity2, differentiated, extension, values, successCriteria (an array of exactly 3 strings), afl, classwork, homework, onlineAssignment, plenary, and evaluation (an array of exactly 3 strings). All keys must be present, even when their value is an empty string.`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: `Lesson details:\n${JSON.stringify({ class: classLevel, subject, topic, subTopic: cleanText(plan.subTopic), learningFocus: cleanText(plan.lessonFocus), specialInstruction: cleanText(plan.teacherNote) })}` }] }],
        generationConfig: { temperature: 0.55, maxOutputTokens: 3200, responseMimeType: 'application/json' },
      }),
    });
    if (!response.ok) return error(`Gemini could not create the lesson right now (status ${response.status}).`, 502);

    const payload = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? '';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('Gemini returned no JSON object');
    const lesson = normalizeLesson(JSON.parse(text.slice(start, end + 1)));
    if (!Array.isArray(lesson.slos) || lesson.slos.length !== 3) throw new Error('Invalid lesson response');
    return NextResponse.json({ lesson });
  } catch (caught) {
    console.error('Lesson generation failed', caught);
    return error('The lesson could not be created. Please try again.', 502);
  }
}
