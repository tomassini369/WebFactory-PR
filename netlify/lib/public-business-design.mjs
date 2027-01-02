import {normalizePageStyle} from '../../shared/page-styles.mjs';

/** Only what the page colours need: never the rest of the site's configuration. */
export function publicBusinessDesign(site) {
  const design = site?.design || {}, look = normalizePageStyle(design.pageStyle, design.templateSlug), color = value => /^#[a-f\d]{6}$/i.test(value) ? value : '';
  return { templateSlug: /^[a-z0-9-]{1,80}$/.test(design.templateSlug || '') ? design.templateSlug : '', primary: color(design.primary), secondary: color(design.secondary),
    templateOverrides: Array.isArray(design.templateOverrides) ? design.templateOverrides.filter(field => ['primary', 'secondary'].includes(field)) : [], ...(look ? { pageStyle: look } : {}) };
}
