import {z} from 'zod'

export const workflowInput = z.object({
  project: z.enum(['webfactory', 'independent']).optional(),
}).strict()

// Guidance only. Never accept commands, paths, credentials or repository URLs.
export function developmentWorkflow({project = 'webfactory'} = {}) {
  const quality = {
    run: 'On request only in an authorized development checkout. No scheduled jobs, model subscriptions or automatic publication. This tool returns guidance only.',
    scope: 'Reuse current project tooling first. Specify expected behavior, reproduce defects, test the smallest fix, then review the diff. Never weaken assertions or update approved screenshots to hide a regression.',
    checks: {
      logic: 'Use existing tests first, Vitest for isolated JS checks.',
      ui: 'Storybook for component states, Playwright for journeys and screenshot comparisons, axe-core plus manual keyboard review for accessibility.',
      performance: 'Measure with Lighthouse on a controlled page. Verify actual user flows separately.',
      maintenance: 'Review Biome and Knip findings against dynamic imports and framework entry points. No automatic removal.',
    },
  }
  if (project === 'independent') return {
    project, quality,
    workflow: ['plan', 'test-current-state', 'implement', 'review', 'verify', 'improve'],
    plan: 'Use only the separately authorized project, instructions, design, tests and repository. Do not query platform graphs, data or provider credentials. This selection grants no access and does not change the connection.',
    verify: 'Use the selected project’s local tooling or approved preview. Report unverified checks and ask before production.',
  }
  return {
   project, quality, guide: 'tools/quality/README.md',
   workflow:['plan','test-current-state','implement','review','verify','improve'],
   plan:'Review current main and production; use wf_graph_context for complex dependency or impact analysis.',
   design:'Use Stitch for visual/UX direction, 21st.dev for expressive UI references or drafts, and Shadcn for solid reusable functional components.',
   implement:'Use GitHub branch/PR for meaningful changes; preserve contracts, tenant isolation, data and integrations.',
   verify:'Run tests/build, Netlify Deploy Preview, and validate desktop/mobile, iPhone/Safari, Light/Dark, ES/EN, accessibility and regressions.',
   improve:'Turn recurring defects into permanent tests, rules or reusable components. Publish production only when explicitly authorized.'
  }
}
