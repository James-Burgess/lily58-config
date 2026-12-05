# syntax=docker/dockerfile:1
#
# ZMK toolchain image — one per board, because each board pins its own ZMK
# version in config/<board>/west.yml. `python3 -m keys build` creates and runs
# it; by hand that is:
#
#   docker build -t keys-zmk-lily58 \
#     --build-arg WEST_MANIFEST=config/lily58/west.yml \
#     -f docker/Dockerfile .
#
# The image vendors ZMK + Zephyr + every west module up front, so firmware
# builds work offline afterwards. The keymap itself is mounted at run time.

FROM zmkfirmware/zmk-build-arm:stable

ARG WEST_MANIFEST
WORKDIR /work

COPY ${WEST_MANIFEST} ./config/west.yml
RUN west init -l config \
 && west update \
 && west zephyr-export

COPY docker/zmk-build.py /usr/local/bin/zmk-build.py

ENV OUT=/out \
    ZMK_CONFIG=/work/config \
    ZMK_BOARD=nice_nano//zmk

VOLUME ["/out"]

ENTRYPOINT ["python3", "/usr/local/bin/zmk-build.py"]
