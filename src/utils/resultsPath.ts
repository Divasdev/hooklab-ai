/** The parts of Results. Each has its own address, so links and Back work. */
export const resultViews = ['review', 'insights', 'videos', 'import'] as const;
export type ResultsView = (typeof resultViews)[number];

/** What a posted video can be taken from. */
export const sourceKinds = ['entry', 'script', 'project', 'hook'] as const;
export type SourceKind = (typeof sourceKinds)[number];

export const resultsPath = (
  view: ResultsView,
  more: {
    /** The video that is open. */
    video?: string;
    /** The last day of the week that is reviewed. */
    week?: string;
    /** Opens the form to add a video, filled in from this work. */
    from?: { kind: SourceKind; id: string };
  } = {},
): string => {
  const params = new URLSearchParams({ tab: 'results', view });
  if (more.video) params.set('video', more.video);
  if (more.week) params.set('week', more.week);
  if (more.from) params.set('from', `${more.from.kind}:${more.from.id}`);
  return `/app/library?${params.toString()}`;
};
