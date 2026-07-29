const useDynamo = Boolean(process.env.JOBS_TABLE);

const impl = useDynamo
  ? await import("./storage-dynamodb.js")
  : await import("./storage-local.js");

export const seedJobs = impl.seedJobs;
export const loadJobsMap = impl.loadJobsMap;
export const readJobRecords = impl.readJobRecords;
export const writeJobRecords = impl.writeJobRecords;
export const listApplicants = impl.listApplicants;
export const saveApplicant = impl.saveApplicant;
export const deleteApplicant = impl.deleteApplicant;
export const ensureDefaultJobRecord = impl.ensureDefaultJobRecord;
