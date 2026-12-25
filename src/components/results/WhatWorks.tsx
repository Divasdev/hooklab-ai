import { useMemo, useState } from 'react';

import { metricLabels } from '../../data/results';
import { useAccount } from '../../hooks/useAccount';
import { platforms, type Platform } from '../../types/hooks';
import { metrics, type Metric, type PostedVideo } from '../../types/results';
import { formatDay } from '../../utils/dates';
import {
  ageRanges,
  ages,
  bestAge,
  compareGroups,
  comparePeriods,
  dimensionLabels,
  dimensions,
  enough,
  findWins,
  median,
  periods,
  valueAt,
  type Age,
  type Dimension,
  type PeriodSummary,
} from '../../utils/insights';
import { formatCount, formatMetric, plural } from '../../utils/results';
import { ChoiceGroup } from '../ChoiceGroup';
import { quietButton, sectionTitle } from '../styles';
import { SelectField } from '../ui/SelectField';
import { BarList } from './BarList';
import { RecordLinks } from './RecordLinks';

const words = 'max-w-[65ch] text-sm leading-6 text-secondary';
const cell = 'py-2 pr-4 align-top font-normal';
const numberCell = `${cell} text-right tabular-nums`;

/** Over a million the last digits say nothing and don't fit beside a bar. */
const shorten = (metric: Metric, value: number): string =>
  value >= 1_000_000
    ? value.toLocaleString('en', {
        notation: 'compact',
        maximumFractionDigits: 1,
      })
    : formatMetric(metric, value);

/** The platform most videos are on, so that like is compared with like. */
const usualPlatform = (videos: readonly PostedVideo[]): Platform | '' => {
  const used = platforms.filter((platform) =>
    videos.some((video) => video.platform === platform),
  );
  const count = (platform: Platform): number =>
    videos.filter((video) => video.platform === platform).length;
  return used.length > 1
    ? used.reduce((best, platform) =>
        count(platform) > count(best) ? platform : best,
      )
    : '';
};

