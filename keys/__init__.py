"""keys — build, flash and edit keyboard firmware for the boards in config/.

    python3 -m keys                 # serve the web editor on http://127.0.0.1:8787
    python3 -m keys build <config>  # compile firmware
    python3 -m keys flash <config>  # walk through flashing it
    python3 -m keys status          # what is connected, what is built
"""

__all__ = ["boards", "build", "configs", "detect", "firmware", "flash", "jobs", "repo", "status", "web"]
