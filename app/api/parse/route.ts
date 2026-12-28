import Anthropic from "@anthropic-ai/sdk";
import { interpret } from "@/lib/extraction";
import { readProblem, UnreadableError, type ImageType } from "@/lib/read-problem";
import { checkUsage, chooseCounter } from "@/lib/usage-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_TEXT = 4000;
const counter = chooseCounter(process.env);

const fail = (status: number, reason: string) => Response.json({ ok: false, reason, transcript: "" }, { status });

export async function POST(req: Request) {
  // Turn away oversized uploads before reading them. The extra room covers the form's own wrapping.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE + 100_000) return fail(413, "That picture is over 4 MB. Crop it to just the problem.");

  let form: FormData;
  try { form = await req.formData(); } catch { return fail(400, "Send a picture or some text."); }
  const text = String(form.get("text") ?? "").trim();
  const file = form.get("image");
  const image = file instanceof File && file.size ? file : null;
  if (!text && !image) return fail(400, "Add a screenshot or type the problem first.");
  if (text.length > MAX_TEXT) return fail(413, `That's over ${MAX_TEXT} characters. Paste just one problem.`);
  if (image && !TYPES.has(image.type)) return fail(415, "Use a PNG, JPEG, WebP or GIF picture.");
  if (image && image.size > MAX_IMAGE) return fail(413, "That picture is over 4 MB. Crop it to just the problem.");

  // Only requests that would really reach the API count towards the limits.
  const usage = await checkUsage(counter, req.headers, process.env);
  if (!usage.ok) return fail(usage.status, usage.reason);

  try {
    const { extraction } = await readProblem(new Anthropic({ timeout: 50_000, maxRetries: 1 }), {
      text: text || undefined,
      image: image ? { type: image.type as ImageType, base64: Buffer.from(await image.arrayBuffer()).toString("base64") } : undefined,
    });
    return Response.json(interpret(extraction));
  } catch (e) {
    if (e instanceof UnreadableError || e instanceof SyntaxError) return fail(422, "That couldn't be read clearly. Try a sharper crop, or type the problem out.");
    if (e instanceof Anthropic.CredentialsError) return fail(503, "Reading your own problems needs Claude API access on the server. The examples work without it.");
    if (e instanceof Anthropic.PaymentRequiredError) return fail(503, "The server's Claude account is out of credit. The examples still work.");
    if (e instanceof Anthropic.AuthenticationError) return fail(503, "The server's API key was rejected. Check ANTHROPIC_API_KEY.");
    if (e instanceof Anthropic.RateLimitError) return fail(429, "Too many problems at once. Wait a minute and try again.");
    if (e instanceof Anthropic.BadRequestError) { console.error(e.message); return fail(422, "That couldn't be read. Try a different picture, or type the problem out."); }
    if (e instanceof Anthropic.APIConnectionError) return fail(504, "The reading service didn't answer. Check the connection and try again.");
    if (e instanceof Anthropic.APIError) { console.error(e.status, e.message); return fail(502, "The reading service had a problem. Try again shortly."); }
    // AnthropicError without a status is the SDK failing to parse cut-off JSON.
    if (e instanceof Anthropic.AnthropicError) return fail(422, "That couldn't be read clearly. Try a sharper crop, or type the problem out.");
    throw e;
  }
}
