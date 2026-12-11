import { Expression, type INodeProperties } from 'n8n-workflow';

/**
 * Evaluates an n8n expression ("={{ ... }}") with the expression engine of n8n-workflow itself,
 * the one that runs it in a workflow, so a syntax the engine refuses fails the test.
 */
export function evaluate(expression: string, data: Record<string, unknown>): unknown {
	if (!expression.startsWith('=')) throw new Error(`Not an expression: ${expression}`);
	// n8n adds these globals to every expression; resolveWithoutWorkflow does not.
	const globals = { String, encodeURIComponent };
	return Expression.resolveWithoutWorkflow(expression.slice(1), { ...globals, ...data } as never);
}

export interface FlatOperation {
	resource: string;
	value: string;
	method: string | undefined;
	routing: NonNullable<INodeProperties['routing']> | undefined;
}

/** Lists every (resource, operation) pair declared in the node properties. */
export function listOperations(properties: INodeProperties[]): FlatOperation[] {
	return properties
		.filter((property) => property.name === 'operation')
		.flatMap((property) => {
			const resource = property.displayOptions?.show?.resource?.[0] as string;
			return (property.options ?? []).map((option) => {
				const routing = (option as { routing?: INodeProperties['routing'] }).routing;
				return {
					resource,
					value: String((option as { value: unknown }).value),
					method: routing?.request?.method as string | undefined,
					routing,
				};
			});
		});
}
