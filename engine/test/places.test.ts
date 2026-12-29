// The rule of where things are kept: by the platform, unless JACKLINGS_HOME says.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { homeFor, isLive, nameFor, platformHere, projectsFor } from '../src/places.ts';

const { JACKLINGS_HOME, JACKLINGS_PLATFORM } = process.env;
const set = (name: string, value?: string) => { if (value === undefined) delete process.env[name]; else process.env[name] = value; };
afterEach(() => { set('JACKLINGS_HOME', JACKLINGS_HOME); set('JACKLINGS_PLATFORM', JACKLINGS_PLATFORM); });

test('with our platform everything has its plain name', () => {
  set('JACKLINGS_HOME');
  set('JACKLINGS_PLATFORM');
  for (const platform of [platformHere(), 'https://jacklings.ai', 'https://jacklings.ai/'])
    assert.deepEqual([homeFor(platform, '/me'), projectsFor(platform, '/me'), nameFor('Jacklings', platform)], [join('/me', '.jacklings'), join('/me', 'Jacklings'), 'Jacklings']);
});

test('with any other, all of them share names of their own', () => {
  set('JACKLINGS_HOME');
  for (const platform of ['http://localhost:8080', 'https://staging.jacklings.ai', 'http://jacklings.ai', 'https://jacklings.ai.example.com', 'no address']) {
    set('JACKLINGS_PLATFORM', platform);
    assert.equal(isLive(platformHere()), false, platform);
    assert.deepEqual([homeFor(platformHere(), '/me'), projectsFor(platformHere(), '/me')], [join('/me', '.jacklings-dev'), join('/me', 'Jacklings-dev')], platform);
  }
});

test('JACKLINGS_HOME wins with every platform, over the home alone', () => {
  set('JACKLINGS_HOME', '/elsewhere');
  for (const platform of ['https://jacklings.ai', 'http://localhost:8080']) assert.equal(homeFor(platform, '/me'), '/elsewhere');
  assert.equal(projectsFor('http://localhost:8080', '/me'), join('/me', 'Jacklings-dev'));
});
