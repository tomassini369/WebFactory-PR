# Build Puerto Rico only, including Culebra and Vieques, outside runtime memory.
FROM ghcr.io/project-osrm/osrm-backend:v5.27.1 AS graph
USER root
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /data
RUN curl --fail --location --retry 3 --output puerto-rico.osm.pbf https://download.geofabrik.de/north-america/us/puerto-rico-latest.osm.pbf \
 && osrm-extract --threads 1 -p /opt/car.lua puerto-rico.osm.pbf \
 && osrm-partition --threads 1 puerto-rico.osrm \
 && osrm-customize --threads 1 puerto-rico.osrm \
 && rm puerto-rico.osm.pbf

FROM ghcr.io/project-osrm/osrm-backend:v5.27.1
USER root
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=graph /data/ /data/
COPY gateway.py /app/gateway.py
USER 65534:65534
EXPOSE 10000
ENTRYPOINT ["python3", "/app/gateway.py"]
