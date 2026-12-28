// The types of create.js, for the packages that import it: its test checks that both export the same names.

/** What a project may be called. */
export declare const NAME: RegExp;
/** The folder of a project its own JackPacks are written in, each in a folder of its own: npm links each as a workspace. */
export declare const WRITTEN = 'jackpacks';
/** The folder of a project the `.jackpack` files added from others are kept in, which its package.json depends on. */
export declare const ADDED = 'added';
/** Why this is no name for a project, in a sentence for the person; null if it is one. */
export declare const nameProblem: (name: string) => string | null;
/** Why no project of this name can be made in `parent`, in a sentence for the person; null if it can. */
export declare function problemOf(name: string, parent: string): string | null;
/** Makes the project in `<parent>/<name>`, and says its folder; throws with the sentence of `problemOf`. */
export declare function create(name: string, parent: string): string;
