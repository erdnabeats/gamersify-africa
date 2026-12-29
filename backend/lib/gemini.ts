import { z } from 'zod';

// Reads pictures with Google's Gemini. The key is the GitHub secret GEMINI_API_KEY; see docs/hosting.md.
const key = () => String(process.env.GEMINI_API_KEY || '').trim();
export const canRead = () => Boolean(key());

const BASE = () => process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com';
// Each has its own free allowance, so the second one steps in when the first is used up or busy.
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const TIMEOUT = 45_000;

export type Picture = { mimeType: string; data: Buffer };
// `busy` means trying again later can work.
export class ReadError extends Error {
  constructor(message: string, readonly busy = false) { super(message); }
}

async function ask(model: string, prompt: string, pictures: Picture[], schema: object) {
  const response = await fetch(`${BASE()}/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT),
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [...pictures.map(p => ({ inlineData: { mimeType: p.mimeType, data: p.data.toString('base64') } })), { text: prompt }] }],
      generationConfig: { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } }, mediaResolution: 'MEDIA_RESOLUTION_HIGH' },
    }),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({ error: null }));
    throw new ReadError(`${model}: ${response.status} ${error?.message ?? ''}`.trim(), response.status === 429 || response.status >= 500);
  }
  const answer = await response.json();
  const candidate = answer.candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new ReadError(`${model}: stopped with ${candidate?.finishReason ?? answer.promptFeedback?.blockReason ?? 'no answer'}`);
  return candidate.content.parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('') as string;
}

export async function readPictures<T extends z.ZodType>(prompt: string, pictures: Picture[], schema: T): Promise<z.infer<T>> {
  const { $schema, ...shape } = z.toJSONSchema(schema);
  let last: unknown;
  for (const model of MODELS) {
    try {
      return schema.parse(JSON.parse(await ask(model, prompt, pictures, shape)));
    } catch (err) {
      last = err instanceof ReadError ? err : new ReadError(`${model}: ${(err as Error).message}`, (err as Error).name === 'TimeoutError' || err instanceof TypeError);
      console.error('[READ]', (last as Error).message);
    }
  }
  throw last;
}
