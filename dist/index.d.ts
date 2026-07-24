import type { Plugin } from "@opencode-ai/plugin";
import type { ProviderV3 } from "@ai-sdk/provider";
import type { CommandCodeOptions } from "./src/shared.js";
export declare function createCommandCodeProvider(options?: CommandCodeOptions): ProviderV3;
export declare const commandcode: typeof createCommandCodeProvider;
declare const plugin: Plugin;
export declare const CommandCodeProviderPlugin: Plugin;
export default plugin;
//# sourceMappingURL=index.d.ts.map