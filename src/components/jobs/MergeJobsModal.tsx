import { useEffect, useMemo, useState } from "react";
import { Merge, Loader } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Job } from "@/types/jobs";
import { Button } from "@/components/ui/ui/button";
import { Input } from "@/components/ui/ui/input";
import { Label } from "@/components/ui/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/ui/dialog";

interface MergeJobsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The selected jobs, two or more. */
  jobs: Job[];
  isLoading?: boolean;
  onMerge: (targetJobId: string, name?: string) => void;
}

const oldestFirst = (a: Job, b: Job) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime();

/**
 * Merge several jobs into one of them (the counterpart of split). The images
 * keep their status; the kept job keeps its assignee, and its status follows
 * its images.
 */
const MergeJobsModal = ({ isOpen, onClose, jobs, isLoading, onMerge }: MergeJobsModalProps) => {
  const ordered = useMemo(() => [...jobs].sort(oldestFirst), [jobs]);
  const [targetId, setTargetId] = useState<string>(ordered[0]?.id ?? "");
  const [name, setName] = useState("");

  // A fresh choice each time the dialog opens: the oldest job, its own name.
  useEffect(() => {
    if (isOpen) {
      setTargetId(ordered[0]?.id ?? "");
      setName("");
    }
  }, [isOpen, ordered]);

  const target = ordered.find((j) => j.id === targetId);
  const totalImages = ordered.reduce((sum, j) => sum + (j.image_count || 0), 0);
  const assignees = new Set(ordered.map((j) => j.assignedUser?.username).filter(Boolean));

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Merge className="h-5 w-5" />
            Merge {ordered.length} jobs
          </DialogTitle>
          <DialogDescription>
            All {totalImages.toLocaleString()} images move into the job you keep. The other jobs are removed.
            Images keep their progress.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Keep</Label>
            <RadioGroup value={targetId} onValueChange={setTargetId} className="max-h-64 space-y-1 overflow-y-auto">
              {ordered.map((job) => (
                <Label
                  key={job.id}
                  htmlFor={`merge-target-${job.id}`}
                  className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-2.5 font-normal hover:bg-muted/50 has-[[data-state=checked]]:border-primary"
                >
                  <RadioGroupItem id={`merge-target-${job.id}`} value={job.id} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{job.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {job.image_count} images · {job.assignedUser?.username ?? "unassigned"} · created{" "}
                      {formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}
                    </span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label htmlFor="merge-name">Name (optional)</Label>
            <Input
              id="merge-name"
              placeholder={target?.name ?? "Keep the current name"}
              value={name}
              maxLength={255}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {assignees.size > 1 && (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              These jobs have different assignees. The merged job stays with{" "}
              <strong>{target?.assignedUser?.username ?? "nobody"}</strong>; reassign it afterwards if needed.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => onMerge(targetId, name.trim() || undefined)} disabled={!targetId || isLoading}>
            {isLoading ? <Loader className="mr-2 h-4 w-4 animate-spin" /> : <Merge className="mr-2 h-4 w-4" />}
            Merge into {target?.name ?? "job"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default MergeJobsModal;
