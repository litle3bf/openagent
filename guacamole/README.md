# Guacamole config

On first boot, postgres runs everything in this folder during init. The
schema script in the Guacamole image is large (~50 KB) and is fetched at
runtime by the docker entrypoint — see `init/00-init.sh`.

If you want a deterministic setup, you can pre-bake the schema:

```bash
docker run --rm guacamole/guacamole:latest \
  /opt/guacamole/bin/initdb.sh --postgresql > init/01-schema.sql
```

…and commit the file. Otherwise it's fetched fresh each `docker compose up -d`
on a clean volume.
