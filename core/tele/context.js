export function setProps(ctx, props) {
	for (const [key, value] of Object.entries(props)) {
		Object.defineProperty(ctx, key, { value, writable: true, configurable: true, enumerable: true });
	}
	return ctx;
}
