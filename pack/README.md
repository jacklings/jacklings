# @jacklings/pack

Part of [Jacklings](https://github.com/jacklings/jacklings). The packer: builds a stage or a lens into its file
(`.jackstage`, `.jacklens`), as built here or under the id and version its author publishes it as; lists a JackPack's
traits in its `package.json` and packs it as a `.jackpack`; and publishes either on the platform, after the checks.
Packing lives here alone: the recorder builds what is lent with it, and the `jacklings` command's `pack`, `describe`
and `publish` are it. What a file holds, and reading one, is `@jacklings/host`'s: the player and the platform read
files and never pack.

How the packages fit together: [DEVELOPING.md](https://github.com/jacklings/jacklings/blob/main/DEVELOPING.md).
