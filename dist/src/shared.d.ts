export declare const DEFAULT_API_BASE = "https://api.commandcode.ai";
export declare const DEFAULT_MODELS_URL = "https://api.commandcode.ai/provider/v1/models";
export declare const COMMAND_CODE_CLI_VERSION = "1.3.1";
export type CommandCodeOptions = {
    apiKey?: string;
    baseURL?: string;
    modelsURL?: string;
    fetch?: typeof fetch;
};
export type CommandCodeModel = {
    id: string;
    name: string;
    contextWindow: number;
    maxOutputTokens: number;
};
export declare function isRecord(value: unknown): value is Record<string, unknown>;
export declare function stringValue(value: unknown): string | undefined;
export declare function numberValue(value: unknown): number | undefined;
export declare function resolveApiKey(options?: CommandCodeOptions): string | undefined;
export declare function apiBase(options?: CommandCodeOptions): string;
export declare function parseSseLine(line: string): unknown | undefined;
export declare function mapFinishReason(reason: unknown): {
    unified: "tool-calls";
    raw: string;
} | {
    unified: "length";
    raw: string;
} | {
    unified: "content-filter";
    raw: string;
} | {
    unified: "error";
    raw: string;
} | {
    unified: "stop";
    raw: string | undefined;
};
export declare function usageFrom(value: unknown): {
    inputTokens: {
        total: number | undefined;
        noCache: number | undefined;
        cacheRead: number | undefined;
        cacheWrite: number | undefined;
    };
    outputTokens: {
        total: number | undefined;
        text: number | undefined;
        reasoning: number | undefined;
    };
    raw: Record<string, unknown> | undefined;
};
export declare function emptyUsage(): {
    inputTokens: {
        total: undefined;
        noCache: undefined;
        cacheRead: undefined;
        cacheWrite: undefined;
    };
    outputTokens: {
        total: undefined;
        text: undefined;
        reasoning: undefined;
    };
};
export declare function fetchCommandCodeModels(options?: CommandCodeOptions): Promise<CommandCodeModel[]>;
//# sourceMappingURL=shared.d.ts.map