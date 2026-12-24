# WebFactory PR — dedicated routing (not yet deployed)

OSRM MLD and OpenStreetMap road data from the Puerto Rico Geofabrik extract, including Vieques and Culebra. The graph is built in the image, not at every cold start. No external public OSRM demo. This is a candidate for Render Free only; no paid service, disk or auto-deploy is authorized. The container has not yet been resource-tested on Render Free (512 MB / 0.1 CPU).

## Before creating any Render resource
1. Verify actual monthly usage and enforceable $0 additional spend, including outbound bandwidth and build pipeline minutes. [Render Free restrictions](https://render.com/docs/free) explicitly allow overage billing; a Free instance alone is not a guarantee of zero cost. If no reliable hard cap can be established, do not create or deploy this service.
2. Only after approval of the free-only conditions, create a Docker Free web service in the existing workspace, source root `tools/marketplace-routing`, manual deploy (auto-deploy off), health check `/healthz`. No persistent disk. No payment method changes. Set a strong random `WF_ROUTING_TOKEN` via secure dashboards in Render and Netlify preview, never via chat, source or logs. Set `WF_ROUTING_OSRM_URL` in preview to the dedicated HTTPS origin.
3. Validate container size, peak RSS under 512 MB, cold start, response latency, same-island road route, each island's arrival route, invalid/unauthenticated request rejection, no GPS logs, and budget usage. If limits are exceeded, shut down; do not upgrade.
4. Netlify sends only the two GPS points in a POST body after explicit destination selection. The gateway authenticates, restricts to same-island road legs, serializes requests and caps traffic per process. These caps reset when a process restarts and are **not** a billing guarantee. No cross-island driving is returned. Ferry route overlays are schematic and official schedules are linked separately.

Local source checks: `python3 -m unittest discover -s tools/marketplace-routing -p 'test_gateway.py'` and `node --test netlify/lib/marketplace-route.test.mjs`. Actual Docker build and live route quality still need verification.
