import removedSources from './removed-image-sources.json';
import type { Project } from '../types';

export const pendingImage = '/image-pending.svg';
const removed = new Set(removedSources);

// Only replace the previous image library; new uploads keep their own sources.
export function withoutPreviousImages<T>(value: T): T {
  if (typeof value === 'string') {
    return (removed.has(value) || value.startsWith('data:image/') ? pendingImage : value) as T;
  }
  if (Array.isArray(value)) return value.map(item => withoutPreviousImages(item)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutPreviousImages(item)])) as T;
  }
  return value;
}

export function withoutPreviousGarmentImages(project: Project): Project {
  const isGarment = /\b(tees?|t-shirts?|shirts?|jerseys?|jackets?|bombers?)\b/i.test([project.title, ...project.garmentTypes].join(' '));
  if (!isGarment) return project;
  return { ...project, mockups: withoutPreviousImages(project.mockups), finalDesigns: withoutPreviousImages(project.finalDesigns) };
}
