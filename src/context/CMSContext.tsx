import { withOriginalArtwork } from '../data/projectArtwork';
import { withoutPreviousGarmentImages } from '../data/removedImages';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type {
  Project,
  Brand,
  Category,
  Service,
  Testimonial,
  SiteSettings,
  ApparelCategory,
  CollectionWithStats,
  ApparelProduct,
} from '../types';
import {
  initialProjects,
  initialBrands,
  initialCategories,
  initialServices,
  initialTestimonials,
  initialSiteSettings,
} from '../data/initialData';

interface CMSContextType {
  projects: Project[];
  brands: Brand[];
  categories: Category[];
  services: Service[];
  testimonials: Testimonial[];
  settings: SiteSettings;
  isAdmin: boolean;
  loginAdmin: (pass: string) => Promise<boolean>;
  logoutAdmin: () => Promise<void>;
  contentReady: boolean;
  loadError: string;
  saveError: string;
  saveStatus: string;
  importBrowserContent: () => Promise<boolean>;

  // Projects CRUD
  addProject: (project: Omit<Project, 'id' | 'createdAt'>) => Promise<boolean>;
  updateProject: (id: string, project: Partial<Project>) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  getProjectBySlug: (slug: string) => Project | undefined;

  // Brands CRUD
  addBrand: (brand: Omit<Brand, 'id'>) => Promise<boolean>;
  updateBrand: (id: string, brand: Partial<Brand>) => Promise<boolean>;
  deleteBrand: (id: string) => Promise<boolean>;
  getBrandBySlug: (slug: string) => Brand | undefined;

  // Categories CRUD
  addCategory: (category: Omit<Category, 'id'>) => Promise<boolean>;
  updateCategory: (id: string, category: Partial<Category>) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;

  // Testimonials CRUD
  addTestimonial: (testimonial: Omit<Testimonial, 'id'>) => Promise<boolean>;
  updateTestimonial: (id: string, testimonial: Partial<Testimonial>) => Promise<boolean>;
  deleteTestimonial: (id: string) => Promise<boolean>;

  // Settings
  updateSettings: (newSettings: Partial<SiteSettings>) => Promise<boolean>;

  // Reset
  resetToDemoData: () => Promise<boolean>;

  // ==========================================================
  // BRAND COLLECTIONS & APPAREL INVENTORY EXTENSIONS
  // ==========================================================
  apparelCategories: ApparelCategory[];
  collections: CollectionWithStats[];
  activeBrandId: string;
  setActiveBrandId: (brandId: string) => void;
  fetchCollections: () => Promise<void>;
  fetchCollectionsForBrand: (brandId: string) => Promise<void>;
  addCollection: (brandId: string, name: string, bannerImage: string, slug?: string, description?: string) => Promise<boolean>;
  updateCollection: (id: string, collectionData: Partial<CollectionWithStats>) => Promise<boolean>;
  toggleCollectionActive: (id: string) => Promise<boolean>;
  deleteCollection: (id: string) => Promise<boolean>;
  addApparelProduct: (productData: Omit<ApparelProduct, 'id'>) => Promise<boolean>;
  updateApparelProduct: (id: string, productData: Partial<ApparelProduct>) => Promise<boolean>;
  toggleProductPublished: (id: string) => Promise<boolean>;
  deleteApparelProduct: (id: string) => Promise<boolean>;
  addApparelCategory: (name: string) => Promise<ApparelCategory>;

  // Public Storefront Dynamic Queries
  getPublicCollections: (brandId?: string) => CollectionWithStats[];
  getPublicProducts: (collectionId?: string) => ApparelProduct[];
}

const STORAGE_KEYS = {
  PROJECTS: 'tayyabs_projects_v8',
  BRANDS: 'tayyabs_brands_v9',
  CATEGORIES: 'tayyabs_categories_v8',
  SERVICES: 'tayyabs_services_v8',
  TESTIMONIALS: 'tayyabs_testimonials_v8',
  SETTINGS: 'tayyabs_settings_v8',
  ADMIN_AUTH: 'tayyabs_admin_auth_v8',
  APPAREL_CATEGORIES: 'tayyabs_apparel_cats_v1',
};

