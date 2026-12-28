// The sandbox: the rules of a stage or a lens run in QuickJS, between the two ends of host's wire, with no require,
// process, fetch, timer, clock or chance but what the wire gives. One over its limits is stopped for good.

import { newQuickJSWASMModuleFromVariant, type QuickJSContext, type QuickJSHandle, type QuickJSWASMModule } from 'quickjs-emscripten-core';
import { BORDER, type Wire } from '@jacklings/host';
import { placesOf } from './sourcemap.ts';

export interface Limits {
  megabytes: number;
  /** For one call into the rules, with all it sets off. */
  seconds: number;
}

export const USUAL_LIMITS: Limits = { megabytes: 256, seconds: 10 };

/** QuickJS's own stack, in bytes: more overflows Node's stack under it before QuickJS can say so. */
const STACK = 128 * 1024;
export const RULES = 'rules.js';
const PLACE = new RegExp(`${RULES.replace('.', '\\.')}:(\\d+)(?::(\\d+))?`, 'g');
const OUT_OF_MEMORY = 'out of memory', INTERRUPTED = 'interrupted';

const BEFORE_THE_RULES = `(() => {
  const none = what => () => { throw new Error(what); };
  const noClock = none('Rules have no clock of their own: ask the stage for the time.');
  globalThis.Date = new Proxy(Date, {
    construct: (date, given) => (given.length ? new date(...given) : noClock()),
    apply: noClock,
    get: (date, key) => (key === 'now' ? noClock : date[key]),
  });
  Math.random = none('Rules have no chance of their own: draw from the stage, so that a scene can be played again.');
  const quiet = () => {};
  globalThis.console = { log: quiet, info: quiet, debug: quiet, warn: quiet, error: quiet };
})();`;

let quickjs: QuickJSWASMModule | undefined;

/** Loads QuickJS, once: await it when the program starts. */
export async function sandboxReady(): Promise<void> {
  quickjs ??= await newQuickJSWASMModuleFromVariant(import('@jitl/quickjs-wasmfile-release-sync'));
}

export interface Sandbox {
  wire: Wire;
  close(): void;
}

/** The first place a stack names in its author's own files, like `stage.ts:12`. */
export function whereOf(error: unknown): string | undefined {
  const frame = /\(([^()\s]+):(\d+):\d+\)/.exec(error instanceof Error ? error.stack ?? '' : '');
  return frame && !/^(file:|node:|\/|[A-Za-z]:\\)/.test(frame[1]!) ? `${frame[1]}:${frame[2]}` : undefined;
}

/** Turns the places a text names in built rules into the places in their author's files. */
export function authoredIn(rules: string): (text: string) => string {
  const placeOf = placesOf(rules);
  return text => (text.includes(RULES) ? text.replace(PLACE, (built, line: string, column?: string) => placeOf(Number(line), Number(column ?? 1)) ?? built) : text);
}

/** `receive`: the host end. `gone` hears once why the rules were stopped or closed. */
export function sandboxed(rules: string, receive: Wire, limits: Limits = USUAL_LIMITS, gone: (why: Error) => void = () => {}): Sandbox {
  if (!quickjs) throw new Error('The sandbox is not ready: await sandboxReady() when the program starts.');
  const runtime = quickjs.newRuntime(), context: QuickJSContext = runtime.newContext();
  runtime.setMemoryLimit(limits.megabytes * 2 ** 20);
  runtime.setMaxStackSize(STACK);
  let until = Infinity, depth = 0, stopped: string | null = null, closing = false;
  runtime.setInterruptHandler(() => Date.now() > until);

  const authored = authoredIn(rules);

  const limitHit = (message: string): string | null =>
    (message === INTERRUPTED ? `Its code did not come back within ${limits.seconds} s: it was stopped.`
      : message === OUT_OF_MEMORY ? `Its code used more than ${limits.megabytes} MB: it was stopped.` : null);

  const stop = (why: string): string => {
    if (stopped) return stopped;
    stopped = why;
    gone(new Error(why));
    return why;
  };
  /** QuickJS hands async code its own interruption as a rejection, which it may catch. */
  const late = (): boolean => Date.now() > until && !!stop(limitHit(INTERRUPTED)!);
  const dispose = () => {
    try {
      toGuest?.dispose();
      context.dispose();
      runtime.dispose();
    } catch { /* what the rules still held is let go with the process */ }
  };

  const raised = (handle: QuickJSHandle): Error => {
    const { name, message, stack } = context.dump(handle) as { name?: string; message?: string; stack?: string };
    handle.dispose();
    const limit = limitHit(String(message)), why = limit && stop(limit);
    const error = new Error(why ?? String(message));
    error.stack = `${name ?? 'Error'}: ${error.message}\n${authored(stack ?? '')}`;
    return error;
  };
  const got = (result: { value: QuickJSHandle; error?: undefined } | { error: QuickJSHandle }): QuickJSHandle => {
    if (result.error) throw raised(result.error);
    return result.value;
  };

  /** What its promises have pending runs once the outermost call is back. */
  const entered = <Told>(call: () => Told): Told => {
    if (stopped) throw new Error(stopped);
    const outermost = !depth++;
    if (outermost) until = Date.now() + limits.seconds * 1000;
    try {
      const told = call();
      const pending = outermost ? runtime.executePendingJobs() : undefined;
      if (pending?.error) throw raised(pending.error);
      if (outermost && late()) throw new Error(stopped!);
      return told;
    } catch (error) {
      if (error instanceof RangeError) stop('Its code called itself too deep: it was stopped.');
      throw stopped ? new Error(stopped, { cause: error }) : error;
    } finally {
      if (!--depth) {
        until = Infinity;
        if (closing) dispose();
      }
    }
  };

  const toHost = context.newFunction(BORDER.toHost, message => {
    if (late()) throw new Error(stopped!);
    return context.newString(receive(context.getString(message)));
  });
  context.setProp(context.global, BORDER.toHost, toHost);
  toHost.dispose();

  let toGuest: QuickJSHandle | undefined;
  try {
    got(context.evalCode(BEFORE_THE_RULES, 'before.js')).dispose();
    entered(() => got(context.evalCode(rules, RULES)).dispose());
    toGuest = context.getProp(context.global, BORDER.toGuest);
    if (context.typeof(toGuest) !== 'function') {
      throw new Error('These rules start nothing: they were not built as a stage or a lens.');
    }
  } catch (error) {
    dispose();
    throw error;
  }
  const into = toGuest;

  return {
    wire: message => entered(() => {
      const asked = context.newString(message);
      try {
        const told = got(context.callFunction(into, context.undefined, asked)), reply = context.getString(told);
        told.dispose();
        // What the guest end caught of rules out of memory is no answer: nothing in it can be trusted after.
        if (reply.startsWith(`{"error":"${OUT_OF_MEMORY}"`)) throw new Error(stop(limitHit(OUT_OF_MEMORY)!));
        return reply;
      } finally {
        asked.dispose();
      }
    }),
    close() {
      stop('It was closed.');
      if (depth) closing = true;
      else dispose();
    },
  };
}
