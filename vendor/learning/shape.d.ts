// The ESM validators are emitted by build.mjs into dist.
type Validator = ((input: unknown) => boolean) & {
  errors?: Array<{ instancePath: string; message: string }> | null
};
declare const validators: Record<'catalog' | 'revision' | 'playback', Validator>;
export default validators;
