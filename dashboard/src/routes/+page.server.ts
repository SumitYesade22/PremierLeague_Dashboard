import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

// Keep local setup simple: go directly to the lightweight dashboard.
export const load: PageServerLoad = async () => {
	throw redirect(302, '/lite');
};
