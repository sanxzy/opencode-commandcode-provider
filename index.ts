import type { Plugin } from "@opencode-ai/plugin"
import type { ProviderV3 } from "@ai-sdk/provider"
import { createCommandCodeModel } from "./src/model.ts"
import { fetchCommandCodeModels } from "./src/shared.ts"
import type { CommandCodeOptions } from "./src/shared.ts"

const PROVIDER_ID = "commandcode"

export function createCommandCodeProvider(options: CommandCodeOptions = {}): ProviderV3 {
  return {
    specificationVersion: "v3",
    languageModel(modelId: string) {
      return createCommandCodeModel(
        {
          id: modelId,
          name: modelId,
          contextWindow: 128000,
          maxOutputTokens: 65536,
        },
        options,
      )
    },
    embeddingModel() {
      throw new Error("Command Code does not provide embedding models")
    },
    imageModel() {
      throw new Error("Command Code does not provide image models")
    },
  }
}

export const commandcode = createCommandCodeProvider

const plugin: Plugin = async () => {
  return {
    provider: {
      id: PROVIDER_ID,
      models: async (provider) => {
        const options = provider.options as CommandCodeOptions
        const models = await fetchCommandCodeModels(options)
        return Object.fromEntries(
          models.map((model) => [
            model.id,
            {
              id: model.id,
              providerID: PROVIDER_ID,
              api: {
                id: PROVIDER_ID,
                url: "https://api.commandcode.ai/alpha/generate",
                npm: "opencode-commandcode-provider",
              },
              name: model.name,
              capabilities: {
                temperature: true,
                reasoning: true,
                attachment: false,
                toolcall: true,
                input: { text: true, audio: false, image: false, video: false, pdf: false },
                output: { text: true, audio: false, image: false, video: false, pdf: false },
                interleaved: true,
              },
              cost: {
                input: 0,
                output: 0,
                cache: { read: 0, write: 0 },
              },
              limit: {
                context: model.contextWindow,
                output: model.maxOutputTokens,
              },
              status: "active",
              options,
              headers: {},
              release_date: "2026-01-01",
            },
          ]),
        )
      },
    },
  }
}

export const CommandCodeProviderPlugin = plugin
export default plugin
