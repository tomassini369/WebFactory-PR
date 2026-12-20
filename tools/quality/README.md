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
