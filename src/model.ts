import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3StreamPart,
  LanguageModelV3StreamResult,
  LanguageModelV3Usage,
  LanguageModelV3FinishReason,
} from "@ai-sdk/provider"
import { contextOverrideFor } from "./overrides.js"
import {
  COMMAND_CODE_CLI_VERSION,
  apiBase,
  emptyUsage,
  mapFinishReason,
  parseSseLine,
  resolveApiKey,
  usageFrom,
} from "./shared.js"
import type { CommandCodeModel, CommandCodeOptions } from "./shared.js"

type CCEvent = Record<string, unknown> & {
  type?: string
  id?: string
  text?: string
  finishReason?: string
  totalUsage?: unknown
  error?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function headersToRecord(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {}
  headers.forEach((value, key) => {
    out[key] = value
  })
  return out
}

export function createCommandCodeModel(
  model: CommandCodeModel,
  options: CommandCodeOptions = {},
): LanguageModelV3 {
  const provider = "commandcode"
  const base = apiBase(options)
  const fetchImpl = options.fetch ?? fetch

  return {
    specificationVersion: "v3",
    provider,
    modelId: model.id,
    supportedUrls: {},
    doGenerate: async () => {
      throw new Error("Non-streaming generation is not supported by the Command Code provider. Use streaming.")
    },
    doStream: async (opts: LanguageModelV3CallOptions): Promise<LanguageModelV3StreamResult> => {
      const body = buildRequestBody(model, opts)
      const stream = new TransformStream<LanguageModelV3StreamPart, LanguageModelV3StreamPart>()
      const writer = stream.writable.getWriter()
      const abortController = new AbortController()
      const apiKey = resolveApiKey(options)
      let usage: LanguageModelV3Usage = emptyUsage()
      let finishReason: LanguageModelV3FinishReason = { unified: "stop", raw: undefined }
      let providerMetadata: Record<string, Record<string, unknown>> | undefined
      let emittedStart = false
      let textId = "txt-0"
      let textStarted = false
      let reasoningId = "reasoning-0"
      let reasoningStarted = false

      if (opts.abortSignal) {
        if (opts.abortSignal.aborted) abortController.abort()
        else opts.abortSignal.addEventListener("abort", () => abortController.abort(), { once: true })
      }

      const flushText = async () => {
        if (!textStarted) return
        await writer.write({ type: "text-end", id: textId })
        textStarted = false
      }

      const flushReasoning = async () => {
        if (!reasoningStarted) return
        await writer.write({ type: "reasoning-end", id: reasoningId })
        reasoningStarted = false
      }

      const handleEvent = async (event: CCEvent) => {
        switch (event.type) {
          case "start": {
            if (!emittedStart) {
              emittedStart = true
              await writer.write({ type: "stream-start", warnings: [] })
            }
            break
          }
          case "text-start": {
            await flushReasoning()
            if (!textStarted) {
              textStarted = true
              textId = event.id ?? textId
              await writer.write({ type: "text-start", id: textId })
            }
            break
          }
          case "text-delta": {
            await flushReasoning()
            if (!textStarted) {
              textStarted = true
              textId = event.id ?? textId
              await writer.write({ type: "text-start", id: textId })
            }
            await writer.write({ type: "text-delta", id: textId, delta: event.text ?? "" })
            break
          }
          case "text-end": {
            await flushText()
            break
          }
          case "reasoning-start": {
            await flushText()
            if (!reasoningStarted) {
              reasoningStarted = true
              reasoningId = event.id ?? reasoningId
              await writer.write({ type: "reasoning-start", id: reasoningId })
            }
            break
          }
          case "reasoning-delta": {
            await flushText()
            if (!reasoningStarted) {
              reasoningStarted = true
              reasoningId = event.id ?? reasoningId
              await writer.write({ type: "reasoning-start", id: reasoningId })
            }
            await writer.write({ type: "reasoning-delta", id: reasoningId, delta: event.text ?? "" })
            break
          }
          case "reasoning-end": {
            await flushReasoning()
            break
          }
          case "tool-call": {
            await flushText()
            await flushReasoning()
            await writer.write({
              type: "tool-call",
              toolCallId: stringValue(event.toolCallId) ?? stringValue(event.id) ?? crypto.randomUUID(),
              toolName: stringValue(event.toolName) ?? "unknown",
              input: JSON.stringify(isRecord(event.input) ? event.input : {}),
            })
            break
          }
          case "finish-step": {
            usage = usageFrom(event.usage) as LanguageModelV3Usage
            finishReason = mapFinishReason(event.finishReason)
            break
          }
          case "finish": {
            usage = usageFrom(event.totalUsage) as LanguageModelV3Usage
            finishReason = mapFinishReason(event.finishReason)
            break
          }
          case "provider-metadata": {
            if (isRecord(event.providerMetadata)) providerMetadata = event.providerMetadata as Record<string, Record<string, unknown>>
            break
          }
          case "error": {
            const error = isRecord(event.error) ? event.error : {}
            await writer.write({ type: "error", error: new Error(stringValue(error.message) ?? "Stream error") })
            break
          }
        }
      }

      void (async () => {
        try {
          if (!apiKey) throw new Error("No Command Code API key. Set COMMANDCODE_API_KEY, configure provider options, or add ~/.commandcode/auth.json")

          const response = await fetchImpl(`${base}/alpha/generate`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
              "x-command-code-version": COMMAND_CODE_CLI_VERSION,
              "x-cli-environment": "production",
              "x-project-slug": projectSlug(process.cwd()),
              "x-taste-learning": "false",
              "x-co-flag": "false",
              ...Object.fromEntries(Object.entries(opts.headers ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
            },
            body: JSON.stringify(body),
            signal: abortController.signal,
          })

          if (!response.ok) {
            const text = await response.text().catch(() => "")
            throw new Error(`Command Code API error ${response.status}: ${text.slice(0, 500)}`)
          }

          const reader = response.body?.getReader()
          if (!reader) throw new Error("No response body")
          const decoder = new TextDecoder()
          let buffer = ""

          try {
            for (;;) {
              if (abortController.signal.aborted) throw new DOMException("Aborted", "AbortError")
              const { done, value } = await reader.read()
              if (done) {
                if (buffer.trim()) {
                  const event = parseSseLine(buffer)
                  if (isRecord(event)) await handleEvent(event)
                }
                break
              }
              buffer += decoder.decode(value, { stream: true })
              const lines = buffer.split("\n")
              buffer = lines.pop() ?? ""
              for (const line of lines) {
                const event = parseSseLine(line)
                if (isRecord(event)) await handleEvent(event)
              }
            }
          } finally {
            reader.releaseLock()
          }

          await flushText()
          await flushReasoning()
          await writer.write({
            type: "finish",
            usage,
            finishReason,
            providerMetadata: providerMetadata as never,
          })
          await writer.close()
        } catch (error: unknown) {
          await writer.write({
            type: "error",
            error: abortController.signal.aborted
              ? new DOMException("The operation was aborted", "AbortError")
              : error instanceof Error
                ? error
                : new Error(String(error)),
          })
          await writer.close()
        }
      })()

      return {
        stream: stream.readable,
        request: { body },
      }
    },
  }
}

function buildRequestBody(model: CommandCodeModel, opts: LanguageModelV3CallOptions): unknown {
  return {
    config: {
      workingDir: process.cwd(),
      date: new Date().toISOString().split("T")[0],
      environment: `${process.platform}-${process.arch}, Node.js ${process.version}`,
      structure: [],
      isGitRepo: false,
      currentBranch: "",
      mainBranch: "",
      gitStatus: "",
      recentCommits: [],
    },
    memory: null,
    taste: null,
    skills: null,
    params: {
      model: model.id,
      messages: convertPrompt(opts.prompt, model.id),
      tools: convertTools(opts.tools),
      system: extractSystemPrompt(opts.prompt),
      max_tokens: Math.min(opts.maxOutputTokens ?? model.maxOutputTokens, model.maxOutputTokens),
      temperature: opts.temperature ?? 0.3,
      stream: true,
    },
    threadId: crypto.randomUUID(),
  }
}

function convertPrompt(prompt: LanguageModelV3CallOptions["prompt"], modelID: string): unknown[] {
  const messages = prompt.filter((message) => message.role !== "system").map((message) => {
    if (message.role === "user") {
      return {
        role: "user",
        content: message.content.map((part) => part.type === "text" ? { type: "text", text: part.text } : { type: "text", text: "" }),
      }
    }
    if (message.role === "assistant") {
      const content: unknown[] = []
      for (const part of message.content) {
        if (part.type === "text") content.push({ type: "text", text: part.text })
        if (part.type === "reasoning") content.push({ type: "reasoning", text: part.text })
        if (part.type === "tool-call") content.push({ type: "tool-call", toolCallId: part.toolCallId, toolName: part.toolName, input: part.input })
      }
      return { role: "assistant", content }
    }
    const content: unknown[] = []
    for (const part of message.content) {
      if (part.type === "tool-result") {
        content.push({
          type: "tool-result",
          toolCallId: part.toolCallId,
          toolName: part.toolName,
          output: { type: "text", value: stringifyResult(part.output) },
        })
      }
    }
    return { role: "tool", content }
  })

  const override = contextOverrideFor(modelID)
  if (override) {
    const budgetChars = override * 4
    let remaining = budgetChars
    const kept: unknown[] = []
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i]
      const length = messageLength(message)
      if (length >= remaining) {
        const trimmed = trimMessage(message, remaining)
        if (trimmed) kept.unshift(trimmed)
        break
      }
      remaining -= length
      kept.unshift(message)
    }
    return kept
  }

  return messages
}

