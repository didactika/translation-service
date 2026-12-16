/* Benchmark helper: reports FAKE_CPUS (default 30) CPUs to whoever asks for the affinity
   mask, so that libgomp sizes itself as on a node without a cpuset; the kernel still keeps
   every thread on the cores of the container. */
#define _GNU_SOURCE
#include <pthread.h>
#include <sched.h>
#include <stdlib.h>

static int count(void) { const char *v = getenv("FAKE_CPUS"); return v ? atoi(v) : 30; }

static void fill(size_t size, cpu_set_t *mask) {
    CPU_ZERO_S(size, mask);
    for (int i = 0; i < count(); i++) CPU_SET_S(i, size, mask);
}

int sched_getaffinity(pid_t pid, size_t size, cpu_set_t *mask) { (void)pid; fill(size, mask); return 0; }
int pthread_getaffinity_np(pthread_t thread, size_t size, cpu_set_t *mask) { (void)thread; fill(size, mask); return 0; }
