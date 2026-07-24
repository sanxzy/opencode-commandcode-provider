import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
export const CONTEXT_OVERRIDE_THRESHOLD = 300000;
export function overridePath() {
    return process.env.COMMANDCODE_CONTEXT_OVERRIDES_PATH ?? join(homedir(), ".config", "opencode", "commandcode-context-overrides.json");
}
export function readOverrides(path = overridePath()) {
    try {
        if (!existsSync(path))
            return { models: {} };
        const parsed = JSON.parse(readFileSync(path, "utf8"));
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
            return { models: {} };
        const models = parsed.models;
        if (typeof models !== "object" || models === null || Array.isArray(models))
            return { models: {} };
        const out = {};
        for (const [key, value] of Object.entries(models)) {
            if (typeof value !== "object" || value === null || Array.isArray(value))
                continue;
            const item = value;
            out[key] = {
                value: typeof item.value === "number" && Number.isFinite(item.value) ? item.value : undefined,
                declined: item.declined === true,
            };
        }
        return { models: out };
    }
    catch {
        return { models: {} };
    }
}
export function writeOverride(modelID, record, path = overridePath()) {
    const data = readOverrides(path);
    const models = data.models ?? {};
    models[modelID] = record;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify({ models }, null, 2)}\n`, "utf8");
}
export function contextOverrideFor(modelID) {
    const record = readOverrides().models?.[modelID];
    return typeof record?.value === "number" ? record.value : undefined;
}
export function declinedContextOverride(modelID) {
    return readOverrides().models?.[modelID]?.declined === true;
}
export function effectiveContextWindow(modelID, defaultWindow) {
    const override = contextOverrideFor(modelID);
    if (!override)
        return defaultWindow;
    return Math.max(1, Math.min(Math.floor(override), defaultWindow));
}
//# sourceMappingURL=overrides.js.map