import { adminAccess } from '../../lib/admin';

export default defineEventHandler((event) => ({ admin: Boolean(adminAccess(event)) }));
