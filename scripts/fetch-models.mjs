// Nothing to download any more: the people are the game's own (scripts/people) and their files are
// in public/models/people. This stays only because the Cloudflare Pages project behind
// learniotquest.com starts its build command with `node scripts/fetch-models.mjs`; without the file
// that build would fail. Delete it once the command there no longer names it.
console.log('Character models are part of the repository: nothing to download.');
