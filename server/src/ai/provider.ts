import { ProviderChain } from "./AIProvider.js";
import { GeminiProvider } from "./gemini.js";
import { FallbackProvider } from "./fallback.js";

export type { AIProvider, AIReply, ReplyContext } from "./AIProvider.js";
export {
  clampReply,
  computeReplyDelayMs,
  isTooSimilar,
  jaccardSimilarity,
  shouldBotReply,
} from "./AIProvider.js";
export { pickAINames, pickAIPersona } from "./persona.js";

export const aiChain = new ProviderChain([
  new GeminiProvider(),
  new FallbackProvider(),
]);
