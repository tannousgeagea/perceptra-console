import { useCallback, useEffect, useState } from "react";
import { useProgress } from "@/hooks/useProgress";
import { useTriggerValidation } from "@/hooks/useTriggerValidation";
import { Button } from "@/components/ui/ui/button";
import { Loader2 } from "lucide-react";
import { TaskProgressTracker } from "../progress/TaskProgressTracker";

interface TriggerValidationButtonProps {
  modelVersionId: number;
  onValidationComplete?: () => void;
}

// The request only queues the run (an inference job on the organization's compute):
// progress, success and failure come from the task it reports to.
const TriggerValidationButton = ({ modelVersionId, onValidationComplete }: TriggerValidationButtonProps) => {
  const [taskId] = useState(() => `validate-${modelVersionId}-${Date.now()}`);
  const [queued, setQueued] = useState(false);

  const {
    mutate,
    isPending: isQueuing,
    isError,
    error,
  } = useTriggerValidation(taskId);

  const onComplete = useCallback(() => onValidationComplete?.(), [onValidationComplete]);
  const [failed, setFailed] = useState(false);
  const { progress } = useProgress({ taskId, pollingInterval: 2000, onComplete, enabled: queued && !failed });
  useEffect(() => {
    if (queued && progress.status === 'failed') setFailed(true);
  }, [queued, progress.status]);
  const isSuccess = queued && progress.isComplete && !failed;
  const isPending = isQueuing || (queued && !progress.isComplete && !failed);

  const handleClick = () => {
    mutate(modelVersionId, { onSuccess: () => setQueued(true) });
  };

  return (
    <div className="space-y-2 p-6 w-full">
      <Button onClick={handleClick} disabled={isPending || isSuccess || !modelVersionId}>
        {isPending ? (
          <>
            <Loader2 className="animate-spin mr-2 h-4 w-4" />
            Running Validation...
          </>
        ) : (
          "Trigger Validation"
        )}
      </Button>

      {isError && (
        <p className="text-sm text-red-500">
          {(error as Error).message}
        </p>
      )}

      {failed && (
        <p className="text-sm text-red-500">
          {progress.message || 'Validation failed.'}
        </p>
      )}

      {isPending && taskId && (
        <div className="flex w-full items-center justify-center p-6">
          <TaskProgressTracker
              taskId={taskId || ''}
              title="Generate Validation"
              variant="bar"
              size="md"
              pollingInterval={1000}
          />
        </div>
      )}

      {isSuccess && (
        <p className="text-sm text-green-600">
          ✅ Validation completed successfully.
        </p>
      )}
    </div>
  );
};

export default TriggerValidationButton;
