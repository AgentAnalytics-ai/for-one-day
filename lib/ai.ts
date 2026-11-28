import OpenAI from 'openai'

/**
 * OpenAI client — single place for model + key validation.
 */

export const OPENAI_MODEL = 'gpt-6-luna' as const

/** Short household tasks; reasoning tokens count toward max_completion_tokens. */
export const OPENAI_REASONING_EFFORT = 'low' as const

/** Strict JSON Schema response format — every property must be listed in `required`. */
export function jsonSchemaFormat(name: string, schema: Record<string, unknown>) {
  return {
    type: 'json_schema' as const,
    json_schema: { name, strict: true, schema },
  }
}

const PLACEHOLDER_PATTERNS = [
  /^your[-_]?openai[-_]?key/i,
  /^sk-your/i,
  /^xxx+$/i,
  /placeholder/i,
  /^test$/i,
]

/** True when a real-looking API key is present (not a template placeholder). */
export function isOpenAiConfigured(): boolean {
  const key = process.env.OPENAI_API_KEY?.trim()
  if (!key || key.length < 20) return false
  if (!key.startsWith('sk-')) return false
  return !PLACEHOLDER_PATTERNS.some((re) => re.test(key))
}

export const openai = isOpenAiConfigured()
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY!.trim() })
  : null
