/**
 * Manual smoke test — NOT shipped (package.json "files" ships only dist/).
 *
 * Loads the COMPILED node and drives its execute() against the live
 * spec2schematic service through a minimal stand-in for n8n's
 * IExecuteFunctions, so we exercise the real node logic (param reading,
 * httpRequest options, binary handling, error wrapping) end-to-end.
 *
 *   node test/smoke.js
 */
const { Spec2schematic } = require('../dist/nodes/Spec2schematic/Spec2schematic.node.js');

const BASE = process.env.SPEC2SCHEMATIC_URL || 'https://spec2schematic.onrender.com';

// --- minimal IExecuteFunctions stand-in ------------------------------------
function makeContext(params, { continueOnFail = false } = {}) {
	return {
		getInputData: () => [{ json: {} }],
		getNode: () => ({ name: 'spec2schematic', type: 'spec2schematic' }),
		continueOnFail: () => continueOnFail,
		getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
		helpers: {
			async httpRequest(opts) {
				const res = await fetch(opts.url, {
					method: opts.method,
					headers: {
						...(opts.json ? { 'Content-Type': 'application/json' } : {}),
						...(opts.headers || {}),
					},
					body:
						opts.body === undefined
							? undefined
							: typeof opts.body === 'string'
								? opts.body
								: JSON.stringify(opts.body),
				});
				if (!res.ok) {
					const text = await res.text();
					const err = new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
					err.statusCode = res.status;
					throw err;
				}
				if (opts.encoding === 'arraybuffer') {
					return Buffer.from(await res.arrayBuffer());
				}
				return res.json();
			},
			async prepareBinaryData(buffer, fileName, mimeType) {
				return { data: buffer.toString('base64'), fileName, mimeType, fileSize: buffer.length };
			},
		},
	};
}

async function run(label, params, opts) {
	const ctx = makeContext(params, opts);
	const [out] = await Spec2schematic.prototype.execute.call(ctx);
	return { label, out };
}

(async () => {
	let failures = 0;
	const spec = 'name: smoke-divider\ncomponents:\n  - id: VIN\n    type: source\n    ports: [pos, neg]\n  - id: R1\n    type: resistor\n    ports: [a, b]\n  - id: R2\n    type: resistor\n    ports: [a, b]\nnets:\n  - name: VIN+\n    connects: [VIN.pos, R1.a]\n  - name: MID\n    connects: [R1.b, R2.a]\n  - name: GND\n    connects: [VIN.neg, R2.b, R2.b]';

	// 1. List examples
	try {
		const { out } = await run('listExamples', { operation: 'listExamples', options: {} });
		const ok = Array.isArray(out) && out.length >= 1 && typeof out[0].json.spec === 'string';
		console.log(`[listExamples] ${ok ? 'PASS' : 'FAIL'} — ${out.length} example(s): ${out.map((o) => o.json.name).join(', ')}`);
		if (!ok) failures++;
	} catch (e) {
		console.log(`[listExamples] FAIL — ${e.message}`);
		failures++;
	}

	// 2. Generate SVG
	try {
		const { out } = await run('generate', { operation: 'generate', spec, options: {} });
		const j = out[0].json;
		const ok = typeof j.svg === 'string' && j.svg.startsWith('<svg') && Array.isArray(j.lint);
		console.log(`[generate] ${ok ? 'PASS' : 'FAIL'} — svg ${j.svg ? j.svg.length : 0} bytes, ${Array.isArray(j.lint) ? j.lint.length : '?'} lint finding(s)`);
		if (!ok) failures++;
	} catch (e) {
		console.log(`[generate] FAIL — ${e.message}`);
		failures++;
	}

	// 3. Generate DXF (binary)
	try {
		const { out } = await run('generateDxf', { operation: 'generateDxf', spec, binaryPropertyName: 'data', options: {} });
		const bin = out[0].binary && out[0].binary.data;
		const bytes = bin ? Buffer.from(bin.data, 'base64') : Buffer.alloc(0);
		const looksDxf = bytes.toString('latin1', 0, 200).includes('SECION') || bytes.toString('latin1', 0, 400).includes('SECTION') || bytes.length > 100;
		const ok = !!bin && bin.fileName.endsWith('.dxf') && looksDxf;
		console.log(`[generateDxf] ${ok ? 'PASS' : 'FAIL'} — file ${bin ? bin.fileName : 'none'}, ${bytes.length} bytes`);
		if (!ok) failures++;
	} catch (e) {
		console.log(`[generateDxf] FAIL — ${e.message}`);
		failures++;
	}

	// 4. Error path: invalid spec should surface as a thrown node error
	try {
		await run('generate-bad', { operation: 'generate', spec: 'not: valid: schematic: yaml: [', options: {} });
		console.log('[error-path] FAIL — expected a thrown error, got a result');
		failures++;
	} catch (e) {
		console.log(`[error-path] PASS — invalid spec threw: ${e.message.slice(0, 80)}`);
	}

	// 5. continueOnFail: invalid spec should NOT throw, should return an error item
	try {
		const { out } = await run('generate-soft', { operation: 'generate', spec: 'not: valid: [', options: {} }, { continueOnFail: true });
		const ok = out.length === 1 && typeof out[0].json.error === 'string';
		console.log(`[continueOnFail] ${ok ? 'PASS' : 'FAIL'} — returned error item: ${ok ? out[0].json.error.slice(0, 60) : JSON.stringify(out)}`);
		if (!ok) failures++;
	} catch (e) {
		console.log(`[continueOnFail] FAIL — threw instead of continuing: ${e.message}`);
		failures++;
	}

	console.log(failures === 0 ? '\nALL SMOKE CHECKS PASSED' : `\n${failures} SMOKE CHECK(S) FAILED`);
	process.exit(failures === 0 ? 0 : 1);
})();
