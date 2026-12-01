import type { JobImageTab } from '@/types/image';

/** The job view's status tabs, in display order. 'dataset' = completed. */
export const JOB_TABS: { id: JobImageTab; label: string; color: string; hint: string }[] = [
  { id: 'unannotated', label: 'Unannotated', color: 'hsl(var(--chart-1))', hint: 'Waiting to be annotated' },
  { id: 'rejected', label: 'Needs fixes', color: 'hsl(var(--chart-5))', hint: 'Sent back by a reviewer, with a reason' },
  { id: 'annotated', label: 'Annotated', color: 'hsl(var(--chart-2))', hint: 'Has boxes (drawn or from a model), waiting for the annotator to approve' },
  { id: 'reviewed', label: 'To review', color: 'hsl(var(--chart-3))', hint: 'Approved by the annotator, waiting for a reviewer to accept' },
  { id: 'approved', label: 'Accepted', color: 'hsl(var(--primary))', hint: 'Accepted by a reviewer, ready to move to a dataset' },
  { id: 'dataset', label: 'Completed', color: 'hsl(var(--chart-4))', hint: 'Moved to a dataset' },
];
