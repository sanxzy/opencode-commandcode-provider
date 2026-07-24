export type ContextOverrideRecord = {
    value?: number;
    declined?: boolean;
};
export type ContextOverrideFile = {
    models?: Record<string, ContextOverrideRecord>;
};
export declare const CONTEXT_OVERRIDE_THRESHOLD = 300000;
export declare function overridePath(): string;
export declare function readOverrides(path?: string): ContextOverrideFile;
export declare function writeOverride(modelID: string, record: ContextOverrideRecord, path?: string): void;
export declare function contextOverrideFor(modelID: string): number | undefined;
export declare function declinedContextOverride(modelID: string): boolean;
export declare function effectiveContextWindow(modelID: string, defaultWindow: number): number;
//# sourceMappingURL=overrides.d.ts.map