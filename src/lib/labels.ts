import type { MeasurementType } from '../types.ts'

// Display text for data values. English for now; moves to translation
// files in M5 so Tshivenda can replace it.
export function measurementLabel(type: MeasurementType): string {
  return type === 'before' ? 'Before meal' : 'After meal'
}