function Periods({
  videos,
  metric,
  age,
  today,
}: {
  videos: readonly PostedVideo[];
  metric: Metric;
  age: Age;
  today: string;
}) {
  const [length, setLength] = useState<(typeof periods)[number]>(periods[0]);
  const { now, before } = comparePeriods(
    videos,
    { length, metric, age },
    today,
  );
  const row = (label: string, value: (period: PeriodSummary) => string) => (
    <tr key={label}>
      <th scope="row" className={`${cell} text-left text-secondary`}>
        {label}
      </th>
      {[now, before].map((period) => (
        <td key={period.from} className={`${numberCell} text-primary`}>
          {value(period)}
        </td>
      ))}
    </tr>
  );
  return (
    <section aria-labelledby="two-periods">
      <h2 id="two-periods" className={sectionTitle}>
        Now and before
      </h2>
      <div className="mt-3">
        <ChoiceGroup
          label="Length of each period"
          labelHidden
          values={periods}
          selectedValue={length}
          formatValue={(days) => `${days} days`}
          onChange={setLength}
        />
      </div>
      <table className="mt-3 w-full max-w-2xl text-sm leading-6">
        <thead>
          <tr className="border-b border-white/10 text-secondary">
            <td />
            {(
              [
                [`Last ${length} days`, now],
                [`${length} days before`, before],
              ] as const
            ).map(([label, { from, to }]) => (
              <th key={label} scope="col" className={numberCell}>
                <span className="text-primary">{label}</span>
                <br />
                {formatDay(from)} to {formatDay(to)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10 border-b border-white/10">
          {row('Videos posted', ({ posted }) => formatCount(posted.length))}
          {row(
            `With ${metricLabels[metric].toLowerCase()} ${ageRanges[age].label}`,
            ({ counted }) => formatCount(counted.length),
          )}
          {row('The middle one', ({ median: middle }) =>
            middle === null
              ? 'Too little to say'
              : formatMetric(metric, middle),
          )}
        </tbody>
      </table>
      <p className={`mt-2 ${words}`}>
        Each video is counted at the same age, so the newest ones join in when
        they are old enough.
      </p>
    </section>
  );
}

/** What the creator's own numbers say, and from how many videos. */
export function WhatWorks({
  videos,
  today,
}: {
  videos: readonly PostedVideo[];
  today: string;
}) {
  const isPro = useAccount().status?.plan === 'pro';
  const [dimension, setDimension] = useState<Dimension>('framework');
  const [metric, setMetric] = useState<Metric>('views');
  const [chosenAge, setAge] = useState<Age | null>(null);
  const [chosenPlatform, setPlatform] = useState<Platform | '' | null>(null);
  const [asTable, setAsTable] = useState(false);

  const platform = chosenPlatform ?? usualPlatform(videos);
  const some = useMemo(
    () =>
      platform === '' || dimension === 'platform'
        ? videos
        : videos.filter((video) => video.platform === platform),
    [videos, platform, dimension],
  );
  const age = chosenAge ?? bestAge(some, metric);
  const { groups, unknownGroup, noNumber } = useMemo(
    () => compareGroups(some, { dimension, metric, age }),
    [some, dimension, metric, age],
  );
  const wins = useMemo(() => findWins(videos), [videos]);

  const valuesOf = (members: readonly PostedVideo[]): number[] =>
    members.flatMap((video) => valueAt(video, age, metric) ?? []);
  const rangeOf = (members: readonly PostedVideo[]): string => {
    const values = valuesOf(members);
    return `Lowest ${formatMetric(metric, Math.min(...values))}, highest ${formatMetric(metric, Math.max(...values))}.`;
  };
  const big = groups.filter((group) => group.median !== null);
  const small = groups.filter((group) => group.median === null);
  const counted = groups.flatMap((group) => group.videos);
  const all = valuesOf(counted);
  const usedPlatforms = platforms.filter((item) =>
    videos.some((video) => video.platform === item),
  );
  const isMixed =
    dimension !== 'platform' &&
    new Set(counted.map((video) => video.platform)).size > 1;
  const what = `${metricLabels[metric]} ${ageRanges[age].label}`;

  return (
    <div className="space-y-10">
      <section aria-labelledby="did-well">
        <h2 id="did-well" className={sectionTitle}>
          What did well
        </h2>
        {wins.length > 0 ? (
          <ul className="mt-2 max-w-3xl divide-y divide-white/10 border-y border-white/10">
            {wins.map(({ reason, videos: about }) => (
              <li key={reason} className="py-3">
                <p className="break-words text-sm leading-6 text-primary">
                  {reason.charAt(0).toUpperCase() + reason.slice(1)}.
                </p>
                <RecordLinks videos={about} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={`mt-2 ${words}`}>
            Too little to say. A video stands out when you say it worked, or
            when it has clearly more views than {enough} others on the same
            platform had at the same age.
          </p>
        )}
        <p className={`mt-2 ${words}`}>
          {isPro
            ? 'New ideas and hooks are made with these in mind, and an idea says which one it builds on.'
            : 'With Pro, new ideas and hooks are made with these in mind, and an idea says which one it builds on.'}
        </p>
      </section>

      <section aria-labelledby="compare">
        <h2 id="compare" className={sectionTitle}>
          Compare your videos
        </h2>
        <div className="mt-3 grid max-w-4xl grid-cols-2 gap-4 lg:grid-cols-4">
          <SelectField
            label="By"
            value={dimension}
            options={dimensions}
            formatValue={(value) => dimensionLabels[value]}
            onChange={(value) => value && setDimension(value)}
          />
          <SelectField
            label="Number"
            value={metric}
            options={metrics}
            formatValue={(value) => metricLabels[value]}
            onChange={(value) => value && setMetric(value)}
          />
          <SelectField
            label="Counted"
            value={age}
            options={ages}
            formatValue={(value) =>
              ageRanges[value].label.charAt(0).toUpperCase() +
              ageRanges[value].label.slice(1)
            }
            onChange={(value) => value && setAge(value)}
          />
          {usedPlatforms.length > 1 && dimension !== 'platform' ? (
            <SelectField
              label="On"
              value={platform}
              options={usedPlatforms}
              emptyLabel="All platforms"
              onChange={setPlatform}
            />
          ) : null}
        </div>

        <div className="mt-6 max-w-3xl">
          <h3 className="text-base font-semibold text-primary">{what}</h3>
          {big.length === 0 ? (
            <p className={`mt-1 ${words}`}>
              Too little to say. A group is shown from {enough} videos with this
              number, and{' '}
              {small.length === 0
                ? 'none has one yet.'
                : `the largest has ${Math.max(...small.map((group) => group.videos.length))}.`}
            </p>
          ) : (
            <>
              <p className={`mt-1 ${words}`}>
                Each number is the middle video of its group: half did better,
                half did worse.
              </p>
              {asTable ? null : (
                <div className="mt-4">
                  <BarList
                    bars={big.map((group) => ({
                      label: group.label,
                      note: plural(group.videos.length, 'video'),
                      value: Math.max(0, group.median ?? 0),
                      shown: shorten(metric, group.median ?? 0),
                      detail: rangeOf(group.videos),
                      content: <RecordLinks videos={group.videos} />,
                    }))}
                    reference={
                      big.length > 1
                        ? {
                            value: Math.max(0, median(all)),
                            label: `All ${formatCount(all.length)}: ${shorten(metric, median(all))}`,
                          }
                        : null
                    }
                  />
                </div>
              )}
            </>
          )}
          {asTable && groups.length > 0 ? (
            <table className="mt-4 w-full text-sm leading-6">
              <caption className="sr-only">
                {what}, by {dimensionLabels[dimension].toLowerCase()}
              </caption>
              <thead>
                <tr className="border-b border-white/10 text-secondary">
                  <th scope="col" className={`${cell} text-left`}>
                    {dimensionLabels[dimension]}
                  </th>
                  {['Videos', 'Middle', 'Lowest', 'Highest'].map((name) => (
                    <th key={name} scope="col" className={numberCell}>
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 border-b border-white/10 text-primary">
                {[...big, ...small].map((group) => {
                  const values = valuesOf(group.videos);
                  return (
                    <tr key={group.label}>
                      <th scope="row" className={`${cell} text-left`}>
                        {group.label}
                      </th>
                      <td className={numberCell}>{group.videos.length}</td>
                      <td className={numberCell}>
                        {group.median === null
                          ? 'Too few'
                          : formatMetric(metric, group.median)}
                      </td>
                      <td className={numberCell}>
                        {formatMetric(metric, Math.min(...values))}
                      </td>
                      <td className={numberCell}>
                        {formatMetric(metric, Math.max(...values))}
                      </td>
                    </tr>
                  );
                })}
                {big.length > 1 ? (
                  <tr>
                    <th scope="row" className={`${cell} text-left`}>
                      All of them
                    </th>
                    <td className={numberCell}>{all.length}</td>
                    <td className={numberCell}>
                      {formatMetric(metric, median(all))}
                    </td>
                    <td className={numberCell}>
                      {formatMetric(metric, Math.min(...all))}
                    </td>
                    <td className={numberCell}>
                      {formatMetric(metric, Math.max(...all))}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          ) : null}
          {groups.length > 0 ? (
            <button
              type="button"
              aria-pressed={asTable}
              onClick={() => setAsTable((value) => !value)}
              className={`${quietButton} -mx-2 mt-1`}
            >
              Show as a table
            </button>
          ) : null}

          <ul className={`mt-2 space-y-1 ${words}`}>
            {big.length > 0 && small.length > 0 && !asTable ? (
              <li>
                Too few to say, under {enough} videos:{' '}
                {small
                  .map((group) => `${group.label} (${group.videos.length})`)
                  .join(', ')}
                .
              </li>
            ) : null}
            {noNumber.length > 0 ? (
              <li>
                Left out: {plural(noNumber.length, 'video')} without{' '}
                {metricLabels[metric].toLowerCase()} from that age.
                <RecordLinks videos={noNumber} />
              </li>
            ) : null}
            {unknownGroup.length > 0 ? (
              <li>
                Left out: {plural(unknownGroup.length, 'video')} whose{' '}
                {dimensionLabels[dimension].toLowerCase()} isn't filled in.
                <RecordLinks videos={unknownGroup} />
              </li>
            ) : null}
            {isMixed ? (
              <li>
                These are from more than one platform, and platforms count in
                their own ways. Choose one for a fairer comparison.
              </li>
            ) : null}
          </ul>
        </div>
      </section>

      <Periods videos={some} metric={metric} age={age} today={today} />
    </div>
  );
}
