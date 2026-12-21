import test from 'node:test'
import assert from 'node:assert/strict'
import { workflowInput, developmentWorkflow } from './development-workflow.mjs'

test('empty request preserves WebFactory guidance', () => {
  const result = developmentWorkflow(workflowInput.parse({}))
  assert.equal(result.project, 'webfactory')
  assert.match(result.plan, /wf_graph_context/)
  assert.match(result.improve, /explicitly authorized/)
  assert.equal(result.workflow.length, 6)
})

test('independent guidance is isolated and declarative', () => {
  const result = developmentWorkflow(workflowInput.parse({ project: 'independent' }))
  assert.doesNotMatch(JSON.stringify(result), /wf_graph_context|webfactorypr|Netlify|Stitch|tools\/quality/i)
  assert.match(result.quality.run, /guidance only/)
  for (const input of [{project:'other'}, {command:'run'}, {project:'independent', url:'https://example.org'}]) {
    assert.equal(workflowInput.safeParse(input).success, false)
  }
})
