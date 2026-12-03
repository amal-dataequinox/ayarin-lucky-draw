const url = process.env.WORKER_APP_URL;
const secret = process.env.CRON_SECRET;
if (!url || !secret) throw Error("Worker URL and CRON_SECRET are required");
let running = true;
process.on("SIGTERM", () => {
  running = false;
  process.exit(0);
});
process.on("SIGINT", () => {
  running = false;
  process.exit(0);
});
console.log("Local webhook worker started; interval 60 seconds");
while (running) {
  try {
    const response = await fetch(url + "/api/jobs", {
      headers: { authorization: "Bearer " + secret },
      signal: AbortSignal.timeout(55000),
    });
    if (!response.ok) console.error("Worker HTTP " + response.status);
    else {
      const result = await response.json();
      if (result.processed)
        console.log("Processed " + result.processed + " webhook jobs");
    }
  } catch {
    console.error("Worker request failed; retrying at next interval");
  }
  await new Promise((resolve) => setTimeout(resolve, 60000));
}
