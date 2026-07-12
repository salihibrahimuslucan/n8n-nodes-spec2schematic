const path = require('path');
const { src, dest } = require('gulp');

// Copy node icons (svg/png) into dist next to their compiled .node.js, since
// tsc only emits JS. n8n loads the icon from the path in the node description.
function buildIcons() {
	const nodeSource = path.resolve('nodes', '**', '*.{png,svg}');
	const nodeDestination = path.resolve('dist', 'nodes');
	return src(nodeSource).pipe(dest(nodeDestination));
}

exports['build:icons'] = buildIcons;
