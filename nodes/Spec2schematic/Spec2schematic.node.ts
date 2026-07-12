import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://spec2schematic.onrender.com';

/**
 * Pull a friendly filename out of the spec YAML's top-level `name:` field,
 * falling back to "schematic". Used only to name the downloaded DXF binary.
 */
function fileNameFromSpec(spec: string): string {
	const match = spec.match(/^name:\s*(.+)$/m);
	const raw = match ? match[1].trim().replace(/['"]/g, '') : 'schematic';
	const safe = raw.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
	return safe || 'schematic';
}

export class Spec2schematic implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'spec2schematic',
		name: 'spec2schematic',
		icon: 'file:spec2schematic.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] }}',
		description: 'Turn a text netlist/spec into a schematic (SVG) or a DXF drawing',
		defaults: {
			name: 'spec2schematic',
		},
		inputs: ['main'],
		outputs: ['main'],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Generate Schematic (SVG)',
						value: 'generate',
						action: 'Generate a schematic from a spec',
						description: 'Render the spec to an SVG schematic plus lint findings',
					},
					{
						name: 'Generate Drawing (DXF)',
						value: 'generateDxf',
						action: 'Generate a drawing file from a spec',
						description: 'Render the spec to a downloadable DXF CAD file',
					},
					{
						name: 'List Examples',
						value: 'listExamples',
						action: 'List the example specs',
						description: 'Fetch the service\'s built-in example specs',
					},
				],
				default: 'generate',
			},
			{
				displayName: 'Spec',
				name: 'spec',
				type: 'string',
				typeOptions: {
					rows: 8,
				},
				default: '',
				required: true,
				placeholder: 'name: voltage-divider\ncomponents: [ ... ]\nnets: [ ... ]',
				description:
					'The spec/netlist in the service\'s YAML format. Use the List Examples operation to see the exact shape.',
				displayOptions: {
					show: {
						operation: ['generate', 'generateDxf'],
					},
				},
			},
			{
				displayName: 'Put Output File in Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				hint: 'The name of the output binary field to put the DXF file in',
				description: 'The name of the output binary field to store the downloaded DXF file in',
				displayOptions: {
					show: {
						operation: ['generateDxf'],
					},
				},
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				options: [
					{
						displayName: 'Base URL',
						name: 'baseUrl',
						type: 'string',
						default: DEFAULT_BASE_URL,
						description:
							'Base URL of the spec2schematic service. Change this to point at a self-hosted instance.',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				const baseUrl = ((options.baseUrl as string) || DEFAULT_BASE_URL).replace(/\/+$/, '');

				if (operation === 'listExamples') {
					const examples = (await this.helpers.httpRequest({
						method: 'GET',
						url: `${baseUrl}/api/examples`,
						json: true,
					})) as IDataObject[];

					for (const example of examples) {
						returnData.push({ json: example, pairedItem: { item: i } });
					}
					continue;
				}

				const spec = (this.getNodeParameter('spec', i) as string).trim();
				if (spec === '') {
					throw new NodeOperationError(this.getNode(), 'Spec is empty', { itemIndex: i });
				}

				if (operation === 'generate') {
					const response = (await this.helpers.httpRequest({
						method: 'POST',
						url: `${baseUrl}/api/generate`,
						body: { spec },
						json: true,
					})) as IDataObject;

					returnData.push({ json: response, pairedItem: { item: i } });
					continue;
				}

				// operation === 'generateDxf'
				const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
				const dxf = (await this.helpers.httpRequest({
					method: 'POST',
					url: `${baseUrl}/api/generate/dxf`,
					body: JSON.stringify({ spec }),
					headers: { 'Content-Type': 'application/json' },
					encoding: 'arraybuffer',
				})) as Buffer;

				const fileName = `${fileNameFromSpec(spec)}.dxf`;
				const binaryData = await this.helpers.prepareBinaryData(
					Buffer.from(dxf),
					fileName,
					'application/dxf',
				);

				returnData.push({
					json: { fileName },
					binary: { [binaryPropertyName]: binaryData },
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw error;
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
