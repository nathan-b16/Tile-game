# Supabase CLI + Docker client, used by scripts/supabase.ps1 (the native supabase.exe is blocked on this PC).
FROM node:22-bookworm-slim
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker
RUN npm install -g supabase@3.4.0 && npm cache clean --force
ENTRYPOINT ["supabase"]
