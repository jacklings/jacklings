// The packer: builds a stage or a lens into its file, describes and packs a JackPack, and publishes either on the platform.

export { besideIn, built, importedBy, kindIn, Lacking, sdk, traitsOf, type Building } from './build.ts';
export { foldersIn, idOfFolder, isJackPackFolder, isOwnFolder, isProject, noProject, projectOf, writtenIn, type Own } from './folders.ts';
export { described, jackpackAt, jackpackFile, jackpackSaid, OWN_NAME, packedJackPack, traitSaid } from './jackpack.ts';
export { withoutValue, withValue } from './json.ts';
export { isAuthors, pack, packed, shared, shelfOf, type Packing, type SharedAs } from './shared.ts';
export { packSaid, publish, readied, releaseBringing, releaseOf, tested, type Publisher, type Publishing, type Ready } from './publish.ts';
export { CONNECT, fileThere, forget, hostOf, latest, loggedIn, loggedOut, me, platformAddress, platformOf, Refused, releaseBrings, uploaded, versionsThere, type Brought, type Me, type Platform, type Uploaded } from './platform.ts';
