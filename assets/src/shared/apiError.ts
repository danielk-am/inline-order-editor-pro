/**
 * Extracts a safe, human-readable error message from a `@wordpress/api-fetch` rejection.
 */
export function extractApiError( error: unknown, fallback: string ): string {
	if (
		error &&
		typeof error === 'object' &&
		'message' in error &&
		typeof ( error as { message?: unknown } ).message === 'string'
	) {
		const message = ( error as { message: string } ).message.trim();
		if ( message ) {
			return message;
		}
	}

	return fallback;
}

export function getApiErrorCode( error: unknown ): string {
	if (
		error &&
		typeof error === 'object' &&
		'code' in error &&
		typeof ( error as { code?: unknown } ).code === 'string'
	) {
		return ( error as { code: string } ).code;
	}
	return '';
}

export function getApiErrorStatus( error: unknown ): number | null {
	if ( ! error || typeof error !== 'object' ) {
		return null;
	}
	if (
		'status' in error &&
		typeof ( error as { status?: unknown } ).status === 'number'
	) {
		return ( error as { status: number } ).status;
	}
	if ( 'data' in error ) {
		const data = ( error as { data?: unknown } ).data;
		if (
			data &&
			typeof data === 'object' &&
			'status' in data &&
			typeof ( data as { status?: unknown } ).status === 'number'
		) {
			return ( data as { status: number } ).status;
		}
	}
	return null;
}
