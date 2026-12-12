"""Central configuration for the chess analyser."""

import os

# Your local executable path can be overridden with the STOCKFISH_PATH
# environment variable. On the deployment server, set that variable there.
STOCKFISH_PATH = os.getenv(
    "STOCKFISH_PATH",
    r"E:\stockfish\stockfish-windows-x86-64-universal.exe",
)

DEFAULT_ENGINE_DEPTH = 14
DEFAULT_TOP_LINES = 3

# Move classification and accuracy settings. Loss values are expected-points
# lost (0 to 1); change these together as you tune the labels.
CLASSIFICATION = {
    "sigmoid_slope": 0.0035,
    "sigmoid_cp_limit": 2000,
    "excellent_max_loss": 0.02,
    "good_max_loss": 0.05,
    "okay_max_loss": 0.08,
    "inaccuracy_max_loss": 0.15,
    "mistake_max_loss": 0.25,
    "brilliant_min_after": 0.55,
    "already_winning_points": 0.90,
    "great_before_max": 0.40,
    "great_after_min": 0.55,
}


