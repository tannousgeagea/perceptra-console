
import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeEvent } from "@/contexts/RealtimeContext";
import { useNavigate } from "react-router-dom";
import { Merge, Search, X } from "lucide-react";
import { Input } from "@/components/ui/ui/input";
import JobsSection from "@/components/jobs/JobSection";
import AssignUserModal from "@/components/jobs/AssignUserModel";
import { Job, JobStatus } from "@/types/jobs";
import { useProjectJobs } from "@/hooks/useProjectJobs";
import { useProjectMembers } from "@/hooks/useProjectMembers";
import { useCurrentOrganization } from '@/hooks/useAuthHelpers';
import { useAssignJob, useUnassignJob, useUpdateJob, useSplitJob, useDeleteJob, useMergeJobs } from '@/hooks/useJobs';
import SplitJobModal from "@/components/jobs/SplitJobModal";
import MergeJobsModal from "@/components/jobs/MergeJobsModal";
import { Button } from "@/components/ui/ui/button";
import EditJobModal from "@/components/jobs/EditJobodal";
import DeleteJobModal from "@/components/jobs/DeleteJobModal";
// import { useDeleteJob } from "@/hooks/useDeleteJob";
import { JobsHeader } from "@/components/jobs/JobsHeader";
import { toast } from 'sonner';
import { ContinueCard } from "@/components/resume/ContinueCard";
import { ReviewQueueCard } from "@/components/review/ReviewQueueCard";

