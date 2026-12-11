import type { Project } from '../../types';
import { portfolioImage } from '../../data/portfolioImages';
import { useDesignPreview } from './DesignPreview';

export function ServiceDesignCard({ project, artwork, duplicate, navigate }: {
  project: Project; artwork: boolean; duplicate: boolean; navigate: (path: string) => void;
}) {
  const { handlers, preview } = useDesignPreview();
  const artworkSource = project.finalDesigns.frontArtwork;
  const source = artwork && artworkSource && artworkSource !== '/image-pending.svg' ? artworkSource : project.mockups.heroMockup;
  return <><button className="service-design-preview" tabIndex={duplicate ? -1 : undefined}
    {...handlers(portfolioImage(source, 'large'), project.title)}
    onClick={() => navigate(`/work/${project.slug}`)} aria-label={`Explore ${project.title}`}>
    <img src={portfolioImage(source, 'small')} alt={project.title} width="360" height="360" loading="lazy" decoding="async" />
  </button>{preview}</>;
}
