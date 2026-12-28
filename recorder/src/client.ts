// The local API asked from the command line: by the commands that work with a recorder that serves, the one of this
// home or one of their own.

import { request } from 'node:http';
import type { Change } from './library.ts';
import type { Running } from './serving.ts';

/** What the recorder answers, as JSON; what went wrong, thrown as it says it. */
export async function asked<Answer>(at: Running, path: string, body?: unknown): Promise<Answer> {
  const answer = await fetch(`http://127.0.0.1:${at.port}${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${at.token}` },
    ...body !== undefined && { body: JSON.stringify(body) },
  });
  const said = await answer.json().catch(() => ({})) as Answer & { error?: string };
  if (!answer.ok) throw new Error(said.error ?? `The recorder answered ${answer.status}.`);
  return said;
}

/** Folders lent to the recorder while this holds them: `end` gives them back; `gone` comes when the recorder ends the lending. */
export interface Held { end(): void; gone: Promise<void> }

export function lent(at: Running, folders: string[], heard: (change: Change) => void): Promise<Held> {
  return new Promise((held, refused) => {
    const asking = request({ host: '127.0.0.1', port: at.port, path: '/api/lend', method: 'POST', agent: false, headers: { Authorization: `Bearer ${at.token}` } }, answer => {
      let text = '';
      answer.setEncoding('utf8');
      if (answer.statusCode !== 200) {
        answer.on('data', part => text += part);
        answer.on('end', () => refused(new Error((JSON.parse(text || '{}') as { error?: string }).error ?? `The recorder answered ${answer.statusCode}.`)));
        return;
      }
      const gone = new Promise<void>(ended => answer.on('close', ended));
      answer.on('data', (part: string) => {
        const lines = (text + part).split('\n');
        text = lines.pop()!;
        for (const line of lines) if (line) heard(JSON.parse(line) as Change);
      });
      held({ end: () => asking.destroy(), gone });
    });
    asking.on('error', refused);
    asking.end(JSON.stringify({ folders }));
  });
}
