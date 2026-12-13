export const databaseName = "RepWise";
export type WorkerRequest = "CHECK" | "REPAIR" | "APPLY";
export type WorkerReply = {
  status: "ready" | "missing" | "draft" | "tabs" | "error" | "applied";
  staged?: boolean;
  entry?: string;
};
