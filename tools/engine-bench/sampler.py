"""Samples the container every 0.25 s into /tmp/samples.jsonl (benchmark helper, not shipped)."""
import json, os, sys, time

CG = "/sys/fs/cgroup"
ME = os.getpid()


def read(path):
    try:
        with open(path) as handle:
            return handle.read()
    except OSError:
        return ""


def cpu_stat():
    values = {}
    for line in read(f"{CG}/cpu.stat").splitlines():
        key, value = line.split()
        values[key] = int(value)
    return values


with open(sys.argv[1], "a", buffering=1) as out:
    while True:
        running = threads = 0
        rss = hwm = 0
        for pid in os.listdir("/proc"):
            if not pid.isdigit() or int(pid) == ME:
                continue
            try:
                tasks = os.listdir(f"/proc/{pid}/task")
            except OSError:
                continue
            for task in tasks:
                stat = read(f"/proc/{pid}/task/{task}/stat")
                if not stat:
                    continue
                threads += 1
                if stat.rsplit(")", 1)[1].split()[0] == "R":
                    running += 1
            if pid == "1":
                for line in read("/proc/1/status").splitlines():
                    if line.startswith("VmRSS:"):
                        rss = int(line.split()[1]) * 1024
                    elif line.startswith("VmHWM:"):
                        hwm = int(line.split()[1]) * 1024
        stat = cpu_stat()
        memory = {}
        for line in read(f"{CG}/memory.stat").splitlines():
            key, value = line.split()
            if key in ("anon", "file"):
                memory[key] = int(value)
        out.write(json.dumps({"t": time.time(), "mem": int(read(f"{CG}/memory.current") or 0), "peak": int(read(f"{CG}/memory.peak") or 0),
                              "rss": rss, "anon": memory.get("anon", 0), "file": memory.get("file", 0), "hwm": hwm, "threads": threads, "running": running, "cpu_us": stat.get("usage_usec", 0),
                              "throttled": stat.get("nr_throttled", 0), "throttled_us": stat.get("throttled_usec", 0)}) + "\n")
        time.sleep(0.25)
