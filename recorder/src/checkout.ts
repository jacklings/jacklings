// The SDK of a checkout, for projects in development: where JACKLINGS_SDK names one and the platform is not the live one, a
// project installs the SDK's packages as they are there now, not those of npm. The desktop app run from its source names the
// checkout beside it. They have one version, in the line the project asks for, whatever line the checkout is at, higher than npm's and
// higher after each save: so a project is behind once the SDK changed, installing it again brings that, and its package.json stays as it is.

import { execFile } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { isLive, platformHere } from '@jacklings/engine';
import { goTogether, lineOf } from './ranges.ts';

export interface FromCheckout {
  about: { name: string; version: string; [key: string]: unknown };
  /** Its tarball: built when it is asked for. */
  file(): Promise<Buffer>;
}

/** What is built or only tests a package is no change of it. */
const ASIDE = new Set(['node_modules', 'dist', 'test']);

/** When anything in a folder was saved last, in seconds. */
function savedAt(path: string): number {
  const found = statSync(path), inside = found.isDirectory() ? readdirSync(path).filter(name => !ASIDE.has(name) && !name.startsWith('.')).map(name => savedAt(join(path, name))) : [];
  return Math.max(Math.floor(found.isDirectory() ? 0 : found.mtimeMs / 1000), ...inside);
}

const made = new Map<string, Promise<Buffer>>();

async function packed(checkout: string, named: string): Promise<Buffer> {
  const out = mkdtempSync(join(tmpdir(), 'sdk-'));
  try {
    await promisify(execFile)(process.execPath, [join(checkout, 'packages.ts'), out, named]);
    return readFileSync(join(out, readdirSync(out)[0]!));
  } catch (error) {
    throw new Error(`${named} cannot be made of ${checkout}: ${(error as { stdout?: string }).stdout || (error as Error).message}`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** The packages of the SDK a project that asks for these versions gets from a checkout: none where all come from npm. */
export async function sdkHere(wanted: Readonly<Record<string, string>> = {}): Promise<FromCheckout[]> {
  if (!process.env.JACKLINGS_SDK || isLive(platformHere())) return [];
  const checkout = realpathSync(process.env.JACKLINGS_SDK);
  const { PACKAGES, aboutPublished, ofCheckout } = await import(pathToFileURL(join(checkout, 'packages.ts')).href) as { PACKAGES: { folder: string; about: FromCheckout['about'] }[]; aboutPublished(about: object): FromCheckout['about']; ofCheckout(about: object, version: string): FromCheckout['about'] };
  const saved = Math.max(...PACKAGES.map(({ folder }) => savedAt(folder)));
  const asked = PACKAGES.map(({ about }) => wanted[about.name]).find(range => range !== undefined && lineOf(range) !== null);
  return PACKAGES.map(({ about }) => {
    const from = asked && !goTogether(asked, about.version) ? asked.replace(/^\D/, '') : about.version;
    const version = from.replace(/\d+$/, String(saved)), named = `${about.name}@${version}`;
    return { about: aboutPublished(ofCheckout(about, version)), file: () => {
      if (!made.has(named)) made.set(named, packed(checkout, named).catch((error: Error) => { made.delete(named); throw error; }));
      return made.get(named)!;
    } };
  });
}
