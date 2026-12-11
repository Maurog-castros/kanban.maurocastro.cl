import("./server.mjs").catch((error) => {
  console.error("Unable to start Mi Kanban", error);
  process.exitCode = 1;
});
