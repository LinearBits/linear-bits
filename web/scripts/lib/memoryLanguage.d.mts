export declare const MEMORY_LANGUAGE_REPO: string;
export declare const MEMORY_LANGUAGE_REQUIRE_ENV: string;
export declare const MEMORY_LANGUAGE_ROOT: string;
export declare function memoryLanguagePath(...parts: string[]): string;
export declare function hasMemoryLanguage(): boolean;
export declare function requireMemoryLanguage(what: string): string;
export declare function skipWithoutMemoryLanguage(what: string): boolean;
