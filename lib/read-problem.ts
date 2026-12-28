import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { Extraction, SYSTEM_PROMPT } from "./extraction.ts";

export const MODEL = "claude-opus-5-6";
export type ImageType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";
export interface ProblemSource { text?: string; image?: { type: ImageType; base64: string } }

/** The model answered, but not with something usable. */
export class UnreadableError extends Error {}

/** One call: problem in, filled-in form out. No tools, no loop. */
export async function readProblem(client: Anthropic, { text, image }: ProblemSource) {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (image) content.push({ type: "image", source: { type: "base64", media_type: image.type, data: image.base64 } });
  content.push({ type: "text", text: text ? `<problem>\n${text}\n</problem>` : "The problem is in the image." });

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 8000, // a normal reading uses well under 1,000; this caps the cost of a strange one
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
    output_config: { effort: "medium", format: betaZodOutputFormat(Extraction) },
    // If a safety classifier wrongly declines a homework problem, retry on another model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  if (response.stop_reason !== "end_turn" || !response.parsed_output)
    throw new UnreadableError(`No usable reading (${response.stop_reason})`);
  return { extraction: response.parsed_output, usage: response.usage };
}
