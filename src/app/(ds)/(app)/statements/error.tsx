'use client';

import { areaError } from '@/features/shell/areaError';

/** The Statements layout already mounts the app bar, so this renders inside it. */
export default areaError({ what: 'statements', framed: true });