const DEFAULT_APPAREL_CATEGORIES: ApparelCategory[] = [
  { id: 'cat-jerseys', name: 'Jerseys' },
  { id: 'cat-tshirts', name: 'T-Shirts' },
  { id: 'cat-fullsleeves', name: 'Full Sleeves' },
  { id: 'cat-hoodies', name: 'Hoodies' },
  { id: 'cat-trousers', name: 'Trousers' },
  { id: 'cat-jackets', name: 'Jackets' },
];

const CMSContext = createContext<CMSContextType | undefined>(undefined);

export const CMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>(initialProjects.filter(project => !project.isDraft).map(withOriginalArtwork).map(withoutPreviousGarmentImages));
  const [brands, setBrands] = useState<Brand[]>(initialBrands);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [services, setServices] = useState<Service[]>(initialServices);
  const [testimonials, setTestimonials] = useState<Testimonial[]>(initialTestimonials);
  const [settings, setSettings] = useState<SiteSettings>(initialSiteSettings);
  const [isAdmin, setIsAdmin] = useState(false);
  const [contentReady, setContentReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saveStatus, setSaveStatus] = useState('idle');
  const [apparelCategories, setApparelCategories] = useState<ApparelCategory[]>(DEFAULT_APPAREL_CATEGORIES);
  const [activeBrandId, setActiveBrandId] = useState('brand-1');
  const [collections, setCollections] = useState<CollectionWithStats[]>([]);
  type Content = { projects: Project[]; brands: Brand[]; categories: Category[]; services: Service[]; testimonials: Testimonial[]; settings: SiteSettings; revision: number };
  const contentRef = useRef<Content>({ projects: initialProjects, brands: initialBrands, categories: initialCategories, services: initialServices, testimonials: initialTestimonials, settings: initialSiteSettings, revision: 0 });
  const writeQueue = useRef<Promise<unknown>>(Promise.resolve());
  const writing = useRef(0);
  const applyContent = useCallback((content: Content) => {
    contentRef.current = content;
    setProjects(content.projects.map(withOriginalArtwork).map(withoutPreviousGarmentImages)); setBrands(content.brands); setCategories(content.categories);
    setServices(content.services); setTestimonials(content.testimonials); setSettings({ ...initialSiteSettings, ...content.settings });
  }, []);
  const loadContent = useCallback(async (admin: boolean) => {
    const response = await fetch(admin ? '/api/admin/content' : '/api/content', { cache: 'no-store' });
    if (!response.ok) throw new Error('Portfolio content could not be loaded. Please retry.');
    applyContent(await response.json());
    setLoadError(''); setContentReady(true);
  }, [applyContent]);
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (writing.current) return;
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (!response.ok) throw new Error('The portfolio server is unavailable. Please retry.');
        const session = await response.json();
        if (!alive) return;
        setIsAdmin(session.authenticated === true);
        await loadContent(session.authenticated === true);
      } catch (error) { if (alive) setLoadError(error instanceof Error ? error.message : 'Unable to load the portfolio.'); }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { alive = false; window.removeEventListener('focus', refresh); };
  }, [loadContent]);
  const saveContent = useCallback((change: (content: Content) => Content): Promise<boolean> => {
    writing.current += 1;
    const task = writeQueue.current.then(async () => {
      setSaveStatus('saving'); setSaveError('');
      const next = change(contentRef.current);
      const response = await fetch('/api/admin/content', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401) setIsAdmin(false);
        if (response.status === 409) await loadContent(true);
        throw new Error(result.error || 'Changes could not be saved.');
      }
      applyContent({ ...next, revision: result.revision });
      setSaveStatus('saved');
      return true;
    }).catch(error => { setSaveStatus('error'); setSaveError(error instanceof Error ? error.message : 'Changes could not be saved.'); return false; }).finally(() => { writing.current -= 1; });
    writeQueue.current = task;
    return task;
  }, [applyContent, loadContent]);

  // Fetch Categories from API Server on Mount
  useEffect(() => {
    fetch('/api/categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setApparelCategories(data);
        }
      })
      .catch((err) => console.log('Using local apparel categories:', err));
  }, []);

  // Fetch All Collections across all brands
  const fetchCollections = useCallback(async () => {
    try {
      const response = await fetch(isAdmin ? '/api/collections' : '/api/public/catalog');
      if (response.ok) {
        const collectionsData = await response.json();
        setCollections(Array.isArray(collectionsData) ? collectionsData : []);
      }
    } catch (err) {
      console.warn('API error fetching all collections:', err);
    }
  }, [isAdmin]);

  const fetchCollectionsForBrand = useCallback(async (_brandId: string) => {
    await fetchCollections();
  }, [fetchCollections]);

  useEffect(() => {
    fetchCollections();
  }, [fetchCollections]);

  const loginAdmin = async (password: string) => {
    try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      if (!response.ok) return false;
      await loadContent(true); setIsAdmin(true); return true;
    } catch { return false; }
  };
  const logoutAdmin = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out. Please retry.');
      setIsAdmin(false); await loadContent(false);
    } catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not sign out.'); }
  };

  const addProject = (data: Omit<Project, 'id' | 'createdAt'>) => saveContent(c => ({ ...c, projects: [{ ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString().split('T')[0] }, ...c.projects] }));
  const updateProject = (id: string, data: Partial<Project>) => saveContent(c => ({ ...c, projects: c.projects.map(p => p.id === id ? { ...p, ...data, id } : p) }));
  const deleteProject = (id: string) => saveContent(c => ({ ...c, projects: c.projects.filter(p => p.id !== id) }));
  const getProjectBySlug = (slug: string) => projects.find(p => p.slug === slug && (isAdmin || !p.isDraft));
  const addBrand = (data: Omit<Brand, 'id'>) => saveContent(c => ({ ...c, brands: [...c.brands, { ...data, id: crypto.randomUUID() }] }));
  const updateBrand = (id: string, data: Partial<Brand>) => saveContent(c => ({ ...c, brands: c.brands.map(b => b.id === id ? { ...b, ...data, id } : b) }));
  const deleteBrand = (id: string) => saveContent(c => ({ ...c, brands: c.brands.filter(b => b.id !== id) }));
  const getBrandBySlug = (slug: string) => brands.find(b => b.slug === slug);
  const addCategory = (data: Omit<Category, 'id'>) => saveContent(c => ({ ...c, categories: [...c.categories, { ...data, id: crypto.randomUUID() }] }));
  const updateCategory = (id: string, data: Partial<Category>) => saveContent(c => ({ ...c, categories: c.categories.map(item => item.id === id ? { ...item, ...data, id } : item) }));
  const deleteCategory = (id: string) => saveContent(c => ({ ...c, categories: c.categories.filter(item => item.id !== id) }));
  const addTestimonial = (data: Omit<Testimonial, 'id'>) => saveContent(c => ({ ...c, testimonials: [...c.testimonials, { ...data, id: crypto.randomUUID() }] }));
  const updateTestimonial = (id: string, data: Partial<Testimonial>) => saveContent(c => ({ ...c, testimonials: c.testimonials.map(item => item.id === id ? { ...item, ...data, id } : item) }));
  const deleteTestimonial = (id: string) => saveContent(c => ({ ...c, testimonials: c.testimonials.filter(item => item.id !== id) }));
  const updateSettings = (data: Partial<SiteSettings>) => saveContent(c => ({ ...c, settings: { ...c.settings, ...data } }));
  const resetToDemoData = () => saveContent(c => ({ ...c, projects: initialProjects.map(withOriginalArtwork), brands: initialBrands, categories: initialCategories, services: initialServices, testimonials: initialTestimonials, settings: initialSiteSettings }));
  const importBrowserContent = () => saveContent(c => {
    const read = <T,>(key: string, fallback: T): T => {
      const saved = localStorage.getItem(key); return saved ? JSON.parse(saved) : fallback;
    };
    const legacySettings = read(STORAGE_KEYS.SETTINGS, c.settings);
    return { ...c, projects: read(STORAGE_KEYS.PROJECTS, c.projects).map(withOriginalArtwork), brands: read(STORAGE_KEYS.BRANDS, c.brands), categories: read(STORAGE_KEYS.CATEGORIES, c.categories), testimonials: read(STORAGE_KEYS.TESTIMONIALS, c.testimonials), settings: { ...legacySettings, consultationLink: legacySettings.consultationLink === 'https://calendly.com' ? '' : legacySettings.consultationLink } };
  });

  // ==========================================================
  // BRAND COLLECTIONS & APPAREL INVENTORY HANDLERS
  // ==========================================================

  const addCollection = async (brandId: string, name: string, bannerImage: string, slug?: string, description?: string) => {
    try {
      const response = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand_id: brandId, name, banner_image: bannerImage, slug, description, is_active: true }),
      });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const updateCollection = async (id: string, collectionData: Partial<CollectionWithStats>) => {
    try {
      const response = await fetch(`/api/collections/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectionData),
      });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const toggleCollectionActive = async (id: string) => {
    try {
      const response = await fetch(`/api/collections/${id}/toggle-active`, { method: 'PATCH' });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const deleteCollection = async (id: string) => {
    try {
      const response = await fetch(`/api/collections/${id}`, { method: 'DELETE' });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const addApparelProduct = async (productData: Omit<ApparelProduct, 'id'>) => {
    try {
      const response = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...productData, is_published: true }),
      });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const updateApparelProduct = async (id: string, productData: Partial<ApparelProduct>) => {
    try {
      const response = await fetch(`/api/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productData),
      });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const toggleProductPublished = async (id: string) => {
    try {
      const response = await fetch(`/api/products/${id}/toggle-published`, { method: 'PATCH' });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const deleteApparelProduct = async (id: string) => {
    try {
      const response = await fetch(`/api/products/${id}`, { method: 'DELETE' });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'The change could not be saved.'); }
      await fetchCollections();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
      return false;
    }
  };

  const addApparelCategory = async (name: string): Promise<ApparelCategory> => {
    try {
      const response = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (response.ok) {
        const cat = await response.json();
        setApparelCategories((prev) => [...prev, cat]);
        return cat;
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The change could not be saved.');
    }
    throw new Error('Category could not be saved. Please retry.');
  };

  // Public Storefront Query Helpers
  const getPublicCollections = (brandId?: string) => {
    return collections.filter((c) => c.is_active && (!brandId || c.brand_id === brandId));
  };

  const getPublicProducts = (collectionId?: string) => {
    const allProducts = collections.flatMap((c) => c.products || []);
    return allProducts.filter((p) => p.is_published && (!collectionId || p.collection_id === collectionId));
  };

  return (
    <CMSContext.Provider
      value={{
        projects,
        brands,
        categories,
        services,
        testimonials,
        settings,
        isAdmin,
        contentReady, loadError, saveError, saveStatus, importBrowserContent,
        loginAdmin,
        logoutAdmin,
        addProject,
        updateProject,
        deleteProject,
        getProjectBySlug,
        addBrand,
        updateBrand,
        deleteBrand,
        getBrandBySlug,
        addCategory,
        updateCategory,
        deleteCategory,
        addTestimonial,
        updateTestimonial,
        deleteTestimonial,
        updateSettings,
        resetToDemoData,
        // Extended Collections & Inventory Props
        apparelCategories,
        collections,
        activeBrandId,
        setActiveBrandId,
        fetchCollections,
        fetchCollectionsForBrand,
        addCollection,
        updateCollection,
        toggleCollectionActive,
        deleteCollection,
        addApparelProduct,
        updateApparelProduct,
        toggleProductPublished,
        deleteApparelProduct,
        addApparelCategory,
        getPublicCollections,
        getPublicProducts,
      }}
    >
      {children}
    </CMSContext.Provider>
  );
};

export const useCMS = () => {
  const context = useContext(CMSContext);
  if (!context) {
    throw new Error('useCMS must be used within a CMSProvider');
  }
  return context;
};

