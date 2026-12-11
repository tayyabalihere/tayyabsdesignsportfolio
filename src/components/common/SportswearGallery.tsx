import designs from '../../data/sportswear-designs.json';
import { MotionMarquee } from '../home/PortfolioMotion';
import './sportswear-gallery.css';
import { useDesignPreview } from './DesignPreview';

export function SportswearGallery({ grid = false }: { grid?: boolean }) {
  const { handlers, preview } = useDesignPreview();
  const renderDesign = (design: typeof designs[number], duplicate = false) => (
    <a className="sportswear-design" href={design.large} target="_blank" rel="noopener noreferrer" {...handlers(design.large, `${design.brand} — ${design.title}`)}
      tabIndex={duplicate ? -1 : undefined} aria-label={`View ${design.brand} — ${design.title}`}>
      <img src={design.small} alt={`${design.brand} — ${design.title}`} width="800" height="800" loading="lazy" decoding="async" />
    </a>
  );
  if (grid) return <><div className="sportswear-gallery sportswear-grid" aria-label="Jerseys & Sportswear designs">{designs.map(design => <div key={design.id}>{renderDesign(design)}</div>)}</div>{preview}</>;
  return <><MotionMarquee items={designs} className="service-marquee sportswear-gallery" duration={88} reverse label="Jerseys & Sportswear examples"
    renderItem={(design, _, duplicate) => renderDesign(design, duplicate)} />{preview}</>;
}
