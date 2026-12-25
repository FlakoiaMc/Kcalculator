/**
 * Ce qu'un calcul coûte au processeur, en ms : les autres programmes du PC rallongent l'attente, pas ce temps.
 * Compté après un premier tour, où le moteur compile.
 */
export function cpuMs(job: () => void, runs = 10): number {
  const lap = () => {
    const start = process.cpuUsage();
    for (let i = 0; i < runs; i++) job();
    return process.cpuUsage(start).user / 1000 / runs;
  };
  lap();
  return lap();
}
