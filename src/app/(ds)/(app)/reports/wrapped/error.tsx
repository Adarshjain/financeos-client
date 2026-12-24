'use client';

import { areaError } from '@/features/shell/areaError';

/** The Wrapped layout already mounts the app bar, so this renders inside it. */
export default areaError({ what: 'your year', framed: true });
