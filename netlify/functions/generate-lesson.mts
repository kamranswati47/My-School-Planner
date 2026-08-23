import type { Config, Context } from '@netlify/functions';

type PlannerInput = {
  classLevel?: string;
  subject?: string;
  topic?: string;
  subTopic?: string;
  lessonFocus?: string;
  teacherNote?: string;
};

const stringFields = [
  'skills', 'resources', 'methodology', 'digitalResource', 'activity1Title', 'activity1', 'activity2Title', 'activity2',
  'differentiated', 'extension', 'values', 'afl', 'classwork', 'homework', 'onlineAssignment', 'plenary',
] as const;

const listFields = ['slos', 'vocabulary', 'questions', 'successCriteria', 'evaluation'] as const;

const lessonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [...stringFields, ...listFields],
  properties: {
    slos: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' } },
    skills: { type: 'string' }, resources: { type: 'string' }, methodology: { type: 'string' },
    vocabulary: { type: 'array', minItems: 5, maxItems: 8, items: { type: 'string' } },
    questions: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' } },
    digitalResource: { type: 'string' }, activity1Title: { type: 'string' }, activity1: { type: 'string' },
    activity2Title: { type: 'string' }, activity2: { type: 'string' }, differentiated: { type: 'string' },
    extension: { type: 'string' }, values: { type: 'string' },
    successCriteria: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' } },
    afl: { type: 'string' }, classwork: { type: 'string' }, homework: { type: 'string' },
    onlineAssignment: { type: 'string' }, plenary: { type: 'string' },
    evaluation: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' } },
  },
};

function cleanText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : fallback;
}

function limitWords(value: string, maximum: number) {
  const words = value.split(/\s+/).filter(Boolean);
  return words.length > maximum ? `${words.slice(0, maximum).join(' ')}…` : value;
}

function cleanList(value: unknown) {
  return Array.isArray(value) ? value.map((item) => cleanText(item)).filter(Boolean) : [];
}

function normalizeLesson(value: unknown) {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const lesson: Record<string, string | string[]> = {};
  const limits: Record<string, number> = {
    skills: 14, resources: 16, methodology: 16, activity1Title: 7, activity1: 28, activity2Title: 7, activity2: 28,
    differentiated: 22, extension: 22, afl: 18, classwork: 22, homework: 22, onlineAssignment: 22, plenary: 22,
  };
  for (const field of stringFields) lesson[field] = limitWords(cleanText(raw[field]), limits[field] ?? 24);
  const listLimits: Record<string, number> = { slos: 16, vocabulary: 4, questions: 12, successCriteria: 12, evaluation: 22 };
  for (const field of listFields) lesson[field] = cleanList(raw[field]).map((item) => limitWords(item, listLimits[field]));
  return lesson;
}

function parseGeminiJson(text: string) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Gemini returned no JSON object');
  return JSON.parse(text.slice(start, end + 1));
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export default async (request: Request, _context: Context) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const apiKey = Netlify.env.get('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'Gemini is not configured yet.' }, 503);

  let plan: PlannerInput;
  try {
    const body = await request.json() as { plan?: PlannerInput };
    plan = body.plan ?? {};
  } catch {
    return json({ error: 'Please try again.' }, 400);
  }

  const classLevel = cleanText(plan.classLevel);
  const subject = cleanText(plan.subject);
  const topic = cleanText(plan.topic);
  if (!classLevel || !subject || !topic) {
    return json({ error: 'Class, subject and lesson topic are needed.' }, 400);
  }

  // This key is restricted to the current stable Flash model. Keeping the
  // model explicit prevents an outdated dashboard variable from breaking
  // every generated lesson.
  const model = 'gemini-3.6-flash';
  const instructions = `You are an experienced school teacher creating a one-page daily lesson plan for a Pakistani school context. Create accurate, age-appropriate, practical content tailored specifically to the supplied class, subject, topic and optional focus. Do not use vague filler such as "the selected topic". Use correct subject vocabulary and realistic classroom activities. Keep every item short so the final A4 Word planner remains exactly one page: each SLO <= 16 words; skills/resources/methodology <= 12 concise items; vocabulary 5-8 short terms; each question <= 12 words; each activity <= 28 words; differentiation and extension <= 22 words; each success criterion <= 12 words; classwork, homework, online assignment, plenary and evaluation items <= 22 words. Questions and activities must be genuinely connected to this particular topic. Use Pakistan only where educationally natural; never force it. Leave digitalResource and values empty because the teacher selects those manually. Return only valid JSON matching the requested schema.`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: `Lesson details:\n${JSON.stringify({ class: classLevel, subject, topic, subTopic: cleanText(plan.subTopic), learningFocus: cleanText(plan.lessonFocus), specialInstruction: cleanText(plan.teacherNote) })}` }] }],
        generationConfig: { temperature: 0.55, maxOutputTokens: 3200, responseMimeType: 'application/json' },
      }),
    });
    if (!response.ok) {
      console.error('Gemini request failed', response.status, await response.text());
      return json({ error: `Gemini could not create the lesson right now (status ${response.status}).` }, 502);
    }

    const payload = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? '';
    const lesson = normalizeLesson(parseGeminiJson(text));
    if (!Array.isArray(lesson.slos) || lesson.slos.length !== 3) throw new Error('Invalid lesson response');
    return json({ lesson });
  } catch (error) {
    console.error('Lesson generation failed', error);
    return json({ error: 'The lesson could not be created. Please try again.' }, 502);
  }
};

export const config: Config = {
  path: '/api/generate-lesson',
};
