import type { Project } from '../types';

export const serviceSlug = (title: string) => {
  if (/cultural|traditional/i.test(title)) return 'cultural';
  if (/jersey|sportswear/i.test(title)) return 'jerseys';
  if (/collection development/i.test(title)) return 'collection-development';
  if (/tech\s*pack|production/i.test(title)) return 'production-tech-packs';
  return 'streetwear';
};

export const servicePath = (title: string) => `/services/${serviceSlug(title)}`;

export function projectMatchesService(project: Project, title: string) {
  const categories = [project.category, ...project.categories].join(' ');
  switch (serviceSlug(title)) {
    case 'cultural': return /cultural|traditional/i.test(categories);
    case 'jerseys': return /jersey|sportswear|sport &/i.test(categories);
    case 'collection-development': return /collection development/i.test(categories) ||
      project.servicesProvided.some(service => /collection development/i.test(service));
    case 'production-tech-packs': return project.servicesProvided.some(service => /tech\s*pack/i.test(service));
    default: return /streetwear/i.test(categories);
  }
}
