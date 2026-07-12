/**
 * Stricter lint pass run only from `prepublishOnly`, before an npm publish.
 * It re-enables the "is this still the starter template?" checks that the
 * everyday config turns off, so a half-configured package can't be published.
 */
const baseConfig = require('./.eslintrc.js');

const config = structuredClone(baseConfig);

config.overrides[0].rules = {
	'n8n-nodes-base/community-package-json-name-still-default': 'error',
};

module.exports = config;
