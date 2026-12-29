import { SolariReservePanel } from './index';

export function SolariReserveKitEntry() {
  return (
    <div className="max-w-[360px]">
      <SolariReservePanel amount={2418650} />
    </div>
  );
}

export const id = 'core-solari-reserve';
export const title = 'Core: SolariReservePanel';
export const order = 40;
export const component = SolariReserveKitEntry;
