import { useEffect, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import './design-preview.css';

export function useDesignPreview() {
  const [image, setImage] = useState<{ source: string; title: string } | null>(null);
  useEffect(() => {
    if (!image) return;
    const dismiss = () => setImage(null);
    const onScroll = () => {
      // Focusing a gallery card can scroll it into view; keep that preview open.
      if (document.activeElement?.matches('[data-design-preview], .sportswear-design, .service-design-preview')) return;
      dismiss();
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('blur', dismiss);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('blur', dismiss);
    };
  }, [image]);

  const handlers = (source: string, title: string) => ({
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse') setImage({ source, title });
    },
    onPointerLeave: () => setImage(null),
    onFocus: () => setImage({ source, title }),
    onBlur: () => setImage(null),
    onClick: () => setImage(null),
  });

  const preview = image ? createPortal(
    <div className="design-hover-preview" aria-hidden="true">
      <figure><img src={image.source} alt="" /><figcaption>{image.title}</figcaption></figure>
    </div>, document.body,
  ) : null;
  return { handlers, preview };
}
