# syntax=docker/dockerfile:1
#
# Local ZMK firmware builder for this Lily58 config.
#
# The image vendors ZMK + Zephyr + every west module at build time, so once the
# image exists you can compile firmware completely offline (no GitHub):
#
#   docker compose build          # one-time: fetch toolchain + ZMK sources
#   docker compose run --rm firmware
#
# UF2s are written to ./.build/firmware (mounted at /out).

FROM zmkfirmware/zmk-build-arm:stable

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

WORKDIR /zmk-workspace

# 1) Fetch the ZMK workspace. Only the manifest is copied first so that editing
#    the keymap/conf never invalidates this expensive layer.
COPY config/west.yml ./config/west.yml
RUN west init -l config \
 && west update \
 && west zephyr-export

# 2) The rest of the repo's config is mounted at run time, but a copy is baked
#    in so `docker run` works even without a volume. build.yaml drives the
#    build matrix; the entrypoint script does the actual builds.
COPY config ./config
COPY build.yaml ./build.yaml
COPY scripts/docker-build.sh /usr/local/bin/docker-build.sh
RUN chmod +x /usr/local/bin/docker-build.sh

ENV OUT=/out \
    ZMK_CONFIG=/zmk-workspace/config \
    BUILD_ROOT=/zmk-workspace/build

VOLUME ["/out"]

ENTRYPOINT ["/usr/local/bin/docker-build.sh"]
CMD ["all"]
