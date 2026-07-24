import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { homedir } from "node:os"

export type ContextOverrideRecord = {
  value?: number
  declined?: boolean
}

export type ContextOverrideFile = {
  models?: Record<string, ContextOverrideRecord>
}

export const CONTEXT_OVERRIDE_THRESHOLD = 300000

export function overridePath(): string {
  return process.env.COMMANDCODE_CONTEXT_OVERRIDES_PATH ?? join(homedir(), ".config", "opencode", "commandcode-context-overrides.json")
}

export function readOverrides(path = overridePath()): ContextOverrideFile {
  try {
    if (!existsSync(path)) return { models: {} }
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { models: {} }
    const models = (parsed as { models?: unknown }).models
    if (typeof models !== "object" || models === null || Array.isArray(models)) return { models: {} }
    const out: Record<string, ContextOverrideRecord> = {}
    for (const [key, value] of Object.entries(models)) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) continue
      const item = value as ContextOverrideRecord
      out[key] = {
        value: typeof item.value === "number" && Number.isFinite(item.value) ? item.value : undefined,
        declined: item.declined === true,
      }
    }
    return { models: out }
  } catch {
    return { models: {} }
  }
}

export function writeOverride(modelID: string, record: ContextOverrideRecord, path = overridePath()): void {
  const data = readOverrides(path)
  const models = data.models ?? {}
  models[modelID] = record
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify({ models }, null, 2)}\n`, "utf8")
}

export function contextOverrideFor(modelID: string): number | undefined {
  const record = readOverrides().models?.[modelID]
  return typeof record?.value === "number" ? record.value : undefined
}

export function declinedContextOverride(modelID: string): boolean {
  return readOverrides().models?.[modelID]?.declined === true
}

export function effectiveContextWindow(modelID: string, defaultWindow: number): number {
  const override = contextOverrideFor(modelID)
  if (!override) return defaultWindow
  return Math.max(1, Math.min(Math.floor(override), defaultWindow))
}
