import { useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/ui/card';
import { Badge } from '@/components/ui/ui/badge';
import { Checkbox } from '@/components/ui/ui/checkbox';

import { ProjectImage } from '@/types/dataset';
import { cn } from '@/lib/utils';
import BoundingBox from "@/components/image/BoundingBox";
import { CopyableId } from '@/components/ui/ui/copyable-id';
import { Ban } from 'lucide-react';

interface JobImageCardProps {
  image: ProjectImage;
  size: 'sm' | 'md' | 'lg';
  selected?: boolean;
  selectionMode?: boolean;
  onToggleSelect?: (imageId: string) => void;
  handleClick: () => void;
  /** Rendered over the image's bottom-right corner (e.g. who has it open). */
  overlay?: ReactNode;
  /** Show which job (and assignee) the image comes from, e.g. in "All jobs". */
  showJob?: boolean;
}

export function JobImageCard({ image, size, selected, selectionMode, onToggleSelect, handleClick, overlay, showJob }: JobImageCardProps) {
  const job = showJob ? image.jobs?.[0] : undefined;
  const [isUpdating] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const handleCardClick = () => {
    if (selectionMode && onToggleSelect) {
      onToggleSelect(image.project_image_id);
    } else {
      handleClick()
    }
  };

  const getStatusBadge = () => {
    const statusConfig = {
      unannotated: { label: 'Pending', variant: 'secondary' as const },
      in_progress: { label: 'Annotated', variant: 'default' as const },
      rejected: { label: 'Needs fixes', variant: 'destructive' as const },
      annotated: { label: 'Annotated', variant: 'default' as const },
      reviewed: { label: 'To review', variant: 'default' as const },
      approved: { label: 'Accepted', variant: 'default' as const },
      dataset: { label: 'Completed', variant: 'outline' as const },
    };
    
    const config = statusConfig[image.status] || statusConfig.unannotated;
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <Card onClick={handleCardClick} className={cn(
      'overflow-hidden transition-all hover:shadow-lg group cursor-pointer',
      isUpdating && 'opacity-50 pointer-events-none',
      selected && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
    )}>
      <div className={cn(
        'relative bg-accent/50',
        size === 'sm' && 'aspect-square',
        size === 'md' && 'aspect-video',
        size === 'lg' && 'aspect-[4/3]'
      )}>
        <img
          src={image.download_url}
          alt={image.name}
          className="w-full h-full object-fit brightness-75"
          loading="lazy"
          decoding="async"
          onContextMenu={(e) => e.preventDefault()}
          draggable={false}
          onLoad={() => setIsLoaded(true)}
        />
        
        {isLoaded &&
          image.annotations?.map((annotation, idx) => (
            <BoundingBox
              key={`${image.image_id}-ann-${idx}`}
              annotation={annotation}
              compact
            />
          ))}

        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        
        {/* Checkbox */}
        <div className="absolute top-2 left-2 z-10">
          <Checkbox
            checked={selected}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.(image.project_image_id);
            }}
            className={cn(
              'bg-background/80 backdrop-blur border-border transition-opacity',
              !selectionMode && !selected && 'opacity-0 group-hover:opacity-100'
            )}
          />
        </div>

        <div className="absolute top-2 right-2 flex gap-2">
          {image.marked_as_null && (
            <Badge
              className="gap-1 border-amber-400/60 bg-amber-500/90 text-white hover:bg-amber-500/90"
              title="Flagged as empty (no objects). Open the image to restore it."
            >
              <Ban className="h-3 w-3" />
              Empty
            </Badge>
          )}
          {getStatusBadge()}
        </div>

        {image.annotations && image.annotations.length > 0 && (
          <div className="absolute bottom-2 left-2">
            <Badge 
              variant="secondary" 
              className="bg-background/80 backdrop-blur"
            >
              {image.annotations.length} {image.annotations.length === 1 ? 'annotation' : 'annotations'}
            </Badge>
          </div>
        )}

        {overlay && <div className="absolute bottom-2 right-2 z-10">{overlay}</div>}
      </div>

      <div className="p-3">
        <p className="text-sm font-medium truncate" title={image.name}>{image.name}</p>
        {job && (
          <p className="truncate text-xs text-muted-foreground" title={`From ${job.name}${job.assignee ? `, assigned to ${job.assignee}` : ''}`}>
            {job.name}{job.assignee ? ` · ${job.assignee}` : ''}
          </p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="shrink-0">{image.width} × {image.height}</span>
          <CopyableId value={image.image_id} label="Image ID" truncate={8} />
        </div>
      </div>
    </Card>
  );
}
