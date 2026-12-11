import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = process.cwd();
const temporary = path.join(root, '.local', 'seed');
fs.mkdirSync(temporary, { recursive: true });
for (const name of ['initialData', 'artworkGenerator', 'projectArtwork']) {
  const source = fs.readFileSync(path.join(root, 'src/data', `${name}.ts`), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText.replace(/from '(\.\/[^']+)'/g, "from '$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), output);
}
const data = await import(pathToFileURL(path.join(temporary, 'initialData.mjs')).href);
const { withOriginalArtwork } = await import(pathToFileURL(path.join(temporary, 'projectArtwork.mjs')).href);
const defaults = { projects: data.initialProjects.map(withOriginalArtwork), brands: data.initialBrands, categories: data.initialCategories, services: data.initialServices, testimonials: data.initialTestimonials, settings: data.initialSiteSettings };
fs.writeFileSync(path.join(root, 'server', 'portfolio-defaults.json'), JSON.stringify(defaults));
console.log('Exported portfolio defaults. Existing server content is never overwritten by this export.');
