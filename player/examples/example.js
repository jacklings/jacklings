// @ts-check
// A page with nothing but the player: plays the example scene, then any .jacky opened or dropped.
// `?t=40` starts at that second, `?play` plays at once, `?record` plays the record, `?info` opens the panel.

import { named, Player, unpack } from '@jacklings/player';

/** @param {string} id */
const $ = id => /** @type {HTMLElement} */ (document.getElementById(id));

const asked = new URLSearchParams(location.search);
const player = new Player($('scene'));

/** @param {Blob} file */
async function play(file) {
  try {
    const bundle = await unpack(file);
    player.raw = asked.has('record');
    player.load(bundle, { ...asked.has('t') && { moment: Number(asked.get('t')) }, play: asked.has('play') });
    if (asked.has('info')) player.info = true;
    $('said').textContent = [named(bundle.about, bundle.layers), bundle.about.title ?? bundle.stage.title].join(' · ');
  } catch (error) {
    $('said').textContent = /** @type {Error} */ (error).message;
  }
}

const input = /** @type {HTMLInputElement} */ ($('file'));
input.onchange = () => input.files?.[0] && void play(input.files[0]);

const page = /** @type {HTMLElement} */ (document.querySelector('.page'));
page.ondragover = event => {
  event.preventDefault();
  page.classList.add('dropping');
};
page.ondragleave = () => page.classList.remove('dropping');
page.ondrop = event => {
  event.preventDefault();
  page.classList.remove('dropping');
  const file = event.dataTransfer?.files[0];
  if (file) void play(file);
};

await play(await (await fetch('orchard.jacky')).blob());
