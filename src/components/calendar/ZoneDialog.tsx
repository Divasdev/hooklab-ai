import { useMemo, useState, type FormEvent } from 'react';

import type { CalendarZone } from '../../hooks/useCalendar';
import {
  allZones,
  formatTime,
  wallAt,
  zoneName,
  zoneParts,
} from '../../utils/timeZone';
import { field, primaryButton, quietButton } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

/** Which place's days and hours the calendar shows. */
export function ZoneDialog({
  calendarZone: { chosen, device, choose },
  onClose,
}: {
  calendarZone: CalendarZone;
  onClose: () => void;
}) {
  const [zone, setZone] = useState(chosen ?? '');
  const regions = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const name of allZones(chosen)) {
      const { region } = zoneParts(name);
      groups.set(region, [...(groups.get(region) ?? []), name]);
    }
    return [...groups];
  }, [chosen]);

  return (
    <Dialog title="Time zone of the calendar" onClose={onClose}>
      <form
        className="space-y-5 pt-1"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          choose(zone || null);
          onClose();
        }}
      >
        <Field
          label="Show times in"
          hint={`It is ${formatTime(wallAt(Date.now(), zone || device).time)} there now.`}
        >
          {(control) => (
            <select
              {...control}
              value={zone}
              onChange={(event) => setZone(event.target.value)}
              className={field}
            >
              <option value="">
                Wherever this device is ({zoneName(device)})
              </option>
              {regions.map(([region, names]) => (
                <optgroup key={region} label={region}>
                  {names.map((name) => (
                    <option key={name} value={name}>
                      {zoneParts(name).place}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </Field>
        <p className="text-sm leading-6 text-secondary">
          A video with a time stays the same moment, so its hour changes with
          the time zone. One without a time stays on its day.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Use this time zone
          </button>
        </div>
      </form>
    </Dialog>
  );
}
