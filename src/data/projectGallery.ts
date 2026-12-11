import type { Project } from '../types';

// Collection images get their own cards, all linked to the same project.
export function projectGalleryViews(project: Project): Project[] {
  const images = [...new Set([project.mockups.heroMockup, ...project.mockups.collectionViews])]
    .filter(image => image && image !== '/image-pending.svg');
  return images.map((image, index) => ({
    ...project,
    id: `${project.id}-gallery-${index}`,
    mockups: { ...project.mockups, heroMockup: image },
  }));
}
