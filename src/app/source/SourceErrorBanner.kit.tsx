import { SourceErrorBanner } from './SourceErrorBanner';

export const id = 'source-error';
export const title = 'Source Error Banner';
export const order = 40;

export function component() {
  return (
    <div className="grid max-w-xl gap-4">
      <SourceErrorBanner
        title="Tape Load Error"
        code="VERSION_MISMATCH"
        message='Incompatible tape contract_version "2.0.0" (expected major version 1).'
        tapeVersion="2.0.0"
        expectedMajor={1}
        onRetry={() => undefined}
      />
      <SourceErrorBanner
        title="Tape Load Error"
        code="INVALID_SHAPE"
        message="Tape frame at index 4 failed Snapshot schema validation."
      />
    </div>
  );
}