const JobPage = () => {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const { isOwner, isAdmin, currentOrganization } = useCurrentOrganization();
  const [searchQuery, setSearchQuery] = useState("");
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const orgId = currentOrganization?.id;

  const { data: users } = useProjectMembers(orgId, projectId)
  const { data, isLoading, error, refetch } = useProjectJobs(projectId || '');
  const { mutate: assignJob } = useAssignJob(projectId!);
  const { mutate: unassignJob } = useUnassignJob(projectId!);
  const { mutate: updateJob, isPending } = useUpdateJob(projectId!);
  const { mutate: splitJob, isPending: splitPending } = useSplitJob(projectId!);
  const { mutate: deleteJob, isPending: deletePending } = useDeleteJob(projectId!);

  // Jobs selected for merging (the checkboxes show for admins only).
  const [mergeIds, setMergeIds] = useState<Set<string>>(new Set());
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const { mutate: mergeJobs, isPending: mergePending } = useMergeJobs(projectId!, {
    onSuccess: () => {
      setIsMergeModalOpen(false);
      setMergeIds(new Set());
    },
  });
  const toggleMerge = (job: Job) =>
    setMergeIds((current) => {
      const next = new Set(current);
      if (next.has(job.id)) next.delete(job.id);
      else next.add(job.id);
      return next;
    });

  // Live: the server moved a job (ready for review, completed, sent back to work).
  const queryClient = useQueryClient();
  useRealtimeEvent((event) => {
    if (event.type !== 'job_status') return;
    queryClient.invalidateQueries({ queryKey: ['jobs', projectId] });
    queryClient.invalidateQueries({ queryKey: ['userAssignedJobs'] });
  });

  if (isLoading || !data?.jobs) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4 w-full">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        <div className="text-gray-700 dark:text-gray-300 text-sm">Loading Jobs ...</div>
      </div>
    );
  }

  if (error) {
    return <div className="flex items-center justify-center h-64 text-red">Error Loading Project jobs</div>;
  }

  // Filter jobs based on search query
  const filteredJobs = data?.jobs.filter(
    (job) =>
      job.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.assignedUser?.username.toLowerCase().includes(searchQuery.toLowerCase()) || false)
  );

  // Group jobs by status
  const jobsByStatus = {
    unassigned: filteredJobs.filter((job) => job.status === JobStatus.UNASSIGNED),
    assigned: filteredJobs.filter((job) => job.status === JobStatus.ASSIGNED),
    inReview: filteredJobs.filter((job) => job.status === JobStatus.IN_REVIEW),
    completed: filteredJobs.filter((job) => job.status === JobStatus.COMPLETED),
  };

  // Open the assign modal
  const handleOpenAssignModal = (job: Job) => {
    setSelectedJob(job);
    setIsAssignModalOpen(true);
  };

  // Open the split job modal
  const handleOpenSplitModal = (job: Job) => {
    setSelectedJob(job);
    setIsSplitModalOpen(true);
  };

  const handleOpenEditModal = (job: Job) => {
    setSelectedJob(job);
    setIsEditModalOpen(true);
  };

  const handleOpenDeleteModal = (job: Job) => {
    setSelectedJob(job);
    setIsDeleteModalOpen(true);
  }

  const handleViewJob = (job: Job) => {
    toast.info("This would redirect to annotation page.");
    navigate(`/projects/${projectId}/annotate/job/${job.id}`)
  }

  const handleAssignUser = async (job: Job, userId: string | null) => {
    if (!job.id) return;
    if (!userId) {
      unassignJob(job.id)
      return
    }

    try {
      await assignJob({ jobId: job.id, assigneeId: userId});
      setIsAssignModalOpen(false);
      
    } catch (error: any) {
      toast.error(error.message || "Something went wrong.");
    }
  };


  const handleStatusChange = (job: Job, newStatus: JobStatus) => {
      updateJob({
      jobId: job.id,
      payload: { status: newStatus },
    });
  };
  

  // Split a job into multiple slices
  const handleSplitJob = (
    job: Job,
    numberOfSlices: number,
    userAssignments: (string | null)[],
    sliceSizes?: number[],
  ) => {
    try {
      if (!job.id) {
        toast.error('Job Id is undefined');
        return;
      };
      if (job.image_count < numberOfSlices) {
        toast.error("Cannot split a job into more slices than it has images");
        return;
      }
    
      splitJob({
        jobId: job.id,
        payload: {
          number_of_slices: numberOfSlices,
          user_assignments: userAssignments,
          ...(sliceSizes ? { slice_sizes: sliceSizes } : {}),
        },
      });
      
    } catch (error: any) {
      toast.error(error.message || "Failed to split Job");
    }
  };

  const handleEditJob = (job: Job, newName: string, newDescription?: string) => {
    updateJob({
      jobId: job.id,
      payload: {
        name: newName,
        description: newDescription,
      },
    });
  };

  const handleDeleteJob = (job: Job) => {
    if (!job.id) {
      toast.error('Job Id is undefined');
      return;
    };
    deleteJob({ jobId: job.id, hardDelete: false });
  };

  // Still-listed jobs only: a selected job may have moved or gone meanwhile.
  const mergeJobsSelected = data.jobs.filter((job) => mergeIds.has(job.id));
  const handleMergeJobs = (targetJobId: string, name?: string) => {
    mergeJobs({
      job_ids: mergeJobsSelected.map((job) => Number(job.id)),
      target_job_id: Number(targetJobId),
      ...(name ? { name } : {}),
    });
  };
  const sectionSelection = { selectedIds: mergeIds, onToggleSelect: toggleMerge };

  return (
    <div className="space-y-6 p-6 w-full">
      <JobsHeader 
        totalJobs={data.jobs.length}
        counts={{
          unassigned: data.jobs.filter((job) => job.status === JobStatus.UNASSIGNED).length,
          assigned: data.jobs.filter((job) => job.status === JobStatus.ASSIGNED).length,
          inReview: data.jobs.filter((job) => job.status === JobStatus.IN_REVIEW).length,
          completed: data.jobs.filter((job) => job.status === JobStatus.COMPLETED).length,
        }}
        onRefresh={refetch}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
      />

      <ContinueCard projectId={projectId} className="mx-4" />
      <ReviewQueueCard projectId={projectId!} className="mx-4 mt-3" />

      {/* Main content */}
      <main className="mx-auto px-4 py-6">
        <div className="grid grid-cols-1 gap-8">
          {/* Job Sections */}
          <div className="flex flex-col gap-8">
            <JobsSection
              title="Unassigned"
              description={`${jobsByStatus.unassigned.length} jobs waiting for assignment`}
              jobs={jobsByStatus.unassigned}
              status={JobStatus.UNASSIGNED}
              {...sectionSelection}
              onAssignJob={handleOpenAssignModal}
              onViewJob={handleViewJob}
              onStatusChange={handleStatusChange}
              onSplitJob={handleOpenSplitModal}
              onEditJob={handleOpenEditModal}
              onDeleteJob={handleOpenDeleteModal}
            />
            
            <JobsSection
              title="Assigned"
              description={`${jobsByStatus.assigned.length} jobs in progress`}
              jobs={jobsByStatus.assigned}
              status={JobStatus.ASSIGNED}
              {...sectionSelection}
              onAssignJob={handleOpenAssignModal}
              onViewJob={handleViewJob}
              onStatusChange={handleStatusChange}
              onSplitJob={handleOpenSplitModal}
              onEditJob={handleOpenEditModal}
              onDeleteJob={handleOpenDeleteModal}
            />
            
            <JobsSection
              title="In Review"
              description={`${jobsByStatus.inReview.length} jobs waiting for review`}
              jobs={jobsByStatus.inReview}
              status={JobStatus.IN_REVIEW}
              {...sectionSelection}
              onAssignJob={handleOpenAssignModal}
              onViewJob={handleViewJob}
              onStatusChange={handleStatusChange}
              onEditJob={handleOpenEditModal}
              onDeleteJob={handleOpenDeleteModal}
            />
            
            <JobsSection
              title="Completed"
              description={`${jobsByStatus.completed.length} jobs completed`}
              jobs={jobsByStatus.completed}
              status={JobStatus.COMPLETED}
              {...sectionSelection}
              onAssignJob={handleOpenAssignModal}
              onViewJob={handleViewJob}
              onStatusChange={handleStatusChange}
              onEditJob={handleOpenEditModal}
              onDeleteJob={handleOpenDeleteModal}
            />
          </div>
        </div>
      </main>

      {mergeJobsSelected.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-3 rounded-full border border-border bg-background/95 px-4 py-2 shadow-lg backdrop-blur">
          <span className="text-sm">
            {mergeJobsSelected.length} job{mergeJobsSelected.length === 1 ? '' : 's'} selected
            {mergeJobsSelected.length === 1 && <span className="text-muted-foreground"> · select one more to merge</span>}
          </span>
          <Button size="sm" disabled={mergeJobsSelected.length < 2} onClick={() => setIsMergeModalOpen(true)}>
            <Merge className="mr-1.5 h-4 w-4" />
            Merge
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMergeIds(new Set())} aria-label="Clear selection">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      <MergeJobsModal
        isOpen={isMergeModalOpen && mergeJobsSelected.length >= 2}
        onClose={() => setIsMergeModalOpen(false)}
        jobs={mergeJobsSelected}
        isLoading={mergePending}
        onMerge={handleMergeJobs}
      />

      {/* Assign User Modal */}
      {selectedJob && (
        <AssignUserModal
          isOpen={isAssignModalOpen}
          onClose={() => setIsAssignModalOpen(false)}
          job={selectedJob}
          users={users || []}
          projectId={projectId}
          onAssign={handleAssignUser}
        />
      )}

      {selectedJob && (
        <SplitJobModal
          isOpen={isSplitModalOpen}
          onClose={() => setIsSplitModalOpen(false)}
          job={selectedJob}
          users={users || []}
          projectId={projectId}
          onSplitJob={handleSplitJob}
        />
      )}

      {selectedJob && (
        <EditJobModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          job={selectedJob}
          onSave={handleEditJob}
          isLoading={isPending}
        />
      )}


      {selectedJob && (
        <DeleteJobModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          job={selectedJob}
          onDelete={handleDeleteJob}
          isLoading={deletePending}
        />
      )}
  
    </div>
  );
};

export default JobPage;