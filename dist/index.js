import { effectiveContextWindow } from "./src/overrides.js";
import { createCommandCodeModel } from "./src/model.js";
import { DEFAULT_API_BASE, fetchCommandCodeModels } from "./src/shared.js";
const PROVIDER_ID = "commandcode";
export function createCommandCodeProvider(options = {}) {
    return {
        specificationVersion: "v3",
        languageModel(modelId) {
            return createCommandCodeModel({
                id: modelId,
                name: modelId,
                contextWindow: 128000,
                maxOutputTokens: 65536,
            }, options);
        },
        embeddingModel() {
            throw new Error("Command Code does not provide embedding models");
        },
        imageModel() {
            throw new Error("Command Code does not provide image models");
        },
    };
}
export const commandcode = createCommandCodeProvider;
const plugin = async () => {
    return {
        config: async (config) => {
            const provider = config.provider?.[PROVIDER_ID];
            if (!provider)
                return;
            const options = provider.options;
            const models = await fetchCommandCodeModels(options);
            provider.models = Object.fromEntries(models.map((model) => {
                const contextWindow = effectiveContextWindow(model.id, model.contextWindow);
                return [
                    model.id,
                    {
                        name: model.name,
                        reasoning: true,
                        temperature: true,
                        tool_call: true,
                        limit: {
                            context: contextWindow,
                            output: Math.min(model.maxOutputTokens, contextWindow),
                        },
                        modalities: {
                            input: ["text"],
                            output: ["text"],
                        },
                    },
                ];
            }));
        },
        provider: {
            id: PROVIDER_ID,
            models: async (provider) => {
                const options = provider.options;
                const models = await fetchCommandCodeModels(options);
                return Object.fromEntries(models.map((model) => {
                    const contextWindow = effectiveContextWindow(model.id, model.contextWindow);
                    return [
                        model.id,
                        {
                            id: model.id,
                            providerID: PROVIDER_ID,
                            api: {
                                id: PROVIDER_ID,
                                url: options.baseURL ?? DEFAULT_API_BASE + "/alpha/generate",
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
                                context: contextWindow,
                                output: Math.min(model.maxOutputTokens, contextWindow),
                            },
                            status: "active",
                            options,
                            headers: {},
                            release_date: "2026-01-01",
                        },
                    ];
                }));
            },
        },
    };
};
export const CommandCodeProviderPlugin = plugin;
export default plugin;
//# sourceMappingURL=index.js.map