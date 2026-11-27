"""Read-only classroom timer. Run with `start` or `check <start time>`."""

import argparse
from datetime import datetime, timedelta, timezone


CHECKPOINTS = ((8, "playable"), (13, "signature-ready"), (16, "testing"), (20, "deliver"))


def stamp(moment):
    return moment.isoformat(timespec="seconds").replace("+00:00", "Z")


def parse_stamp(value):
    try:
        start = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if start.tzinfo is None:
            raise ValueError
        return start.astimezone(timezone.utc)
    except ValueError:
        raise argparse.ArgumentTypeError("Use the UTC start value printed by 'start'.") from None


def minutes_seconds(seconds):
    minutes, rest = divmod(seconds, 60)
    return f"{minutes:02d}:{rest:02d}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("start")
    commands.add_parser("check").add_argument("start", type=parse_stamp)
    args = parser.parse_args()
    now = datetime.now(timezone.utc).replace(microsecond=0)

    if args.command == "start":
        print("start", stamp(now))
        for offset, name in CHECKPOINTS:
            print(name, stamp(now + timedelta(minutes=offset)))
        return

    elapsed = int((now - args.start).total_seconds())
    if elapsed < 0:
        parser.error("Start time is in the future. Check the start value and system clock.")
    print("elapsed", minutes_seconds(elapsed))
    print("remaining", minutes_seconds(max(0, 20 * 60 - elapsed)))
    next_step = next((name for offset, name in CHECKPOINTS if elapsed < offset * 60), "deliver")
    print("next", next_step)


if __name__ == "__main__":
    main()
