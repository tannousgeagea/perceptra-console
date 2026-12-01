import { Eye, UserPlus, UserX, FileText, Scissors } from "lucide-react";
import { Job, JobStatus, allowedStatusTransitions } from "@/types/jobs";
import { Button } from "@/components/ui/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/ui/card";
import { Badge } from "@/components/ui/ui/badge";
import { renderProgressBar } from "./ui/JobProgress";
import { CopyableId } from "@/components/ui/ui/copyable-id";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/ui/select";
import { formatDistanceToNow } from "date-fns";
import { Checkbox } from "@/components/ui/ui/checkbox";
import { cn } from "@/lib/utils";
import { useParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useProjectPermissions } from "@/hooks/usePermissions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/ui/dropdown-menu";

interface JobCardProps {
  job: Job;
  onAssignJob: (job: Job) => void;
  onViewJob: (job: Job) => void;
  onSplitJob?: (job: Job) => void;
  onStatusChange?: (job: Job, newStatus: JobStatus) => void;
  onEditJob?: (job: Job) => void;
  onDeleteJob?: (job: Job) => void;
  /** Selection for merging (admins only). */
  selected?: boolean;
  onToggleSelect?: (job: Job) => void;
}

const MANAGE_HINT = 'Needs the admin role in this project';

const JobCard = ({ job, onAssignJob, onViewJob, onSplitJob, onStatusChange, onEditJob, onDeleteJob, selected, onToggleSelect }: JobCardProps) => {
  // What the person may do comes from the server's project permissions: admins
  // manage jobs; reviewers, or the job's own assignee, may move its status.
  const { projectId } = useParams<{ projectId: string }>();
  const permissions = useProjectPermissions(projectId);
  const myId = useAuth().user?.id;
  const canManage = permissions.can('manage');
  const isMine = !!myId && String(job.assignedUser?.id ?? '') === String(myId);
  const canMove = permissions.can('review') || (permissions.can('annotate') && isMine);

  // Get available status transitions for current job
  const availableTransitions = allowedStatusTransitions
    .find(transition => transition.from === job.status)
    ?.to || [];

// Status badge mapping
const getStatusBadge = (status: JobStatus) => {
  switch (status) {
    case JobStatus.UNASSIGNED:
      return <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800">Unassigned</Badge>;
    case JobStatus.ASSIGNED:
      return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800">Assigned</Badge>;
    case JobStatus.IN_REVIEW:
      return <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800">In Review</Badge>;
    case JobStatus.COMPLETED:
      return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800">Completed</Badge>;
  }
};

  // Show slice info if this is a split job
  const renderSliceInfo = () => {
    if (job.sliceNumber !== undefined && job.parentJobId) {
      return (
        <div className="mt-2 flex items-center">
          <span className="text-xs bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 px-2 py-0.5 rounded">
            Slice #{job.sliceNumber}
          </span>
        </div>
      );
    }
    return null;
  };


  return (
    <Card className={cn(
      "flex flex-col h-full animate-fade-in bg-white dark:bg-card hover:shadow-md transition-shadow duration-200",
      selected && "ring-2 ring-primary",
    )}>
      <CardContent className="flex-1 p-4">
        <div className="flex justify-between items-start gap-3">
          {onToggleSelect && canManage && (
            <Checkbox
              checked={!!selected}
              onCheckedChange={() => onToggleSelect(job)}
              aria-label={`Select ${job.name} to merge`}
              className="mt-0.5"
            />
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-medium text-sm truncate">{job.name}</h3>
            <CopyableId value={job.id} label="Job ID" prefix="ID:" className="text-slate-500" />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* The badge shows the current status; this menu only moves the job. */}
            {availableTransitions.length > 0 && onStatusChange && (
              <Select
                value=""
                onValueChange={(value) => onStatusChange(job, value as JobStatus)}
                disabled={!canMove}
              >
                <SelectTrigger
                  className="h-8 w-auto gap-1 px-2 text-xs"
                  aria-label="Move job to another status"
                  title={canMove ? undefined : "Only the job's assignee or a reviewer can move it"}
                >
                  <SelectValue placeholder="Move to…" />
                </SelectTrigger>
                <SelectContent>
                  {availableTransitions.map((status) => (
                    <SelectItem key={status} value={status}>
                      Move to: {status.replace(/_/g, ' ').toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {getStatusBadge(job.status)}
          </div>
        </div>

        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-600">Images:</span>
            <span className="text-sm font-medium">{job.image_count}</span>
          </div>
          
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-600">Created:</span>
            <span className="text-sm">{formatDistanceToNow(job.created_at, { addSuffix: true })}</span>
          </div>
          {renderProgressBar(job)}
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-600">Assigned to:</span>
            {job.assignedUser ? (
              <span className="text-sm font-medium">{job.assignedUser.username}</span>
            ) : (
              <span className="text-sm italic text-slate-400">None</span>
            )}
          </div>
        </div>
      </CardContent>
      
      <CardFooter className="mt-auto p-4 pt-2 flex justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
        <TooltipProvider>
          <div className="flex gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => onViewJob(job)}>
                  <Eye size={16} className="text-slate-700" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>View Images</p>
              </TooltipContent>
            </Tooltip>
            
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" className="h-8 w-8">
                  <FileText size={16} className="text-slate-700" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>View Details</p>
              </TooltipContent>
            </Tooltip>

            {onSplitJob && job.image_count >= 2 && job.status === JobStatus.UNASSIGNED && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button 
                      variant="outline" 
                      size="icon" 
                      className="h-8 w-8"
                      onClick={() => onSplitJob(job)}
                      disabled={!canManage}
                      title={canManage ? undefined : MANAGE_HINT}
                    >
                      <Scissors size={16} className="text-slate-700" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Split Job</p>
                  </TooltipContent>
                </Tooltip>
              )}

            {(onEditJob || onDeleteJob) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" className="h-8 w-8">
                    <span className="text-slate-700">⋯</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  {onEditJob && (
                    <DropdownMenuItem onClick={() => onEditJob(job)} disabled={!canManage} title={canManage ? undefined : MANAGE_HINT}>
                      Edit Job
                    </DropdownMenuItem>
                  )}
                  {onDeleteJob && (
                    <DropdownMenuItem 
                      onClick={() => onDeleteJob(job)}
                      disabled={!canManage}
                      title={canManage ? undefined : MANAGE_HINT}
                      className="text-red-600 focus:text-red-600"
                    >
                      Delete Job
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        
          <div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-8"
                  onClick={() => onAssignJob(job)}
                  disabled={!canManage}
                  title={canManage ? undefined : MANAGE_HINT}
                >
                  {job.assignedUser ? (
                    <>
                      <UserX size={15} className="mr-1" />
                      <span>Reassign</span>
                    </>
                  ) : (
                    <>
                      <UserPlus size={15} className="mr-1" />
                      <span>Assign</span>
                    </>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{job.assignedUser ? "Reassign Job" : "Assign Job"}</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </CardFooter>
    </Card>
  );
};

export default JobCard;