import { api } from "@/lib/api/handler";
import { readJson } from "@/lib/api/errors";
import { benchmarkSchema } from "@/lib/contracts";
import { runBenchmark } from "@/lib/search/benchmark";
export const POST = api(async request => {
  const { size, prefix } = benchmarkSchema.parse(await readJson(request));
  return Response.json(runBenchmark(size, prefix));
});
