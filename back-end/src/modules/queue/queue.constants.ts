export const QUEUE_NAMES = {
  MAIL: 'mail',
  DEFAULT: 'default',
  REPORTS: 'reports',
} as const;

export const QUEUE_CONFIG = {
  MAIL: {
    concurrency: 5,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential' as const, delay: 2000 },
    },
  },
  DEFAULT: {
    concurrency: 10,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential' as const, delay: 1000 },
    },
  },
};
