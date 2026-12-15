// One primary task per API ID. A chat model that also accepts images remains
// text unless the provider gives it a dedicated vision or multimodal family.
export function classifyModel(id) {
  const name = id.toLowerCase();
  if (/(?:^|-)moderation(?:-|$)/.test(name)) return 'moderation';
  if (/(?:^|-)rerank(?:-|$)/.test(name)) return 'rerank';
  // OpenAI's original text/code search and similarity IDs returned vectors.
  if (/(?:^|-)embedding(?:-|$)|^(?:code-search|text-search|text-similarity)-/.test(name)) return 'embedding';
  if (/(?:^|-)(?:asr|transcribe|whisper|stt)(?:-|$)/.test(name)) return 'stt';
  if (/(?:^|-)tts(?:-|$)/.test(name)) return 'tts';
  // Google lists Omni Flash and Genie in its video generation catalog.
  if (/^(?:gemini-omni|genie|veo|sora)-/.test(name)) return 'video';
  if (/^(?:dall-e|imagen|gemini-nano-banana)-|(?:^|-)image(?:-|$)/.test(name)) return 'image';
  if (/^(?:qvq|gemini-decision|gemini-robotics)-|(?:^|-)(?:vision|vl|omni|computer-use)(?:-|$)/.test(name)) return 'multimodal';
  if (/^lyria-|(?:^|-)(?:audio|voice|live|livetranslate|realtime)(?:-|$)/.test(name)) return 'audio';
  if (/^(?:claude|deepseek|glm|gemini|chat|chatgpt|gpt|codex|qwq|(?:code)?qwen[\d.]*|(?:ft-)?o\d+)(?:-|$)/.test(name)
      && name !== 'qwen-14b-diandian') return 'text';
  if (/^(?:(?:text-|code-)?(?:ada|curie|babbage|cushman|davinci))(?:-|$)/.test(name)) return 'text';
  return 'other';
}
