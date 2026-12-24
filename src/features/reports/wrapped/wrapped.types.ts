import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];

export type WrappedResponse = Schemas['WrappedResponse'];
export type WrappedCategory = Schemas['WrappedCategory'];
export type WrappedPayment = Schemas['WrappedPayment'];
