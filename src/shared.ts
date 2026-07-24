import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export const DEFAULT_API_BASE = "https://api.commandcode.ai"
export const DEFAULT_MODELS_URL = `${DEFAULT_API_BASE}/provider/v1/models`
export const COMMAND_CODE_CLI_VERSION = "1.3.1"

export type CommandCodeOptions = {
  apiKey?: string
  baseURL?: string
  modelsURL?: string
  fetch?: typeof fetch
}

export type CommandCodeModel = {
  id: string
  name: string
  contextWindow: number
  maxOutputTokens: number
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

export function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function credentialValue(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined
  if (value.type === "api") return stringValue(value.key)
  if (value.type === "oauth") return stringValue(value.access)
  return stringValue(value.key) ?? stringValue(value.access)
}

export function resolveApiKey(options: CommandCodeOptions = {}): string | undefined {
  if (process.env.COMMANDCODE_API_KEY) return process.env.COMMANDCODE_API_KEY
  if (options.apiKey) return options.apiKey

  const paths = [
    join(homedir(), ".commandcode", "auth.json"),
    join(homedir(), ".omp", "agent", "auth.json"),
    join(homedir(), ".pi", "agent", "auth.json"),
  ]

  for (const path of paths) {
    try {
      if (!existsSync(path)) continue
      const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))
      if (!isRecord(parsed)) continue
      const key =
        stringValue(parsed.apiKey) ??
        stringValue(parsed.commandcode) ??
        credentialValue(parsed.commandcode) ??
        credentialValue(parsed["command-code"])
      if (key) return key
    } catch {}
  }

  return undefined
}

export function apiBase(options: CommandCodeOptions = {}): string {
  return process.env.COMMANDCODE_API_BASE ?? options.baseURL ?? DEFAULT_API_BASE
}

export function parseSseLine(line: string): unknown | undefined {
  let value = line.trim()
  if (!value || value.startsWith(":") || value.startsWith("event:")) return undefined
  if (value.startsWith("data:")) value = value.slice(5).trim()
  if (!value || value === "[DONE]") return undefined
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

export function mapFinishReason(reason: unknown) {
  const raw = stringValue(reason)
  if (raw === "tool-calls") return { unified: "tool-calls" as const, raw }
  if (raw === "length" || raw === "max_tokens" || raw === "max-tokens" || raw === "max_output_tokens") {
    return { unified: "length" as const, raw }
  }
  if (raw === "content-filter") return { unified: "content-filter" as const, raw }
  if (raw === "error") return { unified: "error" as const, raw }
  return { unified: "stop" as const, raw }
}

export function usageFrom(value: unknown) {
  const usage = isRecord(value) ? value : {}
  const input = isRecord(usage.inputTokenDetails) ? usage.inputTokenDetails : {}
  const output = isRecord(usage.outputTokenDetails) ? usage.outputTokenDetails : {}
  return {
    inputTokens: {
      total: numberValue(usage.inputTokens),
      noCache: numberValue(input.noCacheTokens),
      cacheRead: numberValue(input.cacheReadTokens) ?? numberValue(usage.cachedInputTokens),
      cacheWrite: numberValue(input.cacheWriteTokens),
    },
    outputTokens: {
      total: numberValue(usage.outputTokens),
      text: numberValue(output.textTokens),
      reasoning: numberValue(output.reasoningTokens) ?? numberValue(usage.reasoningTokens),
    },
    raw: isRecord(usage.raw) ? usage.raw : undefined,
  }
}

export function emptyUsage() {
  return {
    inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: undefined, text: undefined, reasoning: undefined },
  }
}

export async function fetchCommandCodeModels(options: CommandCodeOptions = {}): Promise<CommandCodeModel[]> {
  const fetchImpl = options.fetch ?? fetch
  const url = process.env.COMMANDCODE_MODELS_URL ?? options.modelsURL ?? `${apiBase(options)}/provider/v1/models`
  const response = await fetchImpl(url, { headers: { accept: "application/json" } })
  if (!response.ok) throw new Error(`Failed to fetch Command Code models: ${response.status} ${response.statusText}`)
  const body: unknown = await response.json()
  if (!isRecord(body) || !Array.isArray(body.data)) throw new Error("Invalid Command Code models response")
  return body.data.filter(isRecord).map((model) => {
    const contextWindow = numberValue(model.context_length) ?? 128000
    return {
      id: stringValue(model.id) ?? "unknown",
      name: stringValue(model.name) ?? stringValue(model.id) ?? "Unknown",
      contextWindow,
      maxOutputTokens: Math.min(contextWindow, 65536),
    }
  }).filter((model) => model.id !== "unknown")
}
