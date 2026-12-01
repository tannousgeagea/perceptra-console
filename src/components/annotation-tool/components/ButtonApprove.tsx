import React, { useEffect } from 'react';
import { Button } from '@/components/ui/ui/button';
import { BadgeCheck, CheckCircle, Loader } from 'lucide-react';
import { useAcceptProjectImage, useReviewProjectImage } from '@/hooks/useProjectImageUpdate';
import { toast } from '@/hooks/use-toast';
import { ProjectImageOut } from '@/types/image';
import { useAnnotationGeometry } from '@/contexts/AnnotationGeometryContext';
import { useAnnotationState } from '@/contexts/AnnotationStateContext';
import { useAnnotationPaceStore } from '@/stores/annotationPaceStore';
import { isTypingTarget } from '../hotkeys';
import { useProjectPermissions } from '@/hooks/usePermissions';

interface ApproveButtonProps {
  currentImage: ProjectImageOut;
  projectId: string;
  goToNextImage: () => void;
  className?: string;
}

/**
 * The image's next step, on Enter:
 *  - Approve (annotator): "I'm done" — the image goes to review ('reviewed').
 *  - Accept (reviewer, on an image its annotator approved): review is over ('approved').
 * Its job is In Review once every image is approved, and complete once every one is accepted.
 */
const ApproveButton:React.FC<ApproveButtonProps> = ( {currentImage, projectId, goToNextImage, className} ) => {
  const { mutate: reviewImage, isPending: isApproving } = useReviewProjectImage(projectId!);
  const { mutate: acceptImage, isPending: isAccepting } = useAcceptProjectImage(projectId!);
  const isPending = isApproving || isAccepting;
  const permissions = useProjectPermissions(projectId);
  const { getBoxesArray } = useAnnotationGeometry();
  const { selectedBox } = useAnnotationState();
  const recordFinished = useAnnotationPaceStore((s) => s.recordFinished);
  const boxes = getBoxesArray();

  const accepted = currentImage.status === 'approved' || currentImage.status === 'dataset';
  const mode: 'approve' | 'accept' = currentImage.status === 'reviewed' ? 'accept' : 'approve';
  const needed = mode === 'accept' ? 'review' : 'annotate';
  const blocked = accepted || (!permissions.isLoading && !permissions.can(needed));
  const blockedReason = accepted
    ? 'A reviewer already accepted this image'
    : mode === 'accept'
      ? 'The annotator approved this image; accepting it needs the reviewer role or above'
      : 'Approving needs the annotator role or above in this project';

  const handleApprove = async () => {
    if (blocked || isPending) return;
    if (mode === 'accept') {
      acceptImage(Number(currentImage.id), { onSuccess: goToNextImage });
      return;
    }
    if (boxes.length === 0) {
      toast({
        title: "No annotations",
        description: "Please create at least one annotation before approving",
        variant: "warning",
      });
      return;
    }

    reviewImage({ projectImageId: Number(currentImage.id), payload: { approved: true } });
    recordFinished();
    goToNextImage();
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Enter approves / accepts — unless typing, or a box is selected (Enter saves the box then).
      // Shift+Enter is "send back" (ReviewFeedback).
      if (event.key !== "Enter" || event.shiftKey || isPending || event.repeat) return;
      if (isTypingTarget(event) || selectedBox || event.defaultPrevented) return;
      handleApprove();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleApprove reads these
  }, [isPending, boxes, currentImage, selectedBox, blocked, mode]);

  const Icon = mode === 'accept' || accepted ? BadgeCheck : CheckCircle;
  const label = accepted ? 'Accepted' : mode === 'accept' ? 'Accept' : 'Approve';

  return (
    <Button
      onClick={handleApprove}
      disabled={isPending || blocked}
      title={blocked ? blockedReason : mode === 'accept' ? 'Accept: this image passed review' : 'Approve: done, send to review'}
      className={className}
      variant="ghost"
    >
      {isPending ? <Loader className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
      <div className='space-x-2'>
        <span>{label}</span>
        {!accepted && (
          <kbd className="text-[9px] px-1 leading-4 bg-emerald-500/20 border border-emerald-500/30 rounded">↵</kbd>
        )}
      </div>
    </Button>
  );
};

export default ApproveButton;
