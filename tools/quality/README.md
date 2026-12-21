# On-demand development checks

Use only on request in an authorized checkout. Nothing here runs during the site build or on a schedule. The admin MCP tool wf_dev_workflow returns a checklist and does not execute shell commands. The independent option provides generic guidance only. Another repository must be authorized separately and should use its own tooling and references.

## Setup

Use Node 22.13+ or 24 and npm on a Unix development host. From the root, install the root dependencies with npm ci in a clean checkout. Then run only when needed:

```sh
npm ci --prefix tools/quality --no-audit --no-fund
# If no compatible local Chromium is installed
./node_modules/.bin/playwright install chromium
```

Alternatively set CHROME_PATH to a compatible local Chrome executable. Lighthouse needs a launchable Chrome. No cloud testing account is required. The commands below run from the root.

## Choose the smallest relevant check

- Keep the existing Node tests and build. Run npm test and npm run build where appropriate. Run npm --prefix tools/quality test for the separate Vitest suite.
- Run npm --prefix tools/quality run lint -- src/components/ui/button.tsx on selected files. Run npm --prefix tools/quality run unused on the complete checkout. Inspect dynamic loading, Netlify entry points and generated templates before considering any removal. Findings are advisory. No automatic edits.
- Run npm --prefix tools/quality run stories to build the local catalog. Serve tools/quality/.reports/stories on loopback only, for example with python3 -m http.server 6106 --bind 127.0.0.1 --directory tools/quality/.reports/stories. Stop it after review. The initial stories cover the actual Button in both themes, including Spanish, disabled and outline states.

## Browser evidence

Use only controlled public test pages without credentials or sensitive data. The initial URL must be local HTTP or a WebFactory deploy preview. This is a local CLI, not a network sandbox. Avoid redirects. Never pass tokens in URLs.

```sh
page='http://127.0.0.1:6106/iframe.html?id=webfactory-button--primary&viewMode=story'
npm --prefix tools/quality run audit -- audit "$page" button-primary '#storybook-root button'
npm --prefix tools/quality run performance -- "$page" button-primary
```

Use a distinct case name per page, locale and theme. Supply a visible ready selector for async pages. Chromium captures 390 and 1440 CSS pixel viewports. The audit exits nonzero for overflow, page exceptions or axe findings. In Storybook, axe targets the rendered story, not the surrounding test shell. Inspect the local JSON and PNG files in tools/quality/.reports/<case>. Lighthouse writes lighthouse.html for manual review. These checks do not establish WCAG compliance or real-device Safari compatibility.

Only after human review, copy approved PNGs to tools/quality/.baselines/<case>/ as 390.png and 1440.png. Keep references privately in the same environment. Run the same command with compare instead of the second audit argument. Missing baselines, changed dimensions and differing pixels after anti-alias filtering fail comparison. Inspect the diff PNG before fixing anything. Never bless a new image automatically. Baselines and reports are local, ignored by git and not preserved across disposable checkouts.

## Engineering references

Use the relevant practices selectively, with no external installers or background agents:
- [Agent Skills](https://github.com/addyosmani/agent-skills) for acceptance criteria and review.
- [Superpowers](https://github.com/obra/superpowers) for reproduction and regression tests.
- [Web Quality Skills](https://github.com/addyosmani/web-quality-skills) for measured performance, accessibility and SEO.
- [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills) for React rendering and UI review when relevant.

Preserve project rules and existing component behavior. Record the failure, isolate the cause, fix the smallest affected path, repeat the same checks and inspect the preview. Report outstanding risks. Production requires explicit authorization.

## Independent projects

The administrative OAuth link remains unchanged. This is a per-call context,
not a global switch. Other WebFactory tools retain their original permissions.
Use only wf_project_* for external work. Do not combine business data with
external projects. If the client cannot see these tools, stop and report
the missing capability rather than routing through the platform tools.

1. Check the requested repository via the user's existing GitHub connector.
   Confirm the canonical owner/repo and full commit. Stop if access is missing.
   Check its project rules. Never copy WebFactory instructions, assets or keys.
2. Call wf_project_select with repository and revision. Bind each reference or
   design request to the returned contextId and identical repository and SHA.
   Reselect after changing revisions. The ID prevents accidental context mixups.
   It neither verifies GitHub rights nor grants access to code.
3. wf_project_reference supports shadcn_search, shadcn_component, 21st public
   search and stitch screens. Send only generic search terms. Use the project's
   GitHub access to integrate approved components. Never run wf_shadcn_add
   on behalf of another repository. No paid 21st generation.
4. wf_project_design requires execute and specific user approval for provider
   usage. Create a fresh Stitch project before generating screens. The link is
   scoped to admin, OAuth grant and repository across revisions. Reuse the
   UUID for retries. If a request remains pending after an error, reconcile
   with the provider before another write. Do not blindly clear pending records.
5. For complex questions run Graphify offline in an authorized local Git
   checkout with a matching GitHub origin and HEAD. Use a trusted copy of the
   helper outside that checkout. With Python 3.12 in an isolated environment,
   install graphifyy==0.9.132 on demand. From the external checkout run
   python -I /trusted/path/project_graph.py owner/repo FULL_SHA symbol.
   Only committed, supported code is extracted in temporary storage. No
   uncommitted files, credentials, remote platform graph or model keys.
   Origin validation guards against mixups, not a replacement for GitHub
   authorization. If no checkout exists, use targeted GitHub reads and
   disclose that no external graph was built.
6. Perform the permitted work through the external project’s own authorized
   connectors. Verify its tests, review a diff and request explicit release
   permission. No scheduled jobs or independent deployment rights.