function messageLength(message: unknown): number {
  return JSON.stringify(message ?? "").length
}

function trimMessage(message: unknown, budgetChars: number): unknown | undefined {
  if (!isRecord(message)) return message
  const content = message.content
  if (!Array.isArray(content)) return message
  const parts = [...content]
  let remaining = budgetChars
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]
    if (!isRecord(part)) continue
    const text = typeof part.text === "string" ? part.text : typeof part.value === "string" ? part.value : undefined
    if (text === undefined) continue
    if (text.length <= remaining) {
      remaining -= text.length
    } else if (remaining > 0) {
      part.text = text.slice(text.length - remaining)
      remaining = 0
    } else {
      return undefined
    }
  }
  message.content = parts
  return message
}

function convertTools(tools: LanguageModelV3CallOptions["tools"]): unknown[] {
  return (tools ?? []).flatMap((tool) => {
    if (tool.type !== "function") return []
    return [{ type: "function", name: tool.name, description: tool.description, input_schema: tool.inputSchema }]
  })
}

function extractSystemPrompt(prompt: LanguageModelV3CallOptions["prompt"]): string {
  return prompt.filter((message) => message.role === "system").map((message) => message.content).join("\n\n")
}

function parseInput(input: string): unknown {
  try {
    return JSON.parse(input)
  } catch {
    return {}
  }
}

function stringifyResult(output: unknown): string {
  if (isRecord(output) && output.type === "text" && typeof output.value === "string") return output.value
  if (isRecord(output) && output.type === "json") return JSON.stringify(output.value)
  if (isRecord(output) && typeof output.value === "string") return output.value
  return JSON.stringify(output)
}

function projectSlug(pathName: string): string {
  return pathName.toLowerCase().replace(/^[a-z]:/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "project"
}
